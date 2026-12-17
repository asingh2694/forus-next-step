# Rationale

## The user and the problem

The user is one Benefits Investigation operator, on one medication-access case, deciding the next step. The inputs are a procedure, the case record, the notes, and a short teammate thread. The thread is allowed to be incomplete or wrong.

That decision sits in the middle of Forus’s work: after a prescription exists, before a person starts therapy. Prior authorization, appeals, claim rejections, and the handoffs around them are repetitive, high volume, and easy to get quietly wrong. A wrong next step here is not a draft that sounds odd. It is a closed appeal window, a voided claim, or a start call on an approval whose dates were never confirmed.

## Why this was the highest-leverage cut

Operators already have prompts that work for the person who wrote them. The failure mode in the brief is that a teammate cannot tell when that prompt applies, what to feed it, or when to distrust the answer. A next-step skill is the smallest shared object that fixes that: a version, a boundary, a procedure, a schema, and a test.

I did not build a platform, a queue ranker, or an appeal-letter writer. Those are real, and they are separate skills. Letter-writing in particular should not run until someone has decided an appeal is the next step. This skill is that decision, and it is explicit about when it must stop.

## How it works, and what makes it reusable

The skill is the folder `skills/next-step/`, not the screen. `SKILL.md` says when it applies and when it does not. `prompt.v1.md` is the call wrapper and does not keep a second copy of the procedure; the skill, the SOP, and the schema are inserted together. `output.schema.json` is the only shape a result may have.

The procedure is ordered so a confident message cannot skip the gates:

1. Scope flags stop the skill. A “just do the start call” message does not override a legal hold.
2. Financial assistance and pharmacy routing are handed off. This skill does not choose a program or a pharmacy.
3. Structured fields outrank prose. An expiration written only in a note is a clue, not a date.
4. A message that contradicts the matched rule is quoted on both sides. The skill escalates and records the action it refused.
5. If no section names a step, the result is escalation under section 9.1, not a borrowed rule.

Another operator can run it because the inputs are named, the output is the same object every time, and the screen shows the version. Another team can adopt it by replacing the SOP and the labeled cases, not by inheriting someone’s chat.

Demo mode exists so the review does not depend on a key. The committed outputs are produced by the reference procedure and checked back against it. A live model, when a key is present, is held to the same schema and the same quote check. Invented quotes are not shown as a successful run.

## What stays a human decision

The skill names a step or an escalation. It does not close the case.

On an ordinary approval it does not pick the time of day or place the call. On a time-critical denial it does not know whether Clinical Review can file before the deadline. On a conflict it does not decide that the coordinator is right or that the pharmacist is right. A prescriber’s preference in Slack is not a written member decline. A hunch that a claim is a duplicate is not a reason code. An experimental denial does not inherit another state’s path.

Confidence is the word “high,” not a percentage. The procedure did not measure 0.86 of anything. High means the rule’s facts were in the inputs and the escalation trigger, when there is one, is fully determined. Medium is reserved. Low is not a way to recommend a guess.

`refused_to_guess` marks the runs where the case action itself is undecided. Run B is the example: escalation is determined; appeal versus switch is not.

## How to evaluate it

A useful answer is the labeled next step, or a labeled escalation to the right role, with quotes that exist in the sources. The Evals view reports four numbers on twelve cases:

- Pass rate: action, escalate flag, destination, and citations.
- Escalation precision and recall, so a skill that escalates everything cannot hide inside a high pass rate once the set includes ordinary cases, and a skill that never escalates fails the conflicts.
- Citation correctness: substring checks, not a model grading its own prose.

The boundaries are part of the set on purpose. Six business days is a packet. The same deadline one day later, with Christmas excluded, is five business days and an escalation. Two outreaches with no primary payer escalate. A legal hold stops before the thread is obeyed. An expiration that exists only in a note is not adopted.

A fabricated output is scored in the open and kept out of the pass rate. The harness has to be able to fail.

Operator overrides are the second loop. An override with a reason is evidence that a threshold, a signal list, or a missing input is wrong. Those decisions stay in the browser in this prototype. In production they would be the review queue for the next skill version, not training fuel taken from member data by default.

## How to introduce it and improve it

Start with one pod of Benefits Investigation operators and this one SOP, not every Operations team. Sit with them on real cases only after the skill’s refusal behavior is trusted on synthetic ones. The first success metric is not time saved. It is: on conflicts and silent rules, do operators agree the escalation was warranted, and on ordinary cases, do they accept the step without rewriting it.

Ship changes as versions. A new holiday, a new reason code, or a new contradiction signal is a changelog line, a labeled case, and a bump of `1.0.0`. Do not let a personal prompt fork become the production path.

Watch three things: override rate by action code, escalations a lead sends back as unnecessary, and citation-check failures on live runs. The first says the rule is too blunt. The second says the skill is escalating work a lead did not need. The third says a model is inventing, and those runs should not be shown as answers.

The reference signal list is deliberately narrower than the instruction to a model. The model must quote any other contradiction it can point at. The list is what the demo can be audited against. Widening the list is a versioned change with a case, not a silent prompt edit.
