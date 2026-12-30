import Capacitor
import StoreKit
import UIKit

/// Pide la ventana de valorar de Apple. Cuándo se pide lo decide la página (dist/app-ios-valorar.js).
/// `pedida` dice si se pudo pedir. Apple no cuenta si llegó a salir ni qué contestó la persona, y en TestFlight nunca sale.
@objc(ValorarPlugin)
final class ValorarPlugin: CAPPlugin, CAPBridgedPlugin {
    let identifier = "ValorarPlugin"
    let jsName = "Valorar"
    let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "pedir", returnType: CAPPluginReturnPromise)
    ]

    @objc func pedir(_ call: CAPPluginCall) {
        DispatchQueue.main.async { [weak self] in
            guard let escena = self?.bridge?.viewController?.viewIfLoaded?.window?.windowScene,
                  escena.activationState == .foregroundActive else {
                call.resolve(["pedida": false])
                return
            }
            AppStore.requestReview(in: escena)
            call.resolve(["pedida": true])
        }
    }
}
