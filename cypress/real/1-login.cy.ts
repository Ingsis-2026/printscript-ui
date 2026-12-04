import {deleteLeftovers} from '../support/real'

// El login de verdad: sin sesión, la app manda a Auth0; con usuario y contraseña, Auth0 vuelve a la app logueado
// y snippet-service acepta el token (la lista responde 200, no 401).
describe('Login with Auth0', () => {
  it('sends a visitor without a session to the Auth0 login page', () => {
    cy.clearAllCookies()
    cy.clearAllLocalStorage()
    cy.visit('/')
    cy.origin(`https://${Cypress.env('auth0Domain')}`, () => {
      cy.location('pathname').should('eq', '/u/login')
      cy.get('input#username').should('be.visible')
      cy.get('input#password').should('be.visible')
    })
  })

  it('logs in and lists the snippets with a token snippet-service accepts', () => {
    cy.login('owner')
    cy.visitHome()
    cy.contains('header', 'Snippets').should('be.visible')
    cy.contains('header button', 'Log out').should('be.visible')
    // Lo que haya quedado de una corrida anterior que se cortó.
    deleteLeftovers('cy-')
  })
})
