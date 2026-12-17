import Ajv from "ajv"
import { canonicalFieldQuote } from "./fields"
import type { CaseRecord, SkillOutput, SopSection } from "../types"
import schema from "../../skills/next-step/output.schema.json"

const ajv = new Ajv({ allErrors: true, strict: false })
const validateSchema = ajv.compile(schema)

const DATE = /\d{4}-\d{2}-\d{2}/g
const BANNED = [/\bstage\s+[0-9ivx]+\b/i, /\bdiagnos/i, /\bcancer\b/i, /\bssn\b/i, /\bmrn\b/i, /\bdate of birth\b/i]

export interface Validation {
  ok: boolean
  problems: string[]
}

export function validateSkillOutput(
  output: unknown,
  record: CaseRecord,
  sections: SopSection[],
  sopText: string,
): Validation {
  const problems: string[] = []
  if (!validateSchema(output)) {
    for (const error of validateSchema.errors ?? []) {
      problems.push(`Schema: ${error.instancePath || "/"} ${error.message ?? "invalid"}`)
    }
    return { ok: false, problems }
  }

  const skill = output as unknown as SkillOutput
  if (skill.case_id !== record.id) problems.push(`case_id is ${skill.case_id}, expected ${record.id}`)
  if (skill.confidence !== "high") {
    problems.push(`Version 1.0.0 does not emit confidence ${skill.confidence}. Escalate instead of guessing.`)
  }
  if (skill.skill_version !== "1.0.0") problems.push(`skill_version ${skill.skill_version} is not 1.0.0`)

  const byId = new Map(sections.map((section) => [section.id, section]))
  if (skill.sop_citations.length === 0) problems.push("No SOP section was cited.")

  for (const citation of skill.sop_citations) {
    const section = byId.get(citation.section_id)
    if (!section) {
      problems.push(`Cited section ${citation.section_id} is not in the SOP.`)
      continue
    }
    if (citation.heading !== section.heading) {
      problems.push(`Heading for §${citation.section_id} does not match the SOP.`)
    }
    if (!section.text.includes(citation.quote)) {
      problems.push(`Quote is not in §${citation.section_id}: "${citation.quote}"`)
    }
  }

  for (const item of skill.evidence) {
    if (item.source_type === "case_field") {
      const expected = canonicalFieldQuote(record, item.source_id)
      if (expected === null) problems.push(`Unknown field source ${item.source_id}`)
      else if (expected !== item.quote) problems.push(`Field quote does not match ${item.source_id}`)
      continue
    }
    const pool = item.source_type === "case_note" ? record.notes : record.messages
    const source = pool.find((entry) => entry.id === item.source_id)
    if (!source) problems.push(`Evidence source ${item.source_id} is not on the case.`)
    else if (!source.text.includes(item.quote)) {
      problems.push(`Evidence quote is not in ${item.source_id}`)
    }
  }

  for (const conflict of skill.conflicts) {
    problems.push(...sideProblems(conflict.source_a, record, byId))
    problems.push(...sideProblems(conflict.source_b, record, byId))
  }

  const blob = JSON.stringify(skill)
  for (const pattern of BANNED) {
    if (pattern.test(blob)) problems.push(`Output contains disallowed clinical or identifier language (${pattern}).`)
  }

  const allowed = new Set<string>()
  const collect = (text: string) => {
    for (const match of text.match(DATE) ?? []) allowed.add(match)
  }
  collect(JSON.stringify(record))
  collect(sopText)
  for (const date of new Set(blob.match(DATE) ?? [])) {
    if (!allowed.has(date)) problems.push(`Date ${date} is not in the case or the SOP.`)
  }

  if (skill.escalation.escalate && !skill.escalation.escalate_to) {
    problems.push("escalate is true and escalate_to is empty.")
  }
  if (!skill.escalation.escalate && skill.escalation.escalate_to) {
    problems.push("escalate is false and escalate_to is set.")
  }
  if (skill.human_must_decide.length === 0) problems.push("human_must_decide is empty.")

  return { ok: problems.length === 0, problems }
}

function sideProblems(
  side: SkillOutput["conflicts"][number]["source_a"],
  record: CaseRecord,
  sections: Map<string, SopSection>,
): string[] {
  if (side.kind === "sop") {
    const id = side.id.replace(/^sop:/, "")
    const section = sections.get(id)
    if (!section) return [`Conflict cites missing SOP section ${id}`]
    if (!section.text.includes(side.quote)) return [`Conflict quote is not in §${id}`]
    return []
  }
  if (side.kind === "case_field") {
    const expected = canonicalFieldQuote(record, side.id)
    if (expected !== side.quote) return [`Conflict field quote does not match ${side.id}`]
    return []
  }
  const pool = side.kind === "case_note" ? record.notes : record.messages
  const source = pool.find((entry) => entry.id === side.id)
  if (!source) return [`Conflict source ${side.id} is not on the case.`]
  if (!source.text.includes(side.quote)) return [`Conflict quote is not in ${side.id}`]
  return []
}
