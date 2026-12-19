// Arayüz (web/) ile cihaz arasındaki köprü: sayfaları sunar; ağ, dosya, Anahtar Zinciri ve Google izni işlerini yapar.
import WebKit
import CryptoKit
import AuthenticationServices
import UniformTypeIdentifiers
#if os(iOS)
import UIKit
#endif

let panelHome = URL(string: "kazanc://panel/")!

/// Uygulama paketindeki web klasörünü kazanc:// adresinden sunar.
final class WebFiles: NSObject, WKURLSchemeHandler {
    static let types = ["html": "text/html", "js": "text/javascript", "mjs": "text/javascript", "css": "text/css"]
    let root = Bundle.main.resourceURL!.appendingPathComponent("web").standardizedFileURL
    func webView(_ w: WKWebView, start t: WKURLSchemeTask) {
        guard let u = t.request.url, u.host == "panel" else { return t.didFailWithError(URLError(.badURL)) }
        let file = root.appendingPathComponent(u.path.isEmpty || u.path == "/" ? "index.html" : u.path).standardizedFileURL
        guard file.path.hasPrefix(root.path + "/"), let type = Self.types[file.pathExtension], let data = try? Data(contentsOf: file) else { return t.didFailWithError(URLError(.fileDoesNotExist)) }
        t.didReceive(HTTPURLResponse(url: u, statusCode: 200, httpVersion: "HTTP/1.1", headerFields: ["Content-Type": "\(type); charset=utf-8", "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff",
            "Content-Security-Policy": "default-src 'none'; script-src 'self'; style-src 'self'; connect-src 'self'; img-src data:; base-uri 'none'; form-action 'none'"])!)
        t.didReceive(data); t.didFinish()
    }
    func webView(_ w: WKWebView, stop t: WKURLSchemeTask) {}
}

/// Yalnızca bu cihazda, kilit açılınca okunabilen gizli bilgiler.
enum Keychain {
    #if DEBUG && os(macOS)
    static let dataProtection = false // profilsiz geliştirme derlemesi
    #else
    static let dataProtection = true
    #endif
    static func query(_ key: String?) -> [String: Any] {
        var q: [String: Any] = [kSecClass as String: kSecClassGenericPassword, kSecAttrService as String: "kazanc-paneli", kSecUseDataProtectionKeychain as String: dataProtection]
        if let key { q[kSecAttrAccount as String] = key }; return q
    }
    static func get(_ key: String) throws -> String? {
        var q = query(key); q[kSecReturnData as String] = true; var out: CFTypeRef?
        let s = SecItemCopyMatching(q as CFDictionary, &out); if s == errSecItemNotFound { return nil }
        guard s == errSecSuccess, let d = out as? Data else { throw NSError(domain: NSOSStatusErrorDomain, code: Int(s)) }; return String(decoding: d, as: UTF8.self)
    }
    static func set(_ key: String, _ value: String) throws {
        let d = [kSecValueData as String: Data(value.utf8)]; var s = SecItemUpdate(query(key) as CFDictionary, d as CFDictionary)
        if s == errSecItemNotFound { s = SecItemAdd(query(key).merging(d) { $1 }.merging([kSecAttrAccessible as String: kSecAttrAccessibleAfterFirstUnlockThisDeviceOnly]) { $1 } as CFDictionary, nil) }
        guard s == errSecSuccess else { throw NSError(domain: NSOSStatusErrorDomain, code: Int(s)) }
    }
    static func remove(_ key: String) { SecItemDelete(query(key) as CFDictionary) }
    static func keys() -> [String] {
        var q = query(nil); q[kSecReturnAttributes as String] = true; q[kSecMatchLimit as String] = kSecMatchLimitAll; var out: CFTypeRef?
        guard SecItemCopyMatching(q as CFDictionary, &out) == errSecSuccess else { return [] }
        return (out as? [[String: Any]] ?? []).compactMap { $0[kSecAttrAccount as String] as? String }
    }
}

@MainActor final class Bridge: NSObject, WKScriptMessageHandlerWithReply, ASWebAuthenticationPresentationContextProviding {
    var onSummary: (String) -> Void = { _ in }
    var pickFile: () async -> URL? = { nil }
    var anchor: () -> ASPresentationAnchor = { ASPresentationAnchor() }
    private var session: ASWebAuthenticationSession?
    /// Panelin konuşabildiği tek adresler.
    private static let hosts: Set = [
        "api.appstoreconnect.apple.com", "monetization.api.unity.com", "oauth2.googleapis.com",
        "admob.googleapis.com", "api.revenuecat.com", "api.stripe.com",
        "r.applovin.com", "api.lemonsqueezy.com", "api.paddle.com", "open.er-api.com",
    ]
    private static let net: URLSession = { let c = URLSessionConfiguration.ephemeral; c.timeoutIntervalForRequest = 65; c.waitsForConnectivity = false; return URLSession(configuration: c, delegate: NoRedirect(), delegateQueue: nil) }()
    private static let dir: URL = {
        var u = URL.applicationSupportDirectory.appendingPathComponent("kazanc", isDirectory: true); try? FileManager.default.createDirectory(at: u, withIntermediateDirectories: true)
        var v = URLResourceValues(); v.isExcludedFromBackup = true; try? u.setResourceValues(v); return u.standardizedFileURL
    }()
    final class NoRedirect: NSObject, URLSessionTaskDelegate {
        func urlSession(_ s: URLSession, task: URLSessionTask, willPerformHTTPRedirection r: HTTPURLResponse, newRequest: URLRequest) async -> URLRequest? { nil }
    }

    func userContentController(_ u: WKUserContentController, didReceive m: WKScriptMessage) async -> (Any?, String?) {
        guard m.frameInfo.isMainFrame, m.frameInfo.request.url?.scheme == panelHome.scheme, let b = m.body as? [String: Any], let op = b["op"] as? String else { return (nil, "denied") }
        let s: (String) -> String = { b[$0] as? String ?? "" }
        do {
            switch op {
            case "read": return (try read(s("file")) as Any? ?? NSNull(), nil)
            case "write": try write(s("file"), s("text")); return (true, nil)
            case "http": return (await http(s("url"), s("method"), b["headers"] as? [String: String] ?? [:], b["body"] as? String), nil)
            case "jwt": return (jwt(s("name"), s("keyId"), s("issuerId"), b["now"] as? Int ?? 0), nil)
            case "pickKey": return (await pickKey() as Any? ?? NSNull(), nil)
            case "keepKey": for k in Keychain.keys() where k.hasPrefix("p8:") && k != "p8:" + s("name") { Keychain.remove(k) }; return (true, nil)
            case "auth": return (await auth(s("url"), s("scheme")) as Any? ?? NSNull(), nil)
            case "summary": onSummary(s("json")); return (true, nil)
            case "haptic": haptic(s("kind")); return (true, nil)
            case "tips": return (await TipJar.shared.list(), nil)
            case "tip": return (await TipJar.shared.buy(s("id")), nil)
            default: return (nil, "unknown")
            }
        } catch { return (nil, error.localizedDescription) }
    }

    // MARK: Saklama
    private func url(_ file: String) throws -> URL {
        let u = Self.dir.appendingPathComponent(file).standardizedFileURL
        guard u.path.hasPrefix(Self.dir.path + "/"), u.pathExtension == "json" else { throw CocoaError(.fileNoSuchFile) }; return u
    }
    private func read(_ file: String) throws -> String? {
        if file == "config.json" { return try Keychain.get("config") }
        return try? String(contentsOf: url(file), encoding: .utf8)
    }
    private func write(_ file: String, _ text: String) throws {
        if file == "config.json" { return try Keychain.set("config", text) }
        let u = try url(file); try FileManager.default.createDirectory(at: u.deletingLastPathComponent(), withIntermediateDirectories: true); try text.write(to: u, atomically: true, encoding: .utf8)
    }

    // MARK: Ağ
    private func http(_ address: String, _ method: String, _ headers: [String: String], _ body: String?) async -> [String: Any] {
        guard let u = URL(string: address), u.scheme == "https", u.port == nil, Self.hosts.contains(u.host ?? "") else { return ["error": "host"] }
        var r = URLRequest(url: u); r.httpMethod = method; r.cachePolicy = .reloadIgnoringLocalCacheData; r.httpBody = body.map { Data($0.utf8) }; for (k, v) in headers { r.setValue(v, forHTTPHeaderField: k) }
        guard let (d, res) = try? await Self.net.data(for: r), let h = res as? HTTPURLResponse, !(300..<400).contains(h.statusCode) else { return ["error": "network"] }
        return ["status": h.statusCode, "type": h.value(forHTTPHeaderField: "Content-Type") ?? "", "body": d.base64EncodedString()]
    }

    // MARK: Apple anahtarı
    private func jwt(_ name: String, _ keyId: String, _ issuer: String, _ now: Int) -> [String: Any] {
        guard let pem = try? Keychain.get("p8:" + name) else { return ["error": "missing"] }
        func b64(_ d: Data) -> String { d.base64EncodedString().replacingOccurrences(of: "+", with: "-").replacingOccurrences(of: "/", with: "_").replacingOccurrences(of: "=", with: "") }
        guard let key = try? P256.Signing.PrivateKey(pemRepresentation: pem), let h = try? JSONSerialization.data(withJSONObject: ["alg": "ES256", "kid": keyId, "typ": "JWT"]),
              let p = try? JSONSerialization.data(withJSONObject: ["iss": issuer, "iat": now, "exp": now + 900, "aud": "appstoreconnect-v1"] as [String: Any]) else { return ["error": "invalid"] }
        let body = b64(h) + "." + b64(p); guard let sig = try? key.signature(for: Data(body.utf8)) else { return ["error": "invalid"] }
        return ["token": body + "." + b64(sig.rawRepresentation)]
    }
    private func pickKey() async -> String? {
        guard let u = await pickFile() else { return nil }
        let scoped = u.startAccessingSecurityScopedResource(); defer { if scoped { u.stopAccessingSecurityScopedResource() } }
        guard let n = try? u.resourceValues(forKeys: [.fileSizeKey]).fileSize, n < 20_000, let t = try? String(contentsOf: u, encoding: .utf8), (try? Keychain.set("p8:" + u.lastPathComponent, t)) != nil else { return nil }
        return u.lastPathComponent
    }

    // MARK: Dokunsal geri bildirim (iOS)
    private func haptic(_ kind: String) {
        #if os(iOS)
        switch kind {
        case "success": UINotificationFeedbackGenerator().notificationOccurred(.success)
        case "medium": UIImpactFeedbackGenerator(style: .medium).impactOccurred()
        default: UIImpactFeedbackGenerator(style: .light).impactOccurred()
        }
        #endif
    }

    // MARK: Google izni
    private func auth(_ address: String, _ scheme: String) async -> String? {
        guard let u = URL(string: address), u.host == "accounts.google.com", scheme.hasPrefix("com.googleusercontent.apps.") else { return nil }
        session?.cancel()
        return await withCheckedContinuation { c in
            let s = ASWebAuthenticationSession(url: u, callbackURLScheme: scheme) { back, _ in c.resume(returning: back?.absoluteString) }
            s.presentationContextProvider = self; session = s; _ = s.start()
        }
    }
    func presentationAnchor(for s: ASWebAuthenticationSession) -> ASPresentationAnchor { anchor() }
}

func panelConfiguration(_ bridge: Bridge) -> WKWebViewConfiguration {
    let c = WKWebViewConfiguration(); c.setURLSchemeHandler(WebFiles(), forURLScheme: panelHome.scheme!); c.mediaTypesRequiringUserActionForPlayback = []
    c.userContentController.addScriptMessageHandler(bridge, contentWorld: .page, name: "native"); return c
}
