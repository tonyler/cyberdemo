"""Makes the grey pictures of the blog. Usage: python3 blog/art.py web/blog blog/articles
Reads posts.json and the posts' texts, fetches the pictures that art/ (one per post, for the film's sheet) and pics/
(those inside the posts) do not have yet, draws card/ (the small ones of the blog page) from art/, and removes the pictures, texts and pages that no post uses."""
import concurrent.futures, io, json, math, pathlib, re, shutil, sys, urllib.request
from PIL import Image, ImageOps

HOME, TEXTS = pathlib.Path(sys.argv[1]), pathlib.Path(sys.argv[2])
CDN = 'https://cdn.sanity.io/images/9xlod89z/production/'
posts = json.loads((HOME / 'posts.json').read_text())['posts']; slugs = {p['slug'] for p in posts}

def fetch(url):
    ask = urllib.request.Request(url, headers={'User-Agent': 'Mozilla/5.0 (compatible; blog-list/1.0)'})
    with urllib.request.urlopen(ask, timeout=40) as r: raw = r.read(20_000_000)
    img = Image.open(io.BytesIO(raw)); img.load()
    if img.mode in ('RGBA', 'LA', 'P'):      # cut corners show our black; a drawing without paper gets white paper first
        img = img.convert('RGBA'); clear = sum(img.getchannel('A').histogram()[:128]) / (img.width * img.height)
        img = Image.alpha_composite(Image.new('RGBA', img.size, 'white' if clear > .4 else '#080808'), img)
    return img.convert('L')

def cover(out, url):
    img = ImageOps.autocontrast(fetch(url).resize((512, 288), Image.LANCZOS), cutoff=1.5)
    # Full black to full white, a little dark overall, so that the pale ones suit the night too.
    mean = sum(i * n for i, n in enumerate(img.histogram())) / (512 * 288) / 255
    bend = min(2.6, max(.8, -1.05 / math.log2(max(.05, min(.95, mean))) * 1.15))
    img.point([round(255 * (i / 255) ** bend) for i in range(256)]).save(out, quality=48, method=6)

def inside(out, url):
    img = fetch(url); img.thumbnail((1200, 1600), Image.LANCZOS)
    # A drawing on white paper becomes a drawing on black. Photos stay as they are.
    h = img.histogram(); paper = sum(h[238:]) / sum(h)
    rim = [img.getpixel((x * (img.width - 1) // 40, y)) for x in range(41) for y in (2, img.height - 3)] + [img.getpixel((x, y * (img.height - 1) // 40)) for y in range(41) for x in (2, img.width - 3)]
    if paper > .4 and sum(v > 225 for v in rim) > .9 * len(rim): img = ImageOps.invert(img).point([round(8 + v * 247 / 255) for v in range(256)])
    img.save(out, quality=68, method=6)

BAYER = (0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5)
def card(out, src):
    # The film's monitor, drawn once: 200 fat pixels in five shades and a dot pattern. Same numbers as in blog.js.
    img = Image.open(src).convert('L').resize((200, 113), Image.LANCZOS); px = img.load()
    dots = Image.new('P', img.size); dots.putpalette([v for s in (8, 48, 107, 184, 255) for v in (s, s, s)]); to = dots.load()
    for y in range(113):
        for x in range(200): to[x, y] = min(4, int((px[x, y] / 255) ** .8 * 4 + (BAYER[y % 4 * 4 + x % 4] + .5) / 16))
    dots.save(out, bits=4, optimize=True)

covers = {HOME / 'art' / f"{p['image'][:16]}.webp": p['image'] for p in posts if p['image']}
texts = [f for f in TEXTS.glob('*.html') if f.stem in slugs]; pics = {}
for f in texts:
    html = f.read_text()
    for name in re.findall(re.escape(CDN) + r'([0-9a-f]{40}-\d+x\d+\.\w+)"', html): pics[HOME / 'pics' / f'{name[:16]}.webp'] = name
    for name in re.findall(r'youtube\.com/watch\?v=([\w-]{11})" target="_blank" rel="noopener noreferrer"><img', html): pics[HOME / 'pics' / f'yt-{name}.webp'] = name
if bad := [n for n in covers.values() if not re.fullmatch(r'[0-9a-f]{40}-\d+x\d+\.\w+', n)]: sys.exit(f'unexpected picture name: {bad[0]}')
jobs = [(cover, out, f'{CDN}{n}?w=960&h=540&fit=crop&fm=png') for out, n in covers.items() if not out.exists()]
jobs += [(inside, out, f'{CDN}{n}?w=1600&fit=max&fm=png' if '.' in n else f'https://i.ytimg.com/vi/{n}/maxresdefault.jpg') for out, n in pics.items() if not out.exists()]
for d in ('art', 'pics', 'card'): (HOME / d).mkdir(exist_ok=True)
with concurrent.futures.ThreadPoolExecutor(6) as pool: list(pool.map(lambda job: job[0](*job[1:]), jobs))
cards = {HOME / 'card' / f'{f.stem}.png': f for f in covers}
for out, src in cards.items():
    if not out.exists(): card(out, src)

gone = [f for d in ('art', 'pics', 'card') for f in (HOME / d).iterdir() if f not in covers and f not in pics and f not in cards] + [f for f in TEXTS.glob('*.html') if f not in texts]
for f in gone: f.unlink()
old = [d for d in HOME.iterdir() if d.is_dir() and (d / 'index.html').exists() and d.name not in {f.stem for f in texts}]
for d in old: shutil.rmtree(d)
print(f'{len(jobs)} new, {len(gone) + len(old)} removed, {len(covers)} covers and {len(pics)} pictures in use')
