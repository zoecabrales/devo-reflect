"""Add the leafless (dead) drawing to stages that already exist. usage: bare.py <plant id> [stage ...]"""
import sys

import plant as P

pid = sys.argv[1]
for s in [int(x) for x in sys.argv[2:]] or range(1, 8):
    P.make_bare(pid, s, 7000)
    print("bare", s, flush=True)
