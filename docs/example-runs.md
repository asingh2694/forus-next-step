# Example runs

Both runs use skill `next-step` 1.0.0 and OPS-SOP-041 version 3.4. The working date is Thursday, December 17, 2026. The cases are fictional. Open them in the workbench as Example A (`MBX-10482`) and Example B (`MBX-10507`).

## Run A — the SOP and the file agree

**Case.** Rowan Hale, Lumeniq 40 mg, Northline Health Plan. Prior authorization approved. Approval expiration 2027-05-02. No outreach attempts on the case. Priya Raman’s note records reference NL-88421, the same window, Harbor Specialty Pharmacy, and that no start-of-therapy call is logged. Chris Patel’s note says the pharmacy can dispense once that call happens. Priya’s message says the start call is the open item. Sam Okada offers to take a call tomorrow morning.

**What the workflow did.** It checked for scope flags and found none. The case type is in scope. The determination is approved and the expiration is after the as-of date. The outreach count in the 48 hours before as-of is zero. No message contradicts section 4.2. The recommended step is **schedule the member start-of-therapy outreach**, owned by Member Advocacy, due in one business day. Confidence is high, because the rule’s facts are structured fields and the thread agrees. It cites section 4.2 and quotes the approval note, the pharmacy note, and Priya’s message. Sam’s message is marked read and not used: an offer of capacity is not a member-preferred time.

**What it could not determine.** Nothing about the next step. The step is the outreach. It does not know whether tomorrow morning suits the member, because nobody recorded a preferred time.

**Where human judgment remained.** The operator still chooses when to call and places it. The phone on the case is (555) 014-2208; the skill does not decide that the number is still right, and it does not dial. Preferred time is listed as missing and not blocking. Escalation is no.

## Run B — the thread contradicts the SOP

**Case.** Mara Ellison, Virelta 150 mg, Cedar Mutual. Prior authorization denied as `NOT_MEDICALLY_NECESSARY`. Appeal deadline 2026-12-31. Written member decline on file: false. Helen Cho’s December 10 note says the letter’s deadline is 2026-12-31, the chart supports an appeal, and no member decline is in the file. Priya’s December 12 note says the preference form has not come back and the written decline is none. On December 17, Jonah Ellis writes: don’t appeal, the provider wants the preferred alternative, send the formulary switch, and close the denial. Helen replies that she has not seen a member decline, the labs still support an appeal, and she will not close it from clinical.

**What the workflow did.** It counted business days with section 2.1. From December 17 through December 31, excluding Christmas Day, **9 business days** remain. That is more than five, so section 5.1 would prepare a clinical appeal packet and would forbid closing the denial or switching therapy without a written member decline. Section 5.2 says a chat message is not that decline. Section 8.1 says not to pick a winner.

The recommended step is **escalation to the Benefits Lead**, same day, confidence high in the escalation only. `refused_to_guess` is true. The blocked path is recorded as “prepare a clinical appeal packet,” with why it was blocked. Two conflicts are quoted:

- SOP 5.1 against Jonah’s message.
- Helen’s message against Jonah’s message.

The question for the lead is specific: there is no written decline on file, and 9 business days remain before 2026-12-31. Has the member declined in a document that is not in this file? If not, should Clinical Review open the packet rather than close the case?

**What it could not determine.**

- Whether the case action should be a clinical appeal or a formulary switch.
- Whether a written member decline exists outside this file.

It did not invent a decline, a clinical conclusion, or a payer rule that would make Jonah’s instruction win. It did not treat “the provider wants to switch” as the member’s decision. The labs are mentioned only inside Helen’s own quoted note and message.

**Where human judgment remained.** Someone has to decide whether a written decline exists outside the file and, if it does not, whether Clinical Review should open the appeal. The skill will not make that choice. If the operator overrides the escalation, the decision log treats that as the operator resolving the conflict, and it asks for the reason. That log is the signal for whether this threshold is right.

## What the two runs are for

Run A shows the ordinary path: a named step, citations, and a small human leftover (when to call). Run B shows the failure the skill is for: a confident teammate instruction that the procedure forbids, with the case action left undecided on purpose.

The same harness scores both, plus ten other labeled cases (a deadline inside five business days, a missing primary payer, an experimental denial, a missing reason code, the Christmas threshold, a legal hold, and others). See the Evals view and `docs/rationale.md`.
