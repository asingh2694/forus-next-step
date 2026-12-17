import sopMarkdown from "../data/sop/ops-sop-041.md?raw"
import skillMarkdown from "../skills/next-step/SKILL.md?raw"
import catalogFile from "../data/catalog.json"
import labelFile from "../data/evals/labels.json"
import { parseSop } from "./lib/sop"
import type { CaseRecord, EvalLabel, SkillOutput } from "./types"

const caseFiles = import.meta.glob("../data/cases/*.json", {
  eager: true,
  import: "default",
}) as Record<string, CaseRecord>

const precomputedFiles = import.meta.glob("../data/precomputed/*.json", {
  eager: true,
  import: "default",
}) as Record<string, SkillOutput>

function byId<T extends { id?: string; case_id?: string }>(files: Record<string, T>, key: "id" | "case_id"): Record<string, T> {
  const out: Record<string, T> = {}
  for (const [path, value] of Object.entries(files)) {
    const fromPath = path.split("/").pop()?.replace(/\.json$/, "") ?? ""
    const id = key === "id" ? value.id ?? fromPath : value.case_id ?? fromPath
    out[id] = value
  }
  return out
}

export const sopDocument = parseSop(sopMarkdown)
export const sopText = sopMarkdown
export const skillText = skillMarkdown
export const cases = byId(caseFiles, "id")
export const precomputed = byId(precomputedFiles, "case_id")
export const labels = labelFile as EvalLabel[]
export const queueIds = catalogFile.queue
export const examples = catalogFile.examples as Record<string, string>

export function caseById(id: string, custom: Record<string, CaseRecord> = {}): CaseRecord | undefined {
  return custom[id] ?? cases[id]
}
