# 2026-12-03: Staff header shows the signed-in name

## Asked
Show the owner's name in the staff header instead of "Staff Member".

## Done (branch `feature/staff-header-name` from origin/dev dc772b4)
- The 4 staff page headers (requests, request, quotation, versions) mark their name span with
  `data-staff-name`. `js/staff/session.js`, which already loads on every staff page, fills it from the
  `display_name` that sign-in stores in the session. It uses textContent, and "Staff Member" stays as the
  fallback.
- The other "Staff Member" texts in request.html and versions.html are sample note and version authors,
  so they are unchanged.

## Verified
- Edge (playwright-core): a real sign-in as the owner's staff account shows "Alon Hengel" in the header
  of all 4 pages. Screenshot of the header checked. No JS errors.
- pytest 93 passed, 5 skipped. node 8 passed.

## Open
- Not pushed and no PR yet.
