# Area 2 readiness review

Reviewed against `SQE_Final_Project Fall 2026.pdf`, page 2 (API/integration and data generation), page 6 (Area 2 rubric), page 7 (AI disclosure), and `docs/team/tasks/area2-fahima.md`.

## Status

| Area 2 item | Current evidence | Status |
|---|---|---|
| OpenAPI description and API inventory | `openapi/openapi.yaml`, `docs/api/inventory.md`, `docs/api/spec-vs-actual.md`; five workflow operations are described and runtime differences are recorded. | Implemented; review whether assumptions match the team's final test basis. |
| OpenAPI-driven EP/BVA and decision generator | `tools/testgen/generate.py`, `rules.yaml`, README, generated JSON and generator tests. Baseline output: 284 API cases and 80 decision combinations. | Implemented and generator tests were run. |
| Spec-change demonstration | `docs/api/regeneration-demo.md`, baseline cases copy, and `docs/api/viva-cheatsheet.md`. Temporary changes regenerated 288 cases; spec and generated cases were restored. | Demonstrated generation. API tests for temporary constraints did not run because Git Bash failed before pytest; no live result is available. |
| API tests: EP/BVA, decisions, transitions, repeated requests, shared-record read-back, cross-workflow and roles | `tests/team/api/room_booking_api_test.py`; latest full run: 382 tests, 345 passed, 37 failed in 367.97 seconds. Raw transcript: `docs/api/evidence/api-pytest-final-run.txt`. | Run completed and its output is saved. The suite is not all passing; preserve and classify the 37 failures. An earlier attempt from Codex PowerShell failed at Git Bash startup, but the user reran successfully in the interactive Git Bash terminal. |
| API coverage criteria | `tools/api_coverage.py`, logger in `conftest.py`, updated `docs/api/coverage-report.md`. Report uses the latest run's 1,755 exchanges. | Measured: endpoints 5/5, methods 5/5, documented status pairs 25/26, request fields 42/42, EP/BVA 284/284, schemas 8/9, and schema-valid response bodies 1,654/1,755. One documented status and one schema reference remain unobserved; 101 logged bodies fail the documented schema. |
| Defects and endpoint weaknesses | `docs/api/suspected-defects.md`, `docs/api/weaknesses.md`; issues [#19](https://github.com/WrittenByAli/SE3002-SQE-Final-Project-/issues/19), [#20](https://github.com/WrittenByAli/SE3002-SQE-Final-Project-/issues/20), and [#25](https://github.com/WrittenByAli/SE3002-SQE-Final-Project-/issues/25). | The duplicate-create behavior is a failed assignment criterion, not an assumption. Issue #25 records the observed 200 responses and distinct records; provisional Major/P2 triage is pending. Other weakness entries remain report drafts. |
| Functional requirements and traceability | `docs/team/01-scope-draft.md` defines `FR-A1` through `FR-B5`, but labels itself a draft. The report traceability table now maps the API cases and business rules to those IDs. | Ask the team to confirm the draft catalogue. A dedicated live collision-approval test for `FR-B4` was not found in the reviewed test ID inventory; verify and add it if retained. |
| AI disclosure | `docs/ai-use/fahima-ai-log.md`, numbered prompts in `docs/ai-use/prompts/`, shared `docs/team/ai-use-record.md`, and `docs/team/ai-prompts/fahima/`. | Prompt 016 is archived in both prompt paths, and the new Area B row is in both AI-use logs. |
| Reproducible setup and synthetic users | `docs/api/setup.md`; `.env` and `.env.test` are ignored. | Documented and previously run successfully; do not disclose or commit local secret files. |
| GitHub task and PR | Issue #11 is closed by merged PR #15. Report-audit task [#23](https://github.com/WrittenByAli/SE3002-SQE-Final-Project-/issues/23) is open with PR [#24](https://github.com/WrittenByAli/SE3002-SQE-Final-Project-/pull/24). Duplicate-create defect [#25](https://github.com/WrittenByAli/SE3002-SQE-Final-Project-/issues/25) is open. | PR #24 is mergeable; the latest check snapshot showed `harness` successful while `runner` and `app-smoke` were still in progress. A non-author review is required. Issues #19, #20 and #25 await team triage. |

## What is not required right now

The assignment does not require screenshots for Area 2 API tests. Preserve raw pytest/curl/analyzer output and link it in the report. Screenshots may be relevant to Area 3's browser or Lighthouse work if that member chooses them, but they do not replace the required test reports.

## Keep these repository items

- `tools/testgen/out/cases.json` and `decision_cases.json`: generated test inputs, not accidental files.
- `docs/api/evidence/cases-before-regeneration-demo.json`: the requested before-copy for the spec-change demo.
- Local `infra/indico-containers/indico-prod/.env` and `tests/team/.env.test`: ignored, untracked local setup files. Do not delete them just to clean Git status and never commit them.
- `tests/team/reports/` and `__pycache__/`: ignored local run output/bytecode. They are not source deliverables and are not committed.

No upstream/application source or upstream tests were changed by Area 2. This review found no stray tracked secrets. The local `openapi/openapi.yaml` shows a status marker in Git, but `git diff -- openapi/openapi.yaml` is empty; verify with `git status` after the next Git refresh before interpreting that marker as a content change.

## Next actions before calling Area 2 complete

1. Review each of the 37 failed cases in the saved transcript. Separate actual app behavior from assumptions or spec/test-basis mismatches; keep the tests unchanged until the expected behavior is confirmed.
2. Triage Issue #25 with the team and agree on a fix for repeated creates. The assignment requires no duplicate records; do not weaken the two failing assertions.
3. Confirm the draft functional-requirement catalogue and add/verify a dedicated `FR-B4` collision test if it remains in scope.
4. Request a non-author review on PR #24 and wait for its CI gate. PR #10, #12, and #15 are merged; PR #24 targets `main`.
5. Before submission, triage issues #19, #20, and #25; other weakness entries remain drafts. The shared and Area B AI-use logs and prompt archives are now updated.
6. Confirm the existing Area B screenshots for availability, pending confirmation, and cancellation are retained in the final report; no new Area B screenshot is required. Confirm the provisional planning estimate and severity/priority triage decisions with the team.
