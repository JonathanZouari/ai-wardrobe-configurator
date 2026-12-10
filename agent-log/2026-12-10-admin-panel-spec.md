# 2026-12-10: Admin panel, specification questionnaire (branch `feature/admin-panel`)

## Asked
Build an admin panel with everything it needs, starting with an artifact of 30 questions to define it together.

## Done
- Created `feature/admin-panel` from an up-to-date `dev`.
- Read PRD sections 1.3, 2, 3.3, FR-04, FR-08, 8 and 9, and looked at the existing staff pages (`frontend/staff/`:
  sign-in, requests, request, quotation, versions) and `backend/app/api/staff.py`.
- Published a Hebrew questionnaire with 30 questions in 8 sections: https://claude.ai/artifact/EKfqthZecXXCxjCG8nZBMX
  Answers are saved in the browser and copied with "Copy answers".

## Conflicts with the PRD that the questions point out
- No separate admin role hierarchy (section 2).
- No automatic pricing and no full CRM (section 1.3).
- No staff catalog editor (FR-04).
- The quotation delivery channel is still undecided.
- The request statuses are still undecided.

Choosing beyond these limits is a scope change and needs a PRD note, as was done for the apartment tour.

## Open
- Wait for the answers, then write the design and plan. No code yet.

## Update: answers, design, database and plan
- The owner answered all 30 questions and approved a 6-phase order. Phase 1 covers sign-in, roles,
  requests, the customer card, deleting personal details and the audit log.
- The owner chose approach A: static admin pages and FastAPI, with every check on the server.
- Design: `docs/superpowers/specs/2026-12-10-admin-panel-phase1-design.md`
- Plan: `docs/superpowers/plans/2026-12-10-admin-panel-phase1.md` (10 tasks)
- Database:
  - Created the free Supabase project `wardrobe-dev` (ref `ctfayzdpqkoxdyyjonrz`, eu-central-1) in the
    owner's organization and applied the existing migration.
  - The CLI is linked to it, and its values are in `backend/.env` (git-ignored).
  - A development Owner account `owner@wardrobe-dev.test` was created. Its password is kept only in
    the session scratchpad.
  - Staff sign-in against the database was verified.
- Google OAuth is not set up yet. Password sign-in works in the meantime.
