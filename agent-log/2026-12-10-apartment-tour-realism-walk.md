# 2026-12-10: Apartment tour, more realistic look and walking by mouse (branch `feature/apartment-tour`)

## Asked
Make the apartment look more realistic, and add a way to move around the space with mouse clicks.

## Done
- Look: canvas-drawn textures (`js/apartment/textures.js`: oak planks, bathroom tiles, fine plaster and
  fabric grain, sky), RoomEnvironment reflections, a sun casting shadows through the windows, warm
  ceiling lights, window frames with mullions and sills, door frames, skirting boards.
- Furniture (`js/apartment/furniture.js`) built from shapes: kitchen with uppers, sink and hob, fridge,
  dining table with chairs, sofa with cushions, armchair, coffee table, rugs, plants, made beds with
  headboards, nightstands with lamps, desk, pictures, bathroom (vanity, mirror, toilet, bath), pendants.
  `plan.js` furniture now has `kind` and `facing`.
- Moving (`js/apartment.js`, maths in `js/apartment/walk.js`): click the floor to walk there (a ring
  marks the spot), drag to look around, click the wardrobe to go to its stop, step/turn buttons and
  arrow keys on the focused view. Walk targets keep 0.45 m from walls and furniture; steps are refused
  when something is in the way. OrbitControls is no longer used on this page.
- PRD scope paragraph: "lightly realistic, not photorealistic", and how customers move.

## Verified
- node: 38/38 (new `walk.test.mjs`, 9 tests). pytest: 93 passed, 5 skipped.
- Headless Chromium (Playwright, SwiftShader): every stop; hover shows the ring; a floor click walks
  ("Walking..." status); drag turns the view; a click on the wardrobe goes to "Your wardrobe"; arrow
  keys on the canvas; doors open; too-wide notice still shown; 390 px phone has no sideways scroll.
  No page errors; only the known 503 from `/api/drafts` (no DATABASE_URL locally).
- Security: no new HTML sinks; stop labels are fixed strings, notice numbers go through Number().

## Open
- Stepping back from the "Your wardrobe" stop is refused because that stop stands over the bed.
- Not pushed; no PR yet.
