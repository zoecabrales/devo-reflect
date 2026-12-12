"""Turn the traced stage SVGs of one plant into the layered JSON the app draws and sways.
usage: build_assets.py <plant folder id> <species id> <out dir>"""
import colorsys, json, re, sys
from pathlib import Path

HERE = Path(__file__).parent
SIZE = 512
# how tall the plant is drawn at each stage, as a share of the room above the soil
SOIL = "#432F24"
MOUND_MIN = 64  # a row of earth at least this wide is mound, not trunk
SEED_SCALE = 0.42  # every plant starts from the same seed picture
TARGET = [None, 0.30, 0.40, 0.52, 0.64, 0.78, 0.92, 1.0]
NUM = re.compile(r"-?\d+(?:\.\d+)?")


def parse(svg):
    svg = re.sub(r"<metadata>.*?</metadata>", "", svg, flags=re.S)
    out = []
    for m in re.finditer(r"<path\s+([^>]*?)/?>", svg, flags=re.S):
        attrs = dict(re.findall(r'(\w+)="([^"]*)"', m.group(1)))
        tx = ty = 0.0
        t = re.search(r"translate\(([^,\s)]+)[,\s]+([^)]+)\)", attrs.get("transform", ""))
        if t:
            tx, ty = float(t.group(1)), float(t.group(2))
        subs = []
        for sub in re.split(r"(?=M)", attrs["d"]):
            if not sub.strip():
                continue
            if re.search(r"[CQSAHVcqsahvml]", sub):
                raise SystemExit("unexpected path command in " + sub[:80])
            n = [float(x) for x in NUM.findall(sub)]
            pts = [(round(n[i] + tx), round(n[i + 1] + ty)) for i in range(0, len(n) - 1, 2)]
            if len(pts) >= 3:
                subs.append(pts)
        if subs:
            out.append({"fill": attrs["fill"].upper(), "subs": subs})
    return out


def bbox(paths):
    xs = [x for p in paths for s in p["subs"] for x, _ in s]
    ys = [y for p in paths for s in p["subs"] for _, y in s]
    return (min(xs), min(ys), max(xs), max(ys)) if xs else None


def hsv(fill):
    r, g, b = (int(fill[i:i + 2], 16) / 255 for i in (1, 3, 5))
    h, s, v = colorsys.rgb_to_hsv(r, g, b)
    return h * 360, s, v


def woody(fill):
    h, s, v = hsv(fill)
    if s < 0.08 or (s < 0.16 and v < 0.8 and not 60 <= h <= 170):
        return True  # grey bark, but not pale green
    return 8 <= h <= 48 and s < 0.62 and v < 0.7  # brown bark


def is_earth(p):
    """A dark earth-coloured shape that reaches the bottom of the picture: the mound,
    sometimes in one piece with the trunk standing on it."""
    h, s, v = hsv(p["fill"])
    x0, y0, x1, y1 = bbox([p])
    # the mound is not always drawn the same brown: under some plants it is dark olive or grey
    earthy = h <= 50 or h >= 330 or s < 0.2
    dark_earth = (v < 0.42 and (earthy or h <= 95)) or (v < 0.62 and earthy)
    return dark_earth and y1 > 0.9 * SIZE and (x1 - x0) > 0.3 * SIZE


def mound_top(earth):
    """The row where the mound starts: going up from the bottom, the first row narrower than a mound."""
    spans = {}
    for p in earth:
        for pts in p["subs"]:
            for i, (x1, y1) in enumerate(pts):
                x0, y0 = pts[i - 1]
                for y in range(min(y0, y1), max(y0, y1) + 1):
                    x = x0 if y1 == y0 else x0 + (x1 - x0) * (y - y0) / (y1 - y0)
                    lo, hi = spans.get(y, (x, x))
                    spans[y] = (min(lo, x, x1 if y1 == y0 else x), max(hi, x, x1 if y1 == y0 else x))
    y = max(spans)
    while y - 1 in spans and spans[y - 1][1] - spans[y - 1][0] >= MOUND_MIN:
        y -= 1
    return y


def solid_mound(soil):
    """The mound as one solid shape: from its left edge to its right edge on every row. The trace
    leaves holes and notches where it drew the mound's shading or the foot of the trunk."""
    polys = [pts for p in soil for pts in p["subs"]]
    top = min(y for s in polys for _, y in s)
    bottom = max(y for s in polys for _, y in s)
    left, right = [], []
    for y in range(top, bottom + 1):
        at = min(max(y, top + 0.5), bottom - 0.5)
        xs = []
        for pts in polys:
            for i, (x1, y1) in enumerate(pts):
                x0, y0 = pts[i - 1]
                if (y0 <= at < y1) or (y1 <= at < y0):
                    xs.append(x0 + (x1 - x0) * (at - y0) / (y1 - y0))
        if xs:
            left.append((round(min(xs)), y))
            right.append((round(max(xs)), y))
    outline = left + right[::-1]
    # drop the points in the middle of a straight run
    kept = [
        b for a, b, c in zip(outline[-1:] + outline[:-1], outline, outline[1:] + outline[:1])
        if (b[0] - a[0]) * (c[1] - b[1]) != (b[1] - a[1]) * (c[0] - b[0])
    ]
    return [{"fill": soil[0]["fill"], "subs": [kept]}]


def buried(pts, fill, line):
    """True for a dark earthy scrap lying wholly below the soil line: a piece of the mound's
    shading, which would sit on the mound as a patch and move with the plant."""
    h, s, v = hsv(fill)
    return min(y for _, y in pts) >= line - 2 and v < 0.45 and (h <= 80 or h >= 330 or s < 0.2)


def settle(soil, plant, line):
    """(soil, plant) with the buried scraps given back to the mound, and the mound made solid."""
    kept, scraps = [], []
    for p in plant:
        stays = [s for s in p["subs"] if not buried(s, p["fill"], line)]
        scraps += [s for s in p["subs"] if buried(s, p["fill"], line)]
        if stays:
            kept.append({"fill": p["fill"], "subs": stays})
    earth = soil + ([{"fill": soil[0]["fill"], "subs": scraps}] if scraps else [])
    return solid_mound(earth), kept


def split_soil(paths):
    """(soil, plant, soil line). The soil gets the one soil colour. A trunk drawn in one piece with
    the mound is cut off it at the soil line; specks lying on the mound are dropped."""
    earth = [p for p in paths if is_earth(p)]
    if not earth:
        return [], paths, None
    line = mound_top(earth)
    soil = [dict(p, fill=SOIL) for p in clip(earth, line, below=True)]
    plant = []
    for p in paths:
        if is_earth(p):
            # what stands above the mound is trunk; a sliver a few rows high is only the mound's crest
            for q in clip([p], line):
                subs = [s for s in q["subs"] if max(y for _, y in s) - min(y for _, y in s) > 8]
                if subs:
                    plant.append({"fill": q["fill"], "subs": subs})
        elif bbox([p])[1] <= line + 8:
            plant.append(p)
    return soil, plant, line


def shift(paths, dx, dy):
    return [{"fill": p["fill"], "subs": [[(x + dx, y + dy) for x, y in s] for s in p["subs"]]} for p in paths]


def d_of(p):
    return "".join("M" + "L".join(f"{x} {y}" for x, y in s) + "Z" for s in p["subs"])


def pack(paths):
    """[[fill, d], ...] with neighbours of one colour merged."""
    out = []
    for p in paths:
        if out and out[-1][0] == p["fill"]:
            out[-1][1] += d_of(p)
        else:
            out.append([p["fill"], d_of(p)])
    return out


def clip(paths, cut, below=False):
    """Keeps only the part of each shape above the line y = cut (or below it)."""
    keep = (lambda y: y >= cut) if below else (lambda y: y <= cut)
    out = []
    for p in paths:
        subs = []
        for pts in p["subs"]:
            kept = []
            for i, (x1, y1) in enumerate(pts):
                x0, y0 = pts[i - 1]
                if keep(y0) != keep(y1):
                    t = (cut - y0) / (y1 - y0)
                    kept.append((round(x0 + (x1 - x0) * t), cut))
                if keep(y1):
                    kept.append((x1, y1))
            if len(kept) >= 3:
                subs.append(kept)
        if subs:
            out.append({"fill": p["fill"], "subs": subs})
    return out


def foot(plant, soil, line):
    """Where a plant meets its soil, and how tall it stands above that."""
    sb, pb = bbox(soil), bbox(plant)
    mid = round((sb[0] + sb[2]) / 2)
    if not pb:
        return mid, line, 1
    low = [x for p in plant for s in p["subs"] for x, y in s if line - 8 <= y <= line + 2]
    px = round((min(low) + max(low)) / 2) if low else mid
    if abs(px - mid) > 0.04 * SIZE:
        px = mid  # foliage hanging over the mound pulled it off the stem
    return px, line, max(1, line - pb[1])


def build_bare(svg, base, living_height, living_scale):
    """The leafless plant, moved to stand where the living plant stands and sized like it."""
    soil, plant, line = split_soil(parse(svg))
    if not soil or not plant:
        return None
    soil, plant = settle(soil, plant, line)
    bx, by, height = foot(plant, soil, line)
    plant = shift(clip(plant, by), base[0] - bx, base[1] - by)
    scale = round(living_scale * living_height / height, 3)
    return {"base": list(base), "scale": scale, "shapes": pack(plant)}


def build_stage(svg, stage, bare_svg=None):
    soil, plant, line = split_soil(parse(svg))
    if not soil:
        raise SystemExit(f"stage {stage}: no soil mound found")
    if stage > 0:
        soil, plant = settle(soil, plant, line)
    else:  # the seed lies on the mound
        soil = solid_mound(soil)
    px, py, height = foot(plant, soil, line)
    scale = 1.0
    if stage == 0:
        scale = SEED_SCALE
    if TARGET[stage]:
        scale = round(min(1.15, TARGET[stage] * (py - 0.04 * SIZE) / height), 3)

    if stage == 0:
        still, sway = plant, []
    else:
        still = [p for p in plant if woody(p["fill"])]
        sway = [p for p in plant if not woody(p["fill"])]
    fb = bbox(sway)
    if fb and still:
        # the crown turns around a point low in the foliage, where it meets the trunk
        crown = [round((fb[0] + fb[2]) / 2), round(fb[1] + (fb[3] - fb[1]) * 0.85)]
    else:
        crown = [px, py]  # a young green plant sways as one piece from the soil
    art = {"base": [px, py], "crown": crown, "scale": scale,
           "soil": pack(soil), "still": pack(still), "sway": pack(sway)}
    bare = build_bare(bare_svg, (px, py), height, scale) if bare_svg else None
    if bare:
        art["bare"] = bare
    return art


def main():
    folder, species, out_dir = sys.argv[1], sys.argv[2], Path(sys.argv[3])
    stages = []
    for s in range(8):
        d = HERE / "plants" / ("_seed" if s == 0 else folder)
        bare = d / f"stage-{s}-bare.svg"
        stages.append(build_stage((d / f"stage-{s}.svg").read_text(), s, bare.read_text() if s > 0 and bare.exists() else None))
    out_dir.mkdir(parents=True, exist_ok=True)
    f = out_dir / f"{species}.json"
    f.write_text(json.dumps({"size": SIZE, "stages": stages}, separators=(",", ":")))
    for s, st in enumerate(stages):
        print(s, "base", st["base"], "crown", st["crown"], "scale", st["scale"],
              {k: len(st[k]) for k in ("soil", "still", "sway")}, "bare", st.get("bare", {}).get("scale"))
    print(f, f.stat().st_size // 1024, "KB")


if __name__ == "__main__":
    main()
