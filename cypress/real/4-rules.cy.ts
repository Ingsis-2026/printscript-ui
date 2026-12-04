import {api, deleteLeftovers, runPrefix, uniqueName} from '../support/real'

// US14, US15: las reglas de lint del usuario. Cambiarlas vuelve a lintear sus snippets.
// Al final las reglas quedan como estaban antes del test (se guardan y se restauran por la API).
describe('Lint rules', () => {
  const prefix = runPrefix('rules')
  const rule = (name: string) => cy.get(`[data-testid="rule-${name}"]`)
  type Rule = { name: string, isActive: boolean, value: string | null }
  let original: Rule[] | undefined

  const setIdentifierFormat = (value: string) => {
    cy.intercept({method: 'PUT', pathname: '/api/rules/linting'}).as('saveLinting')
    cy.visit('/')
    cy.contains('header button', 'Rules').click()
    cy.contains('h3', 'Rules').should('be.visible')
    rule('identifier_format').find('input[type="checkbox"]').check()
    rule('identifier_format').find('input[type="text"]').clear().type(value)
    cy.get('[data-testid="linting-rules"]').contains('button', 'Save').click()
    cy.wait('@saveLinting').its('response.statusCode').should('eq', 200)
    cy.contains('Linting rules saved').should('be.visible')
  }

  beforeEach(() => {
    cy.login('owner')
    cy.visitHome()
    api<Rule[]>('owner', {url: '/api/rules/linting'}).its('body').then(rules => {
      original ??= rules
      cy.task("log", `Reglas de lint antes del test: ${JSON.stringify(rules)}`)
    })
  })

  after(() => {
    if (original) api('owner', {method: 'PUT', url: '/api/rules/linting', body: original})
    deleteLeftovers(prefix)
  })

  it('re-lints the snippets when the lint rules change', () => {
    const name = uniqueName(prefix, 'camel')
    setIdentifierFormat('camel case')
    cy.visitHome()
    cy.createSnippet(name, 'let myName: string = "Ana";{enter}println(myName);')
    cy.wait('@createSnippet').its('response.statusCode').should('eq', 201)
    cy.waitForCompliance(name, 'Compliant')

    // Ahora los identificadores tienen que ir en snake case: myName rompe la regla donde se declara y donde se usa.
    setIdentifierFormat('snake case')
    cy.waitForCompliance(name, 'Not compliant')
    cy.openSnippet(name)
    cy.get('[data-testid="lint-result"]')
        .should('contain', 'Breaks 2 lint rules')
        .and('contain', 'The following identifier must be in snake case (line 1, column 5)')
        .and('contain', 'The following identifier must be in snake case (line 2, column 9)')
  })
})
