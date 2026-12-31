/**
 * Accusé de réception envoyé au demandeur d'une estimation.
 * Aucun délai ni engagement non validé par le cabinet (brief §6.2, §10).
 */

import type { AgencyInfo } from "./agency"
import type { EvaluationForEmail } from "./evaluation-agent-notification"
import {
  formatRooms,
  formatSurface,
  intentKey,
  intentLabel,
  oneLine,
  propertyTypeLabel,
  telHref,
  text,
} from "./format"
import { type Paragraph, type RenderedEmail, renderEmail } from "./layout"

const INTENT_PHRASES: Record<string, string> = {
  ESTIMATION_VENTE: "votre demande d’estimation du prix de vente",
  ESTIMATION_LOYER: "votre demande d’estimation du loyer",
}

export function evaluationConfirmationEmail(
  e: EvaluationForEmail,
  agency: AgencyInfo,
): RenderedEmail {
  const subject = "Votre demande d’estimation est bien arrivée"
  const firstName = oneLine(e.firstName)
  const intent = intentKey(e.intent)
  const what = (intent && INTENT_PHRASES[intent]) || "votre demande d’estimation"
  const thanks = firstName ? `Merci, ${firstName}.` : "Merci."
  const received = `${thanks} Nous avons bien reçu ${what}.`

  const next: Paragraph[] = [{ text: "Nous vous recontactons pour convenir d’une visite du bien." }]
  const phoneHref = telHref(agency.phone)
  if (agency.phone && phoneHref) {
    next.push({
      text: `Une question d’ici là ? Appelez-nous au ${agency.phone}${agency.email ? " ou répondez à cet e-mail" : ""}.`,
      link: { text: agency.phone, href: phoneHref },
    })
  } else if (agency.email) {
    next.push({ text: "Une question d’ici là ? Répondez simplement à cet e-mail." })
  }

  return renderEmail({
    subject,
    title: "Votre demande est bien arrivée.",
    intro: received,
    sections: [
      {
        title: "Votre demande",
        rows: [
          { label: "Objet", value: intentLabel(e.intent) },
          { label: "Type de bien", value: propertyTypeLabel(e.propertyType) },
          { label: "Adresse", value: text(e.address) },
          { label: "Surface habitable", value: formatSurface(e.surface) },
          { label: "Pièces", value: formatRooms(e.rooms) },
        ],
      },
      { title: "La suite", paragraphs: next },
    ],
    footer: [
      agency.address ? `${agency.name}, ${agency.address}` : agency.name,
      `Vos informations servent uniquement à vous recontacter au sujet de cette demande. Vous pouvez en demander la rectification ou la suppression à tout moment${agency.email ? ` en écrivant à ${agency.email}` : ""}.`,
    ],
  })
}
