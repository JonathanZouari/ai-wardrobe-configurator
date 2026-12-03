# 2026-12-03: Background colour options in dev's accessibility menu

## Asked
The owner wants the accessibility menu version with the screen background options (built on
`feature/accessibility`, commit 8e844d6, in a different menu: `a11y-menu.js`). Port it to the menu that
is already on `dev` (`a11y.js`, PR #5) instead of merging the two menus.

## Done (branch `feature/a11y-dark-grayscale` from local `dev` f91fbe9, worktree `../wardrobe-a11y-colors`)
- dev already had dark high contrast (labelled "High contrast") and Grayscale. Added **Light contrast**
  (white background, black text, links #0000cc). The existing option is now labelled **Dark contrast**,
  and its storage key stays `contrast` so saved settings keep working.
- The two schemes are exclusive (`EXCLUSIVE` map in the toggle handler). `parseSettings` drops
  `light` if tampered storage has both on.
- Bug fix that also affected dev's existing dark mode: the colour reset painted the click-through
  `.pointer-events-none` overlay on the configurator solid, which hid the 3D wardrobe. Those overlays now
  stay transparent in both schemes. Two `:not(#a11y-root…)` give the rule enough ID weight to win.
- `accessibility.html` statement lists dark and light contrast.

## Verified
- node tests 9 passed (new: exclusivity in parseSettings), pytest 73 passed.
- Headless Edge (playwright-core, scratchpad): Light contrast gives a white body and aria-pressed. Dark
  contrast turns Light off. Settings persist to index.html. No JS errors.
- Screenshots: before the fix the wardrobe was invisible in dark mode on dev. The canvas pixels were
  identical, and the cover was a pointer-events-none overlay, which elementsFromPoint does not report.
  After the fix the wardrobe is visible in light, in dark, and in dark + grayscale.

## Decisions
- Kept dev's menu (PR #5) and did not merge `feature/accessibility`'s second menu, to avoid two menus
  and conflicts.

## Open
- Security review (CLAUDE.md step 3), push and PR not done yet. Waiting for the owner's choice of remote.
- In light contrast the assistant input placeholder is pale grey (pre-existing placeholder colour).
- `feature/accessibility` (with its own menu) is now superseded for this feature.
