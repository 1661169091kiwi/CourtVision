"""Convert Vincent Korpelshoek's GridTrackNet (MIT) to NHWC LiteRT for local tests."""
import hashlib
from pathlib import Path
import sys

sys.path[:0] = ['.scratch/grid-libs', '.scratch/grid-review']
import flatbuffers
import h5py
import numpy as np
from ai_edge_litert import schema_py_generated as s

source = Path('.scratch/grid-review/model_weights.h5')
if hashlib.sha256(source.read_bytes()).hexdigest() != 'ac93a1f074b5292c6a06474db1fb8a2ff91553816eb337d6062b28535056ee42':
    raise ValueError('Unexpected GridTrackNet weights')
model = s.ModelT()
graph = s.SubGraphT()
model.version, model.subgraphs, model.buffers, model.operatorCodes = 3, [graph], [s.BufferT()], []
graph.name, graph.tensors, graph.operators = 'GridTrackNet', [], []


def tensor(shape, data=None):
    t = s.TensorT()
    t.name, t.shape = 't' + str(len(graph.tensors)), list(shape)
    t.type = s.TensorType.FLOAT32
    if data is not None:
        if data.dtype == np.float16:
            t.type = s.TensorType.FLOAT16
        buf = s.BufferT()
        buf.data = np.frombuffer(data.tobytes(), dtype=np.uint8)
        t.buffer = len(model.buffers)
        model.buffers.append(buf)
    graph.tensors.append(t)
    return len(graph.tensors) - 1


def op(code, inputs, shape, options=None):
    tag = s.OperatorCodeT()
    tag.builtinCode = tag.deprecatedBuiltinCode = code
    if code == s.BuiltinOperator.DEQUANTIZE:
        tag.version = 2
    node = s.OperatorT()
    node.opcodeIndex = len(model.operatorCodes)
    model.operatorCodes.append(tag)
    node.inputs, node.outputs = inputs, [tensor(shape)]
    if options:
        node.builtinOptions = options
        node.builtinOptionsType = getattr(s.BuiltinOptions, type(options).__name__[:-1])
    graph.operators.append(node)
    return node.outputs[0]


B = s.BuiltinOperator
height, width = 432, 768
x = tensor([1, height, width, 15])
graph.inputs = [x]
with h5py.File(source, 'r') as h:
    for n in range(13):
        def read(group, name):
            k = group + ('_' + str(n) if n else '')
            return h[k][k][name + ':0'][:]

        w = read('conv2d', 'kernel').transpose(3, 0, 1, 2).astype(np.float16)
        b = read('conv2d', 'bias')
        filters = op(B.DEQUANTIZE, [tensor(w.shape, w)], w.shape)
        conv = s.Conv2DOptionsT()
        conv.padding = s.Padding.SAME
        conv.strideW = conv.strideH = 1
        if n < 12:
            conv.fusedActivationFunction = s.ActivationFunctionType.RELU
        shape = [1, height, width, len(b)]
        x = op(B.CONV_2D, [x, filters, tensor(b.shape, b)], shape, conv)
        if n == 12:
            x = op(B.LOGISTIC, [x], shape)
            break
        # Keras normalized the last dimension of NCHW, i.e. width, AFTER ReLU.
        gamma, beta, mean, var = [read('batch_normalization', k) for k in
                                   ('gamma', 'beta', 'moving_mean', 'moving_variance')]
        scale = gamma / np.sqrt(var + .001)
        shift = beta - mean * scale
        assert len(scale) == width
        x = op(B.MUL, [x, tensor([1, 1, width, 1], scale)], shape, s.MulOptionsT())
        x = op(B.ADD, [x, tensor([1, 1, width, 1], shift)], shape, s.AddOptionsT())
        if n in (1, 3, 5, 8):
            pool = s.Pool2DOptionsT()
            pool.padding = s.Padding.VALID
            pool.strideW = pool.strideH = pool.filterHeight = pool.filterWidth = 2
            height //= 2
            width //= 2
            x = op(B.MAX_POOL_2D, [x], [1, height, width, len(b)], pool)

graph.outputs = [x]
builder = flatbuffers.Builder(0)
builder.Finish(model.Pack(builder), file_identifier=b'TFL3')
dest = Path('.scratch/litert/grid.tflite')
dest.parent.mkdir(parents=True, exist_ok=True)
dest.write_bytes(builder.Output())
print(dest, dest.stat().st_size, hashlib.sha256(dest.read_bytes()).hexdigest())
