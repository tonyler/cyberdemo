# Draws the display font of the dashboard and the film from The Cybernetics' logo lettering.
# T H E C Y B R N I S follow the logo; every other sign is drawn in the same style.
# Needs: pip install fonttools brotli shapely. Run: python make.py <output folder>
import math, sys
from fontTools.fontBuilder import FontBuilder
from fontTools.pens.ttGlyphPen import TTGlyphPen
from shapely.geometry import LineString, Point
from shapely.geometry.polygon import orient
from shapely.ops import unary_union
# Units are pixels of the logo: y runs down, 0 is the top line and 115 the bottom line. U and L are the split in the middle.
H, U, L = 115, 47, 68
SCALE, SIDE = 5.6, 8.5

def path(pts, r=9, closed=False):
    """A line through the points; each corner is rounded by r, or by its own third number."""
    n = len(pts); out = []
    for i, p in enumerate(pts):
        rad = p[2] if len(p) > 2 else r
        if not closed and i in (0, n-1) or not rad: out.append(p[:2]); continue
        a, b = pts[i-1], pts[(i+1) % n]
        va, vb = [(q[0]-p[0], q[1]-p[1]) for q in (a, b)]; la, lb = math.hypot(*va), math.hypot(*vb)
        ang = math.acos(max(-1, min(1, (va[0]*vb[0]+va[1]*vb[1])/la/lb))); t = rad/math.tan(ang/2)
        s, e = [(p[0]+v[0]/l*t, p[1]+v[1]/l*t) for v, l in ((va, la), (vb, lb))]
        mid = (va[0]/la+vb[0]/lb, va[1]/la+vb[1]/lb); m = math.hypot(*mid); d = rad/math.sin(ang/2)
        c = (p[0]+mid[0]/m*d, p[1]+mid[1]/m*d)
        a0, a1 = [math.atan2(q[1]-c[1], q[0]-c[0]) for q in (s, e)]; da = (a1-a0+math.pi) % (2*math.pi)-math.pi
        k = max(3, int(abs(da)/math.radians(5)))
        out += [(c[0]+rad*math.cos(a0+da*j/k), c[1]+rad*math.sin(a0+da*j/k)) for j in range(k+1)]
    return out + out[:1] if closed else out
P = path
def O(pts, r): return path(pts, r, True)
def box(x0, y0, x1, y1, r): return O([(x0, y0), (x1, y0), (x1, y1), (x0, y1)], r)
def arc(cx, cy, r, a, b): return [(cx+r*math.cos(math.radians(a+(b-a)*i/60)), cy+r*math.sin(math.radians(a+(b-a)*i/60))) for i in range(61)]
def flip(ls, w): return [[(w-x, H-y) for x, y in l] for l in ls]
half = U/2
E_low = P([(0, H), (0, L), (68, L), (68, 50)], 6)
S = [P([(78, 25), (78, 0, 22), (0, 0, 28), (0, 52, 25), (82, 68, 24), (82, H, 24), (0, H, 22), (0, 91)])]
six = [P([(66, 0), (0, 0, 40), (0, 81)]), box(0, U, 78, H, 33.9)]
G = {
 'T': [[(0, 0), (98, 0)], [(49, 0), (49, H)]],
 'H': [P([(0, 0), (0, U), (98, U), (98, 0)], 6), P([(0, H), (0, L), (98, L), (98, H)], 6)],
 'E': [P([(0, 44), (0, 0), (98, 0)], 6), P([(98, H), (0, H), (0, L), (68, L), (68, 50)], 6)],
 'C': [arc(57.5, 57.5, 57.5, -45, -315)],
 'Y': [P([(0, 0), (50, 57), (100, 0)], 4), [(50, 57), (50, H)]],
 'B': [O([(0, 0, 6), (98, 0, half-.1), (98, U, half-.1), (0, U, 6)], 6), O([(0, L, 6), (98, L, half-.1), (98, H, half-.1), (0, H, 6)], 6)],
 'R': [P([(100, H), (0, 0, 0), (98, 0, 36), (98, 79, 32), (69, 79)]), P([(0, H), (0, 34, 5), (72, H)])],
 'N': [P([(0, 0), (100, H, 5), (100, 0)]), P([(0, H), (0, 34, 5), (72, H)])],
 'I': [[(0, 0), (0, H)]], 'S': S,
 'A': [P([(0, H), (50, 0, 5), (100, H)]), P([(28, H), (50, 64, 4), (72, H)])],
 'D': [P([(0, 44), (0, 0, 6), (100, 0, 50), (100, H, 50), (0, H, 6), (0, L)])],
 'F': [P([(0, 44), (0, 0), (92, 0)], 6), P([(0, H), (0, L), (68, L), (68, 50)], 6)],
 'G': [arc(57.5, 57.5, 57.5, -45, -270) + P([(57.5, H), (108, H, 30), (108, L, 6), (66, L)])],
 'J': [P([(70, 0), (70, H, 34), (0, H, 34), (0, 82)])],
 'K': [[(0, 0), (0, H)], P([(88, 0), (24, 57.5, 4), (88, H)])],
 'L': [P([(0, 0), (0, H), (84, H)], 6)],
 'M': [P([(0, H), (0, 0, 5), (55, 66, 5), (110, 0, 5), (110, H)])],
 'O': [arc(57.5, 57.5, 57.5, 0, 360)],
 'P': [O([(0, 0, 6), (96, 0, half-.1), (96, U, half-.1), (0, U, 6)], 6), P([(0, H), (0, L), (66, L)], 6)],
 'Q': [arc(57.5, 57.5, 57.5, 0, 360), [(70, 72), (112, H)]],
 'U': [P([(0, 0), (0, H, 44), (94, H, 44), (94, 0)])],
 'V': [P([(0, 0), (50, H+7, 5), (100, 0)])],
 'W': [P([(0, 0), (34, H+11, 5), (67, 24, 5), (100, H+11, 5), (134, 0)])],
 'X': [[(0, 0), (92, H)], [(92, 0), (0, H)]],
 'Z': [P([(0, 0), (88, 0), (0, H), (88, H)], 4)],
 '0': [box(0, 0, 82, H, 40.9)],
 '1': [P([(12, 24), (42, 0, 4), (42, H)])],
 '2': [P([(0, 26), (0, 0, 26), (80, 0, 30), (80, 58, 24), (0, H, 5), (82, H)])],
 '3': [P([(0, 0), (80, 0, half-.1), (80, U, half-.1), (18, U)]), P([(18, L), (80, L, half-.1), (80, H, half-.1), (0, H)])],
 '4': [P([(62, H), (62, 0, 4), (0, 84, 5), (84, 84)])],
 '5': [P([(76, 0), (2, 0, 6), (2, U, 6), (80, U, 33.9), (80, H, 33.9), (0, H)])],
 '6': six, '7': [P([(0, 0), (82, 0, 5), (30, H)])],
 '8': [box(3, 0, 79, U, half-.1), box(0, L, 82, H, half-.1)], '9': flip(six, 78),
 '$': S + [[(40, -17), (40, 0)], [(40, H), (40, H+17)]],
 '%': [arc(20, 22, 20, 0, 360), arc(96, 93, 20, 0, 360), [(94, 0), (22, H)]],
 '.': [[(0, H-1), (0, H)]], ',': [[(5, H-1), (0, H+18)]], ':': [[(0, 40), (0, 41)], [(0, H-1), (0, H)]],
 '-': [[(0, 57.5), (50, 57.5)]], '+': [[(0, 57.5), (62, 57.5)], [(31, 26.5), (31, 88.5)]],
 '/': [[(52, 0), (0, H)]], '(': [arc(60, 57.5, 80, 228, 132)], ')': [arc(-34, 57.5, 80, -48, 48)],
 '’': [[(8, 0), (0, 24)]], '“': [[(8, 0), (0, 24)], [(30, 0), (22, 24)]], '”': [[(8, 0), (0, 24)], [(30, 0), (22, 24)]],
 '…': [[(x, H-1), (x, H)] for x in (0, 26, 52)], '!': [[(0, 0), (0, 80)], [(0, H-1), (0, H)]],
 '?': [P([(0, 26), (0, 0, 26), (74, 0, 30), (74, 60, 24), (37, 60, 8), (37, 82)]), [(37, H-1), (37, H)]],
 '&': [P([(92, H), (12, 26, 10), (12, 0, 20), (66, 0, 20), (66, 44, 14), (0, 62, 24), (0, H, 26), (74, H, 30), (88, 66)])],
}
for ch, mid in ('ÁA', 50), ('ÉE', 49), ('ÍI', 0), ('ÓO', 57.5), ('ÚU', 47): G[ch[0]] = G[ch[1]] + [[(mid-6, -17), (mid+12, -31)]]
G['Ñ'] = G['N'] + [[(28, -22), (72, -22)]]
def build(stroke, weight, name, out):
    order, cmap, glyphs, metrics = ['.notdef', 'space'], {32: 'space', 160: 'space'}, {}, {}
    def pen_for(shape):
        pen = TTGlyphPen(None)
        for poly in getattr(shape, 'geoms', [shape]):
            poly = orient(poly, 1)                                   # y is flipped below, so this makes outer lines clockwise
            for ring in [poly.exterior, *poly.interiors]:
                pts = [(round(x*SCALE), round((H-y)*SCALE + stroke/2*SCALE)) for x, y in ring.coords[:-1]]
                pen.moveTo(pts[0]); [pen.lineTo(p) for p in pts[1:]]; pen.closePath()
        return pen.glyph()
    glyphs['.notdef'] = TTGlyphPen(None).glyph(); glyphs['space'] = TTGlyphPen(None).glyph()
    metrics['.notdef'] = (500, 0); metrics['space'] = (270, 0)
    for ch, lines in G.items():
        shape = unary_union([LineString(l).buffer(stroke/2*(1.35 if ch in '.,:…' else 1), quad_segs=10) for l in lines]).simplify(.04)
        x0, _, x1, _ = shape.bounds; side = SIDE
        if ch.isdigit(): side = (82 + stroke + 2*SIDE - (x1-x0))/2 - (9 if ch == '1' else 0)     # equal widths keep a rolling number still; only the thin 1 is narrower
        from shapely.affinity import translate
        gname = 'u%04X' % ord(ch); order.append(gname); glyphs[gname] = pen_for(translate(shape, side-x0, 0))
        metrics[gname] = (round((x1-x0+2*side)*SCALE), round(side*SCALE))
        for c in {ch, ch.lower()}: cmap[ord(c)] = gname
    cmap[0x2212] = cmap[ord('-')]; cmap[ord("'")] = cmap[ord('’')]
    fb = FontBuilder(1000, isTTF=True); fb.setupGlyphOrder(order); fb.setupCharacterMap(cmap); fb.setupGlyf(glyphs)
    fb.setupHorizontalMetrics(metrics); fb.setupHorizontalHeader(ascent=830, descent=-170)
    fb.setupNameTable({'familyName': 'Cybernetics Display', 'styleName': name})
    fb.setupOS2(sTypoAscender=830, sTypoDescender=-170, sTypoLineGap=0, usWinAscent=830, usWinDescent=170, usWeightClass=weight, sCapHeight=700); fb.setupPost()
    fb.font.flavor = 'woff2' if out.endswith('woff2') else None; fb.save(out)
if __name__ == '__main__':
    folder = sys.argv[1]
    build(9.5, 400, 'Regular', f'{folder}/cybernetics.woff2')
    build(13, 700, 'Bold', f'{folder}/cybernetics-bold.woff2')
