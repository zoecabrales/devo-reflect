# Devo plant: seed harvesting and gifting decisions

Status: decisions only, agreed with the user on 2026-12-06. This is not yet a full
design. It records the rules for piece 3 of the devo plant feature (seed gifting
through Brethren plus a garden of up to five plants) so the detailed design can
start from them. The plant itself is specified in `2026-12-06-devo-plant-design.md`.

## Agreed earlier

- Everyone starts with one random seed.
- A plant must be big enough before it gives seeds.
- A garden holds up to five plants.

## Agreed rules

| Decision | Choice |
|---|---|
| When a plant starts giving seeds | Tree stage, 60 growth days |
| Time between harvests | Depends on rarity: common every 7 growth days, uncommon every 14, rare every 28. Growth days only count watered days, so a neglected plant earns nothing. |
| What a harvest gives | One seed, the same species as the parent plant |
| What a seed can be used for | Gift it to one of your Brethren, or plant it in an empty spot in your own garden |
| Plant health needed to harvest | Healthy only. Thirsty and wilting plants give no seeds until watered back to health. |
| Seed storage | A pouch holding up to 5 seeds, both harvested and received. While it is full, plants stop producing. |
| How a gift arrives | Pending until the friend accepts it into their pouch. A declined seed returns to the sender. If the friend's pouch is full, the gift stays pending until they make room. |
| Converting a full pouch | A full pouch (5 seeds) can be traded for one seed of a fully random species. It may be a species the user already grows, or the same as the seeds spent. |
| Fruit-bearing reward | When a plant first reaches Fruit-bearing (180 growth days) it gives one random seed, once per plant. |

## Rarity and species

The feature launches with 30 species, so that people start with different plants.
The twelve already in the code are kept (their ids never change); eighteen are new
and need ids, art for all eight stages, and care where two look alike (wheat and
barley, fig and sycamore fig).

| Tier | Species (new ones marked *) |
|---|---|
| Common (14) | wheat, barley*, mustard, fig, olive, myrrh*, palm, flax*, mint*, hyssop, henna*, oak*, sunflower, lily |
| Uncommon (10) | pomegranate, almond, rose, apple*, cypress*, myrtle*, spikenard*, sycamore fig*, rose of Sharon*, frankincense* |
| Rare (6) | cedar, willow*, grapevine*, saffron crocus*, acacia*, aloe* |
| Ultra rare (2) | rainbow eucalyptus*, passion flower* |

Ultra rare was added before release: one tree and one flower that stand out.
A random draw is now 70% common, 24.5% uncommon, 5% rare and 0.5% ultra rare;
an ultra rare plant gives one seed every 56 growth days, even the tree.

The rare tier holds the most striking drawings (changed before release: willow,
grapevine, saffron crocus and acacia moved in; frankincense, myrrh, henna and
spikenard moved out).

Every random draw (the starting seed, the pouch trade, the Fruit-bearing reward)
is weighted by rarity, roughly 70% common, 25% uncommon, 5% rare. The percentages
and harvest intervals are starting values and can be tuned. Species can be added
or moved between tiers after launch, but never removed or renamed.

Note: `pickSpecies` became the weighted draw in part 1 (garden and seeds for
yourself), over the twelve species that existed then. The eighteen new ones joined
it with their art. Rose of Sharon is drawn as *Hibiscus syriacus*, the plant that
carries the name today.

Rarer plants give seeds more slowly so that one rare tree cannot flood a circle
of friends with rare seeds.

## Consequences

- New species mainly come from friends who grow them, because harvests match the
  parent species. The pouch trade is the slow solo route: about five weeks of
  harvests from one plant for one random seed, with no guarantee it is new.
- A seed is never lost: it is in a pouch, pending with a friend, or back with the sender.

## Already fixed by what is built

The garden document has a single `lastWateredOn`, so all of a user's plants are
watered together and go thirsty, wilt, or die together. Per-plant health would
change the saved data and must be decided before this piece is designed in detail.

## Still open

- How the app stops someone from faking seeds or growth (server-side checks).
- What the gift notification looks like and where pending gifts appear.
- What happens to pending gifts when a Brethren connection is removed or an
  account is deleted.
- Whether per-plant health is wanted (see above).
