import { mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs"
import { dirname, join } from "node:path"
import { fileURLToPath } from "node:url"
import { runNextStep } from "../src/lib/runNextStep"
import { parseSop } from "../src/lib/sop"
import type { CaseRecord } from "../src/types"

const root = join(dirname(fileURLToPath(import.meta.url)), "..")
const sop = parseSop(readFileSync(join(root, "data/sop/ops-sop-041.md"), "utf8")).sections
const outDir = join(root, "data/precomputed")
mkdirSync(outDir, { recursive: true })

const files = readdirSync(join(root, "data/cases")).filter((name) => name.endsWith(".json"))
for (const file of files) {
  const record = JSON.parse(readFileSync(join(root, "data/cases", file), "utf8")) as CaseRecord
  const output = runNextStep(record, sop)
  writeFileSync(join(outDir, file), `${JSON.stringify(output, null, 2)}\n`)
  console.log(`${record.id}  ${output.recommended_next_step.action_code}  escalate=${output.escalation.escalate}`)
}
