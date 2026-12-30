import XCTest

/// Recorrido corto de Faraday en un iPhone simulado. Las pruebas van por orden de nombre sobre la misma instalación.
/// Los textos son los que oye VoiceOver: si cambia un botón de la portada o del reto, cambia también aquí.
final class RecorridoTests: XCTestCase {
    /// El Mac de GitHub va muy cargado al arrancar el iPhone: se espera mucho, pero solo lo que haga falta.
    private let espera: TimeInterval = 120

    override func setUpWithError() throws {
        continueAfterFailure = false
    }

    @MainActor
    func test1LaPortadaSeVe() throws {
        let app = abrir()
        let reto = portada(app)
        XCTAssertTrue(reto.isHittable, "«Reto diario» está tapado o fuera de la pantalla")
        XCTAssertTrue(boton("Abrir menú", app).exists)
        foto("1-portada")
    }

    @MainActor
    func test2SeAbreElMenu() throws {
        let app = abrir()
        _ = portada(app)
        abrirMenu(app)
        foto("2-menu")
        // Hay dos «Cerrar menú»: el de la cabecera, tapado, y el del propio menú.
        let cerrar = app.webViews.buttons.matching(NSPredicate(format: "label == %@", "Cerrar menú"))
        guard let visible = cerrar.allElementsBoundByIndex.last(where: { $0.isHittable }) else {
            return XCTFail("No hay forma de cerrar el menú")
        }
        visible.tap()
        XCTAssertTrue(seVa(boton("Ligas con amigos", app)), "El menú no se cierra")
        XCTAssertTrue(boton("Reto diario", app).isHittable, "Tras cerrar el menú, la portada no responde")
    }

    /// La 1.0 no tiene suscripción ni Salón: si se cuela un texto de la web, Apple puede rechazar la app.
    @MainActor
    func test3NoHayPlusNiSalon() throws {
        let app = abrir()
        _ = portada(app)
        // Antes de fiarse de que no hay nada, se comprueba que la búsqueda encuentra lo que sí está.
        XCTAssertGreaterThan(textos("Ascensión|ASCENSIÓN", app).count, 0, "La búsqueda de textos no ve la web")
        sinProhibidas("la portada", app)
        abrirMenu(app)
        sinProhibidas("el menú", app)
    }

    @MainActor
    func test4SeRespondeUnaPregunta() throws {
        let app = abrir()
        let reto = portada(app)
        let campo = app.webViews.textFields.matching(
            NSPredicate(format: "label BEGINSWITH %@ OR placeholderValue BEGINSWITH %@", "Tu estimación", "Tu estimación")
        ).firstMatch
        XCTAssertTrue(entrar(reto, hasta: campo, app), "El reto no empieza")
        foto("3-pregunta")
        campo.tap()
        campo.typeText("1500")
        // En iOS 27 el tecleo simulado puede perder cifras: basta con que haya entrado alguna.
        let escrito = campo.value as? String ?? ""
        XCTAssertNotNil(escrito.rangeOfCharacter(from: .decimalDigits), "El campo no recibe lo que se escribe: «\(escrito)»")
        foto("4-cifra-escrita")
        let confirmar = boton("Confirmar", app)
        if confirmar.isHittable { confirmar.tap() } else { campo.typeText("\n") }
        let siguiente = app.webViews.buttons.matching(
            NSPredicate(format: "label BEGINSWITH %@ OR label BEGINSWITH %@", "Siguiente", "Ver total")
        ).firstMatch
        XCTAssertTrue(siguiente.waitForExistence(timeout: espera), "No sale el resultado")
        XCTAssertFalse(campo.exists, "La pregunta sigue abierta después de confirmar")
        foto("5-resultado")
    }

    /// Los confirm() de la web los pinta DialogosEnEspanol.swift. Se prueban las dos respuestas con el historial de la calculadora.
    @MainActor
    func test5LosDialogosVanEnEspanol() throws {
        let app = abrir()
        let bloc = boton("Abrir calculadora y notas", app)
        XCTAssertTrue(entrar(portada(app), hasta: bloc, app), "No se abre ninguna pregunta")
        bloc.tap()
        for nombre in ["7", "Multiplicar", "8", "Calcular resultado"] {
            let tecla = app.webViews.buttons.matching(NSPredicate(format: "label == %@", nombre)).firstMatch
            XCTAssertTrue(tecla.waitForExistence(timeout: espera), "La calculadora no tiene «\(nombre)»")
            tecla.tap()
        }
        let vaciar = boton("Vaciar todo el historial", app)
        XCTAssertTrue(vaciar.waitForExistence(timeout: espera), "La cuenta no queda en el historial")
        vaciar.tap()
        let dialogo = app.alerts.firstMatch
        XCTAssertTrue(dialogo.waitForExistence(timeout: espera), "No sale la pregunta de confirmación")
        foto("6-dialogo")
        XCTAssertTrue(dialogo.buttons["Aceptar"].exists, "El diálogo no lleva «Aceptar»")
        XCTAssertTrue(dialogo.buttons["Cancelar"].exists, "El diálogo no lleva «Cancelar»")
        dialogo.buttons["Cancelar"].tap()
        XCTAssertTrue(seVa(dialogo), "El diálogo no se cierra")
        XCTAssertTrue(vaciar.exists, "«Cancelar» ha borrado el historial")
        vaciar.tap()
        XCTAssertTrue(dialogo.waitForExistence(timeout: espera), "La segunda vez no pregunta")
        dialogo.buttons["Aceptar"].tap()
        XCTAssertTrue(seVa(vaciar), "«Aceptar» no ha borrado el historial")
    }

    /// Ascensión tiene el cielo oscuro: en la captura, la hora y la batería tienen que verse en blanco.
    @MainActor
    func test6SeAbreAscension() throws {
        let app = abrir()
        _ = portada(app)
        XCTAssertTrue(entrar(boton("Ascensión", app), hasta: boton("Despegar", app), app), "Ascensión no se abre")
        sinProhibidas("Ascensión", app)
        foto("7-ascension")
    }

    @MainActor
    func test7VuelveDeSegundoPlano() throws {
        let app = abrir()
        _ = portada(app)
        // Se mira la pantalla de inicio y no «app.state»: con el Mac cargado, sigue diciendo que la app está delante.
        let icono = XCUIApplication(bundleIdentifier: "com.apple.springboard").icons["Faraday"].firstMatch
        XCTAssertFalse(icono.exists && icono.isHittable, "Con la app delante, su icono no debería poder tocarse")
        XCUIDevice.shared.press(.home)
        XCTAssertTrue(seCumple { icono.exists && icono.isHittable }, "La app no ha pasado a segundo plano")
        // Un rato fuera, para que iOS llegue a pausar la web.
        Thread.sleep(forTimeInterval: 8)
        icono.tap()
        let reto = portada(app)
        XCTAssertTrue(seCumple { reto.isHittable }, "Al volver, la portada no responde")
        foto("8-vuelta")
    }

    // MARK: - Ayudas

    @MainActor
    private func abrir() -> XCUIApplication {
        let app = XCUIApplication()
        cerrar(app)
        app.launchArguments += ["-AppleLanguages", "(es-ES)", "-AppleLocale", "es_ES"]
        app.launch()
        XCTAssertTrue(app.webViews.firstMatch.waitForExistence(timeout: espera), "La app se abre sin la web")
        return app
    }

    /// launch() cierra antes la app que quedó abierta y, con el Mac cargado, da la prueba por mala si tarda, aunque se cierre
    /// un poco después. Aquí se cierra aparte: ese aviso no cuenta, pero la app tiene que acabar cerrada.
    @MainActor
    private func cerrar(_ app: XCUIApplication) {
        let abierta: [XCUIApplication.State] = [.runningForeground, .runningBackground, .runningBackgroundSuspended]
        guard abierta.contains(app.state) else { return }
        let opciones = XCTExpectedFailure.Options()
        opciones.isStrict = false
        opciones.issueMatcher = { $0.compactDescription.contains("Failed to terminate") }
        continueAfterFailure = true
        XCTExpectFailure("El simulador tarda en cerrar la app", options: opciones) { app.terminate() }
        continueAfterFailure = false
        XCTAssertTrue(seCumple { !abierta.contains(app.state) }, "La app de la prueba anterior no se cierra")
    }

    /// Toca un juego y espera a que se abra. La primera vez, la app enseña antes su capítulo de la guía (dist/guia.js):
    /// «Saltar» lo cierra y abre el juego sin volver a tocarlo.
    @MainActor
    private func entrar(_ juego: XCUIElement, hasta dentro: XCUIElement, _ app: XCUIApplication) -> Bool {
        let saltar = boton("Saltar", app)
        juego.tap()
        return seCumple {
            if dentro.exists { return true }
            if saltar.exists { saltar.tap() }
            return false
        }
    }

    @MainActor
    private func boton(_ texto: String, _ app: XCUIApplication) -> XCUIElement {
        app.webViews.buttons.matching(NSPredicate(format: "label BEGINSWITH %@", texto)).firstMatch
    }

    /// «Ligas con amigos» solo está en el menú; «Traza la tendencia» y «Ascensión» están también en la portada.
    @MainActor
    private func abrirMenu(_ app: XCUIApplication) {
        boton("Abrir menú", app).tap()
        XCTAssertTrue(boton("Ligas con amigos", app).waitForExistence(timeout: espera), "El menú no se abre")
    }

    /// Espera a la portada y cierra la guía de bienvenida, que tapa todo lo demás y puede tardar en salir.
    @MainActor
    private func portada(_ app: XCUIApplication) -> XCUIElement {
        let reto = boton("Reto diario", app)
        let saltar = boton("Saltar", app)
        let limite = Date().addingTimeInterval(espera)
        var despejada: Date?
        while Date() < limite {
            if saltar.exists {
                saltar.tap()
                despejada = nil
            } else if reto.exists {
                if let desde = despejada, Date().timeIntervalSince(desde) > 5 { return reto }
                despejada = despejada ?? Date()
            }
            RunLoop.current.run(until: Date().addingTimeInterval(0.5))
        }
        foto("sin-portada")
        XCTFail("La portada no aparece en \(Int(espera)) s")
        return reto
    }

    /// Todo lo que se lee en la web con una de esas palabras enteras, separadas por «|». Distingue mayúsculas: «salón» o
    /// «anuncios» pueden salir en el título de una jornada, y no son ni el Salón ni publicidad.
    @MainActor
    private func textos(_ palabras: String, _ app: XCUIApplication) -> XCUIElementQuery {
        app.webViews.descendants(matching: .any).matching(
            NSPredicate(format: "label MATCHES %@", "(?s).*\\b(\(palabras))\\b.*")
        )
    }

    @MainActor
    private func sinProhibidas(_ donde: String, _ app: XCUIApplication) {
        let malas = textos("Plus|PLUS|Salón|SALÓN|Casino|CASINO|Stripe|[Ss]uscri\\w+", app)
        guard malas.count > 0 else { return }
        foto("prohibido")
        XCTFail("En \(donde) se lee «\(malas.firstMatch.label)»")
    }

    @MainActor
    private func seVa(_ elemento: XCUIElement) -> Bool {
        seCumple { !elemento.exists }
    }

    @MainActor
    private func seCumple(_ condicion: () -> Bool) -> Bool {
        let limite = Date().addingTimeInterval(espera)
        while !condicion() {
            if Date() > limite { return false }
            RunLoop.current.run(until: Date().addingTimeInterval(0.5))
        }
        return true
    }

    /// La pantalla entera, con la hora y la batería.
    @MainActor
    private func foto(_ nombre: String) {
        let adjunto = XCTAttachment(screenshot: XCUIScreen.main.screenshot())
        adjunto.name = nombre
        adjunto.lifetime = .keepAlways
        add(adjunto)
    }
}
