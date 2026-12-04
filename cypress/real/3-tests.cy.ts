import {deleteLeftovers, runPrefix, uniqueName} from '../support/real'

// US8: los tests de un snippet. US16: al guardar el snippet, snippet-service los corre con language-service y la UI
// muestra cómo le fue a cada uno.
describe('Snippet tests', () => {
  const prefix = runPrefix('tests')
  const panel = () => cy.get('[role="tabpanel"]:not([hidden])')

  beforeEach(() => {
    cy.login('owner')
    cy.visitHome()
  })

  after(() => deleteLeftovers(prefix))

  // Cada test se agrega con el snippet recién abierto.
  const addTest = (snippet: string, testName: string, input: string, output: string) => {
    cy.visitHome()
    cy.openSnippet(snippet)
    cy.get('[data-testid="test-button"]').click()
    cy.contains('h5', 'Test snippet').should('be.visible')
    cy.intercept({method: 'POST', pathname: '/api/snippets/*/tests'}).as('createTest')
    cy.get('[data-testid="add-test-button"]').click()
    panel().find('[data-testid="test-name-input"]').type(testName)
    panel().find('[data-testid="test-inputs"] input').type(`${input}{enter}`)
    panel().find('[data-testid="test-outputs"] input').type(`${output}{enter}`)
    panel().find('[data-testid="save-test-button"]').click()
    cy.wait('@createTest').its('response.statusCode').should('eq', 201)
    cy.contains('[role="tab"]', testName).should('be.visible')
  }

  it('creates tests that run against the snippet, one passing and one failing', () => {
    const name = uniqueName(prefix, 'greeter')
    cy.createSnippet(name, 'let name: string = readInput("Nombre?");{enter}println("Hola " + name);')
    cy.wait('@createSnippet').its('response.statusCode').should('eq', 201)

    addTest(name, 'greets Ana', 'Ana', 'Hola Ana')
    addTest(name, 'expects the wrong greeting', 'Ana', 'Chau Ana')

    // Recién creados no corrieron: snippet-service corre todos los tests de un snippet cada vez que se guarda (US16).
    cy.visitHome()
    cy.openSnippet(name)
    cy.get('[data-testid="test-results"]').should('contain', '2 pending')
    cy.intercept({method: 'PUT', pathname: '/api/snippets/*'}).as('update')
    cy.get('[data-testid="snippet-editor"] textarea')
        .type('{selectall}{backspace}let name: string = readInput("Tu nombre?");{enter}println("Hola " + name);', {delay: 0})
    cy.get('[data-testid="save-button"]').click()
    cy.wait('@update').its('response.statusCode').should('eq', 200)

    // Los corre con language-service; la UI los vuelve a pedir hasta tener el resultado.
    cy.get('[data-testid="test-results"]', {timeout: 60000}).should('contain', '1 passed · 1 failed')

    cy.get('[data-testid="test-button"]').click()
    cy.contains('[role="tab"]', 'greets Ana').click()
    panel().find('[data-testid="test-status"]').should('have.text', 'Passed')
    cy.contains('[role="tab"]', 'expects the wrong greeting').click()
    panel().find('[data-testid="test-status"]').should('have.text', 'Failed')
  })
})
