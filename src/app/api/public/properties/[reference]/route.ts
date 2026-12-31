import { type NextRequest, NextResponse } from "next/server"
import { withPublicApiAuth } from "@/lib/api-public-auth"
import { DETAIL_CACHE, withCache } from "@/lib/api-public-cache"
import {
  getPublicPropertiesInclude,
  incrementPropertyViewCount,
  isPubliclyVisible,
  mapPropertyForPublic,
} from "@/lib/api-public-helpers"
import { prisma } from "@/lib/prisma"

// GET /api/public/properties/[reference] - Récupérer un bien par référence
export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ reference: string }> },
) {
  return withPublicApiAuth(request, async () => {
    try {
      const { reference } = await params

      const property = await prisma.property.findUnique({
        where: { reference },
        include: {
          ...getPublicPropertiesInclude(),
          // mapPropertyForPublic ne garde ensuite que les documents publics et
          // remonte les étiquettes DPE/GES dans `energy`.
          documents: true,
          rooms_details: {
            orderBy: { order: "asc" },
          },
          proximities: true,
        },
      })

      if (!property) {
        return NextResponse.json(
          {
            success: false,
            error: "Bien non trouvé",
          },
          { status: 404 },
        )
      }

      // Bien retiré, archivé ou en brouillon : introuvable. Vendu ou loué : sa
      // fiche reste visible, `status` le dit à la vitrine.
      if (!isPubliclyVisible(property)) {
        return NextResponse.json(
          {
            success: false,
            error: "Bien non disponible",
          },
          { status: 404 },
        )
      }

      // Incrémenter le compteur de vues (sans attendre)
      incrementPropertyViewCount(prisma, property.id)

      // Retirer les données internes, aplatir les étiquettes énergie et
      // ne garder que les vrais documents à télécharger
      const publicProperty = mapPropertyForPublic(property)

      return withCache(
        NextResponse.json({
          success: true,
          data: publicProperty,
        }),
        DETAIL_CACHE,
      )
    } catch (error) {
      console.error("Error fetching property by reference:", error)
      return NextResponse.json(
        {
          success: false,
          error: "Erreur lors de la récupération du bien",
          details:
            process.env.NODE_ENV === "development"
              ? error instanceof Error
                ? error.message
                : String(error)
              : undefined,
        },
        { status: 500 },
      )
    }
  })
}
