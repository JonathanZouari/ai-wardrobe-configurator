# 2026-12-11: Specification questions for the validation engine (phase 4)

## Asked
Before executing the phase 4 prompt (deterministic validation engine, branch
`feature/validation-engine` from `dev`), produce an artifact with 20 specification questions.

## Done
- Read PRD, `schemas/design.py`, the catalog, `design_factory.py`, `operations.py`, the editor JS.
- Published a private questionnaire artifact (Hebrew). Source in the session scratchpad, not in the repo.
- No branch, no code.

## Findings that shape the plan
- `Dimensions` rejects out-of-limit sizes in the schema, before any engine could report them.
- `render()` silently clamps item heights; nothing checks overlap.
- `ai/agent.py` calls `apply_operations`, so blocking there would connect the agent.
- The "Add" button always places at mid-height, so overlap blocking affects it.

## Open
- Wait for the user's answers, then present a short plan and wait for approval (the prompt requires it).
- This entry is not committed; it belongs on the feature branch.

## Update: answers received, plan presented
- The user chose the recommended option in all 20 questions.
- Created `feature/validation-engine` from `dev` (aa7677d). Baseline pytest: 93 passed, 5 skipped.
  `node` was not found, so frontend tests were not run.
- Presented the plan; waiting for approval. No code yet.
- Found: with blocking plus today's clamping, lowering the default design's height below about
  2100 mm collides the top shelf with the rail. Proposed: top items keep their distance from the
  ceiling (changes the behaviour chosen in question 8).
- Found: AI proposals are accepted through `/api/designs/operations`, so route blocking covers them.
- Measured: sliding leaves block a drawer by at most 5 mm, assuming every leaf can slide.
