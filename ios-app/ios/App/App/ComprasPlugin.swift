import Capacitor
import StoreKit
import UIKit

/// Plus con la compra de Apple (StoreKit 2). Cuándo se enseña y qué se dice lo decide la página (dist/app-ios-plus.js), y quien
/// da Plus es el servidor: aquí solo se habla con la tienda y se entrega cada transacción tal como la firma Apple (`jws`).
/// Una transacción no se da por terminada hasta que la página avisa de que el servidor la ha apuntado (`terminar`): si algo
/// falla por el camino, StoreKit la vuelve a entregar al arrancar.
@objc(ComprasPlugin)
final class ComprasPlugin: CAPPlugin, CAPBridgedPlugin {
    let identifier = "ComprasPlugin"
    let jsName = "Compras"
    let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "productos", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "comprar", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "vigentes", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "restaurar", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "terminar", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "gestionar", returnType: CAPPluginReturnPromise)
    ]
    private var escucha: Task<Void, Never>?

    // Desde el arranque: una renovación, una devolución o una compra aprobada más tarde llegan aquí aunque la página no haya
    // cargado. Capacitor guarda el aviso hasta que alguien escucha «cambio».
    override func load() {
        escucha = Task.detached(priority: .background) { [weak self] in
            for await cambio in StoreKit.Transaction.updates {
                guard let self = self else { return }
                guard case .verified(let transaccion) = cambio else { continue }
                self.notifyListeners("cambio", data: self.dato(transaccion, jws: cambio.jwsRepresentation), retainUntilConsumed: true)
            }
        }
    }

    deinit {
        escucha?.cancel()
    }

    /// `ids`: los productos que dice el servidor. Devuelve los que la tienda conoce, con el precio ya escrito en la moneda de la persona.
    @objc func productos(_ call: CAPPluginCall) {
        let ids = call.getArray("ids", String.self) ?? []
        Task {
            do {
                let lista = try await Product.products(for: ids)
                call.resolve(["productos": lista.map { self.producto($0) }])
            } catch {
                call.reject("No se han podido leer los precios", "TIENDA", error)
            }
        }
    }

    /// `id`: el producto. `cuenta`: el UUID de la cuenta de Faraday (appAccountToken), que Apple devuelve en la transacción.
    /// `estado`: «comprada» (con `transaccion`), «pendiente» (falta la aprobación de un adulto o del banco) o «cancelada».
    @objc func comprar(_ call: CAPPluginCall) {
        guard let id = call.getString("id"), let cuenta = UUID(uuidString: call.getString("cuenta") ?? "") else {
            call.reject("Falta el producto o la cuenta", "DATOS")
            return
        }
        Task { @MainActor in
            do {
                guard let producto = try await Product.products(for: [id]).first else {
                    call.reject("Ese producto no está en la tienda", "PRODUCTO")
                    return
                }
                let resultado = try await producto.purchase(options: [.appAccountToken(cuenta)])
                switch resultado {
                case .success(let comprobada):
                    guard case .verified(let transaccion) = comprobada else {
                        call.reject("Apple no ha podido comprobar la compra", "SIN_COMPROBAR")
                        return
                    }
                    call.resolve(["estado": "comprada", "transaccion": self.dato(transaccion, jws: comprobada.jwsRepresentation)])
                case .pending:
                    call.resolve(["estado": "pendiente"])
                case .userCancelled:
                    call.resolve(["estado": "cancelada"])
                @unknown default:
                    call.resolve(["estado": "cancelada"])
                }
            } catch {
                call.reject("No se ha podido completar la compra", "COMPRA", error)
            }
        }
    }

    /// Lo que la persona tiene comprado ahora mismo, sin pedirle nada. Se mira al arrancar.
    @objc func vigentes(_ call: CAPPluginCall) {
        Task {
            call.resolve(["transacciones": await self.derechos()])
        }
    }

    /// «Restaurar compras»: pone al día el teléfono con la tienda (puede pedir la contraseña) y devuelve lo que tiene.
    @objc func restaurar(_ call: CAPPluginCall) {
        Task {
            do {
                try await AppStore.sync()
            } catch {
                call.reject("No se han podido restaurar las compras", "RESTAURAR", error)
                return
            }
            call.resolve(["transacciones": await self.derechos()])
        }
    }

    /// `id`: la transacción que el servidor ya ha apuntado. Hasta entonces sigue pendiente y StoreKit la vuelve a entregar.
    @objc func terminar(_ call: CAPPluginCall) {
        guard let id = UInt64(call.getString("id") ?? "") else {
            call.reject("Falta la transacción", "DATOS")
            return
        }
        Task {
            for await pendiente in StoreKit.Transaction.unfinished {
                if case .verified(let transaccion) = pendiente, transaccion.id == id {
                    await transaccion.finish()
                }
            }
            call.resolve()
        }
    }

    /// Abre la hoja de Apple para cambiar de plan o cancelar, sin salir de la app.
    @objc func gestionar(_ call: CAPPluginCall) {
        Task { @MainActor in
            guard let escena = self.bridge?.viewController?.viewIfLoaded?.window?.windowScene else {
                call.reject("No hay ventana", "VENTANA")
                return
            }
            do {
                try await AppStore.showManageSubscriptions(in: escena)
                call.resolve()
            } catch {
                call.reject("No se ha podido abrir la gestión de la suscripción", "GESTIONAR", error)
            }
        }
    }

    private func derechos() async -> [[String: Any]] {
        var lista: [[String: Any]] = []
        for await uno in StoreKit.Transaction.currentEntitlements {
            if case .verified(let transaccion) = uno {
                lista.append(dato(transaccion, jws: uno.jwsRepresentation))
            }
        }
        return lista
    }

    private func dato(_ transaccion: StoreKit.Transaction, jws: String) -> [String: Any] {
        var uno: [String: Any] = [
            "id": String(transaccion.id),
            "original": String(transaccion.originalID),
            "producto": transaccion.productID,
            "jws": jws
        ]
        if let caduca = transaccion.expirationDate {
            uno["caduca"] = caduca.timeIntervalSince1970 * 1000
        }
        if transaccion.revocationDate != nil {
            uno["devuelta"] = true
        }
        return uno
    }

    private func producto(_ uno: Product) -> [String: Any] {
        var dato: [String: Any] = [
            "id": uno.id,
            "nombre": uno.displayName,
            "precio": uno.displayPrice,
            "importe": NSDecimalNumber(decimal: uno.price).doubleValue,
            "moneda": uno.priceFormatStyle.currencyCode
        ]
        if let periodo = uno.subscription?.subscriptionPeriod {
            dato["cada"] = periodo.value
            switch periodo.unit {
            case .day: dato["unidad"] = "dia"
            case .week: dato["unidad"] = "semana"
            case .month: dato["unidad"] = "mes"
            case .year: dato["unidad"] = "anio"
            @unknown default: dato["unidad"] = ""
            }
        }
        return dato
    }
}
