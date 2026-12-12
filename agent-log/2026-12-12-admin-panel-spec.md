# 2026-12-12: Admin panel spec and PRD update (branch `feature/admin-panel`)

## Asked
Specify an admin panel with a 30-question questionnaire. The owner answered it on 2026-12-10 and
resolved the open points and conflicts on 2026-12-12. Then update the PRD and commit locally,
before anything is pushed.

## Done
- Branch `feature/admin-panel` from `origin/dev`.
- `docs/admin-panel-spec-qa.md` (Hebrew): every question, the owner's answer and the final decision.
- `PRD.md` updated to version 1.1:
  - decision 09 revised (catalog editing, last admin phase);
  - new decision 16 (admin role);
  - Staff administrator in section 2;
  - FR-04 amended and a new FR-09 Admin panel with its 5 phases;
  - new data model entities;
  - roadmap row 9;
  - data governance partly resolved.
- Local commit only. Nothing pushed, no PR.

## Verified
Documentation only, no code changed, so no tests were run.

## Decisions
- One admin level: an `is_admin` flag, not a role hierarchy.
- Temporary password:
  - the admin can view it until the staff member changes it;
  - it is stored encrypted in an admin-only table, and every view is logged;
  - it is deleted on change and never expires.
- Deletion on customer request leaves a tombstone: request number, date, "deleted at customer
  request" and quotation numbers.
- AI conversations are kept without a time limit for service improvement, with a customer notice.
  They are deleted with the request on customer request.
- The 4 statuses are system statuses: they can be renamed, not deleted. Admins add intermediate
  statuses mapped to them.
- 60-day deletion of personal details applies to closed requests only, counted from closing.

## Open
- Push the branch to the fork and open a PR into `dev` (awaiting the owner).
- Phase 1 implementation.
- Legal review of the privacy notice.
