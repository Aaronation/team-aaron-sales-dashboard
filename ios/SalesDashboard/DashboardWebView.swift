import SwiftUI
import WebKit

struct DashboardWebView: UIViewRepresentable {
    @ObservedObject var store: DashboardStore

    func makeCoordinator() -> Coordinator {
        Coordinator(store: store)
    }

    func makeUIView(context: Context) -> WKWebView {
        let root = Bundle.main.resourceURL?.appendingPathComponent("dist")
            ?? Bundle.main.bundleURL.appendingPathComponent("dist")
        let config = WKWebViewConfiguration()
        config.setURLSchemeHandler(DashboardSchemeHandler(root: root), forURLScheme: "app")
        config.defaultWebpagePreferences.allowsContentJavaScript = true
        let layout = store.layout
        let script = """
        window.__TEAM_AARON_IOS__ = true;
        document.documentElement.dataset.iosLayout = '\(layout)';
        """
        config.userContentController.addUserScript(
            WKUserScript(source: script, injectionTime: .atDocumentStart, forMainFrameOnly: true)
        )
        config.userContentController.add(context.coordinator, name: "teamAaron")
        let webView = WKWebView(frame: .zero, configuration: config)
        webView.isOpaque = false
        webView.isUserInteractionEnabled = true
        webView.backgroundColor = UIColor(red: 0.922, green: 0.878, blue: 0.784, alpha: 1)
        webView.scrollView.backgroundColor = webView.backgroundColor
        webView.scrollView.contentInsetAdjustmentBehavior = .never
        webView.scrollView.isUserInteractionEnabled = true
        webView.scrollView.alwaysBounceHorizontal = false
        webView.scrollView.showsHorizontalScrollIndicator = false
        webView.scrollView.keyboardDismissMode = .interactive
        store.webView = webView
        webView.load(URLRequest(url: URL(string: "app://dashboard/index.html")!))
        return webView
    }

    func updateUIView(_ webView: WKWebView, context: Context) {
        store.webView = webView
    }

    func sizeThatFits(_ proposal: ProposedViewSize, uiView: WKWebView, context: Context) -> CGSize? {
        CGSize(width: proposal.width ?? uiView.bounds.width, height: proposal.height ?? uiView.bounds.height)
    }

    final class Coordinator: NSObject, WKScriptMessageHandler {
        let store: DashboardStore

        init(store: DashboardStore) {
            self.store = store
        }

        func userContentController(_ userContentController: WKUserContentController, didReceive message: WKScriptMessage) {
            guard let body = message.body as? [String: Any], let type = body["type"] as? String else { return }
            Task { @MainActor in
                switch type {
                case "ready":
                    if let raw = try? await self.store.webView?.evaluateJavaScript("window.teamAaron ? window.teamAaron.snapshot() : ''"),
                       let text = raw as? String,
                       let data = text.data(using: .utf8),
                       let snapshot = try? JSONDecoder().decode(DashboardSnapshot.self, from: data) {
                        self.store.applyState(snapshot)
                    }
                    self.store.pushLayout()
                case "search":
                    self.store.searchOpen = body["open"] as? Bool ?? false
                case "import":
                    self.store.importOpen = body["open"] as? Bool ?? false
                case "state":
                    let salespeople = body["salespeople"] as? [String] ?? []
                    let departments = body["departments"] as? [String] ?? []
                    let weeks = body["weeks"] as? [String] ?? []
                    self.store.applyState(
                        DashboardSnapshot(
                            grain: body["grain"] as? String ?? "week",
                            salesperson: body["salesperson"] as? String ?? "all",
                            department: body["department"] as? String ?? "all",
                            query: body["query"] as? String ?? "",
                            weekKey: body["weekKey"] as? String ?? "",
                            weeks: weeks,
                            salespeople: salespeople,
                            departments: departments
                        )
                    )
                default:
                    break
                }
            }
        }
    }
}
