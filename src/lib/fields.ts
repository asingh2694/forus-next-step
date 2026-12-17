import type { CaseRecord } from "../types"

export function canonicalFieldQuote(record: CaseRecord, sourceId: string): string | null {
  switch (sourceId) {
    case "field:determination":
      return `determination: ${record.determination}`
    case "field:reason_code":
      return `reason_code: ${record.reason_code ?? "(empty)"}`
    case "field:approval_expiration":
      return `approval_expiration: ${record.approval_expiration ?? "(empty)"}`
    case "field:appeal_deadline":
      return `appeal_deadline: ${record.appeal_deadline ?? "(empty)"}`
    case "field:written_member_decline_on_file":
      return `written_member_decline_on_file: ${record.written_member_decline_on_file}`
    case "field:outreach_count":
      return `outreach_attempts: ${record.outreach_attempts.length}`
    case "field:primary_payer_name":
      return `primary_payer_name: ${record.primary_payer_name ?? "(empty)"}`
    case "field:dispensing_pharmacy":
      return `dispensing_pharmacy: ${record.dispensing_pharmacy ?? "(empty)"}`
    case "field:member_state":
      return `member_state: ${record.member.state}`
    case "field:case_type":
      return `case_type: ${record.case_type}`
    case "field:hold_flags":
      return `hold_flags: ${record.hold_flags.length ? record.hold_flags.join(", ") : "(none)"}`
    case "field:as_of":
      return `as_of: ${record.as_of}`
    case "field:prescriber_alternative_in_writing":
      return `prescriber_alternative_in_writing: ${record.prescriber_alternative_in_writing}`
    case "field:approval_date_confirmation_attempts":
      return `approval_date_confirmation_attempts: ${record.approval_date_confirmation_attempts}`
    default:
      return null
  }
}

export function drugLabel(record: CaseRecord): string {
  return [record.drug.name, record.drug.strength].filter((part) => part.trim()).join(" ")
}

export function daysPhrase(count: number): string {
  return count === 1 ? "1 business day remains" : `${count} business days remain`
}
