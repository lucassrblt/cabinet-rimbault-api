/**
 * Gabarit unique des e-mails : du texte simple et ordonné.
 *
 * Un titre, des rubriques, une information par ligne. La version HTML dit la
 * même chose que la version texte, avec les titres en gras et des liens : ni
 * tableau, ni couleur, ni image, pour que chaque messagerie l'affiche avec ses
 * propres réglages (mode sombre compris). Toute valeur est échappée ici.
 */

import { escapeHtml } from "./format"

/** E-mail prêt à l'envoi : objet, HTML et version texte. */
export interface RenderedEmail {
  subject: string
  html: string
  text: string
}

/** Ligne « Libellé : valeur », omise si la valeur est vide. */
export interface Row {
  label: string
  value: string | null
  /** Rend la valeur cliquable dans la version HTML. */
  href?: string | null
}

/** Texte libre, retours à la ligne conservés. */
export interface Paragraph {
  text: string
  /** Partie du texte rendue cliquable dans la version HTML. */
  link?: { text: string; href: string } | null
}

export interface Section {
  title: string
  rows?: Row[]
  paragraphs?: Paragraph[]
}

export interface EmailContent {
  subject: string
  title: string
  intro: string
  sections: Section[]
  /** Mentions de fin, séparées du corps par « -- ». */
  footer?: string[]
}

const NBSP = "\u00A0"

function visible(rows: Row[] = []): Row[] {
  return rows.filter((r) => r.value !== null && r.value !== "")
}

/** Texte brut → HTML : échappé, retours à la ligne conservés. */
function multiline(value: string): string {
  return escapeHtml(value).replace(/\r?\n/g, "<br />")
}

function anchor(href: string, label: string): string {
  return `<a href="${escapeHtml(href)}">${multiline(label)}</a>`
}

function rowHtml({ label, value, href }: Row): string {
  const content = value as string
  return `${escapeHtml(label)}${NBSP}: ${href ? anchor(href, content) : multiline(content)}`
}

function paragraphHtml({ text, link }: Paragraph): string {
  const at = link ? text.indexOf(link.text) : -1
  if (!link || at === -1) return multiline(text)
  const after = text.slice(at + link.text.length)
  return `${multiline(text.slice(0, at))}${anchor(link.href, link.text)}${multiline(after)}`
}

function p(html: string): string {
  return `<p style="margin:0 0 16px">${html}</p>`
}

function sectionHtml(section: Section): string {
  const rows = visible(section.rows).map(rowHtml).join("<br />\n")
  const blocks = [rows, ...(section.paragraphs ?? []).map(paragraphHtml)].filter(Boolean)
  const title = `<h2 style="margin:28px 0 6px;font-size:16px;font-weight:bold">${escapeHtml(section.title)}</h2>`
  return [title, ...blocks.map(p)].join("\n")
}

function sectionText(section: Section): string {
  const rows = visible(section.rows)
    .map((r) => `${r.label}${NBSP}: ${r.value}`)
    .join("\n")
  const blocks = [rows, ...(section.paragraphs ?? []).map((block) => block.text)].filter(Boolean)
  return `${section.title}\n${"-".repeat(section.title.length)}\n${blocks.join("\n\n")}`
}

/** Une rubrique sans contenu n'est pas affichée. */
function hasContent(section: Section): boolean {
  return visible(section.rows).length > 0 || (section.paragraphs ?? []).length > 0
}

export function renderEmail(content: EmailContent): RenderedEmail {
  const sections = content.sections.filter(hasContent)
  const footer = content.footer ?? []

  const html = `<!DOCTYPE html>
<html lang="fr">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${escapeHtml(content.subject)}</title>
</head>
<body style="margin:0;padding:16px;font-family:Arial,Helvetica,sans-serif;font-size:16px;line-height:1.6">
<div style="max-width:600px">
<h1 style="margin:0 0 6px;font-size:20px;line-height:1.3;font-weight:bold">${escapeHtml(content.title)}</h1>
${p(escapeHtml(content.intro))}
${sections.map(sectionHtml).join("\n")}
${footer.length > 0 ? `<div style="margin-top:28px;font-size:14px">\n${footer.map((line) => p(escapeHtml(line))).join("\n")}\n</div>` : ""}
</div>
</body>
</html>`

  const text = [
    `${content.title}\n${content.intro}`,
    ...sections.map(sectionText),
    ...(footer.length > 0 ? [`-- \n${footer.join("\n")}`] : []),
  ].join("\n\n")

  return { subject: content.subject, html, text }
}
