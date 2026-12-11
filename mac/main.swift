// Kazanç Paneli Mac uygulaması: paneli kendi penceresinde, özeti menü çubuğunda gösterir.
// Sunucu (server.mjs) uygulamayla birlikte açılır ve kapanır.
import AppKit
import WebKit
import ServiceManagement
import UserNotifications

let args = CommandLine.arguments
let demo = args.contains("--demo")
let qaDir = args.firstIndex(of: "--qa").flatMap { $0 + 1 < args.count ? args[$0 + 1] : nil } // geliştirici denetimi: ekran görüntüsü alıp kapanır
let prefs = UserDefaults.standard
func turkish() -> Bool { (prefs.string(forKey: "lang") ?? (Locale.preferredLanguages.first ?? "tr")).hasPrefix("tr") }
func L(_ tr: String, _ en: String) -> String { turkish() ? tr : en }

struct Summary: Decodable {
    struct Period: Decodable { let usd: Double; let dl: Double }
    struct Status: Decodable { let state: String }
    let setup: Bool?, to: String?, periods: [String: Period]?, status: [String: Status]?, rates: [String: Double?]?
}

/// Node sunucusunu çalıştırır. Uygulama kapanırsa boru kapanır, sunucu da çıkar.
final class Server {
    private(set) var port = 4781
    private var process: Process?, stdinPipe = Pipe(), ready = false, quitting = false, restarts = 0
    var onReady: (Int) -> Void = { _ in }, onFail: (String) -> Void = { _ in }

    private func findNode() -> String? {
        let home = NSHomeDirectory()
        for p in ["/usr/local/bin/node", "/opt/homebrew/bin/node", "\(home)/.volta/bin/node"] where FileManager.default.isExecutableFile(atPath: p) { return p }
        let sh = Process(), out = Pipe(); sh.executableURL = URL(fileURLWithPath: "/bin/zsh"); sh.arguments = ["-lic", "command -v node"]; sh.standardOutput = out; sh.standardError = FileHandle.nullDevice; sh.standardInput = FileHandle.nullDevice
        guard (try? sh.run()) != nil else { return nil }
        let text = String(decoding: out.fileHandleForReading.readDataToEndOfFile(), as: UTF8.self); sh.waitUntilExit()
        return text.split(separator: "\n").map(String.init).last { FileManager.default.isExecutableFile(atPath: $0) }
    }
    func start() {
        guard let node = findNode() else { return onFail(L("Node.js bulunamadı. nodejs.org adresinden kurup uygulamayı yeniden açın.", "Node.js wasn’t found. Install it from nodejs.org, then open the app again.")) }
        let dir = Bundle.main.resourceURL!.appendingPathComponent("panel")
        let p = Process(), out = Pipe(), port = self.port; stdinPipe = Pipe(); ready = false
        p.executableURL = URL(fileURLWithPath: node); p.currentDirectoryURL = dir
        p.arguments = [dir.appendingPathComponent("server.mjs").path] + (demo ? ["--demo"] : [])
        var env = ProcessInfo.processInfo.environment; env["PORT"] = String(port); env["KAZANC_APP"] = "1"; p.environment = env
        p.standardInput = stdinPipe; p.standardOutput = out; p.standardError = FileHandle.standardError
        out.fileHandleForReading.readabilityHandler = { [weak self] h in
            let d = h.availableData; if d.isEmpty { h.readabilityHandler = nil; return }
            if String(decoding: d, as: UTF8.self).contains("http://127.0.0.1:\(port)") { DispatchQueue.main.async { self?.ready = true; self?.onReady(port) } }
        }
        p.terminationHandler = { [weak self] _ in DispatchQueue.main.async { self?.ended() } }
        do { try p.run(); process = p } catch { onFail(error.localizedDescription) }
    }
    private func ended() {
        if quitting { return }
        if !ready && port < 4785 { port += 1; return start() } // kapı başka programda
        restarts += 1
        if ready && restarts <= 3 { DispatchQueue.main.asyncAfter(deadline: .now() + 2) { self.start() } } else { onFail(L("Panel sunucusu açılamadı.", "The panel server couldn’t start.")) }
    }
    func stop() { quitting = true; try? stdinPipe.fileHandleForWriting.close(); process?.terminate() }
}

final class App: NSObject, NSApplicationDelegate, NSWindowDelegate, NSMenuDelegate, NSPopoverDelegate, WKUIDelegate, WKNavigationDelegate, WKDownloadDelegate, WKScriptMessageHandler {
    let server = Server(), popover = NSPopover()
    lazy var item = NSStatusBar.system.statusItem(withLength: NSStatusItem.variableLength)
    var window: NSWindow!, web: WKWebView!, mini: WKWebView!, port = 0, summary: Summary?, failed: String?, wantWindow = true, popoverClosed = Date.distantPast, offset = 0
    var base: URL { URL(string: "http://127.0.0.1:\(port)/")! }
    let shows = ["days30", "month", "week", "day", "none"]
    func showName(_ k: String) -> String { ["days30": L("Son 30 gün", "Last 30 days"), "month": L("Bu ay", "This month"), "week": L("Son 7 gün", "Last 7 days"), "day": L("Son gün", "Last day"), "none": L("Yalnızca simge", "Icon only")][k]! }

    func applicationDidFinishLaunching(_ n: Notification) {
        prefs.register(defaults: ["show": "days30", "cur": "USD"])
        // Girişte kendiliğinden açıldıysa pencere gösterilmez.
        if let e = NSAppleEventManager.shared().currentAppleEvent, e.eventID == AEEventID(kAEOpenApplication), e.paramDescriptor(forKeyword: AEKeyword(keyAEPropData))?.enumCodeValue == OSType(keyAELaunchedAsLogInItem) { wantWindow = false }
        // Yeni simgeler en sola eklenir ve dolu menü çubuğunda çentiğin arkasında kalır; ilk açılışta sağa yerleştirilir. Kullanıcı ⌘ ile sürükleyip değiştirebilir.
        if !prefs.bool(forKey: "placed") { prefs.set(300, forKey: "NSStatusItem Preferred Position kazanc"); prefs.set(true, forKey: "placed") }
        mainMenu(); buildWindow(); buildStatus()
        server.onReady = { [weak self] port in
            guard let self else { return }
            self.port = port; self.failed = nil; self.web.load(URLRequest(url: self.base)); self.mini.load(URLRequest(url: self.base.appendingPathComponent("mini.html"))); self.refresh()
            if qaDir != nil { self.qa() }
        }
        server.onFail = { [weak self] m in self?.fail(m) }
        server.start()
        if wantWindow { showWindow() } else { NSApp.setActivationPolicy(.accessory) }
        Timer.scheduledTimer(withTimeInterval: 1800, repeats: true) { [weak self] _ in self?.refresh() }
        NSWorkspace.shared.notificationCenter.addObserver(forName: NSWorkspace.didWakeNotification, object: nil, queue: .main) { [weak self] _ in DispatchQueue.main.asyncAfter(deadline: .now() + 10) { self?.refresh() } }
    }
    func applicationWillTerminate(_ n: Notification) { server.stop() }
    func applicationShouldTerminateAfterLastWindowClosed(_ s: NSApplication) -> Bool { false }
    func applicationShouldHandleReopen(_ s: NSApplication, hasVisibleWindows v: Bool) -> Bool { showWindow(); return false }
    func fail(_ m: String) { failed = m; title(); let a = NSAlert(); a.messageText = L("Kazanç Paneli açılamadı", "Earnings Panel couldn’t open"); a.informativeText = m; NSApp.activate(ignoringOtherApps: true); a.runModal() }

    // MARK: Pencere
    func webView(_ frame: NSRect) -> WKWebView {
        let c = WKWebViewConfiguration(); if demo { c.websiteDataStore = .nonPersistent() }
        c.mediaTypesRequiringUserActionForPlayback = []; c.userContentController.add(self, name: "panel")
        let w = WKWebView(frame: frame, configuration: c); w.uiDelegate = self; w.navigationDelegate = self; w.underPageBackgroundColor = NSColor(red: 14/255, green: 37/255, blue: 46/255, alpha: 1); return w
    }
    func buildWindow() {
        window = NSWindow(contentRect: NSRect(x: 0, y: 0, width: 1180, height: 860), styleMask: [.titled, .closable, .miniaturizable, .resizable], backing: .buffered, defer: false)
        window.title = L("Kazanç Paneli", "Earnings Panel"); window.minSize = NSSize(width: 400, height: 480); window.isReleasedWhenClosed = false; window.delegate = self
        window.appearance = NSAppearance(named: .darkAqua); window.titlebarAppearsTransparent = true; window.backgroundColor = NSColor(red: 14/255, green: 37/255, blue: 46/255, alpha: 1)
        web = webView(.zero); window.contentView = web; window.center(); if qaDir == nil { window.setFrameAutosaveName("panel") }
    }
    @objc func showWindow() { popover.performClose(nil); NSApp.setActivationPolicy(.regular); window.makeKeyAndOrderFront(nil); NSApp.activate(ignoringOtherApps: true) }
    func windowWillClose(_ n: Notification) { NSApp.setActivationPolicy(.accessory); refresh() }
    @objc func reloadPage() { if port > 0 { web.load(URLRequest(url: base)) }; refresh() }

    func mainMenu() {
        let bar = NSMenu()
        func menu(_ t: String, _ items: [(String, Selector?, String)]) { let m = NSMenu(title: t); for (n, s, k) in items { m.addItem(s == nil ? .separator() : NSMenuItem(title: n, action: s, keyEquivalent: k)) }; let i = NSMenuItem(); i.submenu = m; bar.addItem(i) }
        menu("Kazanç Paneli", [(L("Kazanç Paneli’ni gizle", "Hide Earnings Panel"), #selector(NSApplication.hide(_:)), "h"), ("", nil, ""), (L("Kazanç Paneli’nden çık", "Quit Earnings Panel"), #selector(NSApplication.terminate(_:)), "q")])
        menu(L("Düzen", "Edit"), [(L("Geri Al", "Undo"), Selector(("undo:")), "z"), (L("Yinele", "Redo"), Selector(("redo:")), "Z"), ("", nil, ""), (L("Kes", "Cut"), #selector(NSText.cut(_:)), "x"), (L("Kopyala", "Copy"), #selector(NSText.copy(_:)), "c"), (L("Yapıştır", "Paste"), #selector(NSText.paste(_:)), "v"), (L("Tümünü Seç", "Select All"), #selector(NSText.selectAll(_:)), "a")])
        menu(L("Pencere", "Window"), [(L("Yenile", "Reload"), #selector(reloadPage), "r"), (L("Paneli aç", "Open panel"), #selector(showWindow), "0"), (L("Simge durumuna küçült", "Minimize"), #selector(NSWindow.performMiniaturize(_:)), "m"), (L("Kapat", "Close"), #selector(NSWindow.performClose(_:)), "w")])
        NSApp.mainMenu = bar
    }

    // MARK: Menü çubuğu
    func buildStatus() {
        item.autosaveName = "kazanc"
        let b = item.button!, img = NSImage(size: NSSize(width: 18, height: 18), flipped: true) { _ in
            NSColor.black.setFill()
            // Piksel dükkân: tente, gövde, kapı ve vitrin boşlukları
            let px: [(CGFloat, CGFloat, CGFloat, CGFloat)] = [(2,3,14,2),(1,5,16,2),(1,7,3,2),(6,7,3,2),(11,7,3,2),(16,7,1,2),(2,9,1,7),(15,9,1,7),(2,15,14,1),(9,10,1,5),(13,10,1,5),(9,10,5,1),(4,10,3,1),(4,12,3,1),(3,9,12,1)]
            for (x, y, w, h) in px { NSRect(x: x, y: y, width: w, height: h).fill() }; return true
        }
        img.isTemplate = true; b.image = img; b.imagePosition = .imageLeading; b.target = self; b.action = #selector(statusClick); b.sendAction(on: [.leftMouseUp, .rightMouseUp])
        mini = webView(NSRect(x: 0, y: 0, width: 320, height: 420)); let vc = NSViewController(); vc.view = mini
        popover.contentViewController = vc; popover.contentSize = NSSize(width: 320, height: 420); popover.behavior = .transient; popover.delegate = self; popover.appearance = NSAppearance(named: .darkAqua); title()
    }
    func popoverDidClose(_ n: Notification) { popoverClosed = Date() }
    @objc func statusClick() {
        if NSApp.currentEvent?.type == .rightMouseUp { return optionsMenu() }
        // Açıkken düğmeye basmak pencereyi kapatır, yeniden açmaz.
        if popover.isShown || Date().timeIntervalSince(popoverClosed) < 0.25 { popover.performClose(nil); return }
        showPopover()
    }
    func showPopover() {
        guard let b = item.button else { return }; if port > 0 { mini.evaluateJavaScript("location.reload()") }; refresh()
        popover.show(relativeTo: b.bounds, of: b, preferredEdge: .minY); NSApp.activate(ignoringOtherApps: true); popover.contentViewController?.view.window?.makeKey()
    }
    func optionsMenu() {
        let m = NSMenu()
        func add(_ t: String, _ s: Selector?, on: Bool = false, obj: String? = nil, to: NSMenu) -> NSMenuItem { let i = NSMenuItem(title: t, action: s, keyEquivalent: ""); i.target = s == #selector(NSApplication.terminate(_:)) ? NSApp : self; i.state = on ? .on : .off; i.representedObject = obj; to.addItem(i); return i }
        _ = add(L("Paneli aç", "Open panel"), #selector(showWindow), to: m); _ = add(L("Yenile", "Refresh"), #selector(reloadPage), to: m); m.addItem(.separator())
        let sub = NSMenu(); for k in shows { _ = add(showName(k), #selector(pickShow(_:)), on: prefs.string(forKey: "show") == k, obj: k, to: sub) }
        add(L("Menü çubuğunda göster", "Show in menu bar"), nil, to: m).submenu = sub
        _ = add(L("Yeni gün gelince bildir", "Notify me about each new day"), #selector(toggleNotify), on: prefs.bool(forKey: "notify"), to: m)
        _ = add(L("Mac açılınca başlat", "Open at login"), #selector(toggleLogin), on: SMAppService.mainApp.status == .enabled, to: m); m.addItem(.separator())
        _ = add(L("Çık", "Quit"), #selector(NSApplication.terminate(_:)), to: m)
        m.popUp(positioning: nil, at: NSEvent.mouseLocation, in: nil)
    }
    @objc func pickShow(_ i: NSMenuItem) { prefs.set(i.representedObject as? String, forKey: "show"); title() }
    @objc func toggleLogin() {
        do { if SMAppService.mainApp.status == .enabled { try SMAppService.mainApp.unregister() } else { try SMAppService.mainApp.register() } } catch { alert(error.localizedDescription) }
        if SMAppService.mainApp.status == .requiresApproval { SMAppService.openSystemSettingsLoginItems() }
    }
    @objc func toggleNotify() {
        if prefs.bool(forKey: "notify") { return prefs.set(false, forKey: "notify") }
        UNUserNotificationCenter.current().requestAuthorization(options: [.alert, .sound]) { ok, _ in DispatchQueue.main.async {
            prefs.set(ok, forKey: "notify"); if ok { prefs.set(self.summary?.to, forKey: "notified") } else { self.alert(L("Bildirimlere Sistem Ayarları › Bildirimler bölümünden izin verin.", "Allow notifications in System Settings › Notifications.")) } } }
    }
    func alert(_ t: String) { let a = NSAlert(); a.messageText = t; NSApp.activate(ignoringOtherApps: true); a.runModal() }

    // MARK: Özet
    func refresh() {
        guard port > 0 else { return }
        var r = URLRequest(url: base.appendingPathComponent("api/summary")); r.timeoutInterval = 300
        URLSession.shared.dataTask(with: r) { [weak self] d, _, _ in
            let s = d.flatMap { try? JSONDecoder().decode(Summary.self, from: $0) }
            DispatchQueue.main.async { if let s, s.periods != nil || s.setup == true { self?.summary = s; self?.title(); self?.notify() } }
        }.resume()
    }
    func live() -> Bool { summary?.status?.values.contains { $0.state == "ok" } ?? false }
    func money(_ usd: Double) -> String {
        var c = prefs.string(forKey: "cur") ?? "USD", v = usd
        if let r = summary?.rates?[c] ?? nil { v *= r } else { c = "USD" }
        let f = NumberFormatter(); f.numberStyle = .currency; f.locale = Locale(identifier: turkish() ? "tr_TR" : "en_US"); f.currencyCode = c; f.currencySymbol = ["USD": "$", "TRY": "₺", "EUR": "€"][c] ?? c; f.maximumFractionDigits = abs(v) >= 1000 ? 0 : 2; f.minimumFractionDigits = f.maximumFractionDigits
        return f.string(from: NSNumber(value: v)) ?? ""
    }
    func title() {
        guard let b = item.button else { return }; let k = prefs.string(forKey: "show") ?? "days30"
        var t = ""; if failed != nil { t = "!" } else if k != "none", let p = summary?.periods?[k] { t = live() ? money(p.usd) : "—" }
        b.title = t.isEmpty ? "" : " " + t; b.toolTip = failed ?? (k == "none" ? "Kazanç Paneli" : "Kazanç Paneli: \(showName(k))"); b.setAccessibilityLabel("Kazanç Paneli \(t)")
    }
    func notify() {
        guard prefs.bool(forKey: "notify"), !demo, live(), let to = summary?.to, let p = summary?.periods?["day"], to > (prefs.string(forKey: "notified") ?? "") else { return }
        prefs.set(to, forKey: "notified"); guard p.usd >= 0.005 || p.dl > 0 else { return }
        let inF = DateFormatter(); inF.dateFormat = "yyyy-MM-dd"; inF.locale = Locale(identifier: "en_US_POSIX"); let outF = DateFormatter(); outF.locale = Locale(identifier: turkish() ? "tr_TR" : "en_US"); outF.setLocalizedDateFormatFromTemplate("d MMMM")
        let c = UNMutableNotificationContent(); c.title = inF.date(from: to).map(outF.string) ?? to; c.body = "\(money(p.usd)) · " + L("\(Int(p.dl)) indirme", p.dl == 1 ? "1 download" : "\(Int(p.dl)) downloads"); c.sound = .default
        UNUserNotificationCenter.current().add(UNNotificationRequest(identifier: to, content: c, trigger: nil))
    }
    func userContentController(_ u: WKUserContentController, didReceive m: WKScriptMessage) {
        guard m.frameInfo.isMainFrame, let b = m.body as? [String: Any], let t = b["type"] as? String else { return }
        switch t {
        case "size": if m.webView === mini, let h = b["height"] as? Double { popover.contentSize = NSSize(width: 320, height: min(640, max(160, h))) }
        case "prefs": if !demo { prefs.set(b["cur"] as? String, forKey: "cur"); prefs.set(b["lang"] as? String, forKey: "lang") }; title()
        case "open": showWindow()
        case "refresh": refresh()
        case "menu": optionsMenu()
        default: break
        }
    }

    // MARK: Web görünümü
    func webView(_ w: WKWebView, decidePolicyFor a: WKNavigationAction, decisionHandler: @escaping (WKNavigationActionPolicy) -> Void) {
        guard let u = a.request.url else { return decisionHandler(.cancel) }
        if a.shouldPerformDownload { return decisionHandler(.download) }
        if u.host == "127.0.0.1" && u.port == port { return decisionHandler(.allow) }
        if u.scheme == "https" && a.navigationType == .linkActivated { NSWorkspace.shared.open(u) }
        decisionHandler(.cancel)
    }
    func webView(_ w: WKWebView, createWebViewWith c: WKWebViewConfiguration, for a: WKNavigationAction, windowFeatures f: WKWindowFeatures) -> WKWebView? { if let u = a.request.url, u.scheme == "https" { NSWorkspace.shared.open(u) }; return nil }
    func webView(_ w: WKWebView, navigationAction a: WKNavigationAction, didBecome d: WKDownload) { d.delegate = self }
    func download(_ d: WKDownload, decideDestinationUsing r: URLResponse, suggestedFilename name: String, completionHandler: @escaping (URL?) -> Void) {
        let p = NSSavePanel(); p.nameFieldStringValue = name
        p.beginSheetModal(for: window) { r in let u = r == .OK ? p.url : nil; if let u { try? FileManager.default.removeItem(at: u) }; completionHandler(u) }
    }
    func download(_ d: WKDownload, didFailWithError e: Error, resumeData: Data?) { if (e as NSError).code != NSURLErrorCancelled { alert(e.localizedDescription) } }
    func webViewWebContentProcessDidTerminate(_ w: WKWebView) { w.reload() }

    // MARK: Denetim
    func qa() {
        let dir = URL(fileURLWithPath: qaDir!)
        func save(_ w: WKWebView, _ n: String, _ done: @escaping () -> Void) { w.takeSnapshot(with: nil) { i, e in if let t = i?.tiffRepresentation, let r = NSBitmapImageRep(data: t) { try? r.representation(using: .png, properties: [:])?.write(to: dir.appendingPathComponent(n)) } else { print("görüntü yok", n, e as Any) }; done() } }
        DispatchQueue.main.asyncAfter(deadline: .now() + 12) { [self] in
            print("menü çubuğu:", item.button!.title, "çerçeve:", item.button!.window?.frame ?? .zero, "ekranda:", item.button!.window?.occlusionState.contains(.visible) ?? false, "kapı:", port)
            web.evaluateJavaScript("[document.getElementById('k-total').textContent,document.getElementById('notices').innerText,document.documentElement.scrollWidth,innerWidth].join(' | ')") { v, e in print("pencere:", v ?? "", e ?? "") }
            save(web, "app.png") { [self] in
                showPopover()
                DispatchQueue.main.asyncAfter(deadline: .now() + 5) { [self] in
                    print("özet penceresi:", popover.isShown, popover.contentSize)
                    save(mini, "mini.png") { [self] in
                        window.performClose(nil); DispatchQueue.main.asyncAfter(deadline: .now() + 1) { print("kapatınca pencere:", self.window.isVisible, "dock:", NSApp.activationPolicy().rawValue, "menü çubuğu:", self.item.button!.title); fflush(stdout); NSApp.terminate(nil) }
                    }
                }
            }
        }
    }
}

let app = NSApplication.shared
let delegate = App()
app.delegate = delegate
app.setActivationPolicy(.regular)
app.run()
