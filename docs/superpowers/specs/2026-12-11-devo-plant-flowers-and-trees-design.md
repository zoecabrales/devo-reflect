# Devo plant: flowers and trees behave differently

Date: 2026-12-11. Approved before release. Idea: the owner's wife.

Flowers are quick and delicate; trees are slow, hardy and generous; shrubs sit
in between (added later: grapevine, henna, myrtle, pomegranate, rose of Sharon).
The `kind` of each species (`tree`, `shrub` or `flower`) decides which rules it
follows. These replace the single set of numbers in the earlier design docs.

## Numbers (`KIND_RULES` in `gardenConstants.ts`)

| | Flowers | Shrubs | Trees |
|---|---|---|---|
| Stages begin at (growth days) | 0, 2, 4, 7, 15, 30, 50, 90 | 0, 3, 6, 10, 22, 45, 75, 135 | 0, 3, 7, 14, 30, 60, 100, 180 |
| Thirsty / wilting / dead (days without water) | 2 / 5 / 11 | 3 / 7 / 16 | 4 / 10 / 21 |
| First seed (growth days) | 30 | 45 | 60 |
| Seeds each time | 1 | 2 | 2 |
| Surprise seed | at 90 | at 135 | at 180 |

Unchanged: the wait between seeds by rarity (7 / 14 / 28), the 5 days lost when
a wilting plant is watered, one watering a day for the whole garden.

## Behaviour

- Health is worked out per plant from the garden's last watering. A seed
  planted into a neglected garden starts fresh: its clock never starts before
  the day before it was planted.
- A plant that has died is marked `dead` at the next watering, so water does
  not bring it back. It stays in its spot until removed. Living plants carry on.
- When every plant has died the garden cannot be watered; "Plant a new seed"
  clears it, as before.
- Seeds are collected from any healthy plant. A tree or shrub gives two; if the pouch
  has room for only one, the other waits on the tree (`seedWaiting`). Seeds
  still do not pile up. The surprise seed is always one.
- The home card speaks for the living plant closest to dying. The garden shows
  the chosen plant's state, and names another plant that is worse off.

## Data

Two optional fields on a saved plant: `dead` and `seedWaiting`. No rules or
index changes.
