"""Re-trace existing stage drawings with the current trace settings.
usage: retrace.py <plant id> [stage ...]"""
import sys
from pathlib import Path
import plant as P

pid = sys.argv[1]
stages = [int(x) for x in sys.argv[2:]] or range(8)
out = P.HERE / "plants" / pid
for s in stages:
    name = P.upload(out / f"stage-{s}-raw.png", f"devo_{pid}_raw{s}.png")
    g = P.graph(f"devo_plant/{pid}/stage-{s}", 0, "", [], image_file=name)
    o = P.run(g)
    P.fetch(P.first_file(o["save_cut"]), out / f"stage-{s}-cut.png")
    P.fetch(P.first_file(o["save_preview"]), out / f"stage-{s}-preview.png")
    P.fetch(P.first_file(o["save_svg"]), out / f"stage-{s}.svg")
    print(s, (out / f"stage-{s}.svg").stat().st_size // 1024, "KB", flush=True)
