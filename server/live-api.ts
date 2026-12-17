import { readFileSync } from "node:fs"
import type { IncomingMessage, ServerResponse } from "node:http"
import { join } from "node:path"
import type { Connect, Plugin } from "vite"
import type { CaseRecord } from "../src/types"
import { parseSop } from "../src/lib/sop"
import { validateSkillOutput } from "../src/lib/validate"

function readBody(req: IncomingMessage): Promise<string> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = []
    req.on("data", (chunk: Buffer) => chunks.push(chunk))
    req.on("end", () => resolve(Buffer.concat(chunks).toString("utf8")))
    req.on("error", reject)
  })
}

function send(res: ServerResponse, status: number, body: unknown) {
  res.statusCode = status
  res.setHeader("Content-Type", "application/json")
  res.end(JSON.stringify(body))
}

export function liveApi(): Plugin {
  const handler: Connect.NextHandleFunction = async (req, res, next) => {
    const url = req.url?.split("?")[0]
    if (url !== "/api/health" && url !== "/api/run") {
      next()
      return
    }
    if (url === "/api/health") {
      send(res, 200, {
        skillVersion: "1.0.0",
        modelConfigured: Boolean(process.env.OPENAI_API_KEY),
        model: process.env.OPENAI_MODEL || "gpt-4.1-mini",
      })
      return
    }
    if (req.method !== "POST") {
      send(res, 405, { ok: false, problems: ["Use POST."] })
      return
    }
    if (!process.env.OPENAI_API_KEY) {
      send(res, 503, {
        ok: false,
        problems: ["No OPENAI_API_KEY is configured. Demo mode stays on the reference output."],
      })
      return
    }
    try {
      const payload = JSON.parse(await readBody(req)) as { case?: CaseRecord }
      if (!payload.case?.id) {
        send(res, 400, { ok: false, problems: ["Request body needs a case."] })
        return
      }
      const root = process.cwd()
      const sopText = readFileSync(join(root, "data/sop/ops-sop-041.md"), "utf8")
      const sections = parseSop(sopText).sections
      const skill = readFileSync(join(root, "skills/next-step/SKILL.md"), "utf8")
      const prompt = readFileSync(join(root, "skills/next-step/prompt.v1.md"), "utf8")
      const schema = readFileSync(join(root, "skills/next-step/output.schema.json"), "utf8")
      const user = prompt
        .split("## User")[1]
        .replace("{{SOP}}", sopText)
        .replace("{{SKILL_MD}}", skill)
        .replace("{{OUTPUT_SCHEMA}}", schema)
        .replace("{{CASE_JSON}}", JSON.stringify(payload.case))
      const system = prompt.split("## User")[0].replace(/^#.*\n+/, "").trim()
      const response = await fetch(`${process.env.OPENAI_BASE_URL || "https://api.openai.com/v1"}/chat/completions`, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${process.env.OPENAI_API_KEY}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          model: process.env.OPENAI_MODEL || "gpt-4.1-mini",
          temperature: 0,
          response_format: { type: "json_object" },
          messages: [
            { role: "system", content: system },
            { role: "user", content: user },
          ],
        }),
      })
      if (!response.ok) {
        send(res, 502, { ok: false, problems: [`Model request failed (${response.status}).`] })
        return
      }
      const data = (await response.json()) as { choices?: { message?: { content?: string } }[] }
      const text = data.choices?.[0]?.message?.content ?? ""
      const output = JSON.parse(text) as unknown
      const validation = validateSkillOutput(output, payload.case, sections, sopText)
      if (!validation.ok) {
        send(res, 422, { ok: false, problems: validation.problems })
        return
      }
      send(res, 200, { ok: true, source: "model", output })
    } catch (error) {
      const message = error instanceof Error ? error.message : "Live run failed."
      send(res, 500, { ok: false, problems: [message] })
    }
  }

  return {
    name: "next-step-live-api",
    configureServer(server) {
      server.middlewares.use(handler)
    },
    configurePreviewServer(server) {
      server.middlewares.use(handler)
    },
  }
}
