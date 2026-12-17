# next-step changelog

## 1.0.0 — 2026-12-17

First version of the reusable next-step skill for one open medication-access case.

- Procedure follows OPS-SOP-041 version 3.4, a synthetic Forus Operations SOP.
- Output is categorical confidence only. This version emits `high` or it escalates. It does not emit a percentage, `medium`, or `low`.
- Escalates instead of guessing when a teammate message contradicts the SOP, a blocking field is empty, an appeal deadline is inside five business days, outreach for a missing primary payer is exhausted, the reason is experimental/investigational, or no rule matches.
- Does not parse a reason code, deadline, or approval expiration out of a note when the structured field is empty.
- Business-day calendar encoded for this version only: Christmas Day `2026-12-25` and New Year's Day `2027-01-01`.
- Reference contradiction signals are listed in SKILL.md. A model executing `prompt.v1.md` is not limited to that list; it must quote any other contradiction it can point to and escalate the same way.
- Prompt template `prompt.v1.md` inserts SKILL.md, the SOP, the case, and this schema at run time so the instruction and the procedure cannot drift apart.
