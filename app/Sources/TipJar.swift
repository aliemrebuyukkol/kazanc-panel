// Gönüllü bahşiş kutusu (StoreKit 2 Consumable IAP — iOS & macOS).
// Tüm uygulama özellikleri %100 ücretsizdir; bahşişler yalnızca destek amaçlıdır.
import StoreKit

@MainActor final class TipJar {
    static let shared = TipJar()
    static let productIds = [
        "com.kazancpaneli.app.tip.coffee",
        "com.kazancpaneli.app.tip.pizza",
        "com.kazancpaneli.app.tip.server",
        "com.kazancpaneli.app.tip.yacht",
    ]
    private var products: [String: Product] = [:]
    private var updatesTask: Task<Void, Never>?

    init() {
        updatesTask = Task.detached(priority: .background) {
            for await result in Transaction.updates {
                if case .verified(let tx) = result {
                    await tx.finish()
                }
            }
        }
    }

    func list() async -> [[String: Any]] {
        if let fetched = try? await Product.products(for: Self.productIds), !fetched.isEmpty {
            for p in fetched { products[p.id] = p }
            return Self.productIds.compactMap { id in
                guard let p = products[id] else { return nil }
                return ["id": p.id, "price": p.displayPrice, "title": p.displayName, "available": true]
            }
        }
        return []
    }

    func buy(_ id: String) async -> [String: Any] {
        if products[id] == nil { _ = await list() }
        guard let p = products[id] else { return ["status": "unavailable"] }
        do {
            let result = try await p.purchase()
            switch result {
            case .success(let verification):
                switch verification {
                case .verified(let tx):
                    await tx.finish()
                    return ["status": "ok", "id": id]
                case .unverified:
                    return ["status": "error", "message": "unverified"]
                }
            case .userCancelled:
                return ["status": "cancelled"]
            case .pending:
                return ["status": "pending"]
            @unknown default:
                return ["status": "error"]
            }
        } catch {
            return ["status": "error", "message": error.localizedDescription]
        }
    }
}
