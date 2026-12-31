/**
 * Accusé de réception envoyé à la personne qui a écrit par le formulaire de
 * contact. Aucun délai ni engagement non validé par le cabinet.
 */

import type { AgencyInfo } from "./agency"
import type { LeadForEmail } from "./contact-agent-notification"
import { boundSubject, oneLine, telHref, text } from "./format"
import { type RenderedEmail, renderEmail } from "./layout"

/** Objet du message, tel que le visiteur l'a choisi. */
const SUBJECT_LABELS: Record<string, string> = {
  BIEN_SALE: "Un bien en vente",
  BIEN_RENT: "Un bien en location",
  ESTIMATION: "Une estimation",
  APPOINTMENT: "Un rendez-vous",
  MISE_EN_LOCATION: "La mise en location d’un bien",
  RECHERCHE: "Une recherche de bien",
  OTHER: "Une question",
}

export function contactConfirmationEmail(lead: LeadForEmail, agency: AgencyInfo): RenderedEmail {
  const reference = oneLine(lead.propertyReference)
  const subject = boundSubject(
    reference
      ? `Votre message au sujet du bien ${reference} est bien arrivé`
      : "Votre message est bien arrivé",
  )
  const firstName = oneLine(lead.firstName)
  const thanks = firstName ? `Merci, ${firstName}.` : "Merci."
  const received = `${thanks} Nous avons bien reçu votre message${reference ? ` au sujet du bien ${reference}` : ""} et nous vous répondrons personnellement.`
  const message = text(lead.message)

  // « Nous joindre » : téléphone et, si le cabinet a une adresse e-mail (`replyTo`
  // de l'accusé), invitation à répondre. Ni l'un ni l'autre : pas de rubrique.
  const phoneHref = telHref(agency.phone)
  const reach =
    agency.phone && phoneHref
      ? {
          text: `Pour nous joindre directement : ${agency.phone}${agency.email ? " ou répondez à cet e-mail" : ""}.`,
          link: { text: agency.phone, href: phoneHref },
        }
      : agency.email
        ? { text: "Pour nous écrire, répondez simplement à cet e-mail." }
        : null

  return renderEmail({
    subject,
    title: "Votre message est bien arrivé.",
    intro: received,
    sections: [
      {
        title: "Votre message",
        rows: [
          { label: "Objet", value: SUBJECT_LABELS[lead.subject] ?? SUBJECT_LABELS.OTHER },
          { label: "Référence du bien", value: reference },
          { label: "Adresse du bien", value: text(lead.propertyAddress) },
        ],
        paragraphs: message ? [{ text: message }] : [],
      },
      { title: "Nous joindre", paragraphs: reach ? [reach] : [] },
    ],
    footer: [
      agency.address ? `${agency.name}, ${agency.address}` : agency.name,
      `Vos informations servent uniquement à vous répondre. Vous pouvez en demander la rectification ou la suppression à tout moment${agency.email ? ` en écrivant à ${agency.email}` : ""}.`,
    ],
  })
}
