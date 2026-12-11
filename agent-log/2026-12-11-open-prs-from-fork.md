# 2026-12-11: Open PRs for design-photos and docs-practice-tasks

## Asked
Open a PR into `dev` from each of the two branches.

## Done
- `tomerhal88-code` has read-only access upstream, so opening from upstream branches failed
  ("must be a collaborator"). With the user's approval, both branches were pushed unchanged to the
  fork and the PRs opened from there: #29 (design-photos) and #30 (docs-practice-tasks).

## Verified
- Both merge cleanly into `dev`. design-photos merged with `dev`: pytest 107 passed, 5 skipped.
- Security review of the design-photos code diff (read by hand, not the skill): no findings. The
  5-photo limit can be passed by simultaneous uploads.

## Open
- Node is not installed here, so the frontend tests were not run. No browser E2E was repeated.
- PRs await review and merge by the repository owner.
