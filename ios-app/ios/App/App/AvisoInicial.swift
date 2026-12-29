import Capacitor
import UserNotifications

/// Guarda el aviso con el que se abre la aplicación desde cero y se lo da a Capacitor cuando ya existe.
/// Sin esto, tocar el recordatorio con la aplicación cerrada no avisa a la página
/// (https://github.com/ionic-team/capacitor/issues/8770). Quitar cuando se cierre esa incidencia.
final class AvisoInicial: NSObject, UNUserNotificationCenterDelegate {
    static let shared = AvisoInicial()
    private var pendiente: (respuesta: UNNotificationResponse, listo: () -> Void)?

    /// Desde `application(_:didFinishLaunchingWithOptions:)`. Capacitor pone después su propio delegado.
    func activar() {
        UNUserNotificationCenter.current().delegate = self
    }

    func entregar(a bridge: CAPBridgeProtocol?) {
        guard let pendiente else { return }
        self.pendiente = nil
        guard let router = bridge?.notificationRouter else {
            pendiente.listo()
            return
        }
        router.userNotificationCenter(UNUserNotificationCenter.current(), didReceive: pendiente.respuesta,
                                      withCompletionHandler: pendiente.listo)
    }

    func userNotificationCenter(_ center: UNUserNotificationCenter, didReceive response: UNNotificationResponse,
                                withCompletionHandler completionHandler: @escaping () -> Void) {
        pendiente?.listo()
        pendiente = (response, completionHandler)
    }

    func userNotificationCenter(_ center: UNUserNotificationCenter, willPresent notification: UNNotification,
                                withCompletionHandler completionHandler: @escaping (UNNotificationPresentationOptions) -> Void) {
        completionHandler([])
    }
}
