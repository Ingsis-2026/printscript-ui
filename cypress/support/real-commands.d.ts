// Los comandos de cypress/support/real.ts, para los tests contra un entorno desplegado (cypress/real).
declare namespace Cypress {
  interface Chainable {
    /** Se loguea en Auth0 con un usuario de prueba de cypress.env.json (una vez por corrida). */
    login(user?: 'owner' | 'friend'): Chainable<void>

    /** Filtra la lista por nombre y espera a que aparezca. */
    searchSnippet(name: string): Chainable<void>

    /** Recarga la lista hasta que el snippet muestre ese estado (Compliant, Not compliant). */
    waitForCompliance(name: string, label: string, attemptsLeft?: number): Chainable<void>

    /** Crea un snippet desde el editor. El POST queda como @createSnippet. */
    createSnippet(name: string, code: string, description?: string): Chainable<void>
  }
}
