/// <reference types="cypress" />

// Soporte de los tests contra un entorno desplegado (cypress.real.config.ts). Acá no se stubbea nada: cada pedido
// va a nginx → snippet-service → permission, language y asset, igual que desde el navegador de un usuario.

export type TestUser = 'owner' | 'friend'

type Credentials = { username: string, password: string }

const credentials = (user: TestUser): Credentials => {
  const found = Cypress.env(user) as Credentials | undefined
  if (!found?.username || !found?.password) {
    throw new Error(`Falta el usuario "${user}" en cypress.env.json (ver cypress/real/README.md)`)
  }
  return found
}

/** El mail o nombre de usuario de un usuario de prueba, para buscarlo al compartir. */
export const usernameOf = (user: TestUser): string => credentials(user).username

// El último token que mandó la app, por usuario: con él se limpia lo que haya quedado al final de cada spec.
const tokens: Partial<Record<TestUser, string>> = {}
let current: TestUser | undefined

beforeEach(() => {
  // Solo mira los pedidos de la app, no los cambia: se queda con el header Authorization para la limpieza.
  cy.intercept({pathname: '/api/**'}, req => {
    const authorization = req.headers['authorization']
    if (current && typeof authorization === 'string') tokens[current] = authorization
  })
})

/**
 * El login de verdad: la app redirige a Auth0 (Universal Login), se escribe usuario y contraseña ahí y Auth0 vuelve
 * a la app con el código. cy.session guarda las cookies de los dos dominios, así que cada usuario se loguea una vez
 * por corrida y los tests siguientes arrancan ya adentro.
 */
Cypress.Commands.add('login', (user: TestUser = 'owner') => {
  const {username, password} = credentials(user)
  current = user
  cy.session(['auth0', user], () => {
    cy.visit('/')
    cy.origin(`https://${Cypress.env('auth0Domain')}`, {args: {username, password}}, ({username, password}) => {
      cy.get('input#username').type(username)
      cy.get('input#password').type(password, {log: false})
      cy.get('button[type="submit"][name="action"]').click()
    })
    // Auth0 vuelve con ?code=…; la app lo cambia por el token y limpia la URL.
    cy.location('origin', {timeout: 30000}).should('eq', new URL(Cypress.config('baseUrl')!).origin)
    cy.location('search', {timeout: 30000}).should('not.contain', 'code=')
    cy.get('[data-testid="add-snippet-button"]', {timeout: 30000}).should('be.visible')
  }, {
    // Sigue adentro si la app no lo manda a Auth0 al recargar.
    validate() {
      cy.visit('/')
      cy.get('[data-testid="add-snippet-button"]').should('be.visible')
    },
    cacheAcrossSpecs: true,
  })
})

Cypress.Commands.add('visitHome', () => {
  cy.intercept({method: 'GET', pathname: '/api/snippets'}).as('listSnippets')
  cy.visit('/')
  cy.wait('@listSnippets').its('response.statusCode').should('eq', 200)
})

Cypress.Commands.add('searchSnippet', (name: string) => {
  cy.get('[data-testid="search-input"]').clear().type(name)
  cy.contains('[data-testid="snippet-row"]', name).should('be.visible')
})

Cypress.Commands.add('openSnippet', (name: string) => {
  cy.searchSnippet(name)
  cy.contains('[data-testid="snippet-row"]', name).click()
  cy.contains('h4', name).should('be.visible')
})

/**
 * El lint corre aparte (Redis Streams): el snippet se guarda como Pending y el worker lo marca después. La lista no
 * se actualiza sola, así que se recarga hasta que cambie, como haría el usuario.
 */
Cypress.Commands.add('waitForCompliance', (name: string, label: string, attemptsLeft = 15) => {
  cy.visitHome()
  cy.searchSnippet(name)
  cy.contains('[data-testid="snippet-row"]', name).find('[data-testid="snippet-compliance"]').invoke('text').then(text => {
    if (text === label) return
    if (attemptsLeft <= 1) throw new Error(`"${name}" sigue en "${text}", se esperaba "${label}"`)
    cy.wait(2000)
    cy.waitForCompliance(name, label, attemptsLeft - 1)
  })
})

/** Crea un snippet desde el editor de la UI, como lo haría un usuario. */
Cypress.Commands.add('createSnippet', (name: string, code: string, description?: string) => {
  cy.intercept({method: 'POST', pathname: '/api/snippets'}).as('createSnippet')
  cy.get('[data-testid="add-snippet-button"]').click()
  cy.contains('[role="menuitem"]', 'Create snippet').click()
  cy.contains('h2', 'Add Snippet').should('be.visible')
  cy.get('#name').type(name)
  if (description) cy.get('#description').type(description)
  // cy.type toma las llaves como teclas especiales: el código de los tests no lleva.
  cy.get('[data-testid="add-snippet-code-editor"] textarea').type(code, {delay: 0})
  cy.get('[data-testid="save-snippet-button"]').click()
})

/** Un pedido a la API con el token que usó la app para ese usuario (sin pasar por la UI). */
export const api = <T = unknown>(user: TestUser, options: Partial<Cypress.RequestOptions>) => cy.then(() => {
  const authorization = tokens[user]
  if (!authorization) throw new Error(`Todavía no hay un token de "${user}": la app no hizo ningún pedido`)
  return cy.request<T>({...options, headers: {...options.headers, authorization}})
})

/** Borra los snippets que dejaron los tests (los que empiezan con el prefijo), por la API. */
export const deleteLeftovers = (prefix: string) => {
  (Object.keys(tokens) as TestUser[]).forEach(user => {
    const headers = {authorization: tokens[user]!}
    cy.request({url: '/api/snippets', qs: {relation: 'OWNER', name: prefix, size: 100}, headers})
        .its('body.content').then((snippets: { id: string, name: string }[]) => {
      snippets.filter(s => s.name.startsWith(prefix)).forEach(s => {
        cy.request({method: 'DELETE', url: `/api/snippets/${s.id}`, headers, failOnStatusCode: false})
      })
    })
  })
}

/** Un nombre que no choca con nada de otra corrida ni de otro intento del mismo test. */
export const uniqueName = (prefix: string, what: string) => `${prefix} ${what} ${Date.now().toString(36)}`

/** El prefijo de los snippets de un spec: así se encuentran y se borran al final. */
export const runPrefix = (spec: string) => `cy-${spec}-${Date.now().toString(36)}`
