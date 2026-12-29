import UIKit
import WebKit

/// Los `alert()` y `confirm()` de la página, con los botones en español: Capacitor los pone fijos en inglés
/// (WebViewDelegationHandler.swift). Las ventanas nuevas siguen en el delegado de Capacitor, que las abre en Safari.
/// Los métodos llevan la misma firma que los suyos. El juego no usa `prompt()`, el micrófono ni la cámara.
final class DialogosEnEspanol: NSObject, WKUIDelegate {
    weak var capacitor: WKUIDelegate?
    weak var pantalla: UIViewController?

    func webView(_ webView: WKWebView, runJavaScriptAlertPanelWithMessage message: String, initiatedByFrame frame: WKFrameInfo,
                 completionHandler: @escaping () -> Void) {
        let dialogo = UIAlertController(title: nil, message: message, preferredStyle: .alert)
        dialogo.addAction(UIAlertAction(title: "Aceptar", style: .default) { _ in completionHandler() })
        if !mostrar(dialogo) { completionHandler() }
    }

    func webView(_ webView: WKWebView, runJavaScriptConfirmPanelWithMessage message: String, initiatedByFrame frame: WKFrameInfo,
                 completionHandler: @escaping (Bool) -> Void) {
        let dialogo = UIAlertController(title: nil, message: message, preferredStyle: .alert)
        dialogo.addAction(UIAlertAction(title: "Cancelar", style: .cancel) { _ in completionHandler(false) })
        dialogo.addAction(UIAlertAction(title: "Aceptar", style: .default) { _ in completionHandler(true) })
        if !mostrar(dialogo) { completionHandler(false) }
    }

    func webView(_ webView: WKWebView, createWebViewWith configuration: WKWebViewConfiguration,
                 for navigationAction: WKNavigationAction, windowFeatures: WKWindowFeatures) -> WKWebView? {
        capacitor?.webView?(webView, createWebViewWith: configuration, for: navigationAction, windowFeatures: windowFeatures)
    }

    /// Lo enseña encima de lo que haya abierto (la hoja de compartir, por ejemplo). WebKit cierra la aplicación si un
    /// diálogo se queda sin respuesta: si no hay dónde enseñarlo, lo dice para que se conteste en el momento.
    private func mostrar(_ dialogo: UIAlertController) -> Bool {
        guard var debajo = pantalla, debajo.viewIfLoaded?.window != nil else { return false }
        while let encima = debajo.presentedViewController, !encima.isBeingDismissed { debajo = encima }
        debajo.present(dialogo, animated: true)
        return true
    }
}
