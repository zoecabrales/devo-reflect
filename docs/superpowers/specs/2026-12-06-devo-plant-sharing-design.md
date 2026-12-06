# Devo plant: sharing design

Date: 2026-12-06. Status: approved by Janmarl and built. Piece 2 of the devo
plant feature; the plant itself is in `2026-12-06-devo-plant-design.md`.

## What it does

- The plant card on the Growth tab has a Share button once a seed is planted.
- It opens a sheet with a preview of a picture, a Post / Story size choice,
  "Share picture" (or "Download picture" on a computer) and "Copy link".
- The picture shows the plant as it looks now, its species, stage and days of
  growth, and the Devo Reflect watermark. It is made on the web app only, like
  verse pictures. A phone build shares a text message with the link instead.
- A dead plant can be shared; it shows as its bare trunk.

## The link is a snapshot

`/plant?s=<species id>&d=<growth days>&h=<health>`

The link carries everything the page shows. Nothing is saved to Firestore, no
rules or API routes change, and no name is shown. The page needs no sign-in:
it shows the plant swaying, its name and stage, and invites the visitor to
create an account (or open the app when signed in).

Consequences accepted with this choice:

- The page never updates after sharing.
- Anyone can edit a link to show a plant they do not have.

Bad links: an unknown species shows a seed; a bad number of days counts as 0
(capped at 9999); an unknown health counts as healthy.

## Not in this piece

- A picture preview when the link is pasted into a chat app (needs a
  server-made image).
- The sharer's name, or a live plant that updates.

## Code

- `src/features/garden/plantShare.ts`: the link and the wording. Pure, unit tested.
- `src/features/garden/plantImage.ts`: draws the picture on a canvas from the
  traced shapes, in the same pose as `TracedPlant` (shared numbers in `plantPose.ts`).
- `src/features/garden/PlantShareSheet.tsx`: the sheet.
- `app/plant.tsx`: the public page.
- `src/features/shareImage/verseImage.ts`: the watermark drawing was pulled out
  into `drawWatermark` so both pictures use it. Verse pictures are unchanged.
