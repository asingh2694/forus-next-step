import type { CaseRecord, CaseType, Determination, HoldFlag, OutreachAttempt } from "./types"

export interface PasteDraft {
  id: string
  member: string
  state: string
  phone: string
  drug: string
  strength: string
  payer: string
  caseType: CaseType
  determination: Determination
  reasonCode: string
  approvalExpiration: string
  appealDeadline: string
  decline: boolean
  primaryPayer: string
  outreachCount: string
  recentOutreach: boolean
  prescriberAlternative: boolean
  pharmacy: string
  asOf: string
  hold: string
  notes: string
  messages: string
}

export const emptyPaste = (): PasteDraft => ({
  id: "PASTE-001",
  member: "",
  state: "",
  phone: "",
  drug: "",
  strength: "",
  payer: "",
  caseType: "prior_auth",
  determination: "approved",
  reasonCode: "",
  approvalExpiration: "",
  appealDeadline: "",
  decline: false,
  primaryPayer: "",
  outreachCount: "0",
  recentOutreach: false,
  prescriberAlternative: false,
  pharmacy: "",
  asOf: "2026-12-17T15:00:00-05:00",
  hold: "",
  notes: "",
  messages: "",
})

interface Block {
  author: string
  role: string
  text: string
}

export function parseBlocks(raw: string): { blocks: Block[] } | { error: string } {
  const trimmed = raw.trim()
  if (!trimmed) return { blocks: [] }
  const chunks = trimmed.split(/\n\s*\n/)
  const blocks: Block[] = []
  for (const chunk of chunks) {
    const match = /^(.+?)\s+(?:—|--|-)\s+(.+?):\s*([\s\S]+)$/.exec(chunk.trim())
    if (!match) {
      return {
        error: 'Use one entry per block, separated by a blank line: "Name — Role: what they wrote".',
      }
    }
    blocks.push({ author: match[1].trim(), role: match[2].trim(), text: match[3].trim() })
  }
  return { blocks }
}

export function draftToCase(draft: PasteDraft): { record: CaseRecord } | { error: string } {
  if (!draft.id.trim() || !draft.member.trim()) {
    return { error: "A case id and a member name are required. Use a fictional name." }
  }
  if (!draft.asOf.trim()) return { error: "An as-of time is required." }
  const notes = parseBlocks(draft.notes)
  if ("error" in notes) return { error: `Notes: ${notes.error}` }
  const messages = parseBlocks(draft.messages)
  if ("error" in messages) return { error: `Messages: ${messages.error}` }
  const count = Number(draft.outreachCount)
  if (!Number.isInteger(count) || count < 0 || count > 12) {
    return { error: "Outreach attempts must be a whole number from 0 to 12." }
  }
  const holds: HoldFlag[] = []
  if (draft.hold) holds.push(draft.hold as HoldFlag)
  return {
    record: {
      id: draft.id.trim(),
      title: "Pasted case",
      as_of: draft.asOf.trim(),
      member: {
        display_name: draft.member.trim(),
        state: draft.state.trim() || "—",
        ...(draft.phone.trim() ? { preferred_phone: draft.phone.trim() } : {}),
      },
      drug: { name: draft.drug.trim() || "this medication", strength: draft.strength.trim() },
      payer: { name: draft.payer.trim() || "Unspecified payer" },
      case_type: draft.caseType,
      status: holds.length ? "on_hold" : "open",
      determination: draft.determination,
      reason_code: draft.reasonCode || null,
      approval_expiration: draft.approvalExpiration || null,
      appeal_deadline: draft.appealDeadline || null,
      written_member_decline_on_file: draft.decline,
      outreach_attempts: makeAttempts(count, draft.asOf.trim(), draft.recentOutreach),
      primary_payer_name: draft.primaryPayer.trim() || null,
      prescriber_alternative_in_writing: draft.prescriberAlternative,
      dispensing_pharmacy: draft.pharmacy.trim() || null,
      approval_date_confirmation_attempts: 0,
      hold_flags: holds,
      notes: notes.blocks.map((block, index) => ({
        id: `note-paste-${index + 1}`,
        at: draft.asOf.trim(),
        author: block.author,
        role: block.role,
        text: block.text,
      })),
      messages: messages.blocks.map((block, index) => ({
        id: `msg-paste-${index + 1}`,
        at: draft.asOf.trim(),
        author: block.author,
        role: block.role,
        text: block.text,
      })),
    },
  }
}

function makeAttempts(count: number, asOf: string, recent: boolean): OutreachAttempt[] {
  const origin = new Date(asOf).getTime()
  if (Number.isNaN(origin)) return []
  return Array.from({ length: count }, (_, index) => {
    const latest = index === count - 1
    const hoursBack = recent && latest ? 1 : 72 + index * 24
    return {
      id: `out-paste-${index + 1}`,
      at: new Date(origin - hoursBack * 60 * 60 * 1000).toISOString(),
      channel: "unspecified",
      outcome: "logged",
    }
  })
}
