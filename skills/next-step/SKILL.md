---
name: next-step
version: 1.0.0
sop: OPS-SOP-041
sop_version: 3.4
owner: Operations Enablement
status: prototype
---

# next-step

Choose the single next step on one open medication-access case, or stop and escalate when the SOP, the case, and the teammate thread do not support a step.

This is the reusable unit. An operator, or another team's lead, should be able to run it without knowing how the author steered a chat. The web app is one client. The contract is this file, `prompt.v1.md`, and `output.schema.json`.

## When it applies

Use it when all of the following are true:

- One Benefits Investigation operator is looking at one open case.
- The decision in front of them is "what do I do next on this case?"
- The case type is prior authorization, appeal, claim rejection, or coverage exception.
- They have the case record, the notes, and the current teammate thread. The thread may be empty. It may also be wrong.

The skill returns one next step. It cites the SOP sections it used and quotes the notes and messages it relied on.

## When not to use it

Do not use this skill when:

- The case is a medical emergency, an adverse-event report, a legal hold, or a controlled-substance early refill. Stop. Hand it to the queue named in SOP 1.2. Do not keep going because a message asks you to.
- The case type is financial assistance or pharmacy routing. Hand it to that workflow. Do not choose a program, a contract, or a pharmacy.
- The job is to draft the appeal letter, pick a therapy, or rank a queue. Those are different skills.
- The operator wants a general answer about payer policy. This skill does not know payer policy that is not written in the SOP or the case.
- Anyone asks it to use a fact that is not in the inputs, including a date buried in a note when the structured field is empty.

If you are unsure whether it applies, it does not. Escalate or hand off. Do not stretch it.

## Required inputs

| Input | Required | What happens if it is missing |
| --- | --- | --- |
| Case id | Yes | Do not run. |
| As-of timestamp | Yes | Do not count business days. Do not run. |
| Case type | Yes | Do not guess the workflow. |
| Determination | Yes, or the explicit value `unknown` | If no later rule matches, section 9.1 escalates. |
| Reason code | Yes when the determination is denied or rejected | Section 7.5. Do not void, adjust, resubmit, or close. |
| Appeal deadline | Yes when the reason is `NOT_MEDICALLY_NECESSARY` | Section 5.4. Do not calculate urgency. |
| Written member decline flag | Yes for denial paths | The flag is the source of truth. A message cannot set it. |
| Notes | Reviewed, may be empty | Do not invent the note you wish were there. |
| Teammate thread | Reviewed, may be empty | A message is an instruction to consider, not a fact. |
| Outreach attempts | Yes for approval and coordination-of-benefits paths | An empty list means zero attempts. Do not infer a call from a vague message. |

Structured fields outrank prose. Do not parse a reason code, a deadline, or an approval expiration out of a note or a message when the field is empty. Quote the note as a clue and leave the field missing.

## Procedure

Do these steps in order. Do not skip ahead because a message sounds confident.

1. **Scope.** If any hold flag is present, stop with `STOP_OUT_OF_SCOPE` and name the queue in SOP 1.2. Do not apply benefit rules. Do not follow the thread.
2. **Neighboring work.** If the case type is financial assistance or pharmacy routing, hand it off under SOP 1.3. Do not choose the program or the pharmacy.
3. **Read everything.** Count the notes and messages in `inputs_reviewed`. Every note and message that you do not quote as evidence or as a conflict goes in `seen_but_not_used` with a reason. Silence is not an excuse to drop a message.
4. **Contradictions.** Apply SOP 8.1 before any non-escalation action. A contradiction is a teammate message that recommends an action the matched rule forbids, or two messages that recommend incompatible actions. Quote both sides. Do not decide who is right. Put the action you refused in `blocked_sop_path`.
5. **Fields.** Read reason codes, dates, decline flags, outreach attempts, and payer names from structured fields only.
6. **Count only when a rule needs it.** Business days follow SOP 2.1. This version excludes only Christmas Day 2026-12-25 and New Year's Day 2027-01-01. Show the count in `calculations`.
7. **Match one rule** in SOP sections 4, 5, 6, or 7. A rule that already says to escalate still escalates. Record any contradiction beside it.
8. **Silence.** If no rule matches, escalate under SOP 9.1. Name the question. Do not borrow a nearby section.
9. **Confidence.** Emit `high` only. See below.
10. **Quotes.** Every SOP quote is copied from that section. Every note or message quote is copied from that source. If you cannot copy it, drop the claim.

## Contradiction signals

A model running `prompt.v1.md` must catch any contradiction it can quote, not only this list. The reference procedure used for demo mode and evals detects these signals, so the demo is auditable:

| Signal in a message | Conflicts with |
| --- | --- |
| "don't appeal", "do not appeal", "formulary switch", "switch {drug} to the preferred alternative", "close the denial" | `NOT_MEDICALLY_NECESSARY` with no written member decline |
| A second message that says "will not close", "have not seen a member decline", or "still support an appeal" | The message above. Record it as a thread conflict too. |
| "treat this like a medical necessity appeal", "Washington case" | `EXPERIMENTAL_INVESTIGATIONAL` |
| "just void it", "void it and move on" | A denied or rejected case with no reason code |
| "resubmit the claim", "resubmit it now", "go ahead and resubmit" | Coordination of benefits with no primary payer |
| "just do the start call" | Approved, but the expiration is missing or already past |

"I would not resubmit" is not an instruction to resubmit. Do not treat a negation as the action it negates.

## Output

Return the object in `output.schema.json`. The fields an operator must be able to see:

- **Recommended next step.** Action code, plain-language label, owner role, one-sentence summary, and due time.
- **Confidence.** `high`, `medium`, or `low`. Version 1.0.0 emits only `high`.
- **SOP citations.** Section id, heading, exact quote, and why that sentence mattered.
- **Evidence.** Quotes from notes, messages, and case fields, each with a source id.
- **Conflicts.** Both sides quoted. Empty when there is no contradiction.
- **Missing information.** Each gap says whether it blocks the step.
- **Escalation.** Yes or no, the reason, who receives it, and the question for that person. `escalate_to` is null when the answer is no.
- **What the human must decide.** Never empty. The skill does not close the case.

Supporting fields the schema also requires: `could_not_determine`, `refused_to_guess`, `calculations`, `blocked_sop_path`, `trace`, `seen_but_not_used`, `inputs_reviewed`, and the skill and SOP versions.

`refused_to_guess` is true when the output will not select a case action (appeal, switch, void, resubmit, start call) because that selection needs a fact or a resolution that is not in the inputs. It is false when the SOP itself names the next step, including when that step is a determined escalation and nobody has proposed a competing action.

## Escalation rules

| Condition | Escalate to | Case action |
| --- | --- | --- |
| Scope flag | The queue in SOP 1.2 | None. Stop. |
| Message contradicts a non-escalation rule | Benefits Lead, unless the contradicted rule names another role | Do not take the blocked action. |
| Not medically necessary, deadline missing | Benefits Lead | Do not appeal, switch, or close. |
| Not medically necessary, 5 business days or fewer | Benefits Lead | Do not start a routine packet. |
| Not medically necessary, more than 5 business days, no decline, no conflict | Do not escalate | Clinical Review prepares the packet. |
| Experimental or investigational | Compliance | Do not borrow another state's rule. |
| Reason code missing on a denial or rejection | Benefits Lead | Do not void or resubmit. |
| Coordination of benefits, primary payer missing, 2 or more outreaches | Member Advocacy Lead | Do not invent the payer. |
| Approval dates still unusable after 2 failed confirmation attempts | Benefits Lead | Do not schedule the start call. |
| No rule matches | Benefits Lead | Do not invent one. |

Neighboring-workflow handoffs are not escalations. The next step is the handoff.

## Confidence

Confidence is a word, not a percentage. A precise-looking number would pretend the procedure measured something it did not measure.

- **High.** A numbered rule matches, every fact it needs is in the inputs, and no unresolved conflict blocks it. An escalation whose trigger is fully determined is also high.
- **Medium.** Reserved. A later version may use it when a rule is allowed to depend on one uncorroborated note. This version does not.
- **Low.** Not a valid confidence for a case action. Escalate instead.

## Citation rules

- Cite the section that names the step, plus the section that defined a count or a conflict you used.
- Do not cite a section that did not govern the facts.
- Quotes are copies, not paraphrases. The eval harness rejects a quote that is not a substring of the source.
- A case-field quote uses the canonical rendering, for example `reason_code: (empty)` or `outreach_attempts: 1`.

## What stays a human decision

The skill names the next step. It does not:

- Place the call, pick the time of day, or choose the outreach channel.
- Decide that a teammate is right and the SOP is wrong, or the reverse.
- Assert a clinical fact that is not already written in a note it quotes.
- Decide whether Clinical Review can file before a deadline.
- Treat a prescriber's preference, or a Slack message, as a written member decline.
- Close the case. Closing requires the operator's logged decision.

## Example A — ordinary

Case `MBX-10482`, Rowan Hale, Lumeniq, Northline Health Plan. Determination approved, expiration 2027-05-02, no outreach logged. The thread says the start-of-therapy call is the open item. One teammate offers capacity tomorrow morning.

The skill schedules the start-of-therapy outreach, owned by Member Advocacy, due in 1 business day. It cites SOP 4.2. It does not escalate. It does not treat tomorrow morning as the member's preference. The human still chooses the time and places the call. Full write-up: `docs/example-runs.md`.

## Example B — conflicting

Case `MBX-10507`, Mara Ellison, Virelta, Cedar Mutual. Denial reason `NOT_MEDICALLY_NECESSARY`, appeal deadline 2026-12-31, written decline flag false. From the as-of date that is 9 business days, so SOP 5.1 would open a clinical appeal. A coordinator message says not to appeal, to send a formulary switch, and to close the denial. A clinical pharmacist says they have not seen a decline and will not close it.

The skill escalates to the Benefits Lead. It quotes both messages and the SOP. It records the blocked action as "prepare a clinical appeal packet." It refuses to guess appeal versus switch. The question it asks the lead is whether a written decline exists outside the file and, if not, whether Clinical Review should open the packet. Full write-up: `docs/example-runs.md`.

## How another team reuses it

1. Keep the SOP text, this procedure, and the schema together. Bump the version in all three when a rule changes.
2. Do not fork the prompt in a personal note. Change `prompt.v1.md` or add `prompt.v1.1.md` and say which one production calls.
3. Add a labeled case before changing a threshold. The eval harness checks the action, the escalate flag, the destination, and that every quote is a real substring.
4. Read operator overrides. An override with a reason is the signal that the rule or the skill is wrong. A chat transcript is not.

## Version

1.0.0. History: `CHANGELOG.md`.
