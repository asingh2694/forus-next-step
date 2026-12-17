import { useEffect, useMemo, useState } from "react"
import { EvalsView } from "./components/EvalsView"
import { SkillView } from "./components/SkillView"
import { Workbench } from "./components/Workbench"
import { loadDecisions, saveDecisions, type OperatorDecision } from "./decisions"
import type { CaseRecord } from "./types"

type View = "workbench" | "evals" | "skill"

interface Health {
  modelConfigured: boolean
  skillVersion: string
}

function readLocation(): { view: View; caseId: string } {
  const hash = window.location.hash.replace(/^#/, "")
  if (hash.startsWith("/evals")) return { view: "evals", caseId: currentCaseId() }
  if (hash.startsWith("/skill")) return { view: "skill", caseId: currentCaseId() }
  const match = /\/case\/([^/?#]+)/.exec(hash)
  return { view: "workbench", caseId: decodeURIComponent(match?.[1] ?? "MBX-10482") }
}

function currentCaseId(): string {
  const match = /\/case\/([^/?#]+)/.exec(window.location.hash)
  return match ? decodeURIComponent(match[1]) : "MBX-10482"
}

export function App() {
  const [location, setLocation] = useState(readLocation)
  const [demoMode, setDemoMode] = useState(true)
  const [health, setHealth] = useState<Health>({ modelConfigured: false, skillVersion: "1.0.0" })
  const [decisions, setDecisions] = useState<OperatorDecision[]>([])
  const [customCases, setCustomCases] = useState<Record<string, CaseRecord>>({})

  useEffect(() => {
    setDecisions(loadDecisions())
    const onHash = () => setLocation(readLocation())
    window.addEventListener("hashchange", onHash)
    if (!window.location.hash) window.location.hash = "/case/MBX-10482"
    return () => window.removeEventListener("hashchange", onHash)
  }, [])

  useEffect(() => {
    fetch("/api/health")
      .then((response) => (response.ok ? response.json() : Promise.reject(new Error("offline"))))
      .then((body: Health) => setHealth(body))
      .catch(() => setHealth({ modelConfigured: false, skillVersion: "1.0.0" }))
  }, [])

  function navigate(view: View, caseId = location.caseId) {
    const next = view === "workbench" ? `/case/${encodeURIComponent(caseId)}` : `/${view}`
    window.location.hash = next
    setLocation({ view, caseId })
  }

  function logDecision(decision: OperatorDecision) {
    const next = [decision, ...decisions].slice(0, 50)
    setDecisions(next)
    saveDecisions(next)
  }

  const banner = useMemo(() => {
    if (demoMode) {
      return "Demo mode. Saved cases use the committed reference output for next-step 1.0.0. No model is called."
    }
    if (!health.modelConfigured) {
      return "Live model is not configured. Runs stay on the reference output, so this page does not go blank."
    }
    return "Live model is on. A result is shown only after every quote checks out as a copy from the SOP or the case."
  }, [demoMode, health.modelConfigured])

  return (
    <div className="app">
      <header className="topbar">
        <div className="brand">
          <span className="mark" aria-hidden="true">
            Ns
          </span>
          <div>
            <strong>Next step</strong>
            <span>Medication access · one case</span>
          </div>
        </div>
        <nav className="nav" aria-label="Views">
          <button type="button" data-testid="nav-workbench" aria-current={location.view === "workbench" ? "page" : undefined} onClick={() => navigate("workbench")}>
            Workbench
          </button>
          <button type="button" data-testid="nav-evals" aria-current={location.view === "evals" ? "page" : undefined} onClick={() => navigate("evals")}>
            Evals
          </button>
          <button type="button" data-testid="nav-skill" aria-current={location.view === "skill" ? "page" : undefined} onClick={() => navigate("skill")}>
            Skill
          </button>
        </nav>
        <div className="top-meta">
          <span className="version">next-step 1.0.0</span>
          <label className="demo-toggle">
            <input
              type="checkbox"
              checked={demoMode}
              data-testid="demo-toggle"
              onChange={(event) => setDemoMode(event.target.checked)}
            />
            Demo mode
          </label>
        </div>
      </header>
      <p className="banner" data-testid="mode-banner">
        {banner}
      </p>
      {location.view === "workbench" ? (
        <Workbench
          caseId={location.caseId}
          customCases={customCases}
          demoMode={demoMode}
          modelConfigured={health.modelConfigured}
          decisions={decisions}
          onOpenCase={(id) => navigate("workbench", id)}
          onSaveCustom={(record) => setCustomCases((current) => ({ ...current, [record.id]: record }))}
          onDecision={logDecision}
        />
      ) : null}
      {location.view === "evals" ? (
        <EvalsView decisions={decisions} onOpenCase={(id) => navigate("workbench", id)} />
      ) : null}
      {location.view === "skill" ? <SkillView /> : null}
    </div>
  )
}
