import AuthenticationServices
import Capacitor
import UIKit

/// «Iniciar sesión con Apple». Cuándo se ofrece lo decide el servidor, y quien comprueba quién entra es él (lib/apple-acceso.mjs):
/// aquí solo se abre la hoja de Apple y se entrega lo que devuelve. No se guarda ni se escribe nada en el registro.
@objc(AccesoApplePlugin)
final class AccesoApplePlugin: CAPPlugin, CAPBridgedPlugin {
    let identifier = "AccesoApplePlugin"
    let jsName = "AccesoApple"
    let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "entrar", returnType: CAPPluginReturnPromise)
    ]
    // Nadie más retiene la hoja (sus delegados son débiles): se guarda aquí mientras está abierta. Solo se toca en el hilo principal.
    private var hoja: HojaDeApple?

    /// `nonce`: el valor de un solo uso que da el servidor, ya resumido; se pasa a Apple tal cual.
    /// `estado`: «dentro» (con `token` y, si Apple lo da, `codigo`) o «cancelada».
    @objc func entrar(_ call: CAPPluginCall) {
        guard let nonce = call.getString("nonce"), !nonce.isEmpty else {
            call.reject("Falta el valor de un solo uso", "DATOS")
            return
        }
        Task { @MainActor in
            // Un segundo toque no abre otra hoja ni estropea la primera.
            guard self.hoja == nil else {
                call.reject("La hoja de Apple ya está abierta", "ABIERTA")
                return
            }
            guard let ventana = self.bridge?.viewController?.viewIfLoaded?.window else {
                call.reject("No hay ventana", "VENTANA")
                return
            }
            let hoja = HojaDeApple(call: call, ventana: ventana) { [weak self] in
                self?.hoja = nil
            }
            self.hoja = hoja
            hoja.abrir(nonce: nonce)
        }
    }
}

/// Una hoja de Apple, de que se abre a que se cierra. Va aparte del complemento porque sus protocolos son del hilo principal.
@MainActor
private final class HojaDeApple: NSObject, ASAuthorizationControllerDelegate, ASAuthorizationControllerPresentationContextProviding {
    private let call: CAPPluginCall
    private let ventana: UIWindow
    private let alCerrar: () -> Void
    private var controlador: ASAuthorizationController?

    init(call: CAPPluginCall, ventana: UIWindow, alCerrar: @escaping () -> Void) {
        self.call = call
        self.ventana = ventana
        self.alCerrar = alCerrar
        super.init()
    }

    func abrir(nonce: String) {
        let peticion = ASAuthorizationAppleIDProvider().createRequest()
        peticion.requestedScopes = [.email] // El nombre no se usa: no se pide.
        peticion.nonce = nonce
        let controlador = ASAuthorizationController(authorizationRequests: [peticion])
        controlador.delegate = self
        controlador.presentationContextProvider = self
        self.controlador = controlador
        controlador.performRequests()
    }

    func presentationAnchor(for controller: ASAuthorizationController) -> ASPresentationAnchor {
        ventana
    }

    func authorizationController(controller: ASAuthorizationController, didCompleteWithAuthorization authorization: ASAuthorization) {
        defer { alCerrar() }
        guard let credencial = authorization.credential as? ASAuthorizationAppleIDCredential,
              let token = credencial.identityToken.flatMap({ String(data: $0, encoding: .utf8) }) else {
            call.reject("Apple no ha dado la identidad", "SIN_TOKEN")
            return
        }
        var dato: [String: Any] = ["estado": "dentro", "token": token]
        if let codigo = credencial.authorizationCode.flatMap({ String(data: $0, encoding: .utf8) }) {
            dato["codigo"] = codigo
        }
        call.resolve(dato)
    }

    func authorizationController(controller: ASAuthorizationController, didCompleteWithError error: Error) {
        defer { alCerrar() }
        if let error = error as? ASAuthorizationError, error.code == .canceled {
            call.resolve(["estado": "cancelada"])
            return
        }
        // Un iPhone sin cuenta de Apple no tiene código propio. Solo sale el número: el detalle no le sirve a la página.
        call.reject("No se ha podido entrar con Apple", "APPLE_\((error as NSError).code)")
    }
}
