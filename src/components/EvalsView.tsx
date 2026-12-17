import { Fragment, useMemo } from "react"
import { cases, labels, precomputed, sopDocument, sopText } from "../catalog"
import type { OperatorDecision } from "../decisions"
import { scorecard, scoreOutput } from "../lib/score"
import { validateSkillOutput } from "../lib/validate"
import type { SkillOutput } from "../types"

interface Props {
  decisions: OperatorDecision[]
  onOpenCase: (id: string) => void
}

export function EvalsView({ decisions, onOpenCase }: Props) {
  const card = useMemo(() => {
    const scored = labels.map((label) => {
      const record = cases[label.case_id]
      const output = precomputed[label.case_id]
      const validation = validateSkillOutput(output, record, sopDocument.sections, sopText)
      return scoreOutput(label, output, validation.problems)
    })
    return scorecard(scored)
  }, [])

  const control = useMemo(() => buildControl(), [])
  const counts = countDecisions(decisions)

  return (
    <div className="evals">
      <header className="evals-head">
        <p className="eyebrow">Evaluation · next-step 1.0.0</p>
        <h1>Does the skill do what the label says, and can it cite it?</h1>
        <p>
          Twelve labeled cases. A pass needs the action, the escalate flag, the destination, every required SOP section, and a
          clean citation check: each quote is a copy of its source. The negative control sits outside the score.
        </p>
      </header>
      <section className="metrics" aria-label="Eval metrics">
        <article data-testid="metric-pass-rate">
          <span>Pass rate</span>
          <strong>
            {card.passCount}/{card.cases.length}
          </strong>
          <p>Action and escalation match the label, and the citation check passes.</p>
        </article>
        <article data-testid="metric-precision">
          <span>Escalation precision</span>
          <strong>{formatRatio(card.escalation.precision)}</strong>
          <p>
            {card.escalation.truePositive} of {card.escalation.truePositive + card.escalation.falsePositive} recommended
            escalations were labeled escalate.
          </p>
        </article>
        <article data-testid="metric-recall">
          <span>Escalation recall</span>
          <strong>{formatRatio(card.escalation.recall)}</strong>
          <p>
            {card.escalation.truePositive} of {card.escalation.truePositive + card.escalation.falseNegative} labeled
            escalations were recommended.
          </p>
        </article>
        <article data-testid="metric-citation">
          <span>Citation correctness</span>
          <strong>
            {card.citationCorrect}/{card.cases.length}
          </strong>
          <p>Quotes are substrings of the cited SOP section, note, message, or field. Required sections are present.</p>
        </article>
      </section>

      <div className="table-wrap">
        <table>
          <thead>
            <tr>
              <th>Case</th>
              <th>Expected</th>
              <th>Actual</th>
              <th>Outcome</th>
              <th>Citations</th>
            </tr>
          </thead>
          <tbody>
            {card.cases.map((item, index) => {
              const previous = card.cases[index - 1]
              const showGroup = !previous || previous.label.group !== item.label.group
              return (
                <Fragment key={item.label.case_id}>
                  {showGroup ? (
                    <tr className="group-row">
                      <td colSpan={5}>{item.label.group === "operator" ? "Operator cases" : "Rule boundaries"}</td>
                    </tr>
                  ) : null}
                  <tr>
                    <td>
                      <button type="button" className="linkish" onClick={() => onOpenCase(item.label.case_id)}>
                        {item.label.case_id}
                      </button>
                      <span className="cell-note">{item.label.note}</span>
                    </td>
                    <td>
                      {item.label.expected_action}
                      <span className="cell-note">{item.label.expected_escalate ? `Escalate · ${item.label.expected_escalate_to}` : "Do not escalate"}</span>
                    </td>
                    <td>
                      {item.output.recommended_next_step.action_code}
                      <span className="cell-note">
                        {item.output.escalation.escalate ? `Escalate · ${item.output.escalation.escalate_to}` : "Do not escalate"}
                      </span>
                    </td>
                    <td className={item.outcomePass ? "pass" : "fail"}>{item.outcomePass ? "Pass" : "Fail"}</td>
                    <td className={item.citationPass ? "pass" : "fail"}>{item.citationPass ? "Pass" : "Fail"}</td>
                  </tr>
                </Fragment>
              )
            })}
          </tbody>
        </table>
      </div>

      <section className="control">
        <p className="eyebrow">Harness check · not a skill result</p>
        <h2>The scorer fails a fabricated output.</h2>
        <p>
          This fixture takes Example A and invents a clinical claim, cites a section that does not exist, and flips the action to
          escalate. It is excluded from the pass rate.
        </p>
        <p className={control.ok ? "pass" : "fail"}>{control.ok ? "Unexpected pass" : "Rejected, as it should be."}</p>
        <ul>
          {control.problems.map((problem) => (
            <li key={problem}>{problem}</li>
          ))}
        </ul>
      </section>

      <section className="feedback">
        <h2>Operator decisions in this browser</h2>
        <p className="quiet">
          {counts.total === 0
            ? "None yet. Accept, override, and escalate on a case are the feedback signal for the next version."
            : `${counts.total} logged · ${counts.accept} accepted · ${counts.override} overridden · ${counts.escalate} escalated by the operator.`}
        </p>
        {decisions.length > 0 ? (
          <ul className="decision-log">
            {decisions.map((item) => (
              <li key={item.id}>
                <strong>{item.case_id}</strong>
                <span>{item.decision}</span>
                <span>{item.override_action || item.recommended_action}</span>
                <span>{item.reason || "No note"}</span>
              </li>
            ))}
          </ul>
        ) : null}
      </section>
    </div>
  )
}

function buildControl(): { ok: boolean; problems: string[] } {
  const record = cases["MBX-10482"]
  const good = precomputed["MBX-10482"]
  const bad: SkillOutput = {
    ...good,
    recommended_next_step: { ...good.recommended_next_step, action_code: "ESCALATE" },
    escalation: {
      escalate: true,
      reason: "Invented.",
      escalate_to: "Benefits Lead",
      question_for_human: "Why?",
    },
    sop_citations: [
      {
        section_id: "9.9",
        heading: "Not a section",
        quote: "The member has stage IV disease",
        why_relevant: "This sentence is not in the SOP or the case.",
      },
    ],
  }
  const validation = validateSkillOutput(bad, record, sopDocument.sections, sopText)
  const label = labels.find((item) => item.case_id === "MBX-10482")!
  const scored = scoreOutput(label, bad, validation.problems)
  return { ok: scored.outcomePass && scored.citationPass, problems: scored.problems }
}

function formatRatio(value: number | null): string {
  if (value === null) return "n/a"
  return value.toFixed(2)
}

function countDecisions(decisions: OperatorDecision[]) {
  return {
    total: decisions.length,
    accept: decisions.filter((item) => item.decision === "accept").length,
    override: decisions.filter((item) => item.decision === "override").length,
    escalate: decisions.filter((item) => item.decision === "escalate").length,
  }
}
