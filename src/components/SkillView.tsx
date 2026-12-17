import { useMemo } from "react"
import { Marked } from "marked"
import { skillText } from "../catalog"

const marked = new Marked({ gfm: true })

function slug(text: string): string {
  return text
    .replace(/<[^>]+>/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
}

export function SkillView() {
  const headings = useMemo(
    () =>
      [...skillText.matchAll(/^(#{2,3}) (.+)$/gm)].map((match) => ({
        level: match[1].length,
        text: match[2].replace(/`/g, ""),
        id: slug(match[2]),
      })),
    [],
  )
  const html = useMemo(() => {
    const body = skillText.replace(/^---\n[\s\S]*?\n---\n/, "")
    const raw = marked.parse(body, { async: false }) as string
    return raw.replace(/<h([23])>([\s\S]*?)<\/h\1>/g, (_match, level: string, inner: string) => {
      const id = slug(inner)
      return `<h${level} id="${id}">${inner}</h${level}>`
    })
  }, [])

  return (
    <div className="skill-layout">
      <nav className="toc" aria-label="Skill contents">
        <p className="eyebrow">next-step 1.0.0</p>
        {headings.map((heading) => (
          <a key={heading.id} href={`#${heading.id}`} className={heading.level === 3 ? "toc-sub" : ""}>
            {heading.text}
          </a>
        ))}
      </nav>
      <article className="skill-doc" dangerouslySetInnerHTML={{ __html: html }} />
    </div>
  )
}
