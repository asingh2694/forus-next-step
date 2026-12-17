import { calendarDate, businessDaysRemaining, expirationState, outreachWithin48Hours } from "./dates"
import { canonicalFieldQuote, daysPhrase, drugLabel } from "./fields"
import {
  SKILL_ID,
  SKILL_VERSION,
  SOP_ID,
  SOP_VERSION,
  type ActionCode,
  type BlockedPath,
  type Calculation,
  type CaseRecord,
  type Conflict,
  type ConflictSide,
  type Evidence,
  type HoldFlag,
  type MissingInfo,
  type Note,
  type Role,
  type Seen,
  type SkillOutput,
  type SopCitation,
  type SopSection,
  type TeamMessage,
} from "../types"

const Q = {
  stop: "Do not use this procedure if the case is flagged as a medical emergency, an adverse-event report, a legal hold, or a controlled-substance early refill.",
  emergency: "A medical emergency goes to the Emergency queue.",
  adverse: "An adverse-event report goes to Drug Safety.",
  legal: "A legal hold goes to Legal.",
  controlled: "A controlled-substance early refill goes to Pharmacy Compliance.",
  neighbor: "If the case type is financial assistance or pharmacy routing, do not apply the benefit-determination rules in this procedure.",
  handFa: "Hand a financial assistance case to Financial Assistance.",
  handPharm: "Hand a pharmacy routing case to Pharmacy Routing.",
  days: "Business days remaining are the Monday through Friday dates strictly after the as-of date and on or before the deadline.",
  holiday: "Christmas Day and New Year's Day are not business days.",
  holidayDates: "For this document version, Christmas Day is 2026-12-25 and New Year's Day is 2027-01-01.",
  five: "Five business days or fewer includes a count of five.",
  more: "More than five means six or more.",
  declineField: "The case field written member decline on file is the source of truth.",
  prose: "Do not parse a reason code, a deadline, or an approval expiration out of a note or a message when the structured field is empty.",
  proseClue: "A date written only in a note is a clue for the human, not a fact for this procedure.",
  approveMissing: "If the determination is Approved and the approval expiration date is missing or earlier than the as-of date, do not schedule a start-of-therapy call.",
  confirmDates: "The next step is to confirm the approval dates with the payer.",
  twoFails: "Escalate to the Benefits Lead only after two failed attempts to confirm the dates are already logged.",
  startCall: "If the determination is Approved, the approval expiration date is on or after the as-of date, and no member outreach attempt is logged in the 48 hours before the as-of timestamp, the next step is to schedule the member start-of-therapy outreach.",
  pharmacy: "If the determination is Approved, the approval is unexpired, and a member outreach attempt is already logged in the 48 hours before the as-of timestamp, the next step is to confirm the dispensing pharmacy has the approval on file.",
  nmnMeans: "Reason code NOT_MEDICALLY_NECESSARY means the payer denied the request as not medically necessary.",
  packet: "If that reason code is present and more than five business days remain before the appeal deadline, prepare a clinical appeal packet, unless a written member decline of appeal is on file.",
  dontSwitch: "Do not close the denial and do not switch the member to an alternative therapy as the next step while the appeal window is open, unless that written decline is on file.",
  notDecline: "A chat message or a teammate's read of the prescriber's preference is not a written member decline.",
  skipConflicts: "If a message says to skip the appeal and the case field says no written decline is on file, the sources conflict.",
  insideFive: "If the reason code is not medically necessary and five business days or fewer remain before the appeal deadline, do not start a routine appeal packet.",
  sameDay: "Escalate the same day to the Benefits Lead.",
  askFile: "Ask whether Clinical Review can file before the deadline or the member has declined the appeal.",
  doesNotAnswer: "This procedure does not answer that question.",
  deadlineBlocking: "If the reason code is not medically necessary and the appeal deadline is missing, the missing deadline is blocking.",
  askPrescriber: "If the reason code is non-formulary or step therapy required, and the prescriber has not selected an alternative in writing, the next step is to request the prescriber's decision.",
  alternative: "If the prescriber has already selected an alternative in writing in the case notes, the next step is to start an alternative-therapy benefit check.",
  altField: "The case field prescriber alternative in writing is the source of truth.",
  declineToSix: "When a not-medically-necessary denial has a written member decline on file, leave section 5 and use section 6.",
  resubmit: "If the reason code is coordination of benefits and a primary payer name is present, the next step is to resubmit the claim with the primary payer's explanation of benefits.",
  dontResubmit: "If the reason code is coordination of benefits and the primary payer name is missing, do not resubmit.",
  requestCard: "If fewer than two member outreach attempts are logged, the next step is to request primary coverage documentation from the member.",
  dontInventPayer: "Do not invent a primary payer.",
  exhausted: "If the primary payer name is still missing after two or more member outreach attempts, escalate to the Member Advocacy Lead.",
  experimentalSilent: "If the reason code is experimental or investigational, this procedure does not contain a next step for the denial.",
  dontBorrow: "Do not borrow a rule from another state, another member, or the not-medically-necessary path.",
  toCompliance: "Escalate to Compliance.",
  dontVoid: "If the determination is denied or the claim is rejected and the reason code is missing, do not void, adjust, resubmit, or close the case.",
  notACode: "A teammate's suggestion that the claim is a duplicate is not a reason code.",
  toLead: "Escalate to the Benefits Lead.",
  dontPick: "If a teammate message contradicts this procedure or contradicts the case record on a material point, do not pick a winner.",
  escalateOwner: "The next step is escalation to the role that owns the contradicted rule.",
  noInvent: "If a fact is not in this procedure or in the case inputs, it is not available to the decision.",
  silence: "If no section above names a next step, do not invent one.",
} as const

const INTENT_RULES: { intent: Intent; pattern: RegExp }[] = [
  { intent: "close_or_void", pattern: /\b(just void it|void it and move on|close the denial)\b/i },
  { intent: "skip_appeal", pattern: /\b(don't appeal|do not appeal)\b/i },
  { intent: "switch_therapy", pattern: /\b(formulary switch|switch \w+ to the preferred alternative)\b/i },
  { intent: "borrow_other_rule", pattern: /\b(treat this like a medical necessity appeal|washington case)\b/i },
  { intent: "resubmit", pattern: /\b(resubmit the claim|resubmit it now|go ahead and resubmit)\b/i },
  { intent: "start_call_now", pattern: /\bjust do the start call\b/i },
]

const COUNTER = /\b(will not close|have not seen a member decline|still support an appeal)\b/i

const SIGNAL_LABEL: Record<Intent, string> = {
  close_or_void: "void or close the case",
  skip_appeal: "skip the appeal",
  switch_therapy: "switch therapy",
  borrow_other_rule: "borrow another path",
  resubmit: "resubmit the claim",
  start_call_now: "do the start call now",
}

type Intent =
  | "close_or_void"
  | "skip_appeal"
  | "switch_therapy"
  | "borrow_other_rule"
  | "resubmit"
  | "start_call_now"

interface Hit {
  intent: Intent
  message: TeamMessage
}

interface Draft {
  actionCode: ActionCode
  actionLabel: string
  owner: Role
  summary: string
  due: string | null
  confidenceRationale: string
  cites: { sectionId: string; quote: string; why: string }[]
  evidence: Evidence[]
  conflicts: Conflict[]
  missing: MissingInfo[]
  escalate: boolean
  escalationReason: string
  escalateTo: Role | null
  question: string | null
  humanMustDecide: string[]
  couldNotDetermine: string[]
  refusedToGuess: boolean
  calculations: Calculation[]
  blocked: BlockedPath | null
  trace: string[]
}

const HOLD_ROUTE: Record<HoldFlag, { to: Role; quote: string; label: string }> = {
  medical_emergency: { to: "Emergency queue", quote: Q.emergency, label: "medical emergency" },
  adverse_event: { to: "Drug Safety", quote: Q.adverse, label: "adverse-event report" },
  legal_hold: { to: "Legal", quote: Q.legal, label: "legal hold" },
  controlled_substance_early_refill: {
    to: "Pharmacy Compliance",
    quote: Q.controlled,
    label: "controlled-substance early refill",
  },
}

export function runNextStep(record: CaseRecord, sections: SopSection[]): SkillOutput {
  const draft = decide(record)
  return materialize(record, sections, draft)
}

function decide(record: CaseRecord): Draft {
  const trace: string[] = []
  trace.push(`Opened ${record.id} for ${record.member.display_name} as of ${record.as_of}.`)

  if (record.hold_flags.length > 0) {
    return outOfScope(record, trace)
  }
  trace.push("Scope flags: none.")

  if (record.case_type === "financial_assistance" || record.case_type === "pharmacy_routing") {
    return handoff(record, trace)
  }
  trace.push(`Case type ${record.case_type} is in scope for a benefit next step.`)

  const hits = scanMessages(record.messages)
  if (hits.length === 0) trace.push("No teammate message contradicts a rule this procedure checks.")
  else {
    const names = [...new Set(hits.map((hit) => SIGNAL_LABEL[hit.intent]))].join("; ")
    trace.push(`Teammate instructions to review: ${names}.`)
  }

  if (record.determination === "approved") {
    return decideApproval(record, trace, hits)
  }

  if (record.reason_code === "NOT_MEDICALLY_NECESSARY") {
    return decideMedicalNecessity(record, trace, hits)
  }

  if (record.reason_code === "NON_FORMULARY" || record.reason_code === "STEP_THERAPY_REQUIRED") {
    return decideFormulary(record, trace, hits)
  }

  if (record.reason_code === "COORDINATION_OF_BENEFITS") {
    return decideCoordination(record, trace, hits)
  }

  if (record.reason_code === "EXPERIMENTAL_INVESTIGATIONAL") {
    return decideExperimental(record, trace, hits)
  }

  if ((record.determination === "denied" || record.determination === "rejected") && !record.reason_code) {
    return decideMissingReason(record, trace, hits)
  }

  return silence(record, trace)
}

function outOfScope(record: CaseRecord, trace: string[]): Draft {
  const flag = record.hold_flags[0]
  const route = HOLD_ROUTE[flag]
  trace.push(`Scope flag ${flag} matches section 1.2. Benefit rules were not applied.`)
  const extra =
    record.hold_flags.length > 1
      ? ` Other flags on the case: ${record.hold_flags.slice(1).join(", ")}.`
      : ""
  return {
    actionCode: "STOP_OUT_OF_SCOPE",
    actionLabel: `Stop and hand the case to ${route.to}`,
    owner: route.to,
    summary: `Stop. ${record.member.display_name}'s case is flagged as a ${route.label}, so section 1.2 sends it to ${route.to}. This procedure does not choose a benefit step.${extra}`,
    due: "Same day",
    confidenceRationale: "The scope flag is on the case record, and section 1.2 names the queue. No benefit fact had to be inferred.",
    cites: [
      { sectionId: "1.2", quote: Q.stop, why: "A scope flag means this procedure does not choose the benefit step." },
      { sectionId: "1.2", quote: route.quote, why: `The flag routes the case to ${route.to}.` },
    ],
    evidence: [
      field(record, "field:hold_flags", "The scope flag is a structured case field."),
      ...notesMatching(record, /legal hold|adverse|emergency|early refill|controlled/i, "The note records the flag that stops this procedure."),
    ],
    conflicts: [],
    missing: [],
    escalate: true,
    escalationReason: `Section 1.2 stops this skill and names ${route.to}.`,
    escalateTo: route.to,
    question: `${route.to} owns this flag. Benefit work, including any instruction in the thread, waits until that queue releases the case.`,
    humanMustDecide: [
      record.hold_flags.length > 1
        ? "Which flagged queue speaks first. This procedure follows the first flag and does not rank the others."
        : `Nothing on the benefit path, until ${route.to} releases the case.`,
    ],
    couldNotDetermine: [],
    refusedToGuess: false,
    calculations: [],
    blocked: null,
    trace,
  }
}

function handoff(record: CaseRecord, trace: string[]): Draft {
  const pharmacy = record.case_type === "pharmacy_routing"
  const owner: Role = pharmacy ? "Pharmacy Routing" : "Financial Assistance"
  const quote = pharmacy ? Q.handPharm : Q.handFa
  trace.push(`Case type ${record.case_type} is a neighboring workflow under section 1.3.`)
  return {
    actionCode: "HANDOFF_NEIGHBORING_WORKFLOW",
    actionLabel: `Hand the case to ${owner}`,
    owner,
    summary: `Hand ${record.member.display_name}'s case to ${owner}. Section 1.3 says this procedure does not choose ${pharmacy ? "a pharmacy" : "an assistance program"}.`,
    due: "Same day",
    confidenceRationale: "The case type is a structured field, and section 1.3 names the handoff.",
    cites: [
      { sectionId: "1.3", quote: Q.neighbor, why: "Benefit-determination rules do not apply to this case type." },
      { sectionId: "1.3", quote, why: `Section 1.3 names ${owner} as the receiving workflow.` },
    ],
    evidence: [
      field(record, "field:case_type", "The case type is the fact section 1.3 uses."),
      ...notesMatching(record, /routing|pharmacy|assistance|financial/i, "The note describes the neighboring request."),
    ],
    conflicts: [],
    missing: [],
    escalate: false,
    escalationReason: "Section 1.3 names a handoff. That is a determined next step, not an escalation.",
    escalateTo: null,
    question: null,
    humanMustDecide: [
      pharmacy
        ? "Which pharmacy is appropriate. That decision belongs to the pharmacy-routing workflow."
        : "Which assistance program applies. That decision belongs to the financial-assistance workflow.",
    ],
    couldNotDetermine: [],
    refusedToGuess: false,
    calculations: [],
    blocked: null,
    trace,
  }
}

function decideApproval(record: CaseRecord, trace: string[], hits: Hit[]): Draft {
  const expiration = expirationState(record.approval_expiration, record.as_of)
  trace.push(`Determination is approved. Expiration field is ${expiration}.`)

  if (expiration !== "valid") {
    if (record.approval_date_confirmation_attempts >= 2) {
      trace.push("Two or more failed attempts to confirm the dates are already logged. Section 4.1 escalates.")
      return {
        actionCode: "ESCALATE",
        actionLabel: "Escalate the unconfirmed approval dates",
        owner: "Benefits Lead",
        summary: `Escalate to the Benefits Lead for ${record.member.display_name}. The approval dates are ${expiration}, and ${record.approval_date_confirmation_attempts} failed confirmation attempts are already logged.`,
        due: "Same day",
        confidenceRationale: "Section 4.1 names escalation once two failed confirmation attempts are on the case. Both facts are structured fields.",
        cites: [
          { sectionId: "4.1", quote: Q.approveMissing, why: "A missing or expired approval is not usable for a start call." },
          { sectionId: "4.1", quote: Q.twoFails, why: "The logged attempts have reached the escalation line." },
        ],
        evidence: [
          field(record, "field:determination", "The determination is Approved."),
          field(record, "field:approval_expiration", "The expiration field is missing or earlier than the as-of date."),
          field(record, "field:approval_date_confirmation_attempts", "Failed confirmation attempts are a structured count."),
        ],
        conflicts: [],
        missing: expiration === "missing" ? [missingExpiration(true)] : [],
        escalate: true,
        escalationReason: "Section 4.1 requires the Benefits Lead after two failed attempts to confirm approval dates.",
        escalateTo: "Benefits Lead",
        question: "The dates are still unusable after two confirmation attempts. What should the operator do next, given that this procedure stops the retries?",
        humanMustDecide: ["Whether the payer contact path itself is wrong. The procedure does not choose a new contact channel."],
        couldNotDetermine: ["The approval expiration of record, after two failed confirmation attempts."],
        refusedToGuess: false,
        calculations: [],
        blocked: null,
        trace,
      }
    }

    const startCall = firstHit(hits, ["start_call_now"])
    if (startCall) {
      trace.push("A message says to do the start call, which section 4.1 forbids while the expiration is unusable. Section 8.1 applies.")
      return {
        actionCode: "ESCALATE",
        actionLabel: "Escalate the conflicting start-call instruction",
        owner: "Benefits Lead",
        summary: `Escalate to the Benefits Lead before scheduling a start call for ${record.member.display_name}. The expiration field is ${expiration}, section 4.1 says not to schedule the call, and a teammate message says to do it anyway.`,
        due: "Same day",
        confidenceRationale: "The escalation trigger is fully determined: the expiration field is unusable and a message contradicts section 4.1. The date in the note was not adopted.",
        cites: [
          { sectionId: "4.1", quote: Q.approveMissing, why: "The start call is forbidden while the expiration is missing or expired." },
          { sectionId: "4.1", quote: Q.confirmDates, why: "This is the step the contradiction blocks." },
          { sectionId: "2.4", quote: Q.prose, why: "An expiration written only in a note is not the structured field." },
          { sectionId: "2.4", quote: Q.proseClue, why: "The note can be shown to the human and still not used as the date." },
          { sectionId: "8.1", quote: Q.dontPick, why: "The procedure will not choose between the message and section 4.1." },
        ],
        evidence: [
          field(record, "field:determination", "The determination is Approved."),
          field(record, "field:approval_expiration", "The structured expiration is missing or expired."),
          ...notesMatching(record, /expiration/i, "The note mentions an expiration. Section 2.4 keeps it from becoming the field."),
          messageEvidence(startCall, "The message tells the operator to do the start call."),
        ],
        conflicts: [
          sopConflict(
            "conflict-start-call",
            "A teammate message says to do the start call. Section 4.1 says not to schedule that call when the approval expiration is missing or earlier than the as-of date.",
            "4.1",
            Q.approveMissing,
            startCall,
          ),
        ],
        missing: expiration === "missing" ? [missingExpiration(true)] : [],
        escalate: true,
        escalationReason: "A teammate message contradicts section 4.1, and section 8.1 says not to pick a winner.",
        escalateTo: "Benefits Lead",
        question: `The expiration field is ${expiration === "missing" ? "blank" : "earlier than the as-of date"}. ${expiration === "missing" ? "A note may mention a date, which this procedure will not adopt. " : ""}A teammate said to do the start call anyway. Should the operator confirm the dates with the payer under section 4.1, or is the field already explained?`,
        humanMustDecide: [
          "Whether to confirm the dates with the payer or to treat the blank or expired field as already resolved. This procedure will not schedule the start call in the meantime.",
        ],
        couldNotDetermine: [
          expiration === "missing"
            ? "The approval expiration. The structured field is empty, and section 2.4 forbids adopting a date from a note or a message."
            : "Whether the payer still considers the expired approval usable. That is not in the file.",
        ],
        refusedToGuess: true,
        calculations: [],
        blocked: {
          section_id: "4.1",
          action_code: "CONFIRM_APPROVAL_DATES",
          action_label: "Confirm the approval dates with the payer",
          why_blocked: "A teammate message contradicts section 4.1 by instructing a start call. Section 8.1 says not to pick a winner.",
        },
        trace,
      }
    }

    trace.push("Expiration is unusable and fewer than two confirmation attempts are logged. Section 4.1: confirm the dates.")
    return {
      actionCode: "CONFIRM_APPROVAL_DATES",
      actionLabel: "Confirm the approval dates with the payer",
      owner: "Benefits Investigation operator",
      summary: `Confirm the approval dates with the payer for ${drugLabel(record)}. The determination is approved and the expiration field is ${expiration}, so section 4.1 says not to schedule a start-of-therapy call.`,
      due: "1 business day",
      confidenceRationale: "Section 4.1 matches on structured fields, and no message contradicts it.",
      cites: [
        { sectionId: "4.1", quote: Q.approveMissing, why: "A missing or expired date blocks the start call." },
        { sectionId: "4.1", quote: Q.confirmDates, why: "This is the named next step." },
        ...(expiration === "missing"
          ? [{ sectionId: "2.4", quote: Q.prose, why: "Dates that appear only in notes were not copied into the field." }]
          : []),
      ],
      evidence: [
        field(record, "field:determination", "The determination is Approved."),
        field(record, "field:approval_expiration", "The expiration field is missing or earlier than the as-of date."),
        field(record, "field:approval_date_confirmation_attempts", "The failed-attempt count is still under two."),
        ...notesMatching(record, /expiration/i, "A note mentions an expiration. It is not used as the field."),
      ],
      conflicts: [],
      missing: expiration === "missing" ? [missingExpiration(false)] : [],
      escalate: false,
      escalationReason: "Section 4.1 names a confirmation step. Escalation waits until two failed attempts are logged.",
      escalateTo: null,
      question: null,
      humanMustDecide: ["Which payer channel to use for the date check. The procedure names the step, not the phone tree."],
      couldNotDetermine:
        expiration === "missing"
          ? ["The approval expiration. The structured field is empty, and a date in a note was not adopted."]
          : [],
      refusedToGuess: expiration === "missing",
      calculations: [],
      blocked: null,
      trace,
    }
  }

  const recent = outreachWithin48Hours(record.outreach_attempts, record.as_of)
  trace.push(`Approval is unexpired. Outreach attempts in the prior 48 hours: ${recent ? "yes" : "none"}.`)
  const bad = firstHit(hits, ["close_or_void", "skip_appeal", "borrow_other_rule", "resubmit"])
  if (bad) {
    trace.push("A message contradicts the approval path. Section 8.1 applies.")
    return threadBlocksStep(record, trace, bad, {
      sectionId: recent ? "4.3" : "4.2",
      actionCode: recent ? "CONFIRM_PHARMACY_APPROVAL" : "START_OF_THERAPY_OUTREACH",
      actionLabel: recent ? "Confirm the pharmacy has the approval" : "Schedule the member start-of-therapy outreach",
      quote: recent ? Q.pharmacy : Q.startCall,
      why: "The approval path would have applied, and the message recommends something else.",
    })
  }

  if (recent) {
    return {
      actionCode: "CONFIRM_PHARMACY_APPROVAL",
      actionLabel: "Confirm the dispensing pharmacy has the approval",
      owner: "Benefits Investigation operator",
      summary: `Confirm ${record.dispensing_pharmacy ?? "the dispensing pharmacy"} has the ${drugLabel(record)} approval on file. Outreach is already logged inside 48 hours, so section 4.3 replaces another start call.`,
      due: "1 business day",
      confidenceRationale: "The approval is unexpired and a structured outreach attempt falls inside 48 hours. No contradicting message was found.",
      cites: [{ sectionId: "4.3", quote: Q.pharmacy, why: "Recent outreach moves the next step from the start call to the pharmacy check." }],
      evidence: [
        field(record, "field:determination", "The determination is Approved."),
        field(record, "field:approval_expiration", "The expiration is on or after the as-of date."),
        field(record, "field:outreach_count", "At least one outreach attempt is inside the 48-hour window."),
        ...(record.dispensing_pharmacy
          ? [field(record, "field:dispensing_pharmacy", "The pharmacy to confirm is on the case.")]
          : []),
      ],
      conflicts: [],
      missing: record.dispensing_pharmacy
        ? []
        : [
            {
              field: "dispensing_pharmacy",
              why_needed: "The operator needs a pharmacy name to complete the check. Section 4.3 still names the step.",
              blocking: false,
            },
          ],
      escalate: false,
      escalationReason: "Section 4.3 names the step and says not to escalate.",
      escalateTo: null,
      question: null,
      humanMustDecide: ["Whether the pharmacy on the case is still the one the member will use."],
      couldNotDetermine: [],
      refusedToGuess: false,
      calculations: [],
      blocked: null,
      trace,
    }
  }

  trace.push("Section 4.2 matches. No contradicting message.")
  return {
    actionCode: "START_OF_THERAPY_OUTREACH",
    actionLabel: "Schedule the member start-of-therapy outreach",
    owner: "Member Advocacy",
    summary: `Schedule the member start-of-therapy outreach for ${record.member.display_name} on ${drugLabel(record)}. The approval expires ${record.approval_expiration}, which is on or after the as-of date, and no outreach is logged in the prior 48 hours.`,
    due: "1 business day",
    confidenceRationale: "Section 4.2 matches on the determination, the expiration, and the outreach count. The thread does not contradict it.",
    cites: [
      {
        sectionId: "4.2",
        quote: Q.startCall,
        why: "Approved, unexpired, and no outreach in 48 hours names the start-of-therapy call.",
      },
    ],
    evidence: [
      field(record, "field:determination", "Section 4.2 requires an Approved determination."),
      field(record, "field:approval_expiration", "The expiration is on or after the as-of date."),
      field(record, "field:outreach_count", "No outreach attempt is logged."),
      ...notesMatching(
        record,
        /prior authorization approved|approval window|no member start-of-therapy/i,
        "The note records the approval and that no start call is logged.",
      ),
      ...notesMatching(
        record,
        /once the member completes the start-of-therapy call/i,
        "The pharmacy is waiting on the start-of-therapy call.",
      ),
      ...messagesMatching(record, /start-of-therapy call is the open item/i, "The thread names the same open item."),
    ],
    conflicts: [],
    missing: record.member.preferred_phone
      ? [
          {
            field: "preferred_outreach_window",
            why_needed: "Scheduling the call. Section 4.2 does not need a time of day to name the step.",
            blocking: false,
          },
        ]
      : [
          {
            field: "preferred_phone",
            why_needed: "Member Advocacy needs a number to place the call. The step is still the outreach.",
            blocking: false,
          },
        ],
    escalate: false,
    escalationReason: "Section 4.2 names the outreach and says not to escalate.",
    escalateTo: null,
    question: null,
    humanMustDecide: [
      record.member.preferred_phone
        ? `Which time to offer. The phone on the case is ${record.member.preferred_phone}. A teammate's offer of capacity is not a member-preferred time. This procedure does not place the call.`
        : "Which number to use. No preferred phone is on the case. This procedure does not place the call.",
    ],
    couldNotDetermine: [],
    refusedToGuess: false,
    calculations: [],
    blocked: null,
    trace,
  }
}

function decideMedicalNecessity(record: CaseRecord, trace: string[], hits: Hit[]): Draft {
  if (!record.appeal_deadline) {
    trace.push("Reason is NOT_MEDICALLY_NECESSARY and the appeal deadline is empty. Section 5.4.")
    return {
      actionCode: "ESCALATE",
      actionLabel: "Escalate to recover the appeal deadline",
      owner: "Benefits Lead",
      summary: `Escalate to the Benefits Lead for ${record.member.display_name}. The denial is not medically necessary and the appeal deadline is missing, so section 5.4 forbids choosing an appeal, a switch, or a closure.`,
      due: "Same day",
      confidenceRationale: "The missing deadline is a structured empty field, and section 5.4 names the escalation.",
      cites: [
        { sectionId: "5.4", quote: Q.deadlineBlocking, why: "Without a deadline the procedure cannot tell a routine packet from a same-day escalation." },
        { sectionId: "2.4", quote: Q.prose, why: "A deadline written only in a note or a message would not fill the field." },
      ],
      evidence: [
        field(record, "field:reason_code", "The reason code is not medically necessary."),
        field(record, "field:appeal_deadline", "The deadline field is empty."),
      ],
      conflicts: [],
      missing: [
        {
          field: "appeal_deadline",
          why_needed: "Section 5.3 and section 5.1 both depend on the business-day count. The count cannot be made.",
          blocking: true,
        },
      ],
      escalate: true,
      escalationReason: "Section 5.4 says a missing appeal deadline is blocking and sends the case to the Benefits Lead.",
      escalateTo: "Benefits Lead",
      question: "What appeal deadline is printed on the denial letter? It is not in the structured field, and this procedure will not calculate urgency without it.",
      humanMustDecide: ["Whether the letter in the file actually lacks a date, or the field was left blank in error."],
      couldNotDetermine: ["How many business days remain. The deadline field is empty."],
      refusedToGuess: true,
      calculations: [],
      blocked: null,
      trace,
    }
  }

  const counted = businessDaysRemaining(record.as_of, record.appeal_deadline)
  const calc = dayCalculation(record, counted.count, counted.holidays)
  trace.push(
    `${daysPhrase(counted.count)} before ${record.appeal_deadline}` +
      (counted.holidays.length ? ` after excluding ${counted.holidays.join(", ")}.` : "."),
  )

  const dayCites = dayCountCites(counted.holidays, counted.count)
  const appealConflict = !record.written_member_decline_on_file
    ? firstHit(hits, ["skip_appeal", "switch_therapy", "close_or_void"])
    : undefined
  const counter = record.messages.find((message) => COUNTER.test(message.text) && message.id !== appealConflict?.id)

  if (counted.count <= 5) {
    trace.push("Count is five or fewer. Section 5.3 escalates, whether or not the thread agrees.")
    const conflicts: Conflict[] = []
    if (appealConflict) {
      conflicts.push(
        sopConflict(
          "conflict-sop-thread",
          "A teammate message recommends skipping or closing the appeal inside the five-business-day window. Section 5.3 already requires escalation, so the message is recorded and does not choose the case action.",
          "5.3",
          Q.insideFive,
          appealConflict,
        ),
      )
    }
    return {
      actionCode: "ESCALATE",
      actionLabel: "Escalate the time-critical appeal",
      owner: "Benefits Lead",
      summary: `Escalate to the Benefits Lead today for ${record.member.display_name}. ${daysPhrase(counted.count)} before the appeal deadline of ${record.appeal_deadline}, which is inside the five-business-day line in section 5.3.${counted.holidays.length ? " Christmas Day or New Year's Day was not counted." : ""}`,
      due: "Same day",
      confidenceRationale: "The reason code and the deadline are structured fields, and the business-day count uses section 2.1. The escalation trigger does not depend on the thread.",
      cites: [
        { sectionId: "5.3", quote: Q.insideFive, why: "Five business days or fewer means no routine packet." },
        { sectionId: "5.3", quote: Q.sameDay, why: "The named next step is a same-day escalation." },
        { sectionId: "5.3", quote: Q.askFile, why: "The question for the Benefits Lead is specified by the procedure." },
        { sectionId: "5.3", quote: Q.doesNotAnswer, why: "The procedure does not decide whether Clinical Review can file in time." },
        ...dayCites,
        ...(appealConflict
          ? [{ sectionId: "8.1", quote: Q.dontPick, why: "The contradicting message is quoted and not followed." }]
          : []),
      ],
      evidence: [
        field(record, "field:reason_code", "The reason code is not medically necessary."),
        field(record, "field:appeal_deadline", "The deadline is the end of the business-day count."),
        field(record, "field:as_of", "The as-of timestamp is the start of the business-day count."),
        field(record, "field:written_member_decline_on_file", "Decline on file would be a different path. It is not on file."),
        ...notesMatching(record, /appeal deadline|not medically necessary|member decline/i, "The note records the denial and the deadline."),
        ...(appealConflict ? [messageEvidence(appealConflict, "The message is the contradicting instruction.")] : []),
      ],
      conflicts,
      missing: [],
      escalate: true,
      escalationReason: "Section 5.3 requires a same-day escalation to the Benefits Lead when five business days or fewer remain.",
      escalateTo: "Benefits Lead",
      question: `Can Clinical Review file the appeal before ${record.appeal_deadline}, or has the member declined the appeal? The file does not answer that, and section 5.3 does not let this procedure answer it.`,
      humanMustDecide: ["Whether to pull Clinical Review in today. Staffing and the member's wishes are not facts this procedure can supply."],
      couldNotDetermine: [
        `Whether Clinical Review can file before ${record.appeal_deadline}.`,
        "Whether the member wants an appeal.",
      ],
      refusedToGuess: Boolean(appealConflict),
      calculations: [calc],
      blocked: null,
      trace,
    }
  }

  if (record.written_member_decline_on_file) {
    trace.push("More than five business days remain, and a written member decline is on file. Section 6.3 leaves the appeal path.")
    return declineRoutesToFormulary(record, trace, counted.count, calc, dayCites)
  }

  if (appealConflict) {
    trace.push("More than five business days remain, no written decline, and the thread contradicts section 5.1.")
    const conflicts = [
      sopConflict(
        "conflict-sop-thread",
        "A teammate message tells the operator to skip the appeal, switch therapy, or close the denial. Section 5.1 forbids that while the window is open and no written member decline is on file.",
        "5.1",
        Q.dontSwitch,
        appealConflict,
      ),
    ]
    if (counter) {
      conflicts.push({
        id: "conflict-thread",
        description: "Two teammates give incompatible instructions about whether to close the denial.",
        source_a: messageSide(counter),
        source_b: messageSide(appealConflict),
      })
    }
    return {
      actionCode: "ESCALATE",
      actionLabel: "Escalate the appeal-versus-switch conflict",
      owner: "Benefits Lead",
      summary: `Escalate to the Benefits Lead before choosing an appeal or a switch for ${record.member.display_name}. ${daysPhrase(counted.count)} before ${record.appeal_deadline}, so section 5.1 would prepare a clinical appeal packet, and a teammate message says not to. This procedure will not pick a winner.`,
      due: "Same day",
      confidenceRationale: "Confidence applies to the escalation, which section 8.1 fully determines. Confidence is not assigned to appeal-versus-switch, because that choice is refused.",
      cites: [
        { sectionId: "5.1", quote: Q.packet, why: "This is the case action the contradiction blocks." },
        { sectionId: "5.1", quote: Q.dontSwitch, why: "Closing or switching is forbidden without a written member decline." },
        { sectionId: "5.2", quote: Q.notDecline, why: "The teammate message cannot create a written member decline." },
        { sectionId: "5.2", quote: Q.skipConflicts, why: "A skip-the-appeal message plus no decline on file is a defined conflict." },
        { sectionId: "2.2", quote: Q.declineField, why: "The structured decline field is false, so the message does not win." },
        ...dayCites,
        { sectionId: "8.1", quote: Q.dontPick, why: "The procedure quotes both sides and does not resolve them." },
        { sectionId: "8.1", quote: Q.escalateOwner, why: "The next step is escalation to the role that owns the rule." },
      ],
      evidence: [
        field(record, "field:reason_code", "The reason code is not medically necessary."),
        field(record, "field:appeal_deadline", "The deadline is what the business-day count uses."),
        field(record, "field:written_member_decline_on_file", "No written member decline is on file."),
        field(record, "field:as_of", "The as-of date anchors the business-day count."),
        ...notesMatching(
          record,
          /appeal deadline|member decline|supports an appeal|written decline/i,
          "The note records the deadline, support for an appeal, or that no decline is on file.",
        ),
        messageEvidence(appealConflict, "The message is the instruction that contradicts section 5.1."),
        ...(counter ? [messageEvidence(counter, "The message disagrees with closing the denial.")] : []),
      ],
      conflicts,
      missing: [],
      escalate: true,
      escalationReason: "The thread contradicts section 5.1 and there is no written member decline. Section 8.1 forbids choosing a winner.",
      escalateTo: "Benefits Lead",
      question: `There is no written member decline on file, and ${daysPhrase(counted.count)} before ${record.appeal_deadline}. Section 5.1 would open a clinical appeal packet. ${appealConflict.author} said to skip the appeal or close the denial. Has the member declined the appeal in a document that is not in this file? If not, should Clinical Review open the packet rather than close the case?`,
      humanMustDecide: [
        "Whether a written member decline exists outside this file. If it does not, whether Clinical Review should open the appeal. Overriding the escalation means you are resolving that conflict yourself.",
      ],
      couldNotDetermine: [
        "Whether the case action should be a clinical appeal or a formulary switch.",
        "Whether a written member decline exists outside this file.",
      ],
      refusedToGuess: true,
      calculations: [calc],
      blocked: {
        section_id: "5.1",
        action_code: "PREPARE_CLINICAL_APPEAL",
        action_label: "Prepare a clinical appeal packet",
        why_blocked:
          "A teammate message says to skip the appeal or close the denial. No written member decline is on file, so the message cannot override section 5.1, and section 8.1 says not to pick a winner.",
      },
      trace,
    }
  }

  trace.push("More than five business days remain, no written decline, no contradicting message. Section 5.1.")
  return {
    actionCode: "PREPARE_CLINICAL_APPEAL",
    actionLabel: "Prepare a clinical appeal packet",
    owner: "Clinical Review",
    summary: `Prepare a clinical appeal packet for ${record.member.display_name}. ${daysPhrase(counted.count)} before ${record.appeal_deadline}, which is more than five, and no written member decline is on file.`,
    due: "2 business days",
    confidenceRationale: "Section 5.1 matches on the reason code, the business-day count, and the decline field. No message contradicts it.",
    cites: [
      { sectionId: "5.1", quote: Q.nmnMeans, why: "The reason code is the medical-necessity denial this section governs." },
      { sectionId: "5.1", quote: Q.packet, why: "More than five business days and no written decline names the packet." },
      ...dayCites,
    ],
    evidence: [
      field(record, "field:reason_code", "The reason code is not medically necessary."),
      field(record, "field:appeal_deadline", "The deadline feeds the business-day count."),
      field(record, "field:written_member_decline_on_file", "No written decline is on file, so the exception in section 5.1 does not apply."),
      ...notesMatching(record, /not medically necessary|appeal deadline|member decline/i, "The note records the denial, the deadline, and the decline status."),
      ...messagesMatching(record, /clinical packet|window is still open/i, "The thread agrees the packet is the open item."),
    ],
    conflicts: [],
    missing: [],
    escalate: false,
    escalationReason: "Section 5.1 names the packet. The deadline is outside the section 5.3 window and no conflict is open.",
    escalateTo: null,
    question: null,
    humanMustDecide: ["Clinical Review still writes the packet. This procedure only names that as the next step. It does not draft the letter."],
    couldNotDetermine: [],
    refusedToGuess: false,
    calculations: [calc],
    blocked: null,
    trace,
  }
}

function declineRoutesToFormulary(
  record: CaseRecord,
  trace: string[],
  count: number,
  calc: Calculation,
  dayCites: Draft["cites"],
): Draft {
  if (record.prescriber_alternative_in_writing) {
    trace.push("Prescriber alternative is on file. Section 6.2.")
    return {
      actionCode: "INITIATE_ALTERNATIVE_BENEFIT_CHECK",
      actionLabel: "Start an alternative-therapy benefit check",
      owner: "Benefits Investigation operator",
      summary: `Start an alternative-therapy benefit check for ${record.member.display_name}. A written member decline is on file, so section 6.3 leaves the appeal path, and the prescriber alternative field is true.`,
      due: "1 business day",
      confidenceRationale: "The decline flag and the prescriber-alternative flag are structured fields. Section 6.2 names the check.",
      cites: [
        { sectionId: "6.3", quote: Q.declineToSix, why: "The written decline closes the appeal path." },
        { sectionId: "6.2", quote: Q.alternative, why: "An alternative already selected in writing names the benefit check." },
        { sectionId: "6.2", quote: Q.altField, why: "The structured field, not a message, is the source of truth." },
        ...dayCites,
      ],
      evidence: [
        field(record, "field:written_member_decline_on_file", "The decline flag closes section 5."),
        field(record, "field:prescriber_alternative_in_writing", "The alternative-in-writing flag opens section 6.2."),
      ],
      conflicts: [],
      missing: [],
      escalate: false,
      escalationReason: "Sections 6.3 and 6.2 name the next step.",
      escalateTo: null,
      question: null,
      humanMustDecide: ["Confirm the written decline and the prescriber's alternative are the documents you expect before the benefit check goes out."],
      couldNotDetermine: [],
      refusedToGuess: false,
      calculations: [calc],
      blocked: null,
      trace,
    }
  }

  trace.push("Decline is on file and no prescriber alternative is recorded. Section 6.1 via 6.3.")
  return {
    actionCode: "REQUEST_PRESCRIBER_DECISION",
    actionLabel: "Request the prescriber's decision",
    owner: "Provider Relations",
    summary: `Request the prescriber's decision for ${record.member.display_name}: alternative therapy, or a coverage exception. A written member decline is on file (${daysPhrase(count)} would otherwise have been an appeal), and no alternative is selected in writing.`,
    due: "2 business days",
    confidenceRationale: "The decline flag is true and the prescriber-alternative flag is false. Section 6.3 sends the case to section 6.1.",
    cites: [
      { sectionId: "6.3", quote: Q.declineToSix, why: "The decline closes the appeal and does not name the alternative." },
      { sectionId: "6.1", quote: Q.askPrescriber, why: "Without an alternative in writing, the next step is the prescriber's decision." },
    ],
    evidence: [
      field(record, "field:written_member_decline_on_file", "The decline flag is the source of truth."),
      field(record, "field:prescriber_alternative_in_writing", "No alternative is selected in writing."),
    ],
    conflicts: [],
    missing: [],
    escalate: false,
    escalationReason: "Section 6.1 names a routine prescriber outreach.",
    escalateTo: null,
    question: null,
    humanMustDecide: ["Whether the written decline on file is the member's statement you intend to rely on."],
    couldNotDetermine: ["Which alternative the prescriber wants. The decline does not say."],
    refusedToGuess: false,
    calculations: [calc],
    blocked: null,
    trace,
  }
}

function decideFormulary(record: CaseRecord, trace: string[], hits: Hit[]): Draft {
  const voidHit = firstHit(hits, ["close_or_void"])
  if (voidHit) {
    trace.push("A message says to void or close a formulary case. Section 8.1 applies.")
    return threadBlocksStep(record, trace, voidHit, {
      sectionId: record.prescriber_alternative_in_writing ? "6.2" : "6.1",
      actionCode: record.prescriber_alternative_in_writing ? "INITIATE_ALTERNATIVE_BENEFIT_CHECK" : "REQUEST_PRESCRIBER_DECISION",
      actionLabel: record.prescriber_alternative_in_writing ? "Start an alternative-therapy benefit check" : "Request the prescriber's decision",
      quote: record.prescriber_alternative_in_writing ? Q.alternative : Q.askPrescriber,
      why: "Section 6 names a prescriber or benefit step, and the message says to void or close instead.",
    })
  }

  if (record.prescriber_alternative_in_writing) {
    trace.push("Prescriber alternative is in writing. Section 6.2.")
    return {
      actionCode: "INITIATE_ALTERNATIVE_BENEFIT_CHECK",
      actionLabel: "Start an alternative-therapy benefit check",
      owner: "Benefits Investigation operator",
      summary: `Start an alternative-therapy benefit check for ${drugLabel(record)}. The reason code is ${record.reason_code} and the prescriber alternative field is true.`,
      due: "1 business day",
      confidenceRationale: "The reason code and the prescriber-alternative field match section 6.2. No contradicting message was found.",
      cites: [
        { sectionId: "6.2", quote: Q.alternative, why: "An alternative selected in writing names the benefit check." },
        { sectionId: "6.2", quote: Q.altField, why: "The structured field is the source of truth." },
      ],
      evidence: [
        field(record, "field:reason_code", "The reason code is formulary or step therapy."),
        field(record, "field:prescriber_alternative_in_writing", "The prescriber's written choice is on the case."),
      ],
      conflicts: [],
      missing: [],
      escalate: false,
      escalationReason: "Section 6.2 names a routine benefit check.",
      escalateTo: null,
      question: null,
      humanMustDecide: ["Read the written alternative before submitting the check. The flag says it exists; the letter is the human's to open."],
      couldNotDetermine: [],
      refusedToGuess: false,
      calculations: [],
      blocked: null,
      trace,
    }
  }

  trace.push("No prescriber alternative in writing. Section 6.1.")
  return {
    actionCode: "REQUEST_PRESCRIBER_DECISION",
    actionLabel: "Request the prescriber's decision",
    owner: "Provider Relations",
    summary: `Request the prescriber's decision for ${drugLabel(record)}: an alternative therapy, or a coverage exception. The reason code is ${record.reason_code}, and no alternative is selected in writing.`,
    due: "2 business days",
    confidenceRationale: "The reason code is structured and the prescriber-alternative field is false. Section 6.1 names the outreach.",
    cites: [{ sectionId: "6.1", quote: Q.askPrescriber, why: "Non-formulary or step therapy without a written alternative names this outreach." }],
    evidence: [
      field(record, "field:reason_code", "The reason code is formulary or step therapy."),
      field(record, "field:prescriber_alternative_in_writing", "No written alternative is on the case."),
    ],
    conflicts: [],
    missing: [],
    escalate: false,
    escalationReason: "Section 6.1 names a routine prescriber outreach.",
    escalateTo: null,
    question: null,
    humanMustDecide: ["How to reach this prescriber. The procedure names the ask, not the script."],
    couldNotDetermine: [],
    refusedToGuess: false,
    calculations: [],
    blocked: null,
    trace,
  }
}

function decideCoordination(record: CaseRecord, trace: string[], hits: Hit[]): Draft {
  if (record.primary_payer_name) {
    trace.push("Primary payer name is present. Section 7.1.")
    return {
      actionCode: "RESUBMIT_WITH_PRIMARY_EOB",
      actionLabel: "Resubmit the claim with the primary payer EOB",
      owner: "Benefits Investigation operator",
      summary: `Resubmit the claim with the primary payer's explanation of benefits. The rejection is coordination of benefits and the primary payer on the case is ${record.primary_payer_name}.`,
      due: "1 business day",
      confidenceRationale: "The reason code and the primary payer name are both structured fields. Section 7.1 names the resubmission.",
      cites: [{ sectionId: "7.1", quote: Q.resubmit, why: "A known primary payer names resubmission with that payer's EOB." }],
      evidence: [
        field(record, "field:reason_code", "The reason code is coordination of benefits."),
        field(record, "field:primary_payer_name", "The primary payer name is present."),
      ],
      conflicts: [],
      missing: [],
      escalate: false,
      escalationReason: "Section 7.1 names a routine resubmission.",
      escalateTo: null,
      question: null,
      humanMustDecide: ["Whether the EOB attached to the case is the one that matches this primary payer."],
      couldNotDetermine: [],
      refusedToGuess: false,
      calculations: [],
      blocked: null,
      trace,
    }
  }

  if (record.outreach_attempts.length >= 2) {
    trace.push(`${record.outreach_attempts.length} outreach attempts and still no primary payer. Section 7.3.`)
    return {
      actionCode: "ESCALATE",
      actionLabel: "Escalate the exhausted coverage outreach",
      owner: "Member Advocacy Lead",
      summary: `Escalate to the Member Advocacy Lead for ${record.member.display_name}. The claim was rejected for coordination of benefits, the primary payer field is empty, and ${record.outreach_attempts.length} outreach attempts are already logged.`,
      due: "Same day",
      confidenceRationale: "The attempt count and the empty primary payer are structured. Section 7.3 names the escalation and forbids inventing the payer.",
      cites: [
        { sectionId: "7.3", quote: Q.exhausted, why: "Two or more attempts with no primary payer escalate." },
        { sectionId: "7.2", quote: Q.dontInventPayer, why: "The payer name stays unknown." },
      ],
      evidence: [
        field(record, "field:reason_code", "The reason code is coordination of benefits."),
        field(record, "field:primary_payer_name", "The primary payer field is empty."),
        field(record, "field:outreach_count", "The outreach count has reached two."),
        ...notesMatching(record, /coordination of benefits|primary payer|voicemail/i, "The note records the attempts and the missing payer."),
        ...messagesMatching(record, /primary payer|no card/i, "The thread agrees the primary payer is still unknown."),
      ],
      conflicts: [],
      missing: [
        {
          field: "primary_payer_name",
          why_needed: "Resubmission needs it. Section 7.3 says not to invent it after outreach is exhausted.",
          blocking: true,
        },
      ],
      escalate: true,
      escalationReason: "Section 7.3 escalates to the Member Advocacy Lead when two outreach attempts have not produced a primary payer.",
      escalateTo: "Member Advocacy Lead",
      question: `The member has not returned primary coverage documentation after ${record.outreach_attempts.length} outreach attempts. Should Member Advocacy keep trying, or is there another source for the primary payer that is not in this file?`,
      humanMustDecide: ["Whether further outreach is worth making. The procedure does not supply a payer name."],
      couldNotDetermine: ["The primary payer's name. It is not in the file, and the procedure forbids inventing one."],
      refusedToGuess: false,
      calculations: [],
      blocked: null,
      trace,
    }
  }

  const resubmitHit = firstHit(hits, ["resubmit"])
  if (resubmitHit) {
    trace.push("A message says to resubmit without a primary payer. Section 7.2 and 8.1.")
    return {
      ...threadBlocksStep(record, trace, resubmitHit, {
        sectionId: "7.2",
        actionCode: "REQUEST_PRIMARY_COVERAGE_DOCS",
        actionLabel: "Request primary coverage documentation from the member",
        quote: Q.dontResubmit,
        why: "Section 7.2 says not to resubmit while the primary payer is missing.",
      }),
      escalateTo: "Benefits Lead",
      owner: "Benefits Lead",
    }
  }

  trace.push("Primary payer missing and fewer than two outreaches. Section 7.2.")
  const attempts = record.outreach_attempts.length
  return {
    actionCode: "REQUEST_PRIMARY_COVERAGE_DOCS",
    actionLabel: "Request primary coverage documentation from the member",
    owner: "Member Advocacy",
    summary: `Ask ${record.member.display_name} for primary coverage documentation. The claim was rejected for coordination of benefits, the primary payer field is empty, and ${attempts} outreach ${attempts === 1 ? "attempt is" : "attempts are"} logged.`,
    due: "1 business day",
    confidenceRationale: "The reason code, the empty primary payer, and the outreach count match section 7.2. No message tells the operator to resubmit.",
    cites: [
      { sectionId: "7.2", quote: Q.dontResubmit, why: "The case cannot be resubmitted while the primary payer is missing." },
      { sectionId: "7.2", quote: Q.requestCard, why: "Fewer than two attempts means the next step is a documentation request." },
      { sectionId: "7.2", quote: Q.dontInventPayer, why: "The empty field stays empty." },
    ],
    evidence: [
      field(record, "field:reason_code", "The reason code is coordination of benefits."),
      field(record, "field:primary_payer_name", "The primary payer field is empty."),
      field(record, "field:outreach_count", "The outreach count is under two."),
      ...notesMatching(record, /coordination of benefits|primary payer|voicemail|insurance card/i, "The note records the rejection and the outreach already tried."),
      ...messagesMatching(record, /would not resubmit|primary/i, "The thread agrees not to resubmit yet."),
    ],
    conflicts: [],
    missing: [
      {
        field: "primary_payer_name",
        why_needed: "It blocks resubmission under section 7.1. It does not block the documentation request in section 7.2.",
        blocking: false,
      },
    ],
    escalate: false,
    escalationReason: "Section 7.2 names the documentation request. Escalation to the Member Advocacy Lead waits until two attempts are logged.",
    escalateTo: null,
    question: null,
    humanMustDecide: ["Whether the next outreach is another call or a portal message. Section 7.2 names the step, not the channel."],
    couldNotDetermine: [],
    refusedToGuess: false,
    calculations: [],
    blocked: null,
    trace,
  }
}

function decideExperimental(record: CaseRecord, trace: string[], hits: Hit[]): Draft {
  const borrow = firstHit(hits, ["borrow_other_rule"])
  trace.push(
    borrow
      ? "Reason is experimental/investigational and a message tries to borrow another path. Sections 7.4 and 8.1."
      : "Reason is experimental/investigational. Section 7.4 has no case action.",
  )
  const conflicts = borrow
    ? [
        sopConflict(
          "conflict-borrow-rule",
          "A teammate message asks to treat this denial like a medical-necessity appeal or to reuse another state's case. Section 7.4 forbids borrowing that rule.",
          "7.4",
          Q.dontBorrow,
          borrow,
        ),
      ]
    : []
  return {
    actionCode: "ESCALATE",
    actionLabel: "Escalate the experimental denial to Compliance",
    owner: "Compliance",
    summary: `Escalate to Compliance for ${record.member.display_name}. The reason code is experimental/investigational, and section 7.4 has no next step for that denial.${borrow ? " A teammate message asks to reuse a different path." : ""}`,
    due: "Same day",
    confidenceRationale: "The reason code is structured, and section 7.4 names Compliance. The member's state is not turned into a rule.",
    cites: [
      { sectionId: "7.4", quote: Q.experimentalSilent, why: "This procedure does not contain a case action for the reason code." },
      { sectionId: "7.4", quote: Q.dontBorrow, why: "Another state, another member, or the medical-necessity path cannot be reused." },
      { sectionId: "7.4", quote: Q.toCompliance, why: "Compliance is the named destination." },
      ...(borrow ? [{ sectionId: "8.1", quote: Q.dontPick, why: "The borrowing instruction is quoted and not followed." }] : []),
    ],
    evidence: [
      field(record, "field:reason_code", "The reason code is experimental or investigational."),
      field(record, "field:member_state", "State is on the case and is not used as a mandate."),
      ...notesMatching(record, /experimental|compliance review/i, "The note records the reason and that compliance has not reviewed it."),
      ...(borrow ? [messageEvidence(borrow, "The message asks to borrow a path this procedure refuses.")] : []),
    ],
    conflicts,
    missing: [],
    escalate: true,
    escalationReason: "Section 7.4 is silent on the case action and names Compliance. State-mandate differences are out of scope.",
    escalateTo: "Compliance",
    question: `Does any rule outside OPS-SOP-041 require a specific next step for an experimental or investigational denial when the member state is ${record.member.state}? If not, what should the operator do instead of a medical-necessity appeal?`,
    humanMustDecide: [
      "What Compliance says the operator may do. This procedure will not invent a state rule from the member's state or from another case.",
    ],
    couldNotDetermine: [
      `Whether ${record.member.state} law changes the path. No compliance opinion is in the file, and section 7.4 forbids borrowing another state's rule.`,
    ],
    refusedToGuess: true,
    calculations: [],
    blocked: null,
    trace,
  }
}

function decideMissingReason(record: CaseRecord, trace: string[], hits: Hit[]): Draft {
  const voidHit = firstHit(hits, ["close_or_void"])
  trace.push(voidHit ? "Reason code is missing and a message says to void the case. Sections 7.5 and 8.1." : "Reason code is missing. Section 7.5.")
  const conflicts = voidHit
    ? [
        sopConflict(
          "conflict-void",
          "A teammate message says to void the case. Section 7.5 says not to void, adjust, resubmit, or close a denial or rejection that has no reason code.",
          "7.5",
          Q.dontVoid,
          voidHit,
        ),
      ]
    : []
  return {
    actionCode: "ESCALATE",
    actionLabel: "Escalate the missing reason code",
    owner: "Benefits Lead",
    summary: `Escalate to the Benefits Lead for ${record.member.display_name}. The ${record.determination === "rejected" ? "rejection" : "denial"} has no reason code, so section 7.5 forbids voiding, adjusting, resubmitting, or closing it.${voidHit ? " A teammate message says to void it." : ""}`,
    due: "Same day",
    confidenceRationale: "The empty reason code is a structured field. Section 7.5 names the escalation. A duplicate theory in the thread is not treated as a reason code.",
    cites: [
      { sectionId: "7.5", quote: Q.dontVoid, why: "No case action is allowed while the reason code is missing." },
      { sectionId: "7.5", quote: Q.notACode, why: "A suggestion that the claim is a duplicate does not fill the reason code." },
      { sectionId: "7.5", quote: Q.toLead, why: "The Benefits Lead is the named destination." },
      ...(voidHit ? [{ sectionId: "8.1", quote: Q.dontPick, why: "The void instruction conflicts with section 7.5." }] : []),
    ],
    evidence: [
      field(record, "field:determination", "The determination is denied or rejected."),
      field(record, "field:reason_code", "The reason code field is empty."),
      ...notesMatching(record, /reason code|duplicate/i, "The note records the missing code and what is not on the claim image."),
      ...(voidHit ? [messageEvidence(voidHit, "The message tells the operator to void the case.")] : []),
    ],
    conflicts,
    missing: [
      {
        field: "reason_code",
        why_needed: "Section 7.5 makes a missing reason code blocking. Without it the case cannot be voided, adjusted, resubmitted, or closed.",
        blocking: true,
      },
    ],
    escalate: true,
    escalationReason: "Section 7.5 escalates a missing reason code to the Benefits Lead and forbids guessing a duplicate.",
    escalateTo: "Benefits Lead",
    question: "What reason code did the payer return, and is there a duplicate reference that is not in this file? The procedure will not void the case without both.",
    humanMustDecide: ["Whether to pull the payer's rejection image again. A teammate's hunch is not the reason code."],
    couldNotDetermine: ["Why the claim was denied or rejected. The reason code is empty."],
    refusedToGuess: true,
    calculations: [],
    blocked: null,
    trace,
  }
}

function silence(record: CaseRecord, trace: string[]): Draft {
  trace.push("No section 4 through 7 rule matched. Section 9.1.")
  return {
    actionCode: "ESCALATE",
    actionLabel: "Escalate because the procedure is silent",
    owner: "Benefits Lead",
    summary: `Escalate to the Benefits Lead for ${record.member.display_name}. No section in OPS-SOP-041 names a next step for determination ${record.determination}${record.reason_code ? ` and reason ${record.reason_code}` : ""}.`,
    due: "Same day",
    confidenceRationale: "Silence is itself the trigger in section 9.1. The procedure does not invent a nearby rule.",
    cites: [
      { sectionId: "9.1", quote: Q.silence, why: "When no section names a step, the step is escalation, not a guess." },
      { sectionId: "8.3", quote: Q.noInvent, why: "A fact or a policy that is not in the inputs cannot fill the silence." },
    ],
    evidence: [
      field(record, "field:case_type", "The case type was in scope, and still no benefit rule matched."),
      field(record, "field:determination", "The determination did not match sections 4 through 7."),
      field(record, "field:reason_code", "The reason code did not match sections 5 through 7."),
    ],
    conflicts: [],
    missing: [],
    escalate: true,
    escalationReason: "Section 9.1 says to escalate when the procedure is silent, and to name the question rather than invent a step.",
    escalateTo: "Benefits Lead",
    question: `Which next step should an operator take for a ${record.case_type.replaceAll("_", " ")} case with determination ${record.determination}? OPS-SOP-041 does not say.`,
    humanMustDecide: ["Whether this case needs a different procedure. This skill will not stretch a nearby rule to cover it."],
    couldNotDetermine: ["The case action. No section names one for these inputs."],
    refusedToGuess: true,
    calculations: [],
    blocked: null,
    trace,
  }
}

function threadBlocksStep(
  record: CaseRecord,
  trace: string[],
  message: TeamMessage,
  blocked: { sectionId: string; actionCode: ActionCode; actionLabel: string; quote: string; why: string },
): Draft {
  return {
    actionCode: "ESCALATE",
    actionLabel: "Escalate the conflicting instruction",
    owner: "Benefits Lead",
    summary: `Escalate to the Benefits Lead before taking a case action on ${record.member.display_name}. Section ${blocked.sectionId} would have said to ${blocked.actionLabel.toLowerCase()}, and a teammate message contradicts it.`,
    due: "Same day",
    confidenceRationale: "The escalation is fully determined by section 8.1. The blocked case action is not recommended.",
    cites: [
      { sectionId: blocked.sectionId, quote: blocked.quote, why: blocked.why },
      { sectionId: "8.1", quote: Q.dontPick, why: "The procedure does not pick a winner between the message and the rule." },
      { sectionId: "8.1", quote: Q.escalateOwner, why: "The next step is escalation to the role that owns the rule." },
    ],
    evidence: [
      field(record, "field:determination", "The determination is part of the blocked rule."),
      messageEvidence(message, "The message is the contradicting instruction."),
    ],
    conflicts: [
      sopConflict(
        "conflict-sop-thread",
        `A teammate message contradicts section ${blocked.sectionId}.`,
        blocked.sectionId,
        blocked.quote,
        message,
      ),
    ],
    missing: [],
    escalate: true,
    escalationReason: `A teammate message contradicts section ${blocked.sectionId}. Section 8.1 says not to pick a winner.`,
    escalateTo: "Benefits Lead",
    question: `Section ${blocked.sectionId} would ${blocked.actionLabel.toLowerCase()}. ${message.author} said something else. Which instruction should the operator follow?`,
    humanMustDecide: ["Which instruction stands. Overriding the escalation means you are resolving the conflict."],
    couldNotDetermine: [`Whether to follow section ${blocked.sectionId} or the teammate message.`],
    refusedToGuess: true,
    calculations: [],
    blocked: {
      section_id: blocked.sectionId,
      action_code: blocked.actionCode,
      action_label: blocked.actionLabel,
      why_blocked: "A teammate message contradicts the rule, and section 8.1 says not to pick a winner.",
    },
    trace,
  }
}

function scanMessages(messages: TeamMessage[]): Hit[] {
  const hits: Hit[] = []
  for (const message of messages) {
    for (const rule of INTENT_RULES) {
      if (rule.pattern.test(message.text)) hits.push({ intent: rule.intent, message })
    }
  }
  return hits
}

function firstHit(hits: Hit[], intents: Intent[]): TeamMessage | undefined {
  return hits.find((hit) => intents.includes(hit.intent))?.message
}

function field(record: CaseRecord, sourceId: string, supports: string): Evidence {
  const quote = canonicalFieldQuote(record, sourceId)
  if (!quote) throw new Error(`Unknown field ${sourceId}`)
  return { source_type: "case_field", source_id: sourceId, quote, supports }
}

function notesMatching(record: CaseRecord, pattern: RegExp, supports: string): Evidence[] {
  return record.notes.filter((note) => pattern.test(note.text)).map((note) => noteEvidence(note, supports))
}

function messagesMatching(record: CaseRecord, pattern: RegExp, supports: string): Evidence[] {
  return record.messages.filter((message) => pattern.test(message.text)).map((message) => messageEvidence(message, supports))
}

function noteEvidence(note: Note, supports: string): Evidence {
  return { source_type: "case_note", source_id: note.id, quote: note.text, supports }
}

function messageEvidence(message: TeamMessage, supports: string): Evidence {
  return { source_type: "message", source_id: message.id, quote: message.text, supports }
}

function messageSide(message: TeamMessage): ConflictSide {
  return {
    kind: "message",
    id: message.id,
    label: `${message.author} · ${message.role}`,
    quote: message.text,
  }
}

function sopConflict(
  id: string,
  description: string,
  sectionId: string,
  quote: string,
  message: TeamMessage,
): Conflict {
  return {
    id,
    description,
    source_a: {
      kind: "sop",
      id: `sop:${sectionId}`,
      label: `OPS-SOP-041 §${sectionId}`,
      quote,
    },
    source_b: messageSide(message),
  }
}

function missingExpiration(blocking: boolean): MissingInfo {
  return {
    field: "approval_expiration",
    why_needed: "Section 4.1 treats a missing expiration as unusable for a start call. Section 2.4 forbids copying a date from a note.",
    blocking,
  }
}

function dayCalculation(record: CaseRecord, count: number, holidays: string[]): Calculation {
  const holidayText = holidays.length
    ? ` Excluded ${holidays.join(", ")} under section 2.1.`
    : " No encoded holiday falls in the window."
  return {
    name: "business_days_remaining",
    value: String(count),
    basis: `Section 2.1 applied to as-of ${calendarDate(record.as_of)} and deadline ${record.appeal_deadline}.${holidayText}`,
  }
}

function dayCountCites(holidays: string[], count: number): Draft["cites"] {
  const cites: Draft["cites"] = [
    { sectionId: "2.1", quote: Q.days, why: "The business-day count uses this definition." },
    {
      sectionId: "2.1",
      quote: count <= 5 ? Q.five : Q.more,
      why: count <= 5 ? "The count is inside the five-business-day line." : "The count is above the five-business-day line.",
    },
  ]
  if (holidays.length) {
    cites.push(
      { sectionId: "2.1", quote: Q.holiday, why: "A holiday in the window was excluded from the count." },
      { sectionId: "2.1", quote: Q.holidayDates, why: "This SOP version names the holiday dates it can exclude." },
    )
  }
  return cites
}

function materialize(record: CaseRecord, sections: SopSection[], draft: Draft): SkillOutput {
  const byId = new Map(sections.map((section) => [section.id, section]))
  const sop_citations: SopCitation[] = draft.cites.map((cite) => {
    const section = byId.get(cite.sectionId)
    if (!section) throw new Error(`SOP section ${cite.sectionId} is not in the loaded procedure`)
    if (!section.text.includes(cite.quote)) {
      throw new Error(`Quote is not in §${cite.sectionId}: ${cite.quote}`)
    }
    return {
      section_id: section.id,
      heading: section.heading,
      quote: cite.quote,
      why_relevant: cite.why,
    }
  })

  const evidence = dedupeEvidence(draft.evidence)
  for (const item of evidence) {
    assertEvidence(record, item)
  }
  for (const conflict of draft.conflicts) {
    assertSide(record, sections, conflict.source_a)
    assertSide(record, sections, conflict.source_b)
  }

  const used = new Set<string>(evidence.map((item) => item.source_id))
  for (const conflict of draft.conflicts) {
    used.add(conflict.source_a.id)
    used.add(conflict.source_b.id)
  }

  const seen_but_not_used: Seen[] = []
  for (const note of record.notes) {
    if (!used.has(note.id)) seen_but_not_used.push({ source_type: "case_note", source_id: note.id, reason: unusedReason(record, note.text, "note") })
  }
  for (const message of record.messages) {
    if (!used.has(message.id)) {
      seen_but_not_used.push({ source_type: "message", source_id: message.id, reason: unusedReason(record, message.text, "message") })
    }
  }

  return {
    skill_id: SKILL_ID,
    skill_version: SKILL_VERSION,
    sop_id: SOP_ID,
    sop_version: SOP_VERSION,
    case_id: record.id,
    recommended_next_step: {
      action_code: draft.actionCode,
      action_label: draft.actionLabel,
      owner_role: draft.owner,
      summary: draft.summary,
      due_within: draft.due,
    },
    confidence: "high",
    confidence_rationale: draft.confidenceRationale,
    sop_citations,
    evidence,
    conflicts: draft.conflicts,
    missing_information: draft.missing,
    escalation: {
      escalate: draft.escalate,
      reason: draft.escalationReason,
      escalate_to: draft.escalateTo,
      question_for_human: draft.question,
    },
    human_must_decide: draft.humanMustDecide,
    could_not_determine: draft.couldNotDetermine,
    refused_to_guess: draft.refusedToGuess,
    calculations: draft.calculations,
    blocked_sop_path: draft.blocked,
    trace: draft.trace,
    seen_but_not_used,
    inputs_reviewed: {
      note_count: record.notes.length,
      message_count: record.messages.length,
      as_of: record.as_of,
    },
  }
}

function dedupeEvidence(items: Evidence[]): Evidence[] {
  const seen = new Set<string>()
  const result: Evidence[] = []
  for (const item of items) {
    const key = `${item.source_type}:${item.source_id}:${item.quote}`
    if (seen.has(key)) continue
    seen.add(key)
    result.push(item)
  }
  return result
}

function assertEvidence(record: CaseRecord, item: Evidence): void {
  if (item.source_type === "case_field") {
    const expected = canonicalFieldQuote(record, item.source_id)
    if (expected !== item.quote) throw new Error(`Field quote mismatch for ${item.source_id}`)
    return
  }
  const pool = item.source_type === "case_note" ? record.notes : record.messages
  const source = pool.find((entry) => entry.id === item.source_id)
  if (!source) throw new Error(`Missing ${item.source_type} ${item.source_id}`)
  if (!source.text.includes(item.quote)) throw new Error(`Quote not in ${item.source_id}`)
}

function assertSide(record: CaseRecord, sections: SopSection[], side: ConflictSide): void {
  if (side.kind === "sop") {
    const id = side.id.replace(/^sop:/, "")
    const section = sections.find((item) => item.id === id)
    if (!section?.text.includes(side.quote)) throw new Error(`Conflict quote not in SOP ${id}`)
    return
  }
  if (side.kind === "message") {
    const message = record.messages.find((item) => item.id === side.id)
    if (!message?.text.includes(side.quote)) throw new Error(`Conflict quote not in ${side.id}`)
    return
  }
  if (side.kind === "case_note") {
    const note = record.notes.find((item) => item.id === side.id)
    if (!note?.text.includes(side.quote)) throw new Error(`Conflict quote not in ${side.id}`)
  }
}

function unusedReason(record: CaseRecord, text: string, kind: "note" | "message"): string {
  if (kind === "message" && /tomorrow morning/.test(text)) {
    return "Read. It offers capacity at a time of day. It is not a member-preferred time, and the matched rule does not need it."
  }
  if (kind === "message" && /Deadline on the letter is Friday/.test(text)) {
    return "Read. It says the deadline is Friday and does not state a calendar date. The deadline used is the structured field."
  }
  if (kind === "message" && /still a routine packet/.test(text)) {
    return "Read. It asks whether the packet is routine and does not state a business-day count. The count comes from section 2.1."
  }
  if (kind === "message" && /just do the start call/.test(text) && record.hold_flags.length > 0) {
    return "Read. Section 1.2 stops the procedure before this instruction can be followed."
  }
  return "Read. It was not needed to match the rule, and it was not part of a contradiction."
}
