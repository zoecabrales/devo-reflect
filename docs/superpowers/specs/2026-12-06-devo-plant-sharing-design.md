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

## The video

Asked for after the picture was built: a still picture does not make someone
want a plant of their own, so the sheet now leads with a short video.

- About 9 seconds, 720 × 1280 (story shape), H.264 MP4, no sound.
- Seed at "Day 1", then the plant grows through every stage it has reached
  while the day counter runs up to the real number, then the plant as it is
  today with its name, then "Grown by reading and reflecting each day. Grow
  your own." A younger plant gets a shorter video.
- The plant never stops growing: each stage's drawing is scaled up from the
  height the one before reached to the height the next begins at, its leaves,
  flowers and fruit open one by one from the bottom up, and the drawing before
  stays underneath until they cover it. The sprout comes up out of the seed.
- The mound of soil is the same real patch of ground throughout, so it is
  drawn smaller as the plant gets taller, and smaller under species that
  really grow big: 40% of the seed's mound under a full cedar, 50% under a
  fig or olive, 90% under hyssop or wheat (`SOIL_WHEN_GROWN` in
  `plantPose.ts`). It follows the plant's drawn height, not the stage number,
  so it shrinks smoothly in the video. The share picture and the plant in the
  app use the same sizes.
- Made in the browser from the traced art, frame by frame, with the browser's
  own video encoder (WebCodecs) and the `mediabunny` library (MPL-2.0) to
  write the file. The library is loaded only when the sheet needs it.
- Where the browser cannot encode H.264, or the video fails, the sheet offers
  the pictures only. A dead plant also gets the pictures only.
- Sound is left out until there is a licensed track.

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
- `src/features/garden/plantVideoPlan.ts`: the video's timeline. Pure, unit tested.
- `src/features/garden/plantVideo.ts`: draws the frames and encodes the MP4.
- `src/features/garden/PlantShareSheet.tsx`: the sheet.
- `app/plant.tsx`: the public page.
- `src/features/shareImage/verseImage.ts`: the watermark drawing was pulled out
  into `drawWatermark` so both pictures use it. Verse pictures are unchanged.
