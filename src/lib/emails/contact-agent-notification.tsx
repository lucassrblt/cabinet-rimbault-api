/**
 * Notification à l'agent : nouveau message envoyé par le formulaire de contact
 * de la vitrine (page Contact ou fiche d'un bien). Texte simple : seules les
 * informations données par la personne sont affichées.
 */

import { adminBaseUrl } from "./agency"
import {
  formatReceivedAt,
  fullName,
  joinSubject,
  LEAD_FINANCING_LABELS,
  LEAD_PROFILE_LABELS,
  leadSubjectLabel,
  telHref,
  text,
} from "./format"
import { type RenderedEmail, renderEmail } from "./layout"

/** Message tel qu'enregistré en base (sous-ensemble du modèle `Lead`). */
export interface LeadForEmail {
  id: string
  createdAt: Date
  subject: string
  propertyReference?: string | null
  profile?: string | null
  financing?: string | null
  visitAvailability?: string[] | null
  propertyAddress?: string | null
  firstName?: string | null
  lastName: string
  email?: string | null
  phone?: string | null
  message?: string | null
  rgpd?: boolean | null
  page?: string | null
  referer?: string | null
}

function label(map: Record<string, string>, value: unknown): string | null {
  const key = text(value)
  return key === null ? null : (map[key] ?? key)
}

/** Objet : « Demande au sujet d’un bien en vente, réf. 10.131, Marie Durand ». */
export function contactAgentSubject(lead: LeadForEmail): string {
  const reference = text(lead.propertyReference)
  return joinSubject([
    leadSubjectLabel(lead.subject),
    reference ? `réf. ${reference}` : null,
    fullName(lead.firstName, lead.lastName),
  ])
}

export function contactAgentNotificationEmail(
  lead: LeadForEmail,
  options: { adminUrl?: string } = {},
): RenderedEmail {
  const phone = text(lead.phone)
  const email = text(lead.email)
  const message = text(lead.message)
  const availability = (lead.visitAvailability ?? [])
    .map((v) => text(v))
    .filter((v): v is string => v !== null)
  const adminLink = `${options.adminUrl ?? adminBaseUrl()}/leads/${encodeURIComponent(lead.id)}`

  return renderEmail({
    subject: contactAgentSubject(lead),
    title: leadSubjectLabel(lead.subject),
    intro: `Reçu ${formatReceivedAt(lead.createdAt)} sur le site.`,
    sections: [
      {
        title: "Contact",
        rows: [
          { label: "Nom", value: fullName(lead.firstName, lead.lastName) },
          { label: "Téléphone", value: phone, href: telHref(phone) },
          { label: "E-mail", value: email, href: email && `mailto:${email}` },
        ],
      },
      {
        title: "Demande",
        rows: [
          { label: "Référence du bien", value: text(lead.propertyReference) },
          { label: "Adresse du bien", value: text(lead.propertyAddress) },
          { label: "Profil", value: label(LEAD_PROFILE_LABELS, lead.profile) },
          { label: "Financement", value: label(LEAD_FINANCING_LABELS, lead.financing) },
          { label: "Disponibilités pour une visite", value: availability.join(", ") },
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
