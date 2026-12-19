#if os(iOS)
import SwiftUI
import WebKit
import UniformTypeIdentifiers

@main struct PanelApp: App {
    @State private var model = Model()
    var body: some Scene {
        WindowGroup {
            PanelView(model: model).background(Color("Launch")).ignoresSafeArea(edges: .bottom).background(Color("Launch").ignoresSafeArea()).preferredColorScheme(.dark)
                .fileImporter(isPresented: $model.picking, allowedContentTypes: [UTType(filenameExtension: "p8") ?? .data, .data], allowsMultipleSelection: false) { r in model.picked((try? r.get())?.first) } onCancellation: { model.picked(nil) }
        }
    }
}

@MainActor @Observable final class Model {
    var picking = false
    @ObservationIgnored private var reply: CheckedContinuation<URL?, Never>?
    @ObservationIgnored let bridge = Bridge()
    init() {
        bridge.pickFile = { [weak self] in await withCheckedContinuation { c in guard let self else { return c.resume(returning: nil) }; self.reply?.resume(returning: nil); self.reply = c; self.picking = true } }
        bridge.anchor = { UIApplication.shared.connectedScenes.compactMap { ($0 as? UIWindowScene)?.keyWindow }.first ?? UIWindow() }
    }
    func picked(_ u: URL?) { reply?.resume(returning: u); reply = nil }
}
struct PanelView: UIViewRepresentable {
    let model: Model
    func makeCoordinator() -> Nav { Nav() }
    func makeUIView(context: Context) -> WKWebView {
        let w = WKWebView(frame: .zero, configuration: panelConfiguration(model.bridge)); let bg = UIColor(named: "Launch")
        w.navigationDelegate = context.coordinator; w.uiDelegate = context.coordinator; w.isOpaque = false; w.backgroundColor = bg; w.underPageBackgroundColor = bg; w.scrollView.contentInsetAdjustmentBehavior = .never; w.allowsLinkPreview = false
        #if DEBUG
        w.isInspectable = true
        #endif
        #if DEBUG
        // Geliştirici denetimi: KAZANC_QA_JS sayfada çalıştırılır, sonucu yazdırılır.
        if let js = ProcessInfo.processInfo.environment["KAZANC_QA_JS"] {
            if let k = ProcessInfo.processInfo.environment["KAZANC_QA_KEY"] { model.bridge.pickFile = { URL(fileURLWithPath: k) } }
            DispatchQueue.main.asyncAfter(deadline: .now() + 4) { w.callAsyncJavaScript(js, arguments: [:], in: nil, in: .page) { print("QA:", $0); fflush(stdout) } }
        }
        #endif
        w.load(URLRequest(url: panelHome)); return w
    }
    func updateUIView(_ w: WKWebView, context: Context) {}
}

final class Nav: NSObject, WKNavigationDelegate, WKUIDelegate, WKDownloadDelegate {
    private var files: [ObjectIdentifier: URL] = [:]
    func webView(_ w: WKWebView, decidePolicyFor a: WKNavigationAction, decisionHandler: @escaping @MainActor (WKNavigationActionPolicy) -> Void) {
        guard let u = a.request.url else { return decisionHandler(.cancel) }
        if a.shouldPerformDownload { return decisionHandler(.download) }
        if u.scheme == panelHome.scheme { return decisionHandler(.allow) }
        if u.scheme == "https" && a.navigationType == .linkActivated { UIApplication.shared.open(u) }
        decisionHandler(.cancel)
    }
    func webView(_ w: WKWebView, createWebViewWith c: WKWebViewConfiguration, for a: WKNavigationAction, windowFeatures f: WKWindowFeatures) -> WKWebView? { if let u = a.request.url, u.scheme == "https" { UIApplication.shared.open(u) }; return nil }
    func webViewWebContentProcessDidTerminate(_ w: WKWebView) { w.reload() }
    // CSV: geçici dosyaya yazılır, paylaşma sayfası açılır.
    func webView(_ w: WKWebView, navigationAction a: WKNavigationAction, didBecome d: WKDownload) { d.delegate = self }
    func download(_ d: WKDownload, decideDestinationUsing r: URLResponse, suggestedFilename name: String) async -> URL? {
        let u = FileManager.default.temporaryDirectory.appendingPathComponent((name as NSString).lastPathComponent); try? FileManager.default.removeItem(at: u); files[ObjectIdentifier(d)] = u; return u
    }
    func downloadDidFinish(_ d: WKDownload) {
        guard let u = files.removeValue(forKey: ObjectIdentifier(d)), var top = UIApplication.shared.connectedScenes.compactMap({ ($0 as? UIWindowScene)?.keyWindow }).first?.rootViewController else { return }
        while let p = top.presentedViewController { top = p }
        let s = UIActivityViewController(activityItems: [u], applicationActivities: nil); s.popoverPresentationController?.sourceView = top.view; s.popoverPresentationController?.sourceRect = CGRect(x: top.view.bounds.midX, y: top.view.bounds.midY, width: 0, height: 0); s.popoverPresentationController?.permittedArrowDirections = []
        top.present(s, animated: true)
    }
}
#endif
