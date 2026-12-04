import {deleteLeftovers, runPrefix, uniqueName} from '../support/real'

// US1, US3: crear un snippet. US6: verlo con su lint. US2, US4: editarlo. US9, US10: correrlo. US12: formatearlo.
// US13: descargarlo. Borrarlo. Todo contra el entorno desplegado: lo que se ve es lo que respondieron los servicios.
describe('Snippets', () => {
  const prefix = runPrefix('snippets')
  const editor = () => cy.get('[data-testid="snippet-editor"] textarea')
  const runButton = () => cy.get('button[aria-label^="Run"]')

  beforeEach(() => {
    cy.login('owner')
    cy.visitHome()
  })

  after(() => deleteLeftovers(prefix))

  it('creates a valid snippet, which the lint worker marks as compliant', () => {
    const name = uniqueName(prefix, 'greeting')
    cy.createSnippet(name, 'let message: string = "hola";{enter}println(message);', 'Saluda')

    // snippet-service lo valida con language-service antes de guardarlo y responde 201.
    cy.wait('@createSnippet').its('response.statusCode').should('eq', 201)
    cy.contains('h2', 'Add Snippet').should('not.exist')
    // El lint corre después, en un worker (Redis Streams): primero Pending y al rato Compliant.
    cy.waitForCompliance(name, 'Compliant')

    cy.openSnippet(name)
    cy.contains('Saluda').should('be.visible')
    editor().should('have.value', 'let message: string = "hola";\nprintln(message);')
    cy.get('[data-testid="lint-result"]').should('contain', 'Follows all the lint rules')
  })

  it('does not save an invalid snippet and shows what language-service says is wrong', () => {
    const name = uniqueName(prefix, 'broken')
    cy.createSnippet(name, 'let x: number = ;{enter}println(x);')

    cy.wait('@createSnippet').its('response.statusCode').should('eq', 422)
    cy.get('[data-testid="code-errors"]')
        .should('contain', 'The snippet breaks the language rules')
        .and('contain', 'line 1')
    cy.contains('h2', 'Add Snippet').should('be.visible')

    // No quedó guardado.
    cy.visitHome()
    cy.get('[data-testid="search-input"]').type(name)
    cy.contains('[data-testid="snippet-row"]', name).should('not.exist')
  })

  it('creates a snippet from a file', () => {
    cy.intercept({method: 'POST', pathname: '/api/snippets'}).as('createSnippet')
    cy.get('[data-testid="upload-file-input"]').selectFile({
      contents: Cypress.Buffer.from('let name: string = "Ana";\nprintln("Hola " + name);\n'),
      fileName: `${uniqueName(prefix, 'from file')}.ps`,
    }, {force: true})
    cy.contains('h2', 'Add Snippet').should('be.visible')
    cy.get('#name').invoke('val').should('match', /^cy-snippets-.* from file /)
    cy.get('[data-testid="save-snippet-button"]').click()
    cy.wait('@createSnippet').its('response.statusCode').should('eq', 201)
  })

  it('edits the code, saves it, and runs the saved version', () => {
    const name = uniqueName(prefix, 'edit')
    cy.createSnippet(name, 'println("antes");')
    cy.wait('@createSnippet').its('response.statusCode').should('eq', 201)
    cy.openSnippet(name)

    cy.intercept({method: 'PUT', pathname: '/api/snippets/*'}).as('update')
    editor().type('{selectall}{backspace}println("despues");', {delay: 0})
    cy.get('[data-testid="save-button"]').should('be.enabled').click()
    cy.wait('@update').its('response.statusCode').should('eq', 200)
    cy.get('[data-testid="save-button"]').should('be.disabled')

    // Corre en language-service por WebSocket; la salida llega a la consola.
    runButton().click()
    cy.get('[data-testid="execution-console"]').should('contain', 'despues')

    // Volviendo a entrar, sigue ahí: quedó guardado en asset-service.
    cy.visitHome()
    cy.openSnippet(name)
    editor().should('have.value', 'println("despues");')
  })

  it('runs a snippet that asks for input, sending what the user types', () => {
    const name = uniqueName(prefix, 'input')
    cy.createSnippet(name, 'let name: string = readInput("Nombre?");{enter}println("Hola " + name);')
    cy.wait('@createSnippet').its('response.statusCode').should('eq', 201)
    cy.openSnippet(name)

    runButton().click()
    cy.get('[data-testid="execution-console"]').should('contain', 'Nombre?')
    cy.get('input[placeholder="Type the input and press Enter"]').should('be.enabled').type('Ana{enter}')
    cy.get('[data-testid="execution-console"]').should('contain', 'Hola Ana')
  })

  it('formats the code with the owner rules, without saving it', () => {
    const name = uniqueName(prefix, 'format')
    const code = 'let   x:number=1;println(x);'
    cy.createSnippet(name, code)
    cy.wait('@createSnippet').its('response.statusCode').should('eq', 201)
    cy.openSnippet(name)

    cy.intercept({method: 'POST', pathname: '/api/snippets/*/format'}).as('format')
    cy.get('[data-testid="format-button"]').click()
    cy.wait('@format').its('response.statusCode').should('eq', 200)
    editor().invoke('val').should('not.eq', code).and('contain', 'println(x);')
    // Formatear no guarda: queda para guardar.
    cy.get('[data-testid="save-button"]').should('be.enabled')
  })

  it('downloads the snippet as it was saved', () => {
    const name = uniqueName(prefix, 'download')
    cy.createSnippet(name, 'println("descargado");')
    cy.wait('@createSnippet').its('response.statusCode').should('eq', 201)
    cy.task('clearDownloads')
    cy.openSnippet(name)

    cy.get('[data-testid="download-button"]').click()
    cy.get('[data-testid="download-original"]').click()
    cy.readFile(`${Cypress.config('downloadsFolder')}/${name}.ps`).should('eq', 'println("descargado");')
  })

  it('deletes a snippet', () => {
    const name = uniqueName(prefix, 'delete')
    cy.createSnippet(name, 'println("chau");')
    cy.wait('@createSnippet').its('response.statusCode').should('eq', 201)
    cy.openSnippet(name)

    cy.intercept({method: 'DELETE', pathname: '/api/snippets/*'}).as('delete')
    cy.get('button[aria-label="Delete"]').click()
    cy.contains('Are you sure you want to delete this snippet?').should('be.visible')
    cy.contains('button', /^Delete$/).click()
    cy.wait('@delete').its('response.statusCode').should('eq', 204)

    cy.contains('h4', name).should('not.exist')
    cy.visitHome()
    cy.get('[data-testid="search-input"]').type(name)
    cy.contains('[data-testid="snippet-row"]', name).should('not.exist')
  })
})
