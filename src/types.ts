export const SKILL_ID = "next-step" as const
export const SKILL_VERSION = "1.0.0" as const
export const SOP_ID = "OPS-SOP-041" as const
export const SOP_VERSION = "3.4" as const

export const ACTION_CODES = [
  "START_OF_THERAPY_OUTREACH",
  "CONFIRM_PHARMACY_APPROVAL",
  "CONFIRM_APPROVAL_DATES",
  "PREPARE_CLINICAL_APPEAL",
  "REQUEST_PRESCRIBER_DECISION",
  "INITIATE_ALTERNATIVE_BENEFIT_CHECK",
  "RESUBMIT_WITH_PRIMARY_EOB",
  "REQUEST_PRIMARY_COVERAGE_DOCS",
  "HANDOFF_NEIGHBORING_WORKFLOW",
  "STOP_OUT_OF_SCOPE",
  "ESCALATE",
] as const

export const ROLES = [
  "Benefits Investigation operator",
  "Member Advocacy",
  "Clinical Review",
  "Provider Relations",
  "Benefits Lead",
  "Member Advocacy Lead",
  "Compliance",
  "Emergency queue",
  "Drug Safety",
  "Legal",
  "Pharmacy Compliance",
  "Financial Assistance",
  "Pharmacy Routing",
] as const

export type ActionCode = (typeof ACTION_CODES)[number]
export type Role = (typeof ROLES)[number]
export type Confidence = "high" | "medium" | "low"
export type Determination = "approved" | "denied" | "rejected" | "pending" | "unknown"
export type CaseType =
  | "prior_auth"
  | "appeal"
  | "claim_rejection"
  | "coverage_exception"
  | "financial_assistance"
  | "pharmacy_routing"
export type HoldFlag =
  | "medical_emergency"
  | "adverse_event"
  | "legal_hold"
  | "controlled_substance_early_refill"

export interface Note {
  id: string
  at: string
  author: string
  role: string
  text: string
}

export interface TeamMessage {
  id: string
  at: string
  author: string
  role: string
  text: string
}

export interface OutreachAttempt {
  id: string
  at: string
  channel: string
  outcome: string
}

export interface CaseRecord {
  id: string
  title: string
  as_of: string
  member: { display_name: string; state: string; preferred_phone?: string }
  drug: { name: string; strength: string }
  payer: { name: string }
  case_type: CaseType
  status: string
  determination: Determination
  reason_code: string | null
  approval_expiration: string | null
  appeal_deadline: string | null
  written_member_decline_on_file: boolean
  outreach_attempts: OutreachAttempt[]
  primary_payer_name: string | null
  prescriber_alternative_in_writing: boolean
  dispensing_pharmacy: string | null
  approval_date_confirmation_attempts: number
  hold_flags: HoldFlag[]
  notes: Note[]
  messages: TeamMessage[]
}

export interface SopSection {
  id: string
  heading: string
  text: string
}

export interface SopCitation {
  section_id: string
  heading: string
  quote: string
  why_relevant: string
}

export interface Evidence {
  source_type: "case_note" | "message" | "case_field"
  source_id: string
  quote: string
  supports: string
}

export interface ConflictSide {
  kind: "sop" | "message" | "case_note" | "case_field"
  id: string
  label: string
  quote: string
}

export interface Conflict {
  id: string
  description: string
  source_a: ConflictSide
  source_b: ConflictSide
}

export interface MissingInfo {
  field: string
  why_needed: string
  blocking: boolean
}

export interface Calculation {
  name: string
  value: string
  basis: string
}

export interface BlockedPath {
  section_id: string
  action_code: ActionCode
  action_label: string
  why_blocked: string
}

export interface Seen {
  source_type: "case_note" | "message"
  source_id: string
  reason: string
}

export interface SkillOutput {
  skill_id: typeof SKILL_ID
  skill_version: typeof SKILL_VERSION
  sop_id: typeof SOP_ID
  sop_version: typeof SOP_VERSION
  case_id: string
  recommended_next_step: {
    action_code: ActionCode
    action_label: string
    owner_role: Role
    summary: string
    due_within: string | null
  }
  confidence: Confidence
  confidence_rationale: string
  sop_citations: SopCitation[]
  evidence: Evidence[]
  conflicts: Conflict[]
  missing_information: MissingInfo[]
  escalation: {
    escalate: boolean
    reason: string
    escalate_to: Role | null
    question_for_human: string | null
  }
  human_must_decide: string[]
  could_not_determine: string[]
  refused_to_guess: boolean
  calculations: Calculation[]
  blocked_sop_path: BlockedPath | null
  trace: string[]
  seen_but_not_used: Seen[]
  inputs_reviewed: {
    note_count: number
    message_count: number
    as_of: string
  }
}

export interface EvalLabel {
  case_id: string
  group: "operator" | "boundary"
  expected_action: ActionCode
  expected_escalate: boolean
  expected_escalate_to: Role | null
  required_sections: string[]
  note: string
}
