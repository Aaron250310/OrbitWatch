# build_earth_16k.py: stitches NASA GIBS 500m tiles into a 16384x8192 Earth day map.
import io, os, urllib.request
from concurrent.futures import ThreadPoolExecutor
from PIL import Image
Image.MAX_IMAGE_PIXELS = None

LEVEL, COLS, ROWS, TILE = 6, 80, 40, 512   # 500m set, level 6 = 40960 x 20480
URL = "https://gibs.earthdata.nasa.gov/wmts/epsg4326/best/BlueMarble_NextGeneration/default/500m/{z}/{row}/{col}.jpeg"
OUT = "textures/8k_earth_daymap.jpg"       # same name as the current map, so app.js needs no change
W, H = 16384, 8192

def get(rc):
    r, c = rc
    req = urllib.request.Request(URL.format(z=LEVEL, row=r, col=c), headers={"User-Agent": "OrbitWatch/1.0"})
    for _ in range(3):
        try:
            return rc, Image.open(io.BytesIO(urllib.request.urlopen(req, timeout=60).read())).convert("RGB")
        except Exception:
            pass
    raise RuntimeError(f"failed tile row {r} col {c}")

big = Image.new("RGB", (COLS * TILE, ROWS * TILE))
jobs = [(r, c) for r in range(ROWS) for c in range(COLS)]
with ThreadPoolExecutor(8) as ex:
    for done, ((r, c), img) in enumerate(ex.map(get, jobs), 1):
        big.paste(img, (c * TILE, r * TILE))
        if done % 400 == 0:
            print(f"{done}/{len(jobs)} tiles")
print("resizing...")
big = big.resize((W, H), Image.LANCZOS)
os.makedirs(os.path.dirname(OUT), exist_ok=True)
if os.path.exists(OUT):
    os.replace(OUT, OUT + ".bak")
big.save(OUT, quality=92)
print("saved", OUT)
