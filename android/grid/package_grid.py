"""Prepare native libraries and notices for the local research APK only."""
import hashlib
from pathlib import Path
import sys
from urllib.request import urlopen
from zipfile import ZipFile

out = Path(sys.argv[1])
assets = out / 'assets'
assets.mkdir()
cache = Path('.scratch/litert')
model = cache / 'grid.tflite'
if not model.exists():
    raise SystemExit("Run python android/grid/convert.py first (see README.md)")
(assets / model.name).write_bytes(model.read_bytes())
(assets / 'GridTrackNet-LICENSE.txt').write_bytes(Path('.scratch/grid-review/LICENSE').read_bytes())
(assets / 'GridTrackNet.txt').write_text(
    'GridTrackNet by Vincent Korpelshoek, https://github.com/VKorpelshoek/GridTrackNet\n'
    'Local research build. Original model_weights.h5 converted to NHWC LiteRT, FP16 filters.\n'
    'Training data provenance and commercial redistribution of the weights are unconfirmed.\n',
    encoding='utf-8')
hashes = {
    'litert': '815ef39f7d40f579adda1c7bcb7ce090685fb286777ffd8283f33202f67da1b4',
    'litert-api': 'ce5f6cc1924f0b9eb0fc339e0d3a3e6c9d041b9deb5e99f800fd6a42150f1875',
    'litert-gpu': '17df4a430e5bf38028239222426e40fbb841361dead7c5b22dcb349d2b9d73bb',
    'litert-gpu-api': '917acc728f35a8c49f49c620a2508e1a61b160c893b435a7e7578950a28b91c2',
}
for name, expected in hashes.items():
    file = cache / (name + '.aar')
    if not file.exists():
        url = f'https://dl.google.com/dl/android/maven2/com/google/ai/edge/litert/{name}/1.4.1/{name}-1.4.1.aar'
        with urlopen(url, timeout=90) as response:
            file.write_bytes(response.read())
    if hashlib.sha256(file.read_bytes()).hexdigest() != expected:
        raise ValueError(f'Invalid {file}')
    with ZipFile(file) as z:
        (out / (name + '.jar')).write_bytes(z.read('classes.jar'))
        (assets / (name + '-LICENSE.txt')).write_bytes(z.read('LICENSE'))
        for path in z.namelist():
            if path.startswith('jni/') and path.endswith('.so'):
                _, abi, so = path.split('/')
                folder = out / 'lib' / abi
                folder.mkdir(parents=True, exist_ok=True)
                (folder / so).write_bytes(z.read(path))
