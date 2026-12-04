import {deleteLeftovers, runPrefix, uniqueName, usernameOf} from '../support/real'

// US7: compartir un snippet con otro usuario, buscándolo en Auth0. permission-service le da acceso de lectura:
// el otro lo ve en su lista, puede abrirlo, pero no editarlo.
describe('Share snippet', () => {
  const prefix = runPrefix('share')
  const name = uniqueName(prefix, 'shared')

  after(() => {
    cy.login('owner')
    cy.visitHome()
    deleteLeftovers(prefix)
  })

  it('shares a snippet with another user, who can read it but not edit it', () => {
    cy.login('owner')
    cy.visitHome()
    cy.createSnippet(name, 'println("compartido");')
    cy.wait('@createSnippet').its('response.statusCode').should('eq', 201)
    cy.openSnippet(name)

    cy.intercept({method: 'POST', pathname: '/api/snippets/*/share'}).as('share')
    cy.get('[data-testid="share-button"]').click()
    cy.contains('h5', 'Share your snippet').should('be.visible')
    const friend = usernameOf('friend')
    cy.get('[data-testid="share-user-search"] input').type(friend.slice(0, 6))
    cy.contains('[role="option"]', friend).click()
    cy.get('[data-testid="share-confirm-button"]').click()
    cy.wait('@share').its('response.statusCode').should('eq', 200)
    cy.contains('Snippet shared').should('be.visible')

    // El otro usuario.
    cy.login('friend')
    cy.visitHome()
    cy.openSnippet(name)
    cy.contains('shared with you').should('be.visible')
    cy.get('[data-testid="snippet-editor"] textarea').should('have.value', 'println("compartido");')
    cy.get('[data-testid="share-button"]').should('not.exist')
    cy.get('[data-testid="save-button"]').should('not.exist')
  })
})
