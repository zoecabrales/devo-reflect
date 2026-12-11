"""Draws the species added after the first twelve, one after another.

usage: new_species.py [species id ...]   (all of them when none are given)

Each runs plant.py with the description below. A species that already has all
its drawings is skipped, so an interrupted run can be started again. Redraw
single stages with plant.py itself, then run build_assets.py <id> <id> ../../assets/plants.
"""
import subprocess
import sys
from pathlib import Path

HERE = Path(__file__).parent

# id: (plant name, what it looks like, what it bears when mature, what is left when it dies)
SPECIES = {
    "barley": (
        "barley",
        "A clump of slender grass stems with narrow blue-green blades; each ear is flat and has very long straight whiskers (awns), far longer than the ear.",
        "nodding pale golden barley ears with very long whiskers",
        "the same grass stalks and long narrow blades and ears as in the reference, now all dry, drooping and pale straw tan, still a grass tuft and never a tree, with no woody trunk and no forked branches",
    ),
    "grapevine": (
        "grapevine",
        "A short twisted woody vine trunk trained as a free-standing bush, with long curling canes, curly tendrils and large broad lobed vine leaves.",
        "hanging bunches of deep purple grapes",
        "the twisted bare vine trunk and canes",
    ),
    "flax": (
        "flax",
        "A tuft of very thin upright wiry stems with tiny narrow grey-green leaves and small flat five-petalled flowers at the tips.",
        "many small bright sky-blue five-petalled flowers",
        "the same thin upright wiry stems as in the reference, now dry, drooping and pale straw tan, still a tuft of fine stems from the soil and never a tree, with no woody trunk and no forked branches",
    ),
    "mint": (
        "mint",
        "A low bushy herb of square upright stems with pairs of broad crinkled serrated bright green leaves.",
        "short spikes of tiny pale lilac flowers at the tops of the stems",
        "the same low herb stems and leaves as in the reference, every one of them now dry, shrivelled, drooping and dark brown with nothing green anywhere, still a low herb and never a tree, with no woody trunk",
    ),
    "willow": (
        "weeping willow",
        "A tree with a sturdy trunk and a wide dome of long hanging whip-like branches with narrow light green leaves that reach almost to the ground.",
        "soft yellow-green catkins",
        "the bare trunk and drooping branches",
    ),
    "oak": (
        "oak tree",
        "A massive short thick trunk with wide heavy branches and a broad rounded crown of dark green leaves with wavy lobed edges.",
        "clusters of brown acorns in their cups",
        "the bare trunk and branches",
    ),
    "apple": (
        "apple tree",
        "A small orchard tree with a short trunk, spreading branches and a round crown of oval medium green leaves.",
        "round bright red apples",
        "the bare trunk and branches",
    ),
    "cypress": (
        "Mediterranean cypress",
        "A very tall narrow dense column of dark green scale-like foliage, shaped like a slim flame, much taller than it is wide.",
        "small round brown cones",
        "the bare central trunk and short upward branches",
    ),
    "myrtle": (
        "common myrtle",
        "A dense rounded evergreen shrub of many stems with small glossy pointed dark green leaves.",
        "white five-petalled flowers with long fluffy stamens",
        "the bare woody stems",
    ),
    "acacia": (
        "umbrella thorn acacia",
        "A desert tree with a slender crooked trunk that forks into rising branches under a very wide flat-topped umbrella crown of fine tiny leaves.",
        "small fluffy round yellow flower balls",
        "the bare trunk and flat spreading branches",
    ),
    "sycamore-fig": (
        "sycamore fig tree (Ficus sycomorus)",
        "An enormous very short thick pale yellowish trunk that splits low into heavy spreading limbs, with a very wide crown of small rounded heart-shaped leaves.",
        "tight clusters of small orange figs growing directly on the trunk and thick branches",
        "the bare pale trunk and limbs",
    ),
    "rose-of-sharon": (
        "rose of Sharon (Hibiscus syriacus)",
        "An upright vase-shaped flowering shrub of several straight woody stems with small three-lobed leaves.",
        "large open pink-lilac hibiscus flowers with a dark red centre",
        "the bare upright stems",
    ),
    "saffron": (
        "saffron crocus",
        "A small low clump of very thin needle-like grass leaves with a pale midline, growing straight from the soil. No broad leaves, not a tulip.",
        "violet-purple six-petalled crocus flowers, open like stars, with long bright red threads in the middle",
        "the same very thin grass-like leaves as in the reference, now limp, dry, flattened and pale straw tan, still a low grass tuft and never a tree, with no stem, no branches and no round leaves",
    ),
    "frankincense": (
        "frankincense tree (Boswellia sacra)",
        "A small gnarled desert tree with a swollen base, peeling pale bark, several twisted limbs and tufts of small crinkled leaves at the branch ends.",
        "small white five-petalled flowers and golden drops of resin on the bark",
        "the bare twisted trunk and limbs",
    ),
    "myrrh": (
        "myrrh tree (Commiphora myrrha)",
        "A low thorny desert tree with a thick knotted trunk, stiff stubby spiny branches and sparse small grey-green leaflets.",
        "reddish-brown drops of resin and small red-orange flowers",
        "the bare knotted trunk and spiny branches",
    ),
    "spikenard": (
        "spikenard (Nardostachys jatamansi)",
        "A small mountain herb with a rosette of long narrow leaves at the base, a hairy brown root crown and upright flower stalks.",
        "round clusters of small deep pink bell flowers at the tops of the stalks",
        "the same long narrow leaves and flower stalks as in the reference, now all dry, drooping and brown, still a low herb and never a tree, with no woody trunk and no forked branches",
    ),
    "aloe": (
        "aloe vera",
        "A stemless rosette of thick fleshy pointed blue-green leaves with small pale teeth along the edges.",
        "tall straight stalks carrying spikes of hanging orange-yellow tubular flowers",
        "the same rosette of thick pointed leaves as in the reference, now shrivelled, thin, curled and dry brown, drooping to the soil, still a stemless aloe rosette and never a tree, with no trunk, no branches and no round leaves",
    ),
    "henna": (
        "henna tree (Lawsonia inermis)",
        "A tall bushy shrub of many slender arching branches with small oval pointed olive-green leaves.",
        "large airy sprays of tiny cream and pale pink flowers",
        "the bare slender branches",
    ),
    "tamarisk": (
        "tamarisk tree (Tamarix)",
        "A graceful small tree with a short twisted dark trunk, several arching limbs and a wide soft cloud of very fine feathery grey-green drooping foliage.",
        "countless long feathery plumes of bright rose-pink blossom covering the whole crown like pink clouds",
        "the bare twisted trunk and arching branches",
    ),
    "lily-of-the-field": (
        "scarlet crown anemone (Anemone coronaria)",
        "A low clump of finely divided lacy green leaves with several straight stems, each carrying one large cup-shaped flower.",
        "many large open brilliant scarlet red flowers, each with a white ring and a dense black centre",
        "the same finely divided leaves and straight stems as in the reference, now all dry, drooping and brown, still a low herb and never a tree, with no woody trunk",
    ),
}

# Extra plant.py arguments where the usual stage wording draws the wrong thing.
SCENES = {
    "saffron": {
        2: "a very young saffron crocus: only five or six short thin grass-like leaves, no flowers, no buds",
        3: "a young saffron crocus: only a small tuft of thin grass-like leaves, no flowers, no buds",
        4: "a young saffron crocus: only a tuft of thin grass-like leaves, half grown, no flowers, no buds",
        5: "a saffron crocus: only a fuller tuft of long thin grass-like leaves, no flowers, no buds",
        6: "a fully grown saffron crocus clump: only a dense tuft of long thin grass-like leaves, no flowers, no buds",
    },
    "oak": {
        7: "a fully grown mature oak tree covered in large dark brown acorns with tan caps, each drawn oversized so it stands out strongly against the green leaves",
    },
    "cypress": {
        7: "a fully grown mature Mediterranean cypress dotted all over with many round light brown cones, drawn big enough to see clearly",
    },
}


def drawn(pid: str) -> bool:
    out = HERE / "plants" / pid
    return all((out / f"stage-{s}.svg").exists() for s in range(8)) and all(
        (out / f"stage-{s}-bare.svg").exists() for s in range(1, 8)
    )


def main() -> None:
    failed = []
    for pid in sys.argv[1:] or SPECIES:
        if drawn(pid):
            print(pid, "already drawn", flush=True)
            continue
        name, look, bears, dead = SPECIES[pid]
        print("==", pid, flush=True)
        scenes = [a for n, text in SCENES.get(pid, {}).items() for a in ("--scene", f"{n}={text}")]
        done = subprocess.run(
            [sys.executable, str(HERE / "plant.py"), pid, name, look, bears, "--dead", dead, *scenes]
        )
        if done.returncode:
            failed.append(pid)
    print("finished; failed:", failed or "none", flush=True)


if __name__ == "__main__":
    main()
