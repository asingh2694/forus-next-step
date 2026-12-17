import { useEffect, useMemo, useState } from "react"
import { caseById, cases, examples, labels, precomputed, queueIds, sopDocument } from "../catalog"
import type { OperatorDecision } from "../decisions"
import { caseTypeLabel, determinationLabel, drugLabel, formatDay, formatWhen, markQuotes } from "../format"
import { runNextStep } from "../lib/runNextStep"
import { draftToCase, emptyPaste, type PasteDraft } from "../paste"
import type { CaseRecord, SkillOutput } from "../types"
import { ResultPanel, type ShownRun } from "./ResultPanel"

interface Props {
  caseId: string
  customCases: Record<string, CaseRecord>
  demoMode: boolean
  modelConfigured: boolean
  decisions: OperatorDecision[]
  onOpenCase: (id: string) => void
  onSaveCustom: (record: CaseRecord) => void
  onDecision: (decision: OperatorDecision) => void
}

const boundaryIds = labels.filter((label) => label.group === "boundary").map((label) => label.case_id)

export function Workbench({
  caseId,
  customCases,
  demoMode,
  modelConfigured,
  decisions,
  onOpenCase,
  onSaveCustom,
  onDecision,
}: Props) {
  const [runs, setRuns] = useState<Record<string, ShownRun>>({})
  const [running, setRunning] = useState(false)
  const [highlight, setHighlight] = useState<string | null>(null)
  const [pasting, setPasting] = useState(false)
  const [draft, setDraft] = useState<PasteDraft>(emptyPaste)
  const [pasteError, setPasteError] = useState("")
  const record = caseById(caseId, customCases)
  const run = record ? runs[record.id] : undefined

  const [rulesOpen, setRulesOpen] = useState(boundaryIds.includes(caseId))
  useEffect(() => {
    if (boundaryIds.includes(caseId)) setRulesOpen(true)
  }, [caseId])

  async function execute(target: CaseRecord) {
    setRunning(true)
    setHighlight(null)
    const reference = runNextStep(target, sopDocument.sections)
    const fixture = precomputed[target.id]
    const fallback = fixture ?? reference
    window.setTimeout(() => {
      void finish(target, reference, fixture, fallback)
    }, 240)
  }

  async function finish(
    target: CaseRecord,
    reference: SkillOutput,
    fixture: SkillOutput | undefined,
    fallback: SkillOutput,
  ) {
    try {
      if (!demoMode && modelConfigured) {
        const response = await fetch("/api/run", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ case: target }),
        })
        const body = (await response.json()) as { ok?: boolean; output?: SkillOutput; problems?: string[] }
        if (body.ok && body.output) {
          setRuns((current) => ({
            ...current,
            [target.id]: {
              output: body.output as SkillOutput,
              problems: [],
              note: "Live model output for next-step 1.0.0. Shown only after the citation check passed.",
            },
          }))
        } else {
          setRuns((current) => ({
            ...current,
            [target.id]: {
              output: fallback,
              problems: body.problems ?? ["The live run did not return a result."],
              note: "The live run was rejected. The reference output is shown so the case is not blank.",
            },
          }))
        }
      } else {
        const drifted = Boolean(fixture) && JSON.stringify(fixture) !== JSON.stringify(reference)
        setRuns((current) => ({
          ...current,
          [target.id]: {
            output: fallback,
            problems: drifted ? ["Committed output and the reference procedure disagree. Showing the committed output."] : [],
            note: fixture
              ? demoMode
                ? "Committed reference output · next-step 1.0.0 · no model call."
                : "No model key is configured. Showing the committed reference output."
              : "Reference procedure on this pasted case · next-step 1.0.0 · no model call.",
          },
        }))
      }
    } catch (error) {
      setRuns((current) => ({
        ...current,
        [target.id]: {
          output: fallback,
          problems: [error instanceof Error ? error.message : "Run failed."],
          note: "The run failed. Showing the reference output so the case is not blank.",
        },
      }))
    } finally {
      setRunning(false)
    }
  }

  function focusSource(sourceId: string) {
    setHighlight(sourceId)
    setPasting(false)
    window.requestAnimationFrame(() => {
      document.querySelector(`[data-source="${CSS.escape(sourceId)}"]`)?.scrollIntoView({ block: "center", behavior: "smooth" })
    })
  }

  function submitPaste() {
    const built = draftToCase(draft)
    if ("error" in built) {
      setPasteError(built.error)
      return
    }
    setPasteError("")
    onSaveCustom(built.record)
    setPasting(false)
    onOpenCase(built.record.id)
    void execute(built.record)
  }

  return (
    <div className="workspace">
      <aside className="queue">
        <div className="who">
          <strong>Alex Moreno</strong>
          <span>Benefits Investigation</span>
          <span>Working date {formatDay("2026-12-17")}</span>
        </div>
        <p className="queue-label">Operator queue</p>
        <ul>
          {queueIds.map((id) => (
            <QueueButton key={id} id={id} record={cases[id]} active={!pasting && caseId === id} example={examples[id]} onOpen={onOpenCase} />
          ))}
        </ul>
        <details
          className="boundary"
          open={rulesOpen}
          onToggle={(event) => setRulesOpen((event.currentTarget as HTMLDetailsElement).open)}
        >
          <summary>Rule checks</summary>
          <ul>
            {boundaryIds.map((id) => (
              <QueueButton key={id} id={id} record={cases[id]} active={!pasting && caseId === id} onOpen={onOpenCase} />
            ))}
          </ul>
        </details>
        {Object.values(customCases).length > 0 ? (
          <>
            <p className="queue-label">Pasted this session</p>
            <ul>
              {Object.values(customCases).map((item) => (
                <QueueButton key={item.id} id={item.id} record={item} active={!pasting && caseId === item.id} onOpen={onOpenCase} />
              ))}
            </ul>
          </>
        ) : null}
        <button type="button" className="ghost queue-paste" onClick={() => setPasting(true)}>
          Paste a case
        </button>
      </aside>

      <main className="case-col">
        {pasting ? (
          <PasteForm draft={draft} error={pasteError} onChange={setDraft} onSubmit={submitPaste} onCancel={() => setPasting(false)} />
        ) : record ? (
          <CaseFile record={record} output={run?.output} highlight={highlight} />
        ) : (
          <p className="empty">That case is not in this session. Pick one from the queue.</p>
        )}
      </main>

      <aside className="result-col">
        <div className="result-toolbar">
          <button
            type="button"
            className="primary"
            data-testid="run-skill"
            disabled={!record || running || pasting}
            onClick={() => record && void execute(record)}
          >
            {running ? "Running…" : run ? "Run again" : "Run skill"}
          </button>
          <span className="sop-chip">OPS-SOP-041 · 3.4</span>
        </div>
        {running ? <p className="running">Checking scope, fields, and the thread.</p> : null}
        {pasting ? (
          <div className="result-empty">
            <p className="eyebrow">Pasted case</p>
            <h2>Run it from the form.</h2>
            <p>The previous case’s result is hidden so it is not read as the answer for the case you are typing.</p>
          </div>
        ) : run && record ? (
          <ResultPanel run={run} decisions={decisions} onFocus={focusSource} onDecision={onDecision} />
        ) : !running ? (
          <div className="result-empty">
            <p className="eyebrow">Waiting for a run</p>
            <h2>The skill has not been run on this case.</h2>
            <p>It cites the SOP or it escalates. It does not fill a blank field from a note, and it does not pick a winner when the thread disagrees.</p>
          </div>
        ) : null}
      </aside>
    </div>
  )
}

function QueueButton({
  id,
  record,
  active,
  example,
  onOpen,
}: {
  id: string
  record: CaseRecord
  active: boolean
  example?: string
  onOpen: (id: string) => void
}) {
  return (
    <li>
      <button type="button" className={active ? "queue-item is-selected" : "queue-item"} data-testid={`case-${id}`} aria-pressed={active} onClick={() => onOpen(id)}>
        <span className="qid">
          {id}
          {example ? <em>Example {example}</em> : null}
        </span>
        <span className="qtitle">{record.title}</span>
        <span className="qmeta">
          {record.member.display_name} · {drugLabel(record)} · {determinationLabel(record.determination)}
        </span>
      </button>
    </li>
  )
}

function CaseFile({ record, output, highlight }: { record: CaseRecord; output?: SkillOutput; highlight: string | null }) {
  const quotes = useMemo(() => collectQuotes(output), [output])
  return (
    <article className="case-file">
      <header className="case-head">
        <p className="eyebrow">
          {record.id}
          {examples[record.id] ? ` · Example ${examples[record.id]}` : ""}
        </p>
        <h1>{record.title}</h1>
        <p className="case-who">
          {record.member.display_name} · {record.member.state} · {drugLabel(record)} · {record.payer.name}
        </p>
        <p className="code">As of {formatWhen(record.as_of)} · {caseTypeLabel(record.case_type)} · {record.status}</p>
      </header>
      <section className="facts" aria-label="Case fields">
        {factRows(record).map((fact) => (
          <div key={fact.id} data-source={fact.id} className={classNames(highlight === fact.id && "is-hot", fact.missing && "is-missing")}>
            <span>{fact.label}</span>
            <strong>{renderQuoted(fact.value, quotes[fact.id] ?? [])}</strong>
          </div>
        ))}
      </section>
      <section>
        <h2>Team thread</h2>
        {record.messages.length === 0 ? <p className="quiet">No teammate messages.</p> : null}
        {record.messages.map((message) => (
          <article key={message.id} data-source={message.id} className={classNames("bubble", highlight === message.id && "is-hot")}>
            <header>
              <strong>{message.author}</strong>
              <span>{message.role}</span>
              <time dateTime={message.at}>{formatWhen(message.at)}</time>
            </header>
            <p>{renderQuoted(message.text, quotes[message.id] ?? [])}</p>
          </article>
        ))}
      </section>
      <section>
        <h2>Case notes</h2>
        {record.notes.length === 0 ? <p className="quiet">No notes.</p> : null}
        {record.notes.map((note) => (
          <article key={note.id} data-source={note.id} className={classNames("note", highlight === note.id && "is-hot")}>
            <header>
              <strong>{note.author}</strong>
              <span>{note.role}</span>
              <time dateTime={note.at}>{formatWhen(note.at)}</time>
            </header>
            <p>{renderQuoted(note.text, quotes[note.id] ?? [])}</p>
          </article>
        ))}
      </section>
      <section className="sop">
        <h2>OPS-SOP-041 · version 3.4</h2>
        <p className="quiet">Synthetic procedure. Not a production Forus policy.</p>
        {sopDocument.sections.filter((section) => section.text.length > 0).map((section) => (
          <article key={section.id} data-source={`sop:${section.id}`} className={classNames("sop-section", highlight === `sop:${section.id}` && "is-hot")}>
            <h3>
              <span>{section.id}</span>
              {section.heading}
            </h3>
            {section.text ? <p>{renderQuoted(section.text, quotes[`sop:${section.id}`] ?? [])}</p> : null}
          </article>
        ))}
      </section>
    </article>
  )
}

function factRows(record: CaseRecord): { id: string; label: string; value: string; missing?: boolean }[] {
  return [
    { id: "field:case_type", label: "Case type", value: caseTypeLabel(record.case_type) },
    { id: "field:determination", label: "Determination", value: determinationLabel(record.determination) },
    {
      id: "field:reason_code",
      label: "Reason code",
      value: record.reason_code ?? (record.determination === "denied" || record.determination === "rejected" ? "Missing" : "—"),
      missing: !record.reason_code && (record.determination === "denied" || record.determination === "rejected"),
    },
    {
      id: "field:approval_expiration",
      label: "Approval expiration",
      value: record.approval_expiration ?? (record.determination === "approved" ? "Missing" : "—"),
      missing: record.determination === "approved" && !record.approval_expiration,
    },
    { id: "field:appeal_deadline", label: "Appeal deadline", value: record.appeal_deadline ?? "—" },
    {
      id: "field:written_member_decline_on_file",
      label: "Written decline",
      value: record.written_member_decline_on_file ? "On file" : "Not on file",
    },
    { id: "field:outreach_count", label: "Outreach attempts", value: String(record.outreach_attempts.length) },
    {
      id: "field:primary_payer_name",
      label: "Primary payer",
      value: record.primary_payer_name ?? (record.reason_code === "COORDINATION_OF_BENEFITS" ? "Missing" : "—"),
      missing: record.reason_code === "COORDINATION_OF_BENEFITS" && !record.primary_payer_name,
    },
    { id: "field:dispensing_pharmacy", label: "Dispensing pharmacy", value: record.dispensing_pharmacy ?? "—" },
    { id: "field:member_state", label: "Member state", value: record.member.state },
    { id: "field:hold_flags", label: "Scope flags", value: record.hold_flags.length ? record.hold_flags.join(", ") : "None" },
    ...(record.member.preferred_phone
      ? [{ id: "field:phone", label: "Phone", value: record.member.preferred_phone }]
      : []),
  ]
}

function collectQuotes(output?: SkillOutput): Record<string, string[]> {
  const map: Record<string, string[]> = {}
  const add = (id: string, quote: string) => {
    if (!quote) return
    map[id] = map[id] ?? []
    if (!map[id].includes(quote)) map[id].push(quote)
  }
  if (!output) return map
  for (const item of output.evidence) add(item.source_id, item.quote)
  for (const citation of output.sop_citations) add(`sop:${citation.section_id}`, citation.quote)
  for (const conflict of output.conflicts) {
    add(conflict.source_a.id, conflict.source_a.quote)
    add(conflict.source_b.id, conflict.source_b.quote)
  }
  return map
}

function renderQuoted(text: string, quotes: string[]) {
  return markQuotes(text, quotes).map((part, index) =>
    typeof part === "string" ? <span key={index}>{part}</span> : <mark key={index}>{part.quote}</mark>,
  )
}

function classNames(...items: Array<string | false | undefined>): string {
  return items.filter(Boolean).join(" ")
}

function PasteForm({
  draft,
  error,
  onChange,
  onSubmit,
  onCancel,
}: {
  draft: PasteDraft
  error: string
  onChange: (draft: PasteDraft) => void
  onSubmit: () => void
  onCancel: () => void
}) {
  function set<K extends keyof PasteDraft>(key: K, value: PasteDraft[K]) {
    onChange({ ...draft, [key]: value })
  }
  return (
    <form
      className="paste"
      onSubmit={(event) => {
        event.preventDefault()
        onSubmit()
      }}
    >
      <p className="eyebrow">Pasted case</p>
      <h1>Run the skill on inputs that are not in the queue.</h1>
      <p className="quiet">Fictional data only. Notes and messages use “Name — Role: text”, with a blank line between entries.</p>
      {error ? <p className="form-error">{error}</p> : null}
      <div className="form-grid">
        <label>
          Case id
          <input value={draft.id} onChange={(event) => set("id", event.target.value)} />
        </label>
        <label>
          Member name
          <input value={draft.member} onChange={(event) => set("member", event.target.value)} />
        </label>
        <label>
          State
          <input value={draft.state} onChange={(event) => set("state", event.target.value)} />
        </label>
        <label>
          Phone
          <input value={draft.phone} onChange={(event) => set("phone", event.target.value)} />
        </label>
        <label>
          Drug
          <input value={draft.drug} onChange={(event) => set("drug", event.target.value)} />
        </label>
        <label>
          Strength
          <input value={draft.strength} onChange={(event) => set("strength", event.target.value)} />
        </label>
        <label>
          Payer
          <input value={draft.payer} onChange={(event) => set("payer", event.target.value)} />
        </label>
        <label>
          Case type
          <select value={draft.caseType} onChange={(event) => set("caseType", event.target.value as PasteDraft["caseType"])}>
            <option value="prior_auth">Prior authorization</option>
            <option value="appeal">Appeal</option>
            <option value="claim_rejection">Claim rejection</option>
            <option value="coverage_exception">Coverage exception</option>
            <option value="financial_assistance">Financial assistance</option>
            <option value="pharmacy_routing">Pharmacy routing</option>
          </select>
        </label>
        <label>
          Determination
          <select value={draft.determination} onChange={(event) => set("determination", event.target.value as PasteDraft["determination"])}>
            <option value="approved">Approved</option>
            <option value="denied">Denied</option>
            <option value="rejected">Rejected</option>
            <option value="pending">Pending</option>
            <option value="unknown">Unknown</option>
          </select>
        </label>
        <label>
          Reason code
          <select value={draft.reasonCode} onChange={(event) => set("reasonCode", event.target.value)}>
            <option value="">None</option>
            <option value="NOT_MEDICALLY_NECESSARY">NOT_MEDICALLY_NECESSARY</option>
            <option value="NON_FORMULARY">NON_FORMULARY</option>
            <option value="STEP_THERAPY_REQUIRED">STEP_THERAPY_REQUIRED</option>
            <option value="COORDINATION_OF_BENEFITS">COORDINATION_OF_BENEFITS</option>
            <option value="EXPERIMENTAL_INVESTIGATIONAL">EXPERIMENTAL_INVESTIGATIONAL</option>
          </select>
        </label>
        <label>
          Approval expiration
          <input type="date" value={draft.approvalExpiration} onChange={(event) => set("approvalExpiration", event.target.value)} />
        </label>
        <label>
          Appeal deadline
          <input type="date" value={draft.appealDeadline} onChange={(event) => set("appealDeadline", event.target.value)} />
        </label>
        <label>
          Primary payer
          <input value={draft.primaryPayer} onChange={(event) => set("primaryPayer", event.target.value)} />
        </label>
        <label>
          Outreach attempts
          <input value={draft.outreachCount} onChange={(event) => set("outreachCount", event.target.value)} />
        </label>
        <label>
          Dispensing pharmacy
          <input value={draft.pharmacy} onChange={(event) => set("pharmacy", event.target.value)} />
        </label>
        <label>
          As of
          <input value={draft.asOf} onChange={(event) => set("asOf", event.target.value)} />
        </label>
        <label>
          Scope flag
          <select value={draft.hold} onChange={(event) => set("hold", event.target.value)}>
            <option value="">None</option>
            <option value="legal_hold">Legal hold</option>
            <option value="medical_emergency">Medical emergency</option>
            <option value="adverse_event">Adverse event</option>
            <option value="controlled_substance_early_refill">Controlled-substance early refill</option>
          </select>
        </label>
      </div>
      <label className="check">
        <input type="checkbox" checked={draft.decline} onChange={(event) => set("decline", event.target.checked)} />
        Written member decline is on file
      </label>
      <label className="check">
        <input type="checkbox" checked={draft.prescriberAlternative} onChange={(event) => set("prescriberAlternative", event.target.checked)} />
        Prescriber alternative is in writing
      </label>
      <label className="check">
        <input type="checkbox" checked={draft.recentOutreach} onChange={(event) => set("recentOutreach", event.target.checked)} />
        Most recent outreach was within 48 hours
      </label>
      <label className="field">
        Notes
        <textarea rows={5} value={draft.notes} placeholder={"Priya Raman — Benefits Investigation: Approval is on file. No start call is logged."} onChange={(event) => set("notes", event.target.value)} />
      </label>
      <label className="field">
        Messages
        <textarea rows={5} value={draft.messages} placeholder={"Jonah Ellis — Access coordinator: Don't appeal. Close the denial."} onChange={(event) => set("messages", event.target.value)} />
      </label>
      <div className="form-actions">
        <button type="submit" className="primary">
          Run pasted case
        </button>
        <button type="button" className="ghost" onClick={onCancel}>
          Cancel
        </button>
      </div>
    </form>
  )
}
