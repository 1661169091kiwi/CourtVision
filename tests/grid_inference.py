"""Exercise the same LiteRT artifact offline or over a local stdio test bridge."""
import base64
import json
from pathlib import Path
import sys
import time

sys.path.insert(0, '.scratch/grid-libs')
import cv2
import numpy as np
from ai_edge_litert.interpreter import Interpreter

model = Interpreter(model_path='.scratch/litert/grid.tflite', num_threads=4)
model.allocate_tensors()
output = model.get_output_details()[0]['index']


def predict(frames):
    x = np.concatenate(frames, axis=-1).astype(np.float32) / 255
    model.set_tensor(0, x[None, ...])
    model.invoke()
    values = model.get_tensor(output).reshape(27*48, 5, 3)
    cells = values[:, :, 0].argmax(axis=0)
    scores, xs, ys = values[cells, range(5)].T
    return np.stack([scores, (xs + cells % 48) / 48, (ys + cells // 48) / 27], axis=1).tolist()


if '--stream' in sys.argv:
    for line in sys.stdin:
        images = [cv2.imdecode(np.frombuffer(base64.b64decode(x), np.uint8), cv2.IMREAD_COLOR)
                  for x in json.loads(line)]
        print(json.dumps(predict(images)), flush=True)
else:
    for clip, stem in [('vienna', 'tennis'), ('hongkong', 'extra7')]:
        src = cv2.VideoCapture('.scratch/' + stem + '.mp4')
        points, frames, elapsed = [], [], []
        while True:
            ok, frame = src.read()
            if not ok:
                break
            frames.append(cv2.resize(frame, (768, 432)))
            if len(frames) == 5:
                start = time.perf_counter()
                points.extend(predict(frames))
                elapsed.append(time.perf_counter() - start)
                frames = []
        src.release()
        # Compare the same integer pixel decoding as the original test.
        ref = np.array(json.loads(Path('.scratch/grid-review/' + clip + '.json').read_text())['points'])
        values = np.array(points)
        mask = ref[:, 0] >= .5
        dist = np.linalg.norm(ref[mask, 1:] - np.floor(values[mask, 1:] * [768, 432]) * 1.25, axis=1)
        print(clip, 'frames', len(values), 'ref >= 0.5', mask.sum(), 'within 2px', (dist <= 2).sum(),
              'max px', dist.max(), 'max score delta', abs(values[:, 0]-ref[:, 0]).max(),
              'fps', len(values)/sum(elapsed), flush=True)
        Path('.scratch/litert/' + clip + '.json').write_text(json.dumps(dict(points=points, timings=elapsed)))
        assert (dist <= 2).mean() > .98 and np.isfinite(values).all()
