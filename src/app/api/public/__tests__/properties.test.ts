import { NextRequest } from "next/server"
import { beforeEach, describe, expect, it, vi } from "vitest"

const { findUnique, findMany, count, update } = vi.hoisted(() => ({
  findUnique: vi.fn(),
  findMany: vi.fn(),
  count: vi.fn(),
  update: vi.fn(),
}))
vi.mock("@/lib/prisma", () => ({ prisma: { property: { findUnique, findMany, count, update } } }))

import { GET as detail } from "../properties/[reference]/route"
import { GET as similar } from "../properties/[reference]/similar/route"
import { GET as recent } from "../properties/recent/route"
import { GET as rent } from "../properties/rent/route"
import { GET as search } from "../properties/route"
import { GET as sale } from "../properties/sale/route"

/** Chaque valeur contient « SECRET » : aucune ne doit sortir. */
const SECRETS = {
  address: "SECRET 12 rue Fictive",
  addressComplement: "SECRET bâtiment B",
  cadastralRef: "SECRET AB 123",
}

function property(overrides: Record<string, unknown> = {}) {
  return {
    id: "p1",
    reference: "10.131",
    status: "DISPONIBLE",
    isPublished: true,
    transactionType: "VENTE",
    propertyType: "APPARTEMENT",
    siteName: "Le trois pièces",
    internalNotes: "SECRET notes",
    userId: "SECRET-user",
    viewCount: 987654,
    contactCount: 987654,
    favoriteCount: 987654,
    location: {
      ...SECRETS,
      latitude: 48.912345,
      longitude: 2.287654,
      city: "Asnières-sur-Seine",
      postalCode: "92600",
      department: "92",
      region: null,
      neighborhood: "Voltaire",
    },
    copro: { isInCopro: true, coprLots: 20, lotNumber: "SECRET lot 14" },
    finance: { price: 300000 },
    characteristics: { surface: 60 },
    energy: { energyClass: "C" },
    images: [],
    documents: [
      { type: "PLAN", url: "https://f.test/plan.pdf", name: "Plan" },
      { type: "DPE", url: "https://f.test/SECRET-dpe.pdf", name: "DPE" },
      { type: "PV_AG", url: "https://f.test/SECRET-pv.pdf", name: "PV" },
      { type: "DPE_IMAGE", url: "https://f.test/dpe.png", name: "DPE" },
    ],
    ...overrides,
  }
}

const request = (path: string) =>
  new NextRequest(`http://localhost${path}`, { headers: { "X-API-Key": "cle-de-test" } })
const params = { params: Promise.resolve({ reference: "10.131" }) }
const AVAILABLE = { in: ["DISPONIBLE", "SOUS_OFFRE", "SOUS_COMPROMIS"] }

beforeEach(() => {
  vi.stubEnv("PUBLIC_API_KEY", "cle-de-test")
  vi.clearAllMocks()
  findUnique.mockResolvedValue(property())
  findMany.mockResolvedValue([property()])
  count.mockResolvedValue(1)
  update.mockResolvedValue({})
})

const ROUTES: [string, () => Promise<Response>][] = [
  ["recherche", () => search(request("/api/public/properties"))],
  ["recherche complète", () => search(request("/api/public/properties?full=true"))],
  ["ventes", () => sale(request("/api/public/properties/sale"))],
  ["locations", () => rent(request("/api/public/properties/rent"))],
  ["récents", () => recent(request("/api/public/properties/recent"))],
  ["fiche", () => detail(request("/api/public/properties/10.131"), params)],
  ["similaires", () => similar(request("/api/public/properties/10.131/similar"), params)],
]

describe("réponses publiques", () => {
  it.each(ROUTES)("%s : ni adresse, ni position, ni donnée interne", async (_name, call) => {
    const response = await call()
    expect(response.status).toBe(200)
    const body = await response.text()
    expect(body).toContain("Voltaire")
    expect(body).toContain("Asnières-sur-Seine")
    for (const forbidden of [
      "SECRET",
      "latitude",
      "longitude",
      "48.91",
      "987654",
      "internalNotes",
    ]) {
      expect(body).not.toContain(forbidden)
    }
  })

  it("garde le plan et les étiquettes énergie", async () => {
    const { data } = await (await detail(request("/x"), params)).json()
    expect(data.documents.map((d: { type: string }) => d.type)).toEqual(["PLAN"])
    expect(data.energy.dpeImageUrl).toBe("https://f.test/dpe.png")
    expect(data.siteName).toBe("Le trois pièces")
  })

  it("supporte un bien sans localisation", async () => {
    findUnique.mockResolvedValue(property({ location: null, copro: null }))
    const { data } = await (await detail(request("/x"), params)).json()
    expect(data.location).toBeNull()
  })
})

describe("biens complets (?full=true)", () => {
  it("toutes les photos et les pièces, sans cache et sans vue ajoutée", async () => {
    const response = await search(request("/api/public/properties?full=true&status=VENDU"))
    expect(response.headers.get("Cache-Control")).toBe("no-store")
    expect((await response.json()).full).toBe(true)
    const [query] = findMany.mock.calls[0]
    expect(query.where).toMatchObject({ isPublished: true, status: "VENDU" })
    expect(query.include.images.take).toBeUndefined()
    expect(query.include.rooms_details).toEqual({ orderBy: { order: "asc" } })
    expect(update).not.toHaveBeenCalled()
  })

  it("sans ce réglage, la liste ne change pas", async () => {
    const response = await search(request("/api/public/properties"))
    expect(response.headers.get("Cache-Control")).toContain("s-maxage=60")
    expect(await response.json()).not.toHaveProperty("full")
    expect(findMany.mock.calls[0][0].include.images.take).toBe(5)
  })
})

describe("biens vendus ou loués", () => {
  it.each(["VENDU", "LOUE"])("%s : fiche visible avec son statut", async (status) => {
    findUnique.mockResolvedValue(property({ status }))
    const response = await detail(request("/x"), params)
    expect(response.status).toBe(200)
    expect((await response.json()).data.status).toBe(status)
  })

  it.each([
    { status: "ARCHIVE" },
    { status: "BROUILLON" },
    { status: "VENDU", isPublished: false },
  ])("introuvable : %o", async (overrides) => {
    findUnique.mockResolvedValue(property(overrides))
    expect((await detail(request("/x"), params)).status).toBe(404)
    expect((await similar(request("/x"), params)).status).toBe(404)
  })

  it.each([
    ROUTES[0],
    ROUTES[2],
    ROUTES[3],
    ROUTES[4],
    ROUTES[6],
  ])("%s : la liste ne demande que des biens disponibles", async (_name, call) => {
    findUnique.mockResolvedValue(property({ status: "VENDU" }))
    await call()
    for (const [query] of findMany.mock.calls) {
      const where = query.where.AND?.[0] ?? query.where
      expect(where).toMatchObject({ isPublished: true, status: AVAILABLE })
      expect(query.include.images.orderBy[0]).toEqual({ isMain: "desc" })
    }
  })
})
