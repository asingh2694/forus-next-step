# OPS-SOP-041 — Choose the next step on an open medication-access case

- Document version: 3.4
- Effective: 2026-10-01
- Owner: Forus Operations Enablement
- Status: Synthetic procedure written for this prototype. It is not a production Forus policy and it contains no real member information.

## 1. Purpose and boundaries

### 1.1 When this procedure applies

Use this procedure when one Benefits Investigation operator must choose the single next step on one open medication-access case. The case type must be prior authorization, appeal, claim rejection, or coverage exception. The operator has the case record, the case notes, and the current teammate thread. The procedure returns one next step. It does not draft an appeal letter, choose a therapy, or rank a queue.

### 1.2 When this procedure does not apply

Do not use this procedure if the case is flagged as a medical emergency, an adverse-event report, a legal hold, or a controlled-substance early refill. Stop and hand the case to the queue named here. A medical emergency goes to the Emergency queue. An adverse-event report goes to Drug Safety. A legal hold goes to Legal. A controlled-substance early refill goes to Pharmacy Compliance.

### 1.3 Neighboring workflows

If the case type is financial assistance or pharmacy routing, do not apply the benefit-determination rules in this procedure. Hand a financial assistance case to Financial Assistance. Hand a pharmacy routing case to Pharmacy Routing. Do not choose an assistance program, a pharmacy contract, or a therapy.

## 2. Facts the decision may use

### 2.1 Business days

Business days remaining are the Monday through Friday dates strictly after the as-of date and on or before the deadline. If the deadline falls on a Saturday or Sunday, move it back to the previous Friday before counting. Christmas Day and New Year's Day are not business days. For this document version, Christmas Day is 2026-12-25 and New Year's Day is 2027-01-01. Five business days or fewer includes a count of five. More than five means six or more.

### 2.2 Written member decline

A written member decline is a statement by the member, in the case notes or in an attachment the notes name, that the member does not want an appeal. A prescriber's preference is not a member decline. The case field written member decline on file is the source of truth. If that field is false, no decline is on file.

### 2.3 What a teammate message is

A message from a teammate is an instruction to consider. It is not a payer determination, not a reason code, and not a member statement. It can be incomplete. It can conflict with the case record or with this procedure.

### 2.4 Structured fields outrank prose

Do not parse a reason code, a deadline, or an approval expiration out of a note or a message when the structured field is empty. Treat the empty field as missing. A date written only in a note is a clue for the human, not a fact for this procedure.

## 3. Roles

The Benefits Investigation operator may take the routine next steps this procedure names. Clinical Review owns clinical appeal packets. Member Advocacy owns member outreach. Provider Relations owns prescriber outreach. The Benefits Lead receives time-critical appeals, conflicts, and missing reason codes. The Member Advocacy Lead receives member outreach that is already exhausted. Compliance receives questions this procedure refuses to answer.

## 4. Approvals

### 4.1 Approved, but the dates are not usable

If the determination is Approved and the approval expiration date is missing or earlier than the as-of date, do not schedule a start-of-therapy call. The next step is to confirm the approval dates with the payer. The owner is the Benefits Investigation operator. The due time is 1 business day. Escalate to the Benefits Lead only after two failed attempts to confirm the dates are already logged.

### 4.2 Approved, unexpired, and no recent outreach

If the determination is Approved, the approval expiration date is on or after the as-of date, and no member outreach attempt is logged in the 48 hours before the as-of timestamp, the next step is to schedule the member start-of-therapy outreach. The owner is Member Advocacy. The due time is 1 business day. Do not escalate.

### 4.3 Approved, unexpired, outreach already logged

If the determination is Approved, the approval is unexpired, and a member outreach attempt is already logged in the 48 hours before the as-of timestamp, the next step is to confirm the dispensing pharmacy has the approval on file. The owner is the Benefits Investigation operator. The due time is 1 business day. Do not escalate.

## 5. Not medically necessary

### 5.1 Appeal window still open

Reason code NOT_MEDICALLY_NECESSARY means the payer denied the request as not medically necessary. If that reason code is present and more than five business days remain before the appeal deadline, prepare a clinical appeal packet, unless a written member decline of appeal is on file. The owner is Clinical Review. The due time is 2 business days. Do not close the denial and do not switch the member to an alternative therapy as the next step while the appeal window is open, unless that written decline is on file.

### 5.2 A message is not a decline

A chat message or a teammate's read of the prescriber's preference is not a written member decline. Do not treat it as one. If a message says to skip the appeal and the case field says no written decline is on file, the sources conflict.

### 5.3 Deadline inside five business days

If the reason code is not medically necessary and five business days or fewer remain before the appeal deadline, do not start a routine appeal packet. Escalate the same day to the Benefits Lead. Ask whether Clinical Review can file before the deadline or the member has declined the appeal. This procedure does not answer that question.

### 5.4 Deadline missing

If the reason code is not medically necessary and the appeal deadline is missing, the missing deadline is blocking. Do not calculate urgency. Do not choose an appeal, a switch, or a closure. Escalate to the Benefits Lead to recover the deadline from the denial letter.

## 6. Formulary and step therapy

### 6.1 Prescriber has not chosen

Reason code NON_FORMULARY means the product is off the payer's formulary. Reason code STEP_THERAPY_REQUIRED means the payer wants a step therapy alternative tried first. If the reason code is non-formulary or step therapy required, and the prescriber has not selected an alternative in writing, the next step is to request the prescriber's decision. The decision is an alternative therapy or a coverage exception. The owner is Provider Relations. The due time is 2 business days.

### 6.2 Prescriber has chosen in writing

If the prescriber has already selected an alternative in writing in the case notes, the next step is to start an alternative-therapy benefit check. The owner is the Benefits Investigation operator. The due time is 1 business day. The case field prescriber alternative in writing is the source of truth.

### 6.3 Decline sends the case here

A written member decline closes the appeal path and does not, by itself, prove which alternative the prescriber chose. When a not-medically-necessary denial has a written member decline on file, leave section 5 and use section 6.

## 7. Claim rejections and rules this procedure will not invent

### 7.1 Coordination of benefits, primary payer known

Reason code COORDINATION_OF_BENEFITS means the payer rejected the claim because another payer may be primary. If the reason code is coordination of benefits and a primary payer name is present, the next step is to resubmit the claim with the primary payer's explanation of benefits. The owner is the Benefits Investigation operator. The due time is 1 business day.

### 7.2 Coordination of benefits, primary payer missing

If the reason code is coordination of benefits and the primary payer name is missing, do not resubmit. If fewer than two member outreach attempts are logged, the next step is to request primary coverage documentation from the member. The owner is Member Advocacy. The due time is 1 business day. Do not invent a primary payer.

### 7.3 Outreach already exhausted

If the primary payer name is still missing after two or more member outreach attempts, escalate to the Member Advocacy Lead. Do not resubmit.

### 7.4 Experimental or investigational

Reason code EXPERIMENTAL_INVESTIGATIONAL means the payer denied the request as experimental or investigational. If the reason code is experimental or investigational, this procedure does not contain a next step for the denial. State-mandate differences are out of scope. Escalate to Compliance. Do not borrow a rule from another state, another member, or the not-medically-necessary path.

### 7.5 Reason code missing

If the determination is denied or the claim is rejected and the reason code is missing, do not void, adjust, resubmit, or close the case. A teammate's suggestion that the claim is a duplicate is not a reason code. Escalate to the Benefits Lead. The blocking field is the reason code.

## 8. Conflicts, confidence, and citations

### 8.1 Contradictions

If a teammate message contradicts this procedure or contradicts the case record on a material point, do not pick a winner. Quote both sides. The next step is escalation to the role that owns the contradicted rule. Leave the underlying case action undecided. Apply this section before taking a non-escalation action. A rule that already requires escalation still applies. Record the contradiction alongside that escalation.

### 8.2 Confidence

Confidence is High, Medium, or Low, and it is never a percentage. In this version, a recommendation is High when a numbered rule matches, every fact that rule needs is present in the inputs, and no unresolved conflict blocks it. An escalation is High when its trigger is fully determined. Medium is reserved for a later version in which a rule is allowed to use one uncorroborated note. This version does not emit Medium. Low is not a valid confidence for a case action. If a case action would be Low, escalate instead of recommending it.

### 8.3 No invented facts

If a fact is not in this procedure or in the case inputs, it is not available to the decision. Do not invent a denial reason, a date, an outreach attempt, a member preference, a clinical fact, or a payer policy. Do not cite a section that does not govern the facts in hand. A quote must be copied from the source.

## 9. When no rule matches

### 9.1 Silence

If no section above names a next step, do not invent one. Escalate to the Benefits Lead, say that this procedure is silent, and name the question the lead needs to answer.
