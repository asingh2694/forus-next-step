import { useEffect, useState } from "react"
import type { OperatorDecision } from "../decisions"
import type { SkillOutput } from "../types"

export interface ShownRun {
  output: SkillOutput
  note: string
  problems: string[]
}

interface Props {
  run: ShownRun
  decisions: OperatorDecision[]
  onFocus: (sourceId: string) => void
  onDecision: (decision: OperatorDecision) => void
}

export function ResultPanel({ run, decisions, onFocus, onDecision }: Props) {
  const { output } = run
  const [choice, setChoice] = useState<"accept" | "override" | "escalate" | "">("")
  const [reason, setReason] = useState("")
  const [overrideAction, setOverrideAction] = useState("")
  const [saved, setSaved] = useState(false)
  const prior = decisions.find((item) => item.case_id === output.case_id)

  useEffect(() => {
    setChoice("")
    setReason("")
    setOverrideAction("")
    setSaved(false)
  }, [output.case_id])

  const reasonRequired = choice === "override" || choice === "escalate"
  const ready =
    choice !== "" &&
    (!reasonRequired || reason.trim().length > 0) &&
    (choice !== "override" || overrideAction.trim().length > 0)

  function submit() {
    if (!ready || !choice) return
    onDecision({
      id: crypto.randomUUID(),
      at: new Date().toISOString(),
      case_id: output.case_id,
      skill_version: output.skill_version,
      recommended_action: output.recommended_next_step.action_code,
      decision: choice,
      reason: reason.trim(),
      override_action: choice === "override" ? overrideAction.trim() : "",
    })
    setSaved(true)
  }

  const citations = groupCitations(output)
  const escalating = output.escalation.escalate

  return (
    <div className="result" data-testid="skill-result">
      <p className="result-note">{run.note}</p>
      {run.problems.length > 0 ? (
        <ul className="problems">
          {run.problems.map((problem) => (
            <li key={problem}>{problem}</li>
          ))}
        </ul>
      ) : null}

      <section className="rec">
        <p className="eyebrow">Recommended next step</p>
        <h2>{output.recommended_next_step.action_label}</h2>
        <p>{output.recommended_next_step.summary}</p>
        <dl className="rec-meta">
          <div>
            <dt>Owner</dt>
            <dd>{output.recommended_next_step.owner_role}</dd>
          </div>
          <div>
            <dt>Due</dt>
            <dd>{output.recommended_next_step.due_within ?? "—"}</dd>
          </div>
          <div>
            <dt>Confidence</dt>
            <dd className="confidence">{output.confidence}</dd>
          </div>
        </dl>
        <p className="why">{output.confidence_rationale}</p>
        <p className="code">
          {output.recommended_next_step.action_code}
          {output.refused_to_guess ? " · refused to guess the case action" : ""}
        </p>
      </section>

      <section
        className={escalating ? "escalate is-yes" : "escalate is-no"}
        data-testid="escalation-card"
      >
        <p className="eyebrow">{escalating ? "Escalate" : "No escalation"}</p>
        <h3>{escalating ? output.escalation.escalate_to : "The procedure names the step."}</h3>
        <p>{output.escalation.reason}</p>
        {output.escalation.question_for_human ? (
          <blockquote>{output.escalation.question_for_human}</blockquote>
        ) : null}
      </section>

      {output.blocked_sop_path ? (
        <section className="blocked">
          <p className="eyebrow">Not chosen</p>
          <h3>{output.blocked_sop_path.action_label}</h3>
          <p>
            SOP {output.blocked_sop_path.section_id} would have been {output.blocked_sop_path.action_code}.{" "}
            {output.blocked_sop_path.why_blocked}
          </p>
        </section>
      ) : null}

      {output.conflicts.length > 0 ? (
        <section className="block">
          <h3>Conflicts</h3>
          {output.conflicts.map((conflict) => (
            <article key={conflict.id} className="conflict">
              <p>{conflict.description}</p>
              <div className="sides">
                <Side side={conflict.source_a} onFocus={onFocus} />
                <Side side={conflict.source_b} onFocus={onFocus} />
              </div>
            </article>
          ))}
        </section>
      ) : (
        <p className="quiet">No conflict between the SOP, the case fields, and the thread.</p>
      )}

      <section className="block">
        <h3>Missing information</h3>
        {output.missing_information.length === 0 ? (
          <p className="quiet">Nothing the matched rule needs is missing.</p>
        ) : (
          <ul className="gaps">
            {output.missing_information.map((item) => (
              <li key={item.field}>
                <span className={item.blocking ? "pill is-block" : "pill"}>{item.blocking ? "Blocking" : "Not blocking"}</span>
                <strong>{item.field}</strong>
                <span>{item.why_needed}</span>
              </li>
            ))}
          </ul>
        )}
      </section>

      {output.could_not_determine.length > 0 ? (
        <section className="block">
          <h3>Could not determine</h3>
          <ul>
            {output.could_not_determine.map((item) => (
              <li key={item}>{item}</li>
            ))}
          </ul>
        </section>
      ) : null}

      <section className="block human">
        <h3>Human must decide</h3>
        <ul>
          {output.human_must_decide.map((item) => (
            <li key={item}>{item}</li>
          ))}
        </ul>
      </section>

      {output.calculations.length > 0 ? (
        <section className="block">
          <h3>Count</h3>
          {output.calculations.map((item) => (
            <p key={item.name}>
              <strong>
                {item.name.replaceAll("_", " ")}: {item.value}
              </strong>
              <span className="why">{item.basis}</span>
            </p>
          ))}
        </section>
      ) : null}

      <section className="block">
        <h3>SOP cited</h3>
        {citations.map((group) => (
          <div key={group.id} className="cite-group">
            <button type="button" className="linkish" onClick={() => onFocus(`sop:${group.id}`)}>
              §{group.id} · {group.heading}
            </button>
            {group.quotes.map((quote) => (
              <blockquote key={quote.quote}>
                {quote.quote}
                <span>{quote.why}</span>
              </blockquote>
            ))}
          </div>
        ))}
      </section>

      <section className="block">
        <h3>Evidence used</h3>
        <ul className="evidence">
          {output.evidence.map((item) => (
            <li key={`${item.source_id}-${item.quote}`}>
              <button type="button" className="linkish" onClick={() => onFocus(item.source_id)}>
                {sourceLabel(item.source_type, item.source_id)}
              </button>
              <q>{item.quote}</q>
              <span>{item.supports}</span>
            </li>
          ))}
        </ul>
      </section>

      <details className="fold">
        <summary>How the procedure got here</summary>
        <ol>
          {output.trace.map((step) => (
            <li key={step}>{step}</li>
          ))}
        </ol>
      </details>

      <details className="fold">
        <summary>Read, not used as evidence ({output.seen_but_not_used.length})</summary>
        {output.seen_but_not_used.length === 0 ? (
          <p className="quiet">Every note and message was cited.</p>
        ) : (
          <ul>
            {output.seen_but_not_used.map((item) => (
              <li key={item.source_id}>
                <button type="button" className="linkish" onClick={() => onFocus(item.source_id)}>
                  {item.source_id}
                </button>
                <span>{item.reason}</span>
              </li>
            ))}
          </ul>
        )}
      </details>

      <section className="decision" data-testid="decision-box">
        <p className="eyebrow">Your decision</p>
        <h3>The skill does not close the case.</h3>
        <p className="why">Accept, override, or escalate. The reason is kept in this browser as a feedback signal.</p>
        {prior ? (
          <p className="prior">
            Last logged: {prior.decision}
            {prior.override_action ? ` · ${prior.override_action}` : ""}
            {prior.reason ? ` · ${prior.reason}` : ""}
          </p>
        ) : null}
        <div className="segment" role="group" aria-label="Decision">
          {(
            [
              ["accept", "Accept"],
              ["override", "Override"],
              ["escalate", "Escalate"],
            ] as const
          ).map(([id, label]) => (
            <button key={id} type="button" aria-pressed={choice === id} onClick={() => setChoice(id)}>
              {label}
            </button>
          ))}
        </div>
        {choice === "override" ? (
          <label className="field">
            What will you do instead?
            <input value={overrideAction} onChange={(event) => setOverrideAction(event.target.value)} />
          </label>
        ) : null}
        <label className="field">
          {reasonRequired ? "Reason" : "Note, optional"}
          <textarea value={reason} rows={3} onChange={(event) => setReason(event.target.value)} />
        </label>
        <button type="button" className="primary" disabled={!ready} onClick={submit}>
          Log decision
        </button>
        {saved ? <p className="saved">Logged. It stays in this browser.</p> : null}
        <p className="code">
          Skill {output.skill_version} · SOP {output.sop_id} {output.sop_version} · read {output.inputs_reviewed.note_count} notes
          and {output.inputs_reviewed.message_count} messages
        </p>
      </section>
    </div>
  )
}

function Side({
  side,
  onFocus,
}: {
  side: SkillOutput["conflicts"][number]["source_a"]
  onFocus: (id: string) => void
}) {
  return (
    <button type="button" className="side" onClick={() => onFocus(side.id)}>
      <span>{side.label}</span>
      <q>{side.quote}</q>
    </button>
  )
}

function groupCitations(output: SkillOutput): { id: string; heading: string; quotes: { quote: string; why: string }[] }[] {
  const groups: { id: string; heading: string; quotes: { quote: string; why: string }[] }[] = []
  for (const citation of output.sop_citations) {
    let group = groups.find((item) => item.id === citation.section_id)
    if (!group) {
      group = { id: citation.section_id, heading: citation.heading, quotes: [] }
      groups.push(group)
    }
    group.quotes.push({ quote: citation.quote, why: citation.why_relevant })
  }
  return groups
}

function sourceLabel(type: string, id: string): string {
  if (type === "case_field") return id.replace("field:", "Field · ")
  if (type === "case_note") return `Note · ${id}`
  return `Message · ${id}`
}
