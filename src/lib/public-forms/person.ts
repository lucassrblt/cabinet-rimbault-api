/**
 * Coordonnées communes aux formulaires publics.
 *
 * Deux formats acceptés : l'ancien (`firstName` et `lastName`) et le nouveau
 * (un seul `name`). Le nom unique est rangé entier dans `lastName`, sans
 * essayer de le couper. Il faut un e-mail ou un téléphone, au moins un des deux.
 */

import { text } from "@/lib/emails/format"

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

/** Chiffres nécessaires pour rappeler quelqu'un qui ne laisse pas d'e-mail. */
const MIN_PHONE_DIGITS = 8

/** Limite de la vitrine pour chaque nom (doc 04 §3.3). */
export const MAX_NAME_LENGTH = 80

export interface Person {
  firstName: string | null
  lastName: string
  email: string | null
  phone: string | null
}

export type PersonField = "firstName" | "lastName" | "name" | "email" | "phone"

export function parsePerson(
  input: Record<string, unknown>,
): { ok: true; person: Person } | { ok: false; field: PersonField; error: string } {
  const lastName = text(input.lastName) ?? text(input.name)
  // Avec `name` seul, un `firstName` isolé ferait doublon : on ne le garde
  // qu'accompagné de `lastName`.
  const firstName = text(input.lastName) !== null ? text(input.firstName) : null
  if (lastName === null) {
    return { ok: false, field: "lastName", error: "Le champ lastName est requis" }
  }
  for (const [field, value] of [
    ["firstName", firstName],
    [text(input.lastName) !== null ? "lastName" : "name", lastName],
  ] as const) {
    if (value !== null && value.length > MAX_NAME_LENGTH) {
      return {
        ok: false,
        field,
        error: `Le champ ${field} est limité à ${MAX_NAME_LENGTH} caractères`,
      }
    }
  }

  const email = text(input.email)
  const phone = text(input.phone)
  if (email !== null && !EMAIL_REGEX.test(email)) {
    return { ok: false, field: "email", error: "L'adresse email n'est pas valide" }
  }
  if (email === null && phone === null) {
    return { ok: false, field: "email", error: "Indiquez un e-mail ou un téléphone" }
  }
  if (email === null && (phone as string).replace(/\D/g, "").length < MIN_PHONE_DIGITS) {
    return { ok: false, field: "phone", error: "Le numéro de téléphone n'est pas valide" }
  }

  return { ok: true, person: { firstName, lastName, email, phone } }
}

/** Phrase de la notification : comment répondre à la personne. */
export function replyInstruction(
  name: string,
  email: string | null,
  phone: string | null,
  fallback: string,
): string {
  if (email !== null) {
    return `Pour écrire à ${name || fallback}, répondez simplement à cet e-mail.`
  }
  return `Pas d’e-mail : rappelez ${name || fallback}${phone ? ` au ${phone}` : ""}.`
}

/**
 * Champ piège `website`, invisible sur le site : seul un robot le remplit. La
 * demande est ignorée avec une réponse de succès, pour ne pas l'avertir.
 */
export function isTrapped(body: unknown): boolean {
  if (typeof body !== "object" || body === null) return false
  const { website } = body as Record<string, unknown>
  return website != null && String(website).trim() !== ""
}
