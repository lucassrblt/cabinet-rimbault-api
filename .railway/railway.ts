import { defineRailway, preserve, project, service } from "railway/iac"

// Ce dépôt ne gère que ses propres ressources dans l'environnement.
// Voir https://docs.railway.com/infrastructure-as-code#multi-repo-projects
export const partial = "cabinet-rimbault-api"

// Remplace l'ancien railway.json (Config as Code, déprécié).
export default defineRailway(() => {
  const cabinet_rimbault_api = service("cabinet-rimbault-api", {
    build: {
      builder: "NIXPACKS",
    },
    start: "npm start",
    healthcheck: "/api/health",
    healthcheckTimeout: 30,
    // Valeurs gérées dans Railway : conservées telles quelles, jamais écrites ici.
    variables: {
      AGENCY_NOTIFICATION_EMAIL: preserve(),
      DATABASE_URL: preserve(),
      DIRECT_URL: preserve(),
      NODE_ENV: preserve(),
      PUBLIC_API_KEY: preserve(),
      RESEND_API_KEY: preserve(),
      SUPABASE_SERVICE_ROLE_KEY: preserve(),
    },
    deploy: {
      // ON_FAILURE est la valeur par défaut : Railway la stocke à null, d'où un écart
      // cosmétique permanent dans `railway config plan`. Gardé explicite volontairement.
      restartPolicyType: "ON_FAILURE",
      restartPolicyMaxRetries: 3,
    },
  })
  return project("cabinet-rimbault-api", {
    resources: [cabinet_rimbault_api],
  })
})
