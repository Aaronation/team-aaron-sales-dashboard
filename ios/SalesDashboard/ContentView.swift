import SwiftUI
import UIKit

struct ContentView: View {
    @StateObject private var store = DashboardStore()
    @State private var layout = "front"
    @State private var displaySize: CGSize = .zero

    var body: some View {
        GeometryReader { proxy in
            let splitSide = splitSide(proxy)
            let railOnLeft = layout == "split-left"
            let railTop = railTopInset(proxy: proxy, railOnLeft: railOnLeft)
            HStack(spacing: 0) {
                if railOnLeft {
                    SideRail(store: store, railOnLeft: true)
                        .padding(.top, railTop)
                        .padding(.bottom, max(proxy.safeAreaInsets.bottom, 10) + 18)
                        .frame(width: 70)
                }
                ZStack {
                    DashboardWebView(store: store)
                    if store.deleteOpen {
                        FindInvoiceSheet(store: store, layout: layout)
                    }
                }
                .padding(.top, contentTopInset(proxy: proxy, railOnLeft: railOnLeft, layout: layout))
                .frame(maxWidth: .infinity, maxHeight: .infinity)
                if !railOnLeft {
                    SideRail(store: store, railOnLeft: false)
                        .padding(.top, railTop)
                        .padding(.bottom, max(proxy.safeAreaInsets.bottom, 10) + 18)
                        .frame(width: 70)
                }
            }
            .frame(width: proxy.size.width, height: proxy.size.height)
            .background(Color(red: 0.922, green: 0.878, blue: 0.784))
            .background {
                WindowPlacementReader { _, screen in
                    displaySize = screen
                    publishLayout(size: proxy.size, splitSide: splitSide)
                }
            }
            .onAppear { publishLayout(size: proxy.size, splitSide: splitSide) }
            .onChange(of: proxy.size) { _, size in
                publishLayout(size: size, splitSide: splitSide)
            }
            .onChange(of: splitSide) { _, side in
                publishLayout(size: proxy.size, splitSide: side)
            }
        }
        .ignoresSafeArea()
        .sheet(isPresented: $store.weekPickerOpen) {
            NavigationStack {
                List(store.weeks, id: \.self) { week in
                    Button {
                        store.setWeek(week)
                    } label: {
                        HStack {
                            Text(week)
                            Spacer()
                            if week == store.weekKey {
                                Image(systemName: "checkmark")
                            }
                        }
                    }
                }
                .navigationTitle("Review week")
                .navigationBarTitleDisplayMode(.inline)
                .toolbar {
                    ToolbarItem(placement: .cancellationAction) {
                        Button("Close") { store.weekPickerOpen = false }
                    }
                }
            }
            .presentationDetents([.medium, .large])
        }
        .alert("Are you sure?", isPresented: $store.resetConfirm) {
            // Declared order is the approved Duo order: Reset to seed on the left, Cancel on the right.
            Button("Reset to seed") { store.confirmReset() }
            Button("Cancel") {}
        }
        .overlay(alignment: .top) {
            if store.importOpen {
                Button("Close") { store.closeImport() }
                    .buttonStyle(.glass)
                    .padding(.top, 12)
            }
        }
    }

    private func publishLayout(size: CGSize, splitSide: SplitSide) {
        let screen = displaySize == .zero ? size : displaySize
        let next = duoLayout(size: size, screen: screen, splitSide: splitSide)
        if next != layout {
            layout = next
        }
        if store.layout != next {
            store.setLayout(next)
        }
    }
}

/// Which half of a Split View this window occupies. The fold is clipped to the
/// window, so a sliver on the trailing edge means this window is the left half.
private enum SplitSide: Equatable {
    case none
    case left
    case right
}

private func splitSide(_ proxy: GeometryProxy) -> SplitSide {
    let bounds = CGRect(origin: .zero, size: proxy.size)
    let folds = proxy.reservedRegions(kind: .division, options: [.includeInactive])
    guard let fold = folds.first?.frame, fold.width > 0, fold.height >= fold.width else {
        return .none
    }
    let touchesLeft = fold.minX <= bounds.minX + 1
    let touchesRight = fold.maxX >= bounds.maxX - 1
    if !touchesLeft && touchesRight { return .left }
    if touchesLeft && !touchesRight { return .right }
    return .none
}

/// Reports this scene's display size. Split View gives each half its own window,
/// and converting that window into the screen coordinate space returns the origin
/// for both halves, so the fold decides left from right.
private struct WindowPlacementReader: UIViewRepresentable {
    var onChange: (CGFloat, CGSize) -> Void

    func makeUIView(context: Context) -> ReaderView {
        let view = ReaderView()
        view.onChange = onChange
        view.isUserInteractionEnabled = false
        view.backgroundColor = .clear
        return view
    }

    func updateUIView(_ uiView: ReaderView, context: Context) {
        uiView.onChange = onChange
        uiView.report()
    }

    final class ReaderView: UIView {
        var onChange: ((CGFloat, CGSize) -> Void)?
        private var lastMinX: CGFloat?
        private var lastScreen: CGSize?

        override func didMoveToWindow() {
            super.didMoveToWindow()
            report()
        }

        override func layoutSubviews() {
            super.layoutSubviews()
            report()
        }

        func report() {
            guard let window else { return }
            let frame = window.convert(window.bounds, to: window.screen.coordinateSpace)
            let minX = frame.minX
            let screen = window.screen.bounds.size
            if lastMinX == minX, lastScreen == screen { return }
            lastMinX = minX
            lastScreen = screen
            // Layout can run inside a SwiftUI update. Publish on the next turn.
            DispatchQueue.main.async { [weak self] in
                self?.onChange?(minX, screen)
            }
        }
    }
}

private func duoLayout(size: CGSize, screen: CGSize, splitSide: SplitSide) -> String {
    switch splitSide {
    case .left:
        return "split-left"
    case .right:
        return "split-right"
    case .none:
        break
    }
    let screenWidth = max(screen.width, screen.height)
    let onInnerDisplay = screenWidth > 700
    // A half window with no fold reading yet stays compact. The fold then
    // places the rail on that half's outer edge.
    if onInnerDisplay && size.width < screenWidth - 80 && size.width < 560 {
        return "split-right"
    }
    // The closed outer screen is under 560 pt on its short side, including sideways.
    // Inner portrait and inner sideways are both at least 669 pt on the short side.
    if min(size.width, size.height) < 560 {
        return "front"
    }
    return size.width > size.height ? "inner-land" : "inner-portrait"
}

private func railTopInset(proxy: GeometryProxy, railOnLeft: Bool) -> CGFloat {
    let railMinX = railOnLeft ? 0 : proxy.size.width - 70
    let railMaxX = railOnLeft ? 70 : proxy.size.width
    var bottom = railOnLeft ? proxy.safeAreaInsets.top : 0
    let regions = proxy.reservedRegions(kind: .occlusion, options: [.includeInactive])
    for region in regions where region.isActive || region.frame.maxX > railMinX {
        let frame = region.frame
        guard frame.maxX > railMinX && frame.minX < railMaxX else { continue }
        if region.isActive {
            bottom = max(bottom, frame.maxY + region.margins.bottom)
        }
    }
    if !railOnLeft {
        // The Duo status bar sits in the trailing column. Keep the rail under it.
        bottom = max(bottom, proxy.safeAreaInsets.top, 52)
    }
    return bottom + 6
}

private func contentTopInset(proxy: GeometryProxy, railOnLeft: Bool, layout: String) -> CGFloat {
    if railOnLeft { return proxy.safeAreaInsets.top }
    // Front keeps the status bar in the rail column, so the page can start higher.
    // Inner portrait puts the status bar over the trailing edge of the page header.
    if layout == "front" || layout == "split-right" {
        if proxy.safeAreaInsets.trailing > 24 { return 12 }
    }
    return max(proxy.safeAreaInsets.top, 12)
}

private struct SideRail: View {
    @ObservedObject var store: DashboardStore
    var railOnLeft: Bool

    private let ink = Color(red: 0.239, green: 0.204, blue: 0.173)
    private let olive = Color(red: 0.439, green: 0.510, blue: 0.243)
    /// Visible circle and capsule match Aaron's camera cutout.
    private let visualSize: CGFloat = 37
    private let tapSize: CGFloat = 44
    /// Camera center is 48.64 pt from the outer edge on the 466 pt front screen.
    private let centerFromOuterEdge: CGFloat = 48.64
    private var tapOuterGap: CGFloat { centerFromOuterEdge - tapSize / 2 }
    private var visualInset: CGFloat { (tapSize - visualSize) / 2 }

    var body: some View {
        VStack(spacing: 10) {
            Menu {
                Button("All reps") { store.setSalesperson("all") }
                ForEach(store.salespeople, id: \.self) { name in
                    Button(shortName(name)) { store.setSalesperson(name) }
                }
            } label: {
                railMark("person")
            }
            .buttonStyle(.plain)
            .frame(width: visualSize, height: visualSize)
            .clipShape(Circle())
            .padding(visualInset)
            .contentShape(Rectangle())
            .accessibilityLabel("Salesperson")
            .railOuterGap(railOnLeft: railOnLeft, gap: tapOuterGap)

            Menu {
                Button("Import raw data", systemImage: "square.and.arrow.down") {
                    store.openImport()
                }
                Button("Delete invoice", systemImage: "trash") {
                    store.deleteQuery = ""
                    store.deleteMatches = []
                    store.deleteOpen = true
                }
                Button("Reset to seed", systemImage: "arrow.counterclockwise") {
                    store.resetConfirm = true
                }
                Section("Filters") {
                    Menu {
                        Button("All") { store.setDepartment("all") }
                        ForEach(store.departments, id: \.self) { name in
                            Button(name) { store.setDepartment(name) }
                        }
                    } label: {
                        Label("Department  \(store.department == "all" ? "All" : store.department)", systemImage: "line.3.horizontal.decrease")
                    }
                }
            } label: {
                railMark("ellipsis")
            }
            .buttonStyle(.plain)
            .frame(width: visualSize, height: visualSize)
            .clipShape(Circle())
            .padding(visualInset)
            .contentShape(Rectangle())
            .accessibilityLabel("More")
            .railOuterGap(railOnLeft: railOnLeft, gap: tapOuterGap)

            Spacer(minLength: 12)

            VStack(spacing: 6) {
                grainButton("week", title: "Week", icon: "calendar")
                grainButton("month", title: "Month", icon: "calendar")
                grainButton("year", title: "Year", icon: "chart.bar")
            }
            .padding(.vertical, 8)
            .frame(width: visualSize)
            .glassEffect(.regular, in: Capsule())
            .frame(width: tapSize)
            .railOuterGap(railOnLeft: railOnLeft, gap: tapOuterGap)

            Button {
                store.toggleSearch()
            } label: {
                railGlyph("magnifyingglass", tint: store.searchOpen ? olive : ink)
            }
            .buttonStyle(.plain)
            .accessibilityLabel("Search")
            .railOuterGap(railOnLeft: railOnLeft, gap: tapOuterGap)
        }
        .frame(width: 70)
    }

    private func railGlyph(_ systemName: String, tint: Color? = nil) -> some View {
        railMark(systemName, tint: tint)
            .padding(visualInset)
            .contentShape(Rectangle())
    }

    private func railMark(_ systemName: String, tint: Color? = nil) -> some View {
        Image(systemName: systemName)
            .font(.system(size: 18, weight: .semibold))
            .foregroundStyle(tint ?? ink)
            .frame(width: visualSize, height: visualSize)
            .background {
                Circle()
                    .fill(Color.white.opacity(0.42))
                    .frame(width: visualSize, height: visualSize)
                    .glassEffect(.regular, in: Circle())
            }
            .clipShape(Circle())
            .frame(width: visualSize, height: visualSize)
    }

    private func grainButton(_ value: String, title: String, icon: String) -> some View {
        Button {
            store.setGrain(value)
        } label: {
            VStack(spacing: 2) {
                Image(systemName: icon)
                    .font(.system(size: 16, weight: .semibold))
                Text(title)
                    .font(.system(size: 9, weight: .semibold))
            }
            .foregroundStyle(store.grain == value ? olive : ink)
            .frame(width: visualSize, height: 44)
            .background {
                if store.grain == value {
                    Capsule().fill(olive.opacity(0.18))
                }
            }
        }
        .accessibilityLabel(title)
        .accessibilityAddTraits(store.grain == value ? .isSelected : [])
    }
}

private extension View {
    func railOuterGap(railOnLeft: Bool, gap: CGFloat) -> some View {
        frame(maxWidth: .infinity, alignment: railOnLeft ? .leading : .trailing)
            .padding(railOnLeft ? .leading : .trailing, gap)
    }
}

private struct FindInvoiceSheet: View {
    @ObservedObject var store: DashboardStore
    var layout: String

    /// Leave the page header visible, matching the approved Find invoice boards.
    private var headerClearance: CGFloat {
        switch layout {
        case "inner-land":
            return 78
        case "inner-portrait":
            return 108
        case "front", "split-left", "split-right":
            return 156
        default:
            return 156
        }
    }

    var body: some View {
        VStack(alignment: .leading, spacing: 12) {
            HStack {
                Text("Find invoice")
                    .font(.headline)
                Spacer()
                Button("Close") { store.deleteOpen = false }
                    .buttonStyle(.glass)
            }

            HStack {
                Image(systemName: "magnifyingglass")
                    .foregroundStyle(.secondary)
                TextField("Invoice, customer, date…", text: Binding(
                    get: { store.deleteQuery },
                    set: { store.searchInvoices($0) }
                ))
                .textInputAutocapitalization(.never)
                .autocorrectionDisabled()
            }
            .padding(.horizontal, 12)
            .frame(height: 44)
            .background(.thinMaterial, in: Capsule())

            if store.deleteQuery.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty {
                Text("Type an invoice number or customer, then pick the invoice.")
                    .foregroundStyle(.secondary)
                    .multilineTextAlignment(.center)
                    .frame(maxWidth: .infinity, alignment: .center)
                    .padding(.top, 24)
            } else if store.deleteMatches.isEmpty {
                Text("No matching invoice.")
                    .foregroundStyle(.secondary)
                    .frame(maxWidth: .infinity, alignment: .center)
                    .padding(.top, 24)
            } else {
                ScrollView {
                    VStack(alignment: .leading, spacing: 0) {
                        ForEach(store.deleteMatches) { choice in
                            Button {
                                store.pendingDelete = choice
                            } label: {
                                HStack(alignment: .center, spacing: 8) {
                                    VStack(alignment: .leading, spacing: 4) {
                                        Text(choice.invoice).font(.headline)
                                        Text(meta(choice))
                                            .font(.caption)
                                            .foregroundStyle(.secondary)
                                            .lineLimit(1)
                                            .minimumScaleFactor(0.7)
                                    }
                                    Spacer(minLength: 4)
                                    Image(systemName: "chevron.right")
                                        .foregroundStyle(.tertiary)
                                }
                                .padding(.vertical, 10)
                            }
                            .buttonStyle(.plain)
                            Divider()
                        }
                    }
                }
            }
            Spacer()
        }
        .padding(16)
        .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .topLeading)
        .background(.regularMaterial, in: RoundedRectangle(cornerRadius: 28, style: .continuous))
        .padding(.horizontal, 10)
        .padding(.top, headerClearance)
        .padding(.bottom, 8)
        .alert("Delete invoice \(store.pendingDelete?.invoice ?? "")?", isPresented: Binding(
            get: { store.pendingDelete != nil },
            set: { if !$0 { store.pendingDelete = nil } }
        )) {
            Button("Delete this invoice", role: .destructive) {
                if let invoice = store.pendingDelete?.invoice {
                    store.deleteInvoice(invoice)
                }
            }
            Button("Cancel", role: .cancel) {
                store.pendingDelete = nil
            }
        } message: {
            if let choice = store.pendingDelete {
                Text("This removes every line of that invoice from the working set (\(choice.lines) \(choice.lines == 1 ? "line" : "lines")). Other invoices stay. Reset to seed restores the bundled file, including invoices deleted from it.")
            }
        }
    }

    private func meta(_ choice: InvoiceChoice) -> String {
        let amount = "HK$" + choice.totalAmount.formatted(.number.precision(.fractionLength(0)).locale(Locale(identifier: "en_HK")))
        let lines = "\(choice.lines) \(choice.lines == 1 ? "line" : "lines")"
        return [choice.date, choice.customer, choice.salesperson.map(shortName), lines, amount]
            .compactMap { $0 }
            .joined(separator: " · ")
    }
}

private func shortName(_ full: String) -> String {
    full.split(separator: " ").first.map(String.init) ?? full
}
