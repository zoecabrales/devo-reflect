"""Turn the traced stage SVGs of one plant into the layered JSON the app draws and sways.
usage: build_assets.py <plant folder id> <species id> <out dir>"""
import colorsys, json, re, sys
from pathlib import Path

HERE = Path(__file__).parent
SIZE = 512
# how tall the plant is drawn at each stage, as a share of the room above the soil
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


def is_soil(p):
    h, s, v = hsv(p["fill"])
    x0, y0, x1, y1 = bbox([p])
    dark_earth = v < 0.42 and (s < 0.2 or h <= 50 or h >= 330)
    return dark_earth and (y0 + y1) / 2 > 0.74 * SIZE and (x1 - x0) > 0.15 * SIZE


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


def clip_above(paths, cut):
    """Keeps only the part of each shape above the line y = cut."""
    out = []
    for p in paths:
        subs = []
        for pts in p["subs"]:
            kept = []
            for i, (x1, y1) in enumerate(pts):
                x0, y0 = pts[i - 1]
                if (y0 <= cut) != (y1 <= cut):
                    t = (cut - y0) / (y1 - y0)
                    kept.append((round(x0 + (x1 - x0) * t), cut))
                if y1 <= cut:
                    kept.append((x1, y1))
            if len(kept) >= 3:
                subs.append(kept)
        if subs:
            out.append({"fill": p["fill"], "subs": subs})
    return out


def build_bare(svg, soil_top, living_height, living_scale):
    """The leafless plant: everything above the soil line, sized like the living plant."""
    plant = clip_above(parse(svg), round(soil_top + 4))
    pb = bbox(plant)
    if not pb:
        return None
    low = [x for p in plant for s in p["subs"] for x, y in s if y >= pb[3] - 3]
    base = [round(sum(low) / len(low)), pb[3]]
    scale = round(living_scale * living_height / max(1, pb[3] - pb[1]), 3)
    return {"base": base, "scale": scale, "shapes": pack(plant)}


def build_stage(svg, stage, bare_svg=None):
    paths = parse(svg)
    soil = [p for p in paths if is_soil(p)]
    plant = [p for p in paths if not is_soil(p)]
    sb = bbox(soil) or (SIZE * 0.3, SIZE * 0.8, SIZE * 0.7, SIZE * 0.95)
    pb = bbox(plant) or (SIZE / 2, sb[1], SIZE / 2, sb[1])
    # where the plant meets the soil: the middle of its lowest slice
    low = [x for p in plant for s in p["subs"] for x, y in s if y >= pb[3] - max(4, (pb[3] - pb[1]) * 0.05)]
    px = round(sum(low) / len(low)) if low else SIZE // 2
    mid = (sb[0] + sb[2]) / 2
    if abs(px - mid) > 0.08 * SIZE:
        px = round(mid)  # a stray shape pulled it off the mound
    py = round(min(pb[3], sb[1] + (sb[3] - sb[1]) * 0.5))
    height = max(1, py - pb[1])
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
    bare = build_bare(bare_svg, sb[1], height, scale) if bare_svg else None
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


main()
