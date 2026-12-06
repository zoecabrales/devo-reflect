"""Devo plant art workflow: one plant description in, eight stage SVGs out.

usage: plant.py <id> "<plant name>" "<what it looks like>" "<what it bears when mature>" [--stages 6,2,3] [--seed N] [--dead "<what is left when it dies>"] [--scene N="<what stage N shows>" ...]

Needs a ComfyUI with FLUX.2 Klein, birefnet background removal and the
ComfyUI-ToSVG nodes (set COMFYUI_URL to point at it). For each growth stage:
  1. a realistic photo of the plant at that age, so the shape follows the real species
  2. the photo redrawn in the shared flat style (style-anchor.png), background removed
  3. colours flattened and traced to SVG with ComfyUI-ToSVG
The fully grown stage is drawn first and is the colour reference for the others.
Seed and sprout are edits of the shared anchor picture. Results land in
./plants/<id>/. Then run build_assets.py to make the layered JSON the app draws.
Each stage is also drawn once more without leaves (stage-N-bare.svg) for the dead plant.
"""
import argparse
import json
import os
import time
import urllib.error
import urllib.parse
import urllib.request
import uuid
from pathlib import Path

BASE = os.environ.get("COMFYUI_URL", "http://janmarl-mini:8188")
HERE = Path(__file__).parent
SIZE = 1024
STEPS = 4
COLORS = 14
TRACE_SIZE = 512
SPECKLE = 10
PRECISION = 1
LAYER_DIFF = 16
STYLE_ANCHOR = HERE / "style-anchor.png"  # a plain sprout on the soil mound; shared by all plants

STYLE = (
    "Flat vector illustration for a mobile game, clean simple bold shapes, solid flat colours, "
    "no gradients, no outlines, no texture, no grain, soft two-tone cel shading with one lighter "
    "and one darker shade of each colour, rounded friendly storybook shapes. "
    "One single plant centred in the picture, growing straight up out of a small low rounded mound "
    "of dark brown soil at the bottom centre. Plain solid pure white background. "
    "No pot, no grass, no ground shadow, no sky, no text, no border, no other objects."
)

# {p} plant name, {look} appearance, {bears} fruit or flowers
STAGES = [
    "one single plump {p} seed lying on top of a small mound of bare soil. Nothing is growing yet",
    "a tiny newborn {p} sprout that has just come out of the soil, one short thin stem with two small seed leaves",
    "a very young {p} seedling a few weeks old, small, with a thin stem and five or six true leaves",
    "a young {p} plant a few months old, still small and slender, with a few short shoots and fresh leaves, no flowers and no fruit",
    "a young {p} about one year old, half its adult size, no flowers and no fruit",
    "a healthy grown {p} at about two thirds of its adult size, with full foliage, no flowers and no fruit",
    "a fully grown mature {p} at its largest natural size, with dense lush foliage, no flowers and no fruit",
    "a fully grown mature {p} at its largest natural size, richly covered with {bears}, clearly visible all over it",
]
PHOTO = (
    "Realistic botanical reference photograph of {scene}. {look} True to the real species: natural growth habit, "
    "real proportions, real leaf shape. The whole plant is visible from the soil to the top, centred, growing from "
    "bare brown soil, side view at eye level, plain white studio background, soft even daylight. No pot, no people, no text."
)
MATURE = 6


def call(path, payload=None):
    data = json.dumps(payload).encode() if payload is not None else None
    req = urllib.request.Request(BASE + path, data=data, headers={"Content-Type": "application/json"})
    with urllib.request.urlopen(req, timeout=60) as r:
        return json.loads(r.read())


def upload(path: Path, name: str) -> str:
    boundary = uuid.uuid4().hex
    body = (
        f'--{boundary}\r\nContent-Disposition: form-data; name="image"; filename="{name}"\r\n'
        "Content-Type: image/png\r\n\r\n"
    ).encode() + path.read_bytes() + (
        f'\r\n--{boundary}\r\nContent-Disposition: form-data; name="overwrite"\r\n\r\ntrue\r\n--{boundary}--\r\n'
    ).encode()
    req = urllib.request.Request(
        BASE + "/upload/image", data=body, headers={"Content-Type": f"multipart/form-data; boundary={boundary}"}
    )
    with urllib.request.urlopen(req, timeout=60) as r:
        return json.loads(r.read())["name"]


def graph(prefix, seed, text, references, trace=True, image_file=None):
    g = {
        "clip": {"class_type": "CLIPLoader", "inputs": {"clip_name": "qwen_3_4b_fp8_mixed.safetensors", "type": "flux2"}},
        "vae": {"class_type": "VAELoader", "inputs": {"vae_name": "flux2-vae.safetensors"}},
        "unet": {"class_type": "UNETLoader", "inputs": {"unet_name": "flux-2-klein-4b-fp8.safetensors", "weight_dtype": "default"}},
        "sampler": {"class_type": "KSamplerSelect", "inputs": {"sampler_name": "euler"}},
        "noise": {"class_type": "RandomNoise", "inputs": {"noise_seed": seed}},
        "pos": {"class_type": "CLIPTextEncode", "inputs": {"clip": ["clip", 0], "text": text}},
        "neg": {"class_type": "ConditioningZeroOut", "inputs": {"conditioning": ["pos", 0]}},
        "sigmas": {"class_type": "Flux2Scheduler", "inputs": {"steps": STEPS, "width": SIZE, "height": SIZE}},
        "latent": {"class_type": "EmptyFlux2LatentImage", "inputs": {"width": SIZE, "height": SIZE, "batch_size": 1}},
    }
    pos, neg = ["pos", 0], ["neg", 0]
    for i, ref in enumerate(references):
        g[f"ref_img{i}"] = {"class_type": "LoadImage", "inputs": {"image": ref}}
        g[f"ref{i}"] = {"class_type": "VAEEncode", "inputs": {"pixels": [f"ref_img{i}", 0], "vae": ["vae", 0]}}
        g[f"pos_ref{i}"] = {"class_type": "ReferenceLatent", "inputs": {"conditioning": pos, "latent": [f"ref{i}", 0]}}
        g[f"neg_ref{i}"] = {"class_type": "ReferenceLatent", "inputs": {"conditioning": neg, "latent": [f"ref{i}", 0]}}
        pos, neg = [f"pos_ref{i}", 0], [f"neg_ref{i}", 0]
    g.update({
        "guider": {"class_type": "CFGGuider", "inputs": {"model": ["unet", 0], "positive": pos, "negative": neg, "cfg": 1.0}},
        "sample": {"class_type": "SamplerCustomAdvanced", "inputs": {"noise": ["noise", 0], "guider": ["guider", 0], "sampler": ["sampler", 0], "sigmas": ["sigmas", 0], "latent_image": ["latent", 0]}},
        "image": {"class_type": "VAEDecode", "inputs": {"samples": ["sample", 0], "vae": ["vae", 0]}},
        "save_raw": {"class_type": "SaveImage", "inputs": {"images": ["image", 0], "filename_prefix": f"{prefix}-raw"}},
    })
    if not trace:
        return g
    if image_file:
        g = {"image": {"class_type": "LoadImage", "inputs": {"image": image_file}}}
    g.update({
        # cut the plant out
        "cut_model": {"class_type": "LoadBackgroundRemovalModel", "inputs": {"bg_removal_name": "birefnet.safetensors"}},
        "mask": {"class_type": "RemoveBackground", "inputs": {"bg_removal_model": ["cut_model", 0], "image": ["image", 0], "resolution": 1024}},
        "mask_small_img": {"class_type": "MaskToImage", "inputs": {"mask": ["mask", 0]}},
        "mask_small_scaled": {"class_type": "ImageScale", "inputs": {"image": ["mask_small_img", 0], "upscale_method": "bilinear", "width": TRACE_SIZE, "height": TRACE_SIZE, "crop": "disabled"}},
        "mask_small": {"class_type": "ImageToMask", "inputs": {"image": ["mask_small_scaled", 0], "channel": "red"}},
        "mask_inv": {"class_type": "InvertMask", "inputs": {"mask": ["mask_small", 0]}},
        # flatten to a few colours, then trace to vector
        "small": {"class_type": "ImageScale", "inputs": {"image": ["image", 0], "upscale_method": "lanczos", "width": TRACE_SIZE, "height": TRACE_SIZE, "crop": "disabled"}},
        "quant": {"class_type": "TS_ImageQuantize", "inputs": {"image": ["small", 0], "colors": COLORS, "dither": "Clear"}},
        "mask_tight": {"class_type": "GrowMask", "inputs": {"mask": ["mask_inv", 0], "expand": 1, "tapered_corners": True}},
        "cut": {"class_type": "JoinImageWithAlpha", "inputs": {"image": ["quant", 0], "alpha": ["mask_tight", 0]}},
        "save_cut": {"class_type": "SaveImage", "inputs": {"images": ["cut", 0], "filename_prefix": f"{prefix}-cut"}},
        "trace": {"class_type": "TS_ImageToSVGStringColor_Vtracer", "inputs": {
            "image": ["cut", 0], "hierarchical": "cutout", "mode": "polygon", "filter_speckle": SPECKLE,
            "color_precision": 6, "layer_difference": LAYER_DIFF, "corner_threshold": 60, "length_threshold": 4.0,
            "max_iterations": 10, "splice_threshold": 45, "path_precision": PRECISION}},
        "svg": {"class_type": "TS_SVGStringToSVGBytesIO", "inputs": {"SVG_String": ["trace", 0]}},
        "save_svg": {"class_type": "SaveSVGNode", "inputs": {"svg": ["svg", 0], "filename_prefix": prefix}},
        "preview": {"class_type": "TS_SVGStringToImage", "inputs": {"SVG_String": ["trace", 0]}},
        "save_preview": {"class_type": "SaveImage", "inputs": {"images": ["preview", 0], "filename_prefix": f"{prefix}-svgpreview"}},
    })
    return g


def run(g):
    try:
        pid = call("/prompt", {"prompt": g})["prompt_id"]
    except urllib.error.HTTPError as e:
        raise SystemExit("REJECTED " + e.read().decode()[:2000])
    start = time.time()
    while True:
        h = call(f"/history/{pid}")
        if pid in h:
            break
        if time.time() - start > 600:
            raise SystemExit("TIMEOUT")
        time.sleep(2)
    item = h[pid]
    if item.get("status", {}).get("status_str") != "success":
        raise SystemExit("FAILED " + json.dumps(item.get("status"))[:2500])
    return item["outputs"]


def fetch(entry, dest: Path):
    q = urllib.parse.urlencode({"filename": entry["filename"], "subfolder": entry["subfolder"], "type": entry["type"]})
    dest.write_bytes(urllib.request.urlopen(f"{BASE}/view?{q}", timeout=60).read())


def first_file(output):
    for v in output.values():
        if isinstance(v, list) and v and isinstance(v[0], dict) and "filename" in v[0]:
            return v[0]
    raise SystemExit("no file in output " + json.dumps(output)[:500])


WOODY = "the bare trunk, branches and stems"


def make_bare(pid, s, seed, left=WOODY):
    """Draws stage s of a plant again with no leaves, flowers or fruit: what is left when it dies.
    `left` says what remains, e.g. "the single bare trunk" for a palm."""
    out = HERE / "plants" / pid
    ref = upload(out / f"stage-{s}-raw.png", f"devo_{pid}_raw{s}.png")
    text = (
        "Edit the reference picture: the plant has died and is completely bare. Remove every leaf, flower, bud "
        f"and fruit. Keep only {left}, in exactly the same shape, size and position as in the reference. "
        "Do not add any branch, twig or stem that is not in the reference picture. "
        "Keep the same soil mound. " + STYLE
    )
    outputs = run(graph(f"devo_plant/{pid}/stage-{s}-bare", seed + 200 + s, text, [ref]))
    fetch(first_file(outputs["save_raw"]), out / f"stage-{s}-bare-raw.png")
    fetch(first_file(outputs["save_preview"]), out / f"stage-{s}-bare-preview.png")
    fetch(first_file(outputs["save_svg"]), out / f"stage-{s}-bare.svg")


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("id")
    ap.add_argument("plant")
    ap.add_argument("look")
    ap.add_argument("bears")
    ap.add_argument("--stages", default="")
    ap.add_argument("--seed", type=int, default=7000)
    ap.add_argument("--dead", default=WOODY, help="what is left when the plant dies, e.g. 'the single bare stalk'")
    ap.add_argument("--scene", action="append", default=[], metavar="N=TEXT",
                    help="say what stage N shows, for a plant the usual stage wording does not fit (may repeat)")
    ap.add_argument("--own-shape", action="store_true",
                    help="do not show the fully grown drawing when drawing the other stages; use when they come out too alike")
    ap.add_argument("--new-photos", action="store_true", help="retake the reference photos even if they exist")
    a = ap.parse_args()

    out = HERE / "plants" / a.id
    out.mkdir(parents=True, exist_ok=True)
    scenes = {int(n): text for n, text in (x.split("=", 1) for x in a.scene)}
    wanted = [int(s) for s in a.stages.split(",")] if a.stages else list(range(len(STAGES)))
    order = [s for s in (MATURE,) if s in wanted] + [s for s in wanted if s != MATURE]
    if not STYLE_ANCHOR.exists():
        raise SystemExit("style-anchor.png is missing")
    style_ref = upload(STYLE_ANCHOR, "devo_style_anchor.png")
    mature_ref = None
    f = out / f"stage-{MATURE}-raw.png"
    if MATURE not in wanted and f.exists():
        mature_ref = upload(f, f"devo_{a.id}_stage{MATURE}.png")

    for s in order:
        t = time.time()
        scene = scenes.get(s) or STAGES[s].format(p=a.plant, bears=a.bears)
        if s <= 1:
            # seed and sprout look alike for every plant: edit the shared anchor picture directly
            edit = (
                "Edit the reference picture: remove the sprout completely, no stem and no leaves, and put one single plump "
                f"{a.plant} seed on top of the soil mound instead. " if s == 0 else
                f"Keep the reference picture as it is: a tiny newborn {a.plant} sprout with two small seed leaves on the soil mound. "
            )
            outputs = run(graph(f"devo_plant/{a.id}/stage-{s}", a.seed + 100 + s, edit + "Keep exactly the same soil mound and flat illustration style. " + STYLE, [style_ref]))
        else:
            # step 1: a realistic photo of this plant at this age, so the drawing follows the real species
            photo = out / f"stage-{s}-photo.png"
            if not photo.exists() or a.new_photos:
                outputs = run(graph(f"devo_plant/{a.id}/stage-{s}-photo", a.seed + s, PHOTO.format(scene=scene, look=a.look), [], trace=False))
                fetch(first_file(outputs["save_raw"]), photo)
            photo_ref = upload(photo, f"devo_{a.id}_photo{s}.png")
            # step 2: redraw the photo in the shared flat style, then trace it to SVG
            refs = [photo_ref, style_ref]
            text = (
                "Redraw the plant from the first reference picture as a flat vector illustration. Keep its real shape, "
                "growth habit, proportions and leaf shapes exactly as in the photo. If several stems come out of the ground, "
            "keep them as separate stems; do not merge them into one trunk. Take the illustration style, the flat "
                "shading without outlines and the soil mound from the second reference picture, but not its sprout. "
                f"The picture shows {scene}. {a.look} {STYLE}"
            )
            if mature_ref and s != MATURE and not a.own_shape:
                refs.append(mature_ref)
                text += " Use the same colours as the third reference picture, which shows this plant fully grown."
            outputs = run(graph(f"devo_plant/{a.id}/stage-{s}", a.seed + 100 + s, text, refs))
        fetch(first_file(outputs["save_raw"]), out / f"stage-{s}-raw.png")
        fetch(first_file(outputs["save_cut"]), out / f"stage-{s}-cut.png")
        fetch(first_file(outputs["save_preview"]), out / f"stage-{s}-preview.png")
        fetch(first_file(outputs["save_svg"]), out / f"stage-{s}.svg")
        print(f"stage {s} done in {time.time() - t:.0f}s, svg {(out / f'stage-{s}.svg').stat().st_size // 1024} KB", flush=True)
        if s > 0:
            make_bare(a.id, s, a.seed, a.dead)
        if s == MATURE:
            mature_ref = upload(out / f"stage-{s}-raw.png", f"devo_{a.id}_stage{MATURE}.png")


if __name__ == "__main__":
    main()
