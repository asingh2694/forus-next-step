export interface OperatorDecision {
  id: string
  at: string
  case_id: string
  skill_version: string
  recommended_action: string
  decision: "accept" | "override" | "escalate"
  reason: string
  override_action: string
}

const KEY = "forus-next-step-decisions-v1"

export function loadDecisions(): OperatorDecision[] {
  try {
    const raw = localStorage.getItem(KEY)
    if (!raw) return []
    const parsed = JSON.parse(raw) as OperatorDecision[]
    return Array.isArray(parsed) ? parsed : []
  } catch {
    return []
  }
}

export function saveDecisions(items: OperatorDecision[]) {
  localStorage.setItem(KEY, JSON.stringify(items))
}
