# 2026-12-10: Apartment tour, realistic Japandi upgrade (branch `feature/apartment-tour`)

## Asked
15-question artifact to define a more realistic, natural, buyer-attracting tour
(https://claude.ai/artifact/T1mA9fh1u8StoXv1rTKPoy), then build option A (local CC0 asset pack) and run it.

## Owner's answers
Wow first impression; young couple in a new flat; English; Japandi; real textures + better light (no
models); bright morning; magazine-styled; real wardrobe finishes; clothes, folded stacks and shoes
inside; no before/after; cinematic fly-in; info points + prominent request button; save a picture;
mainly desktop; CC0 libraries.

## Done
- `frontend/assets/`: 9 Poly Haven CC0 texture sets (JPEG q72) and 2 HDRIs, about 10 MB, with
  `CREDITS.md`.
- `js/three/uv.js`: box-projected UVs in metres, used by wardrobe, furniture and walls, so every
  texture keeps its real size. `js/three/finishes.js`: textured materials and the fluted normal map.
- `js/three/palette.js`: oak and walnut carcasses use real veneers, fluted doors get flutes, brass
  handles. This also changes the configurator (metalness lowered there because it has no env map).
- `js/three/contents.js` (pure, tested) and `js/apartment/closet.js`: garments with hangers on rails,
  folded stacks on shelves, shoes on free bay floors. Decoration only, never part of the design.
- `js/apartment.js`: HDRI light and reflections, sky through the windows, low morning sun through the
  bedroom window with 4k shadows, GTAO contact shadows, Japandi palette, 7.5 s fly-in to the wardrobe
  with "Skip intro" (instant under reduced motion), 4 info points whose text comes only from the
  design (catalog-example note when the catalog is an example), "I want this wardrobe" button,
  "Save picture" (PNG with a branded band). `js/apartment/textures.js` removed.
- PRD scope paragraph updated.

## Verified
- node 46/46 (new contents/uv tests), pytest 93 passed, 5 skipped.
- Headless Chromium (Playwright, SwiftShader): the fly-in runs and ends at "Your wardrobe"; 4 info
  points show; a click opens the card, Escape closes it; doors open on clothes; Save picture
  downloads my-wardrobe.png; stops; Skip intro; too-wide notice; 390 px phone, no sideways scroll,
  request button visible; configurator still renders (veneer visible). No page errors besides the
  known 503 from `/api/drafts`.
- Security, reviewed by hand: no new HTML sinks (info text uses textContent; notice numbers still go
  through Number()); all assets same-origin; the download is a local blob. The `security-review` skill
  still has to run before the PR.

## Open
- SwiftShader is slow, so real GPU performance is not measured; the phone load took long in the test.
- Not pushed; no PR. Run `security-review` before opening it.
