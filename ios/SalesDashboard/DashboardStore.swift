import Combine
import Foundation
import WebKit

struct InvoiceDeleteConfirmation: Decodable {
    let title: String
    let body: String
    let confirmLabel: String
    let cancelLabel: String
}

struct InvoiceChoice: Identifiable, Decodable {
    var id: String { invoice }
    let invoice: String
    let date: String?
    let customer: String?
    let salesperson: String?
    let salespersonLabel: String?
    let lines: Int
    let quantity: Double?
    let totalAmount: Double
    let confirmation: InvoiceDeleteConfirmation
}

struct DashboardSnapshot: Decodable {
    let grain: String
    let salesperson: String
    let department: String
    let query: String
    let weekKey: String
    let weeks: [String]?
    let salespeople: [String]
    let salespersonLabels: [String: String]
    let departments: [String]
}

@MainActor
final class DashboardStore: ObservableObject {
    @Published var grain = "week"
    @Published var salesperson = "all"
    @Published var department = "all"
    @Published var salespeople: [String] = []
    @Published var salespersonLabels: [String: String] = [:]
    @Published var departments: [String] = []
    @Published var layout = "front"
    @Published var searchOpen = false
    @Published var importOpen = false
    @Published var deleteOpen = false
    @Published var resetConfirm = false
    @Published var pendingDelete: InvoiceChoice?
    @Published var deleteQuery = ""
    @Published var deleteMatches: [InvoiceChoice] = []
    @Published var weekKey = ""
    @Published var weeks: [String] = []
    @Published var weekPickerOpen = false

    weak var webView: WKWebView?

    func applyState(_ snapshot: DashboardSnapshot) {
        grain = snapshot.grain
        salesperson = snapshot.salesperson
        department = snapshot.department
        salespeople = snapshot.salespeople
        salespersonLabels = snapshot.salespersonLabels
        departments = snapshot.departments
        weekKey = snapshot.weekKey
        if let weeks = snapshot.weeks {
            self.weeks = weeks
        }
    }

    func setLayout(_ next: String) {
        layout = next
        pushLayout()
    }

    func pushLayout() {
        let next = layout
        evaluate("window.dispatchEvent(new CustomEvent('team-aaron-layout',{detail:{layout:'\(next)'}})); document.documentElement.dataset.iosLayout='\(next)';")
    }

    func setGrain(_ next: String) {
        if searchOpen { closeSearch() }
        grain = next
        evaluate("window.teamAaron && window.teamAaron.setGrain('\(next)')")
    }

    func salespersonLabel(_ name: String) -> String {
        salespersonLabels[name] ?? name
    }

    func setSalesperson(_ name: String) {
        salesperson = name
        evaluate("window.teamAaron && window.teamAaron.setSalesperson(\(jsString(name)))")
    }

    func setDepartment(_ name: String) {
        department = name
        evaluate("window.teamAaron && window.teamAaron.setDepartment(\(jsString(name)))")
    }

    func toggleSearch() {
        if searchOpen {
            closeSearch()
        } else {
            searchOpen = true
            evaluate("window.teamAaron && window.teamAaron.openSearch()")
        }
    }

    func closeSearch() {
        searchOpen = false
        evaluate("window.teamAaron && window.teamAaron.closeSearch()")
    }

    func setWeek(_ week: String) {
        weekKey = week
        weekPickerOpen = false
        evaluate("window.teamAaron && window.teamAaron.setWeek(\(jsString(week)))")
    }

    func openImport() {
        importOpen = true
        evaluate("window.teamAaron && window.teamAaron.openImport()")
    }

    func closeImport() {
        importOpen = false
        evaluate("window.teamAaron && window.teamAaron.closeImport()")
    }

    func confirmReset() {
        resetConfirm = false
        evaluate("window.teamAaron && window.teamAaron.resetToSeed()")
    }

    func searchInvoices(_ query: String) {
        deleteQuery = query
        let trimmed = query.trimmingCharacters(in: .whitespacesAndNewlines)
        guard !trimmed.isEmpty else {
            deleteMatches = []
            return
        }
        webView?.evaluateJavaScript("window.teamAaron ? window.teamAaron.searchInvoices(\(jsString(query))) : '[]'") { [weak self] result, _ in
            guard let self else { return }
            let raw = (result as? String) ?? "[]"
            let data = Data(raw.utf8)
            self.deleteMatches = (try? JSONDecoder().decode([InvoiceChoice].self, from: data)) ?? []
        }
    }

    func deleteInvoice(_ invoice: String) {
        pendingDelete = nil
        deleteOpen = false
        deleteQuery = ""
        deleteMatches = []
        evaluate("window.teamAaron && window.teamAaron.deleteInvoice(\(jsString(invoice)))")
    }

    private func evaluate(_ script: String) {
        webView?.evaluateJavaScript(script, completionHandler: nil)
    }

    private func jsString(_ value: String) -> String {
        let data = try? JSONEncoder().encode(value)
        return String(data: data ?? Data("\"\"".utf8), encoding: .utf8) ?? "\"\""
    }
}
