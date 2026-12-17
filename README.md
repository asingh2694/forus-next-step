# Next step

A focused prototype for one Forus Operations decision: an operator has a medication-access case, a procedure, and a teammate thread, and needs the next step — or a clear escalation when the inputs disagree.

The reusable unit is the skill in `skills/next-step/`. The web app is a client that runs it on one case and asks the operator to accept, override, or escalate.

All member names, drugs, payers, and the SOP are fictional. Do not put real patient information in this app.

## Run it

```bash
npm install
npm test
npm run dev
```

Open [http://localhost:5173](http://localhost:5173). The queue opens on Example A. Choose **Run skill**. Example B is the conflicting case.

`npm test` checks the business-day calendar, every labeled case, citation integrity, and that the committed outputs still match the reference procedure.

## Demo mode and a live model

Demo mode is on by default. Saved cases show the committed reference output for skill `1.0.0`. Nothing is sent to a model, and the page still has a result if the network is down.

Turn demo mode off and the app calls `POST /api/run` only when `OPENAI_API_KEY` is set. A live result is shown only after it matches `output.schema.json` and every quote is a copy of the SOP or the case. If the model is missing or the check fails, the reference output stays on screen.

```bash
OPENAI_API_KEY=... OPENAI_MODEL=gpt-4.1-mini npm run dev
```

`OPENAI_BASE_URL` overrides the API host. The dev server reports this at `GET /api/health`.

Paste a case from the bottom of the queue when you want to try inputs that are not in the fixture set. Pasted cases run the reference procedure in the browser. Use fictional data.

## How the skill is structured

| File | Role |
| --- | --- |
| `skills/next-step/SKILL.md` | When it applies, when not to use it, the procedure, escalation rules, and examples |
| `skills/next-step/prompt.v1.md` | Versioned prompt wrapper. The skill, SOP, and schema are inserted at call time |
| `skills/next-step/output.schema.json` | The only shape a run is allowed to return |
| `skills/next-step/CHANGELOG.md` | What 1.0.0 decided, including the holiday dates it knows |

The reference procedure in `src/lib/runNextStep.ts` is the executable form of that skill for demo and evals. It is not a second policy. If it and `SKILL.md` disagree, the skill text is the contract and the code should be changed to match.

Operator decisions are stored in this browser under `forus-next-step-decisions-v1`. They are the feedback signal: accept, override (with what the operator did instead), or escalate, each with a reason. They are not uploaded.

## Data

| Path | What it is |
| --- | --- |
| `data/sop/ops-sop-041.md` | Synthetic SOP the skill is allowed to cite |
| `data/cases/` | Case records, notes, and threads |
| `data/precomputed/` | Reference outputs committed for demo mode |
| `data/evals/labels.json` | Expected action, escalation, and required SOP sections |
| `docs/example-runs.md` | What runs A and B did, and what they left to a person |
| `docs/rationale.md` | Why this decision, what stays human, how to tell it is working |

Regenerate the committed outputs after a procedure change:

```bash
npm run generate
npm test
```

## Evals

The Evals view scores the committed outputs, not a hand-entered percentage.

- **Pass rate.** Action code, escalate yes/no, and destination match the label, and the citation check passes.
- **Escalation precision.** Recommended escalations that were labeled escalate, divided by all recommended escalations.
- **Escalation recall.** Labeled escalations the skill recommended, divided by all labeled escalations.
- **Citation correctness.** Every SOP quote is a substring of that section, every note or message quote is a substring of that source, field quotes match the canonical field text, and the required sections are present.

A fabricated output (an invented clinical claim and a section that does not exist) is scored on the page and kept out of the pass rate, so a green board is not the only thing the harness can say.
