import SwiftUI
import Capacitor

@main
struct CapacitorApp: App {
    @UIApplicationDelegateAdaptor(AppDelegate.self) var appDelegate

    var body: some Scene {
        WindowGroup {
            CapacitorView()
                // Solo los bordes de la pantalla: con .ignoresSafeArea() a secas el teclado tapa los campos
                // (https://github.com/ionic-team/capacitor/issues/8822).
                .ignoresSafeArea(.container)
                // El color de fondo de la portada por detrás (el de capacitor.config.json): asoma un momento al abrir la
                // aplicación y al subir el teclado, y sin esto sería blanco.
                .background { Color(red: 247 / 255, green: 243 / 255, blue: 233 / 255).ignoresSafeArea() }
                .onOpenURL { url in
                    SceneDelegateProxy.shared.handle(openURL: url)
                }
                .onContinueUserActivity(NSUserActivityTypeBrowsingWeb) { activity in
                    SceneDelegateProxy.shared.handle(userActivity: activity)
                }
        }
    }
}
