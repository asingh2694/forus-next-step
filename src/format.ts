import type { CaseRecord, CaseType, Determination } from "./types"

const CASE_TYPES: Record<CaseType, string> = {
  prior_auth: "Prior authorization",
  appeal: "Appeal",
  claim_rejection: "Claim rejection",
  coverage_exception: "Coverage exception",
  financial_assistance: "Financial assistance",
  pharmacy_routing: "Pharmacy routing",
}

export function caseTypeLabel(value: CaseType): string {
  return CASE_TYPES[value]
}

export function determinationLabel(value: Determination): string {
  return value.charAt(0).toUpperCase() + value.slice(1)
}

export function formatWhen(iso: string): string {
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return iso
  return new Intl.DateTimeFormat("en-US", {
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
    timeZone: "America/New_York",
  }).format(date)
}

export function formatDay(iso: string): string {
  const date = new Date(`${iso.slice(0, 10)}T12:00:00Z`)
  return new Intl.DateTimeFormat("en-US", {
    weekday: "short",
    month: "short",
    day: "numeric",
    year: "numeric",
    timeZone: "UTC",
  }).format(date)
}

export function drugLabel(record: CaseRecord): string {
  return [record.drug.name, record.drug.strength].filter((part) => part.trim()).join(" ")
}

export function markQuotes(text: string, quotes: string[]): Array<string | { quote: string }> {
  if (quotes.length === 0) return [text]
  const parts: Array<string | { quote: string }> = []
  let rest = text
  while (rest.length > 0) {
    let best: { index: number; quote: string } | null = null
    for (const quote of quotes) {
      if (!quote) continue
      const index = rest.indexOf(quote)
      if (index >= 0 && (!best || index < best.index || (index === best.index && quote.length > best.quote.length))) {
        best = { index, quote }
      }
    }
    if (!best) {
      parts.push(rest)
      break
    }
    if (best.index > 0) parts.push(rest.slice(0, best.index))
    parts.push({ quote: best.quote })
    rest = rest.slice(best.index + best.quote.length)
  }
  return parts
}
