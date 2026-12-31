/**
 * Notification à l'agent : nouvelle demande d'estimation reçue par la vitrine
 * (doc 04 §3.7, brief A34). Texte simple : seules les informations données par
 * la personne sont affichées.
 *
 * La première ligne dit l'objet en clair, « Estimation du prix de vente » ou
 * « Estimation du loyer » : l'admin n'affiche pas `intent`, l'e-mail est le
 * seul endroit où l'agent le lit.
 */

import { adminBaseUrl } from "./agency"
import {
  conditionLabel,
  formatPlainCount,
  formatReceivedAt,
  formatRooms,
  formatSurface,
  fullName,
  intentLabel,
  joinSubject,
  propertyTypeLabel,
  telHref,
  text,
} from "./format"
import { type RenderedEmail, renderEmail } from "./layout"

/** Demande telle qu'enregistrée en base (sous-ensemble du modèle `Evaluation`). */
export interface EvaluationForEmail {
  id: string
  createdAt: Date
  intent?: string | null
  propertyType: string
  postalCode?: string | null
  address?: string | null
  surface?: string | null
  rooms?: string | null
  bedrooms?: string | null
  bathrooms?: string | null
  levels?: string | null
  constructionYear?: string | null
  renovations?: string | null
  condition?: string | null
  timeframe?: string | null
  hasBalcony?: boolean
  hasTerrace?: boolean
  hasGarden?: boolean
  hasGarage?: boolean
  hasPool?: boolean
  firstName?: string | null
  lastName: string
  email?: string | null
  phone?: string | null
  message?: string | null
  rgpd?: boolean | null
  referer?: string | null
}

function exteriors(e: EvaluationForEmail): string | null {
  const items = [
    e.hasBalcony && "balcon",
    e.hasTerrace && "terrasse",
    e.hasGarden && "jardin",
    e.hasGarage && "garage ou parking",
    e.hasPool && "piscine",
  ].filter((v): v is string => typeof v === "string")
  if (items.length === 0) return null
  const list = items.join(", ")
  // Seul le premier élément prend la majuscule : « Balcon, garage ou parking ».
  return list.charAt(0).toUpperCase() + list.slice(1)
}

/**
 * Préférence de recontact saisie dans le tunnel : la vitrine l'écrit dans
 * `message` (ligne « Recontact : par téléphone, en fin de journée », doc 04
 * §3.4). Le message reste affiché tel quel plus bas.
 */
export function contactPreference(message: unknown): string | null {
  const raw = text(message)
  if (raw === null) return null
  const match = /^\s*Recontact\s*:\s*(.+?)\s*$/im.exec(raw)
  if (!match) return null
  const value = match[1]
  return value.charAt(0).toUpperCase() + value.slice(1)
}

/** Objet : « Estimation du prix de vente, appartement de 59,5 m², 3 pièces, 92600, Marie Durand ». */
export function evaluationAgentSubject(e: EvaluationForEmail): string {
  const type = propertyTypeLabel(e.propertyType)
  const surface = formatSurface(e.surface)
  const property = type ? `${type.toLowerCase()}${surface ? ` de ${surface}` : ""}` : surface
  return joinSubject([
    intentLabel(e.intent),
    property,
    formatRooms(e.rooms),
    text(e.postalCode),
    fullName(e.firstName, e.lastName),
  ])
}

export function evaluationAgentNotificationEmail(
  e: EvaluationForEmail,
  options: { adminUrl?: string } = {},
): RenderedEmail {
  const phone = text(e.phone)
  const email = text(e.email)
  const message = text(e.message)
  const address = text(e.address)
  const postalCode = text(e.postalCode)
  const adminLink = `${options.adminUrl ?? adminBaseUrl()}/estimations/${encodeURIComponent(e.id)}`

  return renderEmail({
    subject: evaluationAgentSubject(e),
    title: intentLabel(e.intent),
    intro: `Reçue ${formatReceivedAt(e.createdAt)} sur le site.`,
    sections: [
      {
        title: "Contact",
        rows: [
          { label: "Nom", value: fullName(e.firstName, e.lastName) },
          { label: "Téléphone", value: phone, href: telHref(phone) },
          { label: "E-mail", value: email, href: email && `mailto:${email}` },
          { label: "Préférence de recontact", value: contactPreference(message) },
        ],
      },
      {
        title: "Bien à estimer",
        rows: [
          { label: "Type de bien", value: propertyTypeLabel(e.propertyType) },
          { label: "Adresse", value: address },
          // Souvent lu dans l'adresse : inutile de le répéter.
          {
            label: "Code postal",
            value: postalCode && address?.includes(postalCode) ? null : postalCode,
          },
          { label: "Surface habitable", value: formatSurface(e.surface) },
          { label: "Pièces", value: formatRooms(e.rooms) },
          { label: "Chambres", value: formatPlainCount(e.bedrooms) },
          { label: "Salles de bains ou d’eau", value: formatPlainCount(e.bathrooms) },
          { label: "Niveaux", value: formatPlainCount(e.levels) },
          { label: "Extérieurs et annexes", value: exteriors(e) },
          { label: "État général", value: conditionLabel(e.condition) },
          { label: "Époque de construction", value: text(e.constructionYear) },
          { label: "Travaux récents", value: text(e.renovations) },
          // Échéance du projet de vente, libellé lisible envoyé par la vitrine.
          { label: "Échéance du projet", value: text(e.timeframe) },
        ],
      },
      { title: "Message", paragraphs: [{ text: message ?? "Aucun message." }] },
      {
        title: "Voir la demande dans l’admin",
        paragraphs: [{ text: adminLink, link: { text: adminLink, href: adminLink } }],
      },
    ],
  })
}
