const HOLIDAYS = new Set(["2026-12-25", "2027-01-01"])

function parseISODate(iso: string): Date {
  const [year, month, day] = iso.slice(0, 10).split("-").map(Number)
  return new Date(Date.UTC(year, month - 1, day))
}

function formatISODate(date: Date): string {
  return date.toISOString().slice(0, 10)
}

function addDays(date: Date, days: number): Date {
  const next = new Date(date.getTime())
  next.setUTCDate(next.getUTCDate() + days)
  return next
}

export function calendarDate(iso: string): string {
  return iso.slice(0, 10)
}

/** Weekend deadlines move back to the previous Friday before the count. */
export function effectiveDeadline(deadlineIso: string): string {
  let end = parseISODate(deadlineIso)
  const day = end.getUTCDay()
  if (day === 6) end = addDays(end, -1)
  if (day === 0) end = addDays(end, -2)
  return formatISODate(end)
}

export interface BusinessDayCount {
  count: number
  holidays: string[]
  effectiveDeadline: string
}

/**
 * Business days strictly after `asOf` and on or before the deadline.
 * SOP 2.1. Holidays encoded for this SOP version: 2026-12-25 and 2027-01-01.
 */
export function businessDaysRemaining(asOfIso: string, deadlineIso: string): BusinessDayCount {
  const effective = effectiveDeadline(deadlineIso)
  const end = parseISODate(effective)
  const start = parseISODate(calendarDate(asOfIso))
  const holidays: string[] = []
  let count = 0
  for (let cursor = addDays(start, 1); cursor.getTime() <= end.getTime(); cursor = addDays(cursor, 1)) {
    const day = cursor.getUTCDay()
    if (day === 0 || day === 6) continue
    const iso = formatISODate(cursor)
    if (HOLIDAYS.has(iso)) {
      holidays.push(iso)
      continue
    }
    count += 1
  }
  return { count, holidays, effectiveDeadline: effective }
}

export function outreachWithin48Hours(
  attempts: { at: string }[],
  asOfIso: string,
): boolean {
  const end = new Date(asOfIso).getTime()
  const start = end - 48 * 60 * 60 * 1000
  return attempts.some((attempt) => {
    const at = new Date(attempt.at).getTime()
    return at >= start && at <= end
  })
}

export function expirationState(
  approvalExpiration: string | null,
  asOfIso: string,
): "missing" | "expired" | "valid" {
  if (!approvalExpiration) return "missing"
  return approvalExpiration < calendarDate(asOfIso) ? "expired" : "valid"
}
