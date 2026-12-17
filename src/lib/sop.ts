import type { SopSection } from "../types"

export interface ParsedSop {
  preamble: string
  sections: SopSection[]
}

export function parseSop(markdown: string): ParsedSop {
  const lines = markdown.split(/\r?\n/)
  const preamble: string[] = []
  const sections: SopSection[] = []
  let current: { id: string; heading: string; lines: string[] } | null = null

  for (const line of lines) {
    const heading = /^(#{2,3}) (\d+(?:\.\d+)?)\.?\s+(.+)$/.exec(line)
    if (heading) {
      if (current) sections.push(finish(current))
      current = { id: heading[2], heading: heading[3].trim(), lines: [] }
      continue
    }
    if (!current) preamble.push(line)
    else current.lines.push(line)
  }
  if (current) sections.push(finish(current))

  return { preamble: preamble.join("\n").trim(), sections }
}

function finish(section: { id: string; heading: string; lines: string[] }): SopSection {
  return {
    id: section.id,
    heading: section.heading,
    text: section.lines.join("\n").trim(),
  }
}

export function sectionMap(sections: SopSection[]): Map<string, SopSection> {
  return new Map(sections.map((section) => [section.id, section]))
}
