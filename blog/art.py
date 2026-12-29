"""Makes the grey pictures of the blog page. Usage: python3 blog/art.py web/blog
Reads posts.json there, fetches the pictures that art/ does not have yet, and removes those no post uses."""
import concurrent.futures, io, json, math, pathlib, re, sys, urllib.request
from PIL import Image, ImageOps

HOME = pathlib.Path(sys.argv[1]); ART = HOME / 'art'; ART.mkdir(exist_ok=True)
CDN = 'https://cdn.sanity.io/images/9xlod89z/production/'
names = {p['image'] for p in json.loads((HOME / 'posts.json').read_text())['posts'] if p['image']}
if bad := [n for n in names if not re.fullmatch(r'[0-9a-f]{40}-\d+x\d+\.\w+', n)]: sys.exit(f'unexpected picture name: {bad[0]}')
want = {n[:16] + '.webp': n for n in names}

def make(item):
    out, name = item
    if (ART / out).exists(): return 0
    ask = urllib.request.Request(f'{CDN}{name}?w=960&h=540&fit=crop&fm=png', headers={'User-Agent': 'Mozilla/5.0 (compatible; blog-list/1.0)'})
    with urllib.request.urlopen(ask, timeout=40) as r: raw = r.read(20_000_000)
    img = Image.open(io.BytesIO(raw)).convert('L').resize((512, 288), Image.LANCZOS)
    # Full black to full white, a little dark overall, so that the pale ones suit the night too.
    img = ImageOps.autocontrast(img, cutoff=1.5)
    mean = sum(i * n for i, n in enumerate(img.histogram())) / (512 * 288) / 255
    bend = min(2.6, max(.8, -1.05 / math.log2(max(.05, min(.95, mean))) * 1.15))
    img.point([round(255 * (i / 255) ** bend) for i in range(256)]).save(ART / out, quality=48, method=6)
    return 1

with concurrent.futures.ThreadPoolExecutor(6) as pool: made = sum(pool.map(make, want.items()))
gone = [f for f in ART.iterdir() if f.name not in want]
for f in gone: f.unlink()
print(f'{made} new, {len(gone)} removed, {len(want)} in use')
