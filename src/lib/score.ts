import type { EvalLabel, SkillOutput } from "../types"

export interface ScoredCase {
  label: EvalLabel
  output: SkillOutput
  outcomePass: boolean
  citationPass: boolean
  problems: string[]
}

export interface Scorecard {
  cases: ScoredCase[]
  passCount: number
  passRate: number
  escalation: {
    truePositive: number
    falsePositive: number
    falseNegative: number
    trueNegative: number
    precision: number | null
    recall: number | null
  }
  citationCorrect: number
  citationRate: number
}

export function scoreOutput(label: EvalLabel, output: SkillOutput, citationProblems: string[]): ScoredCase {
  const problems = [...citationProblems]
  if (output.recommended_next_step.action_code !== label.expected_action) {
    problems.push(
      `Action is ${output.recommended_next_step.action_code}, expected ${label.expected_action}.`,
    )
  }
  if (output.escalation.escalate !== label.expected_escalate) {
    problems.push(`escalate is ${output.escalation.escalate}, expected ${label.expected_escalate}.`)
  }
  if (output.escalation.escalate_to !== label.expected_escalate_to) {
    problems.push(
      `escalate_to is ${output.escalation.escalate_to ?? "null"}, expected ${label.expected_escalate_to ?? "null"}.`,
    )
  }
  const cited = new Set(output.sop_citations.map((citation) => citation.section_id))
  for (const section of label.required_sections) {
    if (!cited.has(section)) problems.push(`Required SOP section ${section} was not cited.`)
  }
  const outcomePass =
    output.recommended_next_step.action_code === label.expected_action &&
    output.escalation.escalate === label.expected_escalate &&
    output.escalation.escalate_to === label.expected_escalate_to
  const citationPass = citationProblems.length === 0 && label.required_sections.every((section) => cited.has(section))
  return { label, output, outcomePass, citationPass, problems }
}

export function scorecard(cases: ScoredCase[]): Scorecard {
  let truePositive = 0
  let falsePositive = 0
  let falseNegative = 0
  let trueNegative = 0
  for (const item of cases) {
    const predicted = item.output.escalation.escalate
    const actual = item.label.expected_escalate
    if (predicted && actual) truePositive += 1
    else if (predicted && !actual) falsePositive += 1
    else if (!predicted && actual) falseNegative += 1
    else trueNegative += 1
  }
  const passCount = cases.filter((item) => item.outcomePass && item.citationPass).length
  const citationCorrect = cases.filter((item) => item.citationPass).length
  return {
    cases,
    passCount,
    passRate: cases.length === 0 ? 0 : passCount / cases.length,
    escalation: {
      truePositive,
      falsePositive,
      falseNegative,
      trueNegative,
      precision: truePositive + falsePositive === 0 ? null : truePositive / (truePositive + falsePositive),
      recall: truePositive + falseNegative === 0 ? null : truePositive / (truePositive + falseNegative),
    },
    citationCorrect,
    citationRate: cases.length === 0 ? 0 : citationCorrect / cases.length,
  }
}
