import AppKit
import WebKit

// Opens GridMoth in WebKit, the engine iPhones use, without needing Xcode.
// usage: webkit <width> <height> <url> <steps.js> <output folder>
// steps.js holds blocks split by lines starting with "//# name". Each runs in
// the page; its result is printed and a picture named after it is saved.
@MainActor final class Harness: NSObject, WKNavigationDelegate {
    let web: WKWebView
    let window: NSWindow
    var waiting: CheckedContinuation<Void, Error>?
    init(_ size: CGSize) {
        let config = WKWebViewConfiguration()
        config.websiteDataStore = .nonPersistent()
        config.userContentController.addUserScript(WKUserScript(source: "window.__errors=[];addEventListener('error',e=>__errors.push(String(e.message)+' '+(e.filename||'')+':'+(e.lineno||'')),true);addEventListener('unhandledrejection',e=>__errors.push('promise: '+e.reason));", injectionTime: .atDocumentStart, forMainFrameOnly: true))
        web = WKWebView(frame: CGRect(origin: .zero, size: size), configuration: config)
        window = NSWindow(contentRect: CGRect(x: -6000, y: -6000, width: size.width, height: size.height), styleMask: [.borderless], backing: .buffered, defer: false)
        super.init()
        web.navigationDelegate = self
        // Test only: treat the off-screen window as visible, so animations run.
        let visible = NSSelectorFromString("_setWindowOcclusionDetectionEnabled:")
        if web.responds(to: visible) { web.perform(visible, with: nil) }
        window.contentView = web
        window.orderFrontRegardless()
    }
    func load(_ url: URL) async throws { try await withCheckedThrowingContinuation { c in waiting = c; web.load(URLRequest(url: url)) } }
    func webView(_ w: WKWebView, didFinish n: WKNavigation!) { waiting?.resume(); waiting = nil }
    func webView(_ w: WKWebView, didFail n: WKNavigation!, withError e: Error) { waiting?.resume(throwing: e); waiting = nil }
    func webView(_ w: WKWebView, didFailProvisionalNavigation n: WKNavigation!, withError e: Error) { waiting?.resume(throwing: e); waiting = nil }
    func run(_ js: String) async throws -> Any? { try await web.callAsyncJavaScript(js, arguments: [:], in: nil, contentWorld: .page) }
    func snap(_ path: String) async throws {
        let image = try await web.takeSnapshot(configuration: nil)
        guard let tiff = image.tiffRepresentation, let rep = NSBitmapImageRep(data: tiff), let png = rep.representation(using: .png, properties: [:]) else { return }
        try png.write(to: URL(fileURLWithPath: path))
    }
}
@main struct Main {
    static func main() {
        let a = CommandLine.arguments
        let app = NSApplication.shared
        app.setActivationPolicy(.prohibited)
        Task { @MainActor in
            do {
                let h = Harness(CGSize(width: Double(a[1])!, height: Double(a[2])!))
                try await h.load(URL(string: a[3])!)
                try await Task.sleep(for: .milliseconds(900))
                let steps = try String(contentsOfFile: a[4], encoding: .utf8).components(separatedBy: "\n//# ").dropFirst()
                for s in steps {
                    let name = s.prefix { $0 != "\n" }, body = String(s.dropFirst(name.count))
                    let r = try await h.run(body)
                    print("\(name): \(r.map { "\($0)" } ?? "-")")
                    try await h.snap("\(a[5])/\(name).png")
                }
                let errors = try await h.run("return window.__errors.join('; ')") as? String ?? "?"
                print(errors.isEmpty ? "no page errors" : "PAGE ERRORS: \(errors)")
                exit(errors.isEmpty ? 0 : 1)
            } catch { print("FAILED: \(error)"); exit(1) }
        }
        app.run()
    }
}
