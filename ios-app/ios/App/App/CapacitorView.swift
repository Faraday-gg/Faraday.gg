import SwiftUI
import UIKit
import WebKit
import Capacitor

public struct CapacitorView: UIViewControllerRepresentable {
    public func makeUIViewController(context: Context) -> CAPBridgeViewController {
        FaradayViewController()
    }

    public func updateUIViewController(_ vc: CAPBridgeViewController, context: Context) {}
}

/// La pantalla de la aplicación: la de Capacitor con lo poco que aquí tiene que ir distinto.
final class FaradayViewController: CAPBridgeViewController {
    // WKWebView no retiene a su delegado: lo guarda esta pantalla.
    private let dialogos = DialogosEnEspanol()

    // Se llama con los complementos ya creados y antes de cargar la página.
    override func capacitorDidLoad() {
        super.capacitorDidLoad()
        bridge?.registerPluginInstance(ValorarPlugin())
        bridge?.registerPluginInstance(ComprasPlugin())
        bridge?.registerPluginInstance(AccesoApplePlugin())
        dialogos.capacitor = webView?.uiDelegate
        dialogos.pantalla = self
        webView?.uiDelegate = dialogos
        webView?.configuration.userContentController.add(dialogos, name: "idioma")
        AvisoInicial.shared.entregar(a: bridge)
    }

    // Esta pantalla va dentro de una de SwiftUI, y es a esa a la que iOS pregunta por la hora y la batería. Si la ventana
    // acompaña al estilo que pide la página (SystemBars), se leen igual sobre las pantallas claras y sobre las oscuras.
    override func setStatusBarStyle(_ statusBarStyle: UIStatusBarStyle) {
        super.setStatusBarStyle(statusBarStyle)
        viewIfLoaded?.window?.overrideUserInterfaceStyle = statusBarStyle == .lightContent ? .dark : .light
    }
}
