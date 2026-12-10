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
