# 2026-12-10: Apartment tour, defining the feature (branch `feature/apartment-tour`)

## Asked
A new feature: a virtual tour of a typical 3-room apartment with the designed wardrobe placed in the
master bedroom. Create a branch, and an artifact with 5 questions to define the feature together.

## Done
- Branch `feature/apartment-tour` created from an up-to-date `dev`. No code yet.
- Published a private questions page (Hebrew, RTL): https://claude.ai/artifact/Hjy9SLYQkGX14NvsHnfwYb
  A floor plan drawing, a scope warning, and 5 questions, each with a recommended option and notes:
  1. purpose and PRD scope, 2. which apartment and how flexible, 3. navigation,
  4. how realistic it looks, 5. wardrobe placement and what happens when it does not fit.
  Answers stay in the viewer's browser; a button copies them to paste back in chat.

## Found
- PRD 1.3 excludes "photorealistic room rendering"; FR-03 says "Do not require photorealistic
  rendering or room placement"; section 16 warns against "room modeling". The owner must decide
  whether to change scope.
- `buildWardrobe()` in `frontend/js/three/wardrobe.js` returns a Three.js group from the design, so
  the same wardrobe can be placed inside a room scene. Three.js 0.160 and OrbitControls are already
  loaded from the CDN.

## Open
- Waiting for the owner's answers. Then: approaches, design doc in `docs/superpowers/specs/`,
  approval, plan. No code before the design is approved.

## Answers (owner, all the recommended options)
1. A persuasion tool for the customer, before "Request quotation". 2. One fixed apartment.
3. Tour stops (click to move). 4. Clean, stylised look. 5. Fixed wall, centred; a clear message if it
does not fit. The owner then said "check it and run it", taken as approval of approach A (new page).

## Built (same branch)
- `frontend/apartment.html`, `css/apartment.css`, `js/apartment.js`: Three.js scene of the flat,
  5 stops (Entrance, Living room, Bedroom door, Master bedroom, Your wardrobe) as real buttons with
  `aria-pressed`, a live status line, look left/right buttons, open/close doors, camera glide
  (instant under prefers-reduced-motion), limited orbit at each stop, wider view on portrait phones.
- `js/apartment/plan.js`: apartment data (bedroom wall 3.4 m, ceiling 2.6 m), `fitWardrobe`,
  `wallSegments`, `stopAzimuth`; tests in `frontend/tests/apartment.test.mjs` (12, written first).
- `js/three/palette.js`: the wardrobe materials moved out of `configurator.js` so both pages share them.
- `interior.html`: "See it in an apartment" link above "Continue to review".
- `PRD.md` 1.3: a dated scope-change paragraph allowing this one fixed, view-only apartment.

## Verified
- node: 29/29 (a11y, geometry, tour, apartment). pytest: 93 passed, 5 skipped.
- E2E, headless Chromium (Playwright, SwiftShader WebGL; the Chrome extension was not connected),
  backend :8000 and frontend :5500: configurator → interior → "See it in an apartment"; every stop
  moves the camera and updates aria-pressed and the status; doors open and close; Look left works;
  keyboard Tab + Enter moves to a stop; a 3600×2700 draft shows both problems and disables the
  doors button; at 390 px there is no sideways scroll and the whole wardrobe is in view.
  The configurator still renders after the palette move. The only console error is the existing
  503 from `/api/drafts` (no DATABASE_URL in local `.env`).

## Open
- The bed is low in the Master bedroom view and partly behind the control panel.
- No PR yet; not pushed.
