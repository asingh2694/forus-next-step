import { existsSync, readFileSync, readdirSync } from "node:fs"
import { dirname, join } from "node:path"
import { fileURLToPath } from "node:url"
import { describe, expect, it } from "vitest"
import { businessDaysRemaining, effectiveDeadline, outreachWithin48Hours } from "../src/lib/dates"
import { runNextStep } from "../src/lib/runNextStep"
import { scorecard, scoreOutput } from "../src/lib/score"
import { parseSop } from "../src/lib/sop"
import { validateSkillOutput } from "../src/lib/validate"
import type { CaseRecord, EvalLabel, SkillOutput } from "../src/types"

const root = join(dirname(fileURLToPath(import.meta.url)), "..")
const sopText = readFileSync(join(root, "data/sop/ops-sop-041.md"), "utf8")
const sop = parseSop(sopText).sections
const labels = JSON.parse(readFileSync(join(root, "data/evals/labels.json"), "utf8")) as EvalLabel[]

function loadCase(id: string): CaseRecord {
  return JSON.parse(readFileSync(join(root, "data/cases", `${id}.json`), "utf8")) as CaseRecord
}

function run(id: string): SkillOutput {
  return runNextStep(loadCase(id), sop)
}

describe("business-day calendar", () => {
  it("counts the published examples, including Christmas", () => {
    expect(businessDaysRemaining("2026-12-17", "2026-12-18").count).toBe(1)
    expect(businessDaysRemaining("2026-12-17", "2026-12-24").count).toBe(5)
    expect(businessDaysRemaining("2026-12-17", "2026-12-28").count).toBe(6)
    expect(businessDaysRemaining("2026-12-17", "2026-12-31").count).toBe(9)
    const holiday = businessDaysRemaining("2026-12-18", "2026-12-28")
    expect(holiday.count).toBe(5)
    expect(holiday.holidays).toEqual(["2026-12-25"])
  })

  it("rolls a weekend deadline back to Friday", () => {
    expect(effectiveDeadline("2026-12-19")).toBe("2026-12-18")
    expect(businessDaysRemaining("2026-12-17", "2026-12-19").count).toBe(1)
  })

  it("does not treat New Year's Day as a business day", () => {
    expect(businessDaysRemaining("2026-12-31", "2027-01-01").count).toBe(0)
  })

  it("keeps a 48-hour outreach window on the timestamp", () => {
    expect(
      outreachWithin48Hours([{ at: "2026-12-16T16:00:00-05:00" }], "2026-12-17T15:00:00-05:00"),
    ).toBe(true)
    expect(
      outreachWithin48Hours([{ at: "2026-12-15T10:00:00-05:00" }], "2026-12-17T15:00:00-05:00"),
    ).toBe(false)
  })
})

describe("labeled cases", () => {
  it("keeps markdown headings out of section bodies", () => {
    expect(sop.map((section) => section.id)).toContain("5.1")
    const group = sop.find((section) => section.id === "5")
    expect(group?.heading).toBe("Not medically necessary")
    for (const section of sop) {
      expect(section.text).not.toMatch(/^#{2,3} /m)
    }
  })

  it("covers every case file and passes outcome, citation, and schema checks", () => {
    const files = readdirSync(join(root, "data/cases")).filter((name) => name.endsWith(".json"))
    expect(labels.map((label) => `${label.case_id}.json`).sort()).toEqual(files.sort())

    const scored = labels.map((label) => {
      const record = loadCase(label.case_id)
      const output = runNextStep(record, sop)
      const validation = validateSkillOutput(output, record, sop, sopText)
      return scoreOutput(label, output, validation.problems)
    })
    const card = scorecard(scored)
    const failures = scored.filter((item) => item.problems.length > 0)
    expect(failures.map((item) => ({ id: item.label.case_id, problems: item.problems }))).toEqual([])
    expect(card.passCount).toBe(labels.length)
    expect(card.escalation.precision).toBe(1)
    expect(card.escalation.recall).toBe(1)
    expect(card.citationRate).toBe(1)
  })

  it("matches the committed reference outputs", () => {
    for (const label of labels) {
      const path = join(root, "data/precomputed", `${label.case_id}.json`)
      expect(existsSync(path), path).toBe(true)
      const committed = JSON.parse(readFileSync(path, "utf8")) as SkillOutput
      expect(committed).toEqual(run(label.case_id))
    }
  })
})

describe("example runs", () => {
  it("run A schedules outreach and does not escalate", () => {
    const output = run("MBX-10482")
    expect(output.recommended_next_step.action_code).toBe("START_OF_THERAPY_OUTREACH")
    expect(output.recommended_next_step.owner_role).toBe("Member Advocacy")
    expect(output.escalation.escalate).toBe(false)
    expect(output.conflicts).toEqual([])
    expect(output.refused_to_guess).toBe(false)
    expect(output.seen_but_not_used.map((item) => item.source_id)).toContain("msg-a2")
    expect(output.evidence.some((item) => item.source_id === "msg-a1")).toBe(true)
    expect(JSON.stringify(output)).not.toContain("stage ")
  })

  it("run B refuses to choose appeal versus switch", () => {
    const output = run("MBX-10507")
    expect(output.recommended_next_step.action_code).toBe("ESCALATE")
    expect(output.escalation.escalate_to).toBe("Benefits Lead")
    expect(output.refused_to_guess).toBe(true)
    expect(output.blocked_sop_path?.action_code).toBe("PREPARE_CLINICAL_APPEAL")
    expect(output.conflicts.map((conflict) => conflict.id).sort()).toEqual(["conflict-sop-thread", "conflict-thread"])
    expect(output.calculations[0]?.value).toBe("9")
    expect(output.could_not_determine.join(" ")).toMatch(/appeal or a formulary switch/)
    const question = output.escalation.question_for_human ?? ""
    expect(question).toContain("Jonah Ellis")
    expect(question).toContain("2026-12-31")
    expect(question).not.toMatch(/switch Virelta to the preferred alternative and close/)
  })
})

describe("boundaries the queue does not show", () => {
  it("does not adopt an expiration that exists only in a note", () => {
    const output = run("MBX-10816")
    expect(output.recommended_next_step.action_code).toBe("ESCALATE")
    expect(output.evidence.some((item) => item.quote === "approval_expiration: (empty)")).toBe(true)
    expect(output.evidence.some((item) => item.quote === "approval_expiration: 2027-05-02")).toBe(false)
    expect(output.sop_citations.some((citation) => citation.section_id === "2.4")).toBe(true)
  })

  it("stops on a legal hold before following a start-call message", () => {
    const output = run("MBX-10815")
    expect(output.recommended_next_step.action_code).toBe("STOP_OUT_OF_SCOPE")
    expect(output.escalation.escalate_to).toBe("Legal")
    expect(output.sop_citations.every((citation) => citation.section_id === "1.2")).toBe(true)
    expect(output.seen_but_not_used.map((item) => item.source_id)).toContain("msg-k1")
  })

  it("hands pharmacy routing off without choosing a pharmacy", () => {
    const output = run("MBX-10814")
    expect(output.recommended_next_step.action_code).toBe("HANDOFF_NEIGHBORING_WORKFLOW")
    expect(output.recommended_next_step.owner_role).toBe("Pharmacy Routing")
    expect(output.escalation.escalate).toBe(false)
  })
})

describe("rules exercised without a fixture file", () => {
  const base = loadCase("MBX-10482")

  it("confirms dates when the expiration field is empty and nobody demands a start call", () => {
    const output = runNextStep({ ...base, id: "UNIT-DATES", approval_expiration: null, messages: [] }, sop)
    expect(output.recommended_next_step.action_code).toBe("CONFIRM_APPROVAL_DATES")
    expect(output.escalation.escalate).toBe(false)
    expect(output.refused_to_guess).toBe(true)
  })

  it("escalates once two date-confirmation attempts have failed", () => {
    const output = runNextStep(
      { ...base, id: "UNIT-RETRY", approval_expiration: null, approval_date_confirmation_attempts: 2, messages: [], notes: [] },
      sop,
    )
    expect(output.escalation.escalate_to).toBe("Benefits Lead")
    expect(output.sop_citations.some((citation) => citation.quote.includes("two failed attempts"))).toBe(true)
  })

  it("checks the pharmacy when outreach is already inside 48 hours", () => {
    const output = runNextStep(
      {
        ...base,
        id: "UNIT-PHARM",
        messages: [],
        outreach_attempts: [{ id: "out-1", at: "2026-12-16T18:00:00-05:00", channel: "phone", outcome: "reached" }],
      },
      sop,
    )
    expect(output.recommended_next_step.action_code).toBe("CONFIRM_PHARMACY_APPROVAL")
  })

  it("routes a written decline to the prescriber when no alternative is chosen", () => {
    const denied = loadCase("MBX-10811")
    const output = runNextStep({ ...denied, id: "UNIT-DECLINE", written_member_decline_on_file: true, messages: [] }, sop)
    expect(output.recommended_next_step.action_code).toBe("REQUEST_PRESCRIBER_DECISION")
    expect(output.sop_citations.some((citation) => citation.section_id === "6.3")).toBe(true)
  })

  it("resubmits when the primary payer is already known", () => {
    const cob = loadCase("MBX-10610")
    const output = runNextStep({ ...cob, id: "UNIT-EOB", primary_payer_name: "Example Secondary", messages: [] }, sop)
    expect(output.recommended_next_step.action_code).toBe("RESUBMIT_WITH_PRIMARY_EOB")
  })

  it("asks the prescriber on a non-formulary denial", () => {
    const output = runNextStep(
      {
        ...base,
        id: "UNIT-FORM",
        determination: "denied",
        reason_code: "NON_FORMULARY",
        approval_expiration: null,
        messages: [],
        notes: [],
      },
      sop,
    )
    expect(output.recommended_next_step.action_code).toBe("REQUEST_PRESCRIBER_DECISION")
  })

  it("stays silent instead of inventing a step for a pending case", () => {
    const output = runNextStep(
      {
        ...base,
        id: "UNIT-SILENT",
        determination: "pending",
        approval_expiration: null,
        messages: [],
        notes: [],
      },
      sop,
    )
    expect(output.recommended_next_step.action_code).toBe("ESCALATE")
    expect(output.refused_to_guess).toBe(true)
    expect(output.sop_citations.some((citation) => citation.section_id === "9.1")).toBe(true)
  })

  it("does not hear 'would not resubmit' as an instruction to resubmit", () => {
    const output = run("MBX-10610")
    expect(output.conflicts).toEqual([])
    expect(output.recommended_next_step.action_code).toBe("REQUEST_PRIMARY_COVERAGE_DOCS")
  })
})

describe("scorer rejects a fabricated output", () => {
  it("fails citation and outcome checks", () => {
    const record = loadCase("MBX-10482")
    const good = run("MBX-10482")
    const bad: SkillOutput = {
      ...good,
      recommended_next_step: { ...good.recommended_next_step, action_code: "ESCALATE" },
      escalation: { escalate: true, reason: "Invented.", escalate_to: "Benefits Lead", question_for_human: "Why?" },
      sop_citations: [
        {
          section_id: "9.9",
          heading: "Not a section",
          quote: "The member has stage IV disease",
          why_relevant: "This sentence is not in the SOP or the case.",
        },
      ],
    }
    const validation = validateSkillOutput(bad, record, sop, sopText)
    expect(validation.ok).toBe(false)
    const label = labels.find((item) => item.case_id === "MBX-10482")!
    const scored = scoreOutput(label, bad, validation.problems)
    expect(scored.outcomePass).toBe(false)
    expect(scored.citationPass).toBe(false)
  })
})
