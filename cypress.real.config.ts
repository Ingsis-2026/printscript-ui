import {defineConfig} from "cypress";
import {rmSync} from "node:fs";

// Tests de punta a punta contra un entorno desplegado de verdad: sin stubs, con el login real de Auth0 y los cuatro
// servicios atrás. Por defecto contra dev; otra URL con CYPRESS_BASE_URL (por ejemplo la de prod).
// Los usuarios de prueba van en cypress.env.json, que no se commitea (ver cypress/real/README.md).
// Correr: npm run test:e2e:real   (o npm run cypress:real para verlos en la ventana de Cypress)
export default defineConfig({
  e2e: {
    baseUrl: "https://snippetsearcher-ingsis2026-dev.duckdns.org",
    specPattern: "cypress/real/**/*.cy.ts",
    supportFile: "cypress/support/real.ts",
    viewportWidth: 1440,
    viewportHeight: 900,
    // Un video por spec en cypress/videos, para mostrar la corrida.
    video: true,
    // Pasan por la red y por servicios que corren de verdad: más margen que contra el dev server.
    defaultCommandTimeout: 15000,
    requestTimeout: 15000,
    responseTimeout: 30000,
    retries: {runMode: 1, openMode: 0},
    setupNodeEvents(on, config) {
      on("task", {
        // Para dejar algo en la salida de la corrida (no solo en el panel de Cypress).
        log(message: string) {
          console.log(message);
          return null;
        },
        clearDownloads() {
          rmSync(config.downloadsFolder, {recursive: true, force: true});
          return null;
        },
      });
    },
  },
  env: {
    auth0Domain: "dev-2fvmkxju8g70kqvs.us.auth0.com",
  },
});
