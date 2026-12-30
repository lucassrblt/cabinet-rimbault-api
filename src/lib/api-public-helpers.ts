import type { Prisma, PrismaClient, PropertyStatus } from "@prisma/client"

/**
 * Filtre de base pour les propriétés visibles publiquement
 * Les propriétés doivent être publiées pour être visibles
 */
export const getPublicPropertiesWhere = (): Prisma.PropertyWhereInput => {
  return {
    isPublished: true,
    status: {
      in: ["DISPONIBLE", "SOUS_OFFRE", "SOUS_COMPROMIS"],
    },
  }
}

/** Un bien vendu ou loué garde sa fiche, avec son statut, hors des listes. */
export const PUBLIC_DETAIL_STATUSES: readonly PropertyStatus[] = [
  "DISPONIBLE",
  "SOUS_OFFRE",
  "SOUS_COMPROMIS",
  "VENDU",
  "LOUE",
]

/** Vrai si la fiche du bien peut être montrée au public. */
export function isPubliclyVisible(property: {
  isPublished: boolean
  status: PropertyStatus
}): boolean {
  return property.isPublished && PUBLIC_DETAIL_STATUSES.includes(property.status)
}

/** Champs du bien réservés à l'admin. */
const INTERNAL_PROPERTY_FIELDS = [
  "internalNotes",
  "userId",
  "user",
  "viewCount",
  "contactCount",
  "favoriteCount",
] as const

/**
 * Seuls champs de localisation envoyés au public. Liste fermée : l'adresse, le
 * complément, le cadastre et les coordonnées GPS n'y sont pas, et un champ
 * ajouté au schéma n'est jamais exposé par défaut.
 */
const PUBLIC_LOCATION_FIELDS = [
  "city",
  "postalCode",
  "department",
  "region",
  "neighborhood",
] as const

/**
 * Documents téléchargeables. Liste fermée : les diagnostics et les pièces de
 * copropriété portent l'adresse exacte du bien.
 */
export const PUBLIC_DOCUMENT_TYPES = ["PLAN", "LABEL_PDF"] as const

/**
 * Types de documents qui sont en réalité les étiquettes énergie générées.
 * Ils ne doivent pas apparaître dans la liste des documents à télécharger :
 * ils sont remontés à plat dans `energy.dpeImageUrl` / `energy.gesImageUrl`.
 */
export const ENERGY_LABEL_DOCUMENT_TYPES = ["DPE_IMAGE", "GES_IMAGE"] as const

/**
 * Inclusion des seules étiquettes énergie.
 * L'index composite `[propertyId, type]` rend ce filtre performant, y compris
 * en liste.
 */
const energyLabelDocumentsInclude = (): Prisma.Property$documentsArgs => ({
  where: { type: { in: [...ENERGY_LABEL_DOCUMENT_TYPES] } },
  select: { url: true, type: true },
})

/**
 * Options d'inclusion standard pour les propriétés publiques
 * Inclut toutes les relations nécessaires pour afficher un bien
 */
export const getPublicPropertiesInclude = (): Prisma.PropertyInclude => {
  return {
    finance: true,
    location: true,
    characteristics: true,
    amenities: true,
    energy: true,
    copro: true,
    images: {
      orderBy: { order: "asc" as const },
    },
    documents: energyLabelDocumentsInclude(),
  }
}

/**
 * Options d'inclusion limitée pour les listes (performance optimisée)
 * Limite le nombre d'images pour les listes de propriétés
 */
export const getPublicPropertiesIncludeList = (): Prisma.PropertyInclude => {
  return {
    finance: true,
    location: true,
    characteristics: true,
    amenities: true,
    energy: true,
    copro: true,
    images: {
      // La photo principale d'abord : sinon elle peut manquer parmi les cinq.
      orderBy: [{ isMain: "desc" as const }, { order: "asc" as const }],
      take: 5,
    },
    documents: energyLabelDocumentsInclude(),
  }
}

/**
 * Incrémente le compteur de vues d'une propriété
 */
export async function incrementPropertyViewCount(prisma: PrismaClient, propertyId: string) {
  try {
    await prisma.property.update({
      where: { id: propertyId },
      data: { viewCount: { increment: 1 } },
    })
  } catch (error) {
    console.error("Erreur lors de l'incrémentation du compteur de vues:", error)
    // On ne fait pas échouer la requête si l'incrémentation échoue
  }
}

/** Un document tel qu'exposé publiquement : ni identifiant interne, ni poids. */
interface PublicDocument {
  id?: string
  url: string
  name?: string
  type: string
  description?: string | null
}

/** Forme minimale attendue en entrée du mapping. */
interface MappablePropertyDocument {
  url: string
  type: string
  id?: string
  name?: string
  description?: string | null
}

/**
 * Aplatit les documents d'étiquette énergie en URLs.
 * Calqué sur `extractEnergyDocumentUrls` côté admin.
 */
function extractEnergyLabelUrls(documents: MappablePropertyDocument[]) {
  const byType = new Map(documents.map((d) => [d.type, d.url]))
  return {
    dpeImageUrl: byType.get("DPE_IMAGE") ?? null,
    gesImageUrl: byType.get("GES_IMAGE") ?? null,
  }
}

/**
 * Projette un bien Prisma vers sa représentation publique.
 *
 * Quatre responsabilités :
 * 1. retirer les données internes (notes, propriétaire de la fiche, compteurs) ;
 * 2. retirer ce qui situe le bien précisément (adresse, cadastre, GPS, numéro
 *    de lot) : le public voit la ville et le quartier ;
 * 3. remonter les étiquettes énergie à plat dans `energy.dpeImageUrl` /
 *    `energy.gesImageUrl`, pour que la vitrine n'ait pas à fouiller les
 *    documents ;
 * 4. ne laisser dans `documents` que les documents publics (plan, affiche
 *    vitrine), sans leurs champs internes (`propertyId`, `size`,
 *    `mimeType`).
 */
export function mapPropertyForPublic<T extends Record<string, unknown>>(property: T): T {
  const mapped = { ...property } as Record<string, unknown>

  for (const field of INTERNAL_PROPERTY_FIELDS) delete mapped[field]

  if (mapped.location && typeof mapped.location === "object") {
    const location = mapped.location as Record<string, unknown>
    mapped.location = Object.fromEntries(
      PUBLIC_LOCATION_FIELDS.filter((field) => field in location).map((field) => [
        field,
        location[field],
      ]),
    )
  }

  if (mapped.copro && typeof mapped.copro === "object") {
    const copro = { ...(mapped.copro as Record<string, unknown>) }
    delete copro.lotNumber
    mapped.copro = copro
  }

  const hasDocuments = Array.isArray(mapped.documents)
  const documents = hasDocuments ? (mapped.documents as MappablePropertyDocument[]) : []

  if (hasDocuments) {
    // Les étiquettes sont des images de rendu, pas des pièces à télécharger.
    // On ne recopie que les champs publics : `propertyId`, `size` et
    // `mimeType` restaient exposés jusqu'ici.
    const publicDocuments: PublicDocument[] = documents
      .filter((d) => (PUBLIC_DOCUMENT_TYPES as readonly string[]).includes(d.type))
      .map((d) => ({
        ...(d.id !== undefined ? { id: d.id } : {}),
        url: d.url,
        type: d.type,
        ...(d.name !== undefined ? { name: d.name } : {}),
        ...(d.description !== undefined ? { description: d.description } : {}),
      }))

    mapped.documents = publicDocuments
  }

  if (mapped.energy && typeof mapped.energy === "object") {
    mapped.energy = {
      ...(mapped.energy as object),
      ...extractEnergyLabelUrls(documents),
    }
  }

  return mapped as T
}

/** Projette un tableau de biens. */
export function mapPropertiesForPublic<T extends Record<string, unknown>>(properties: T[]): T[] {
  return properties.map((property) => mapPropertyForPublic(property))
}
