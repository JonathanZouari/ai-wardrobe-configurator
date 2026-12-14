# 2026-12-14: Local setup, review of open PRs, merge of #19

## Asked
Set up the local environment, review and test all open PRs, run the app with about 100 checks, then
merge #19, bring the branches up to date and push.

## Done
- Reviewed 17 open fork PRs and ran pytest and node tests for each.
- Merged #19 (light contrast mode) into `dev`, then released `dev` to `main`.

## Verified
- `dev` with #19: 93 passed, 5 skipped (pytest); 18 passed (node).
- 132 API and browser checks: 131 passed. The failure is the live assistant call, which needs a
  valid API key in the local environment.
- Both contrast modes checked in Chrome on configurator, interior and review: no errors, 3D view
  stays visible.
- Database features (drafts, quotation requests, staff sign-in) were not tested locally.

## Verdicts on the remaining PRs
- Merge: #21 (obsolete if #28 is taken).
- Merge after fixes: #20, #25 (scope needs owner approval), #26, #28, #29, #30, #31.
- Close: #7, #8, #10, #13, #14, #24.
- Owner to choose one admin spec: #27, #32, or the one inside #28.
