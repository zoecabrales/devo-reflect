"""Add the leafless (dead) drawing to stages that already exist.
usage: bare.py <plant id> "<what is left when it dies>" [stage ...]   ("" for trunk, branches and stems)"""
import sys

import plant as P

pid, left = sys.argv[1], sys.argv[2] or P.WOODY
for s in [int(x) for x in sys.argv[3:]] or range(1, 8):
    P.make_bare(pid, s, 7000, left)
    print("bare", s, flush=True)
