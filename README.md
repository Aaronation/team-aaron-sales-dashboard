# Team Aaron — Weekly manager review

Web app for **sales managers** to review Team Aaron (Galaxy/KA) performance on a **weekly** cadence: pick a review week, compare it to the **same calendar dates last month** (MoM), scan reps / customers / SKUs, then open line detail. All money amounts are **HKD**.

Seed data is parsed from the Team Aaron Excel reference workbooks (Oct + Aug enhanced).

Phase 2 adds three things on top of that weekly review:

- **Monthly sales** — each calendar month’s total sell-out (bar chart and summary table). The review week does not clip the month. The highlighted row is the month of the selected week. A week that spans two calendar months shows a Month field immediately after Review week (short names, such as Nov / Dec; Dec ’26 / Jan ’27 when the week crosses a year). Weekly charts stay on the full week. When today in Hong Kong falls inside that week, the monthly view opens on today’s month. Otherwise it stays on the week’s Thursday.
- **Sell-out pie** — each salesperson’s share of that month’s sell-out, as a percentage. Sell-out is the line `totalAmount` (there is no separate sell-out column in the seed). The rep filter does not hide other slices.
- **Hand import** — upload a CSV or Excel export (or the dashboard JSON) to update the working set. KingdeeAI auto-sync is out of scope. `ingestRecords()` in `src/lib/ingest.ts` is the shared mapper a future sync should call.

Phase 3 saves that working set in the browser and adds **Targets and forecast** (monthly target vs MTD, on track / behind, and a working-day run-rate). Kingdee auto-sync stays deferred.

Phase 6 adds a **View** switch under the filter bar: **Week**, **Month**, and **Year**. Week opens by default and keeps the weekly scorecard, forecast, rep board, week charts, and line detail. Month keeps the month-to-date scorecard, forecast, Achieve by month, Follow up, and the monthly charts, and hides the weekly rep board, week charts, and line detail. Year compares this year-to-date with the same dates last year. The selected week, and the Month field on a split week, still set that cutoff. Last year is the quieter series. There is no year target. People who are not Aaron, Kelvin, or Kenny stay in the All total as one **Former salesperson** row and stay out of the salesperson list. Follow up on Year appears only for one rep: the top 10 customers still behind last year’s same period, with the gap, this year, and last year. The count beside Search says invoices this week on Week and Month, and invoices year to date on Year. Achieve by month fits January–December on a desktop width. Week and Month chart axes use the same taupe as Year. 2025 and January–April 2026 are not in the seed. The year note names whichever of those stretches is still missing. On the seed both are missing. After only the Jan–Apr 2026 file, it says 2025 is not in the app yet and that January–April 2026 is from Coweasy. Last year’s column is an em dash until 2025 is loaded. A real zero after that year is imported stays `$0k`. A Coweasy Sales by Customers workbook of the same shape can be merged for 2026 or, later, 2025.

## Run locally

```bash
npm install
npm run dev
```

Open the URL Vite prints (usually `http://localhost:5173`).

```bash
npm run build    # production build
npm run preview  # serve dist/
```

## Mac app

The production build can also be packaged as a Mac app. The dashboard itself is the same site: Week, Month, and Year, hand import, and the saved working set. Nothing is synced from Kingdee.

```bash
npm install
npm run desktop:build
```

On Apple silicon that writes:

- `release/mac-arm64/Team Aaron Sales Dashboard.app`
- `release/Team Aaron Sales Dashboard-0.0.0-arm64.dmg`

The build matches the Mac that ran it. An Intel Mac writes its app under `release/mac/`. The app is not signed or notarized. If macOS blocks the first open, right-click the app, choose Open, then Open again.

The app icon is Saturday's pair. The bundle icon, which Finder shows, is the day icon: warm sand tile, forest trend line, clay dot. While the app is running, the Dock uses that day icon in light appearance and the dark icon in dark appearance: forest tile, cream trend line, amber dot. A pinned Dock icon for an app that is not running stays the day icon.

Imported lines stay in this app across Quit and a later launch. They are stored in the app’s own IndexedDB, and the review filters in its localStorage, under `~/Library/Application Support/Team Aaron Sales Dashboard`. A working set already saved in Chrome or Safari is not copied in. **Reset to seed** still clears the app’s save and loads the bundled file. Closing the window leaves the app running; quit from the app menu.

`npm run dev` is unchanged (Vite on port 5173). After `npm run build`, `npm run desktop:start` opens that build in Electron without making a `.app`.

## iPhone app

The same dashboard is packaged as an iPhone app for iPhone Duo. Electron does not run on iOS, so the app is a native wrapper around the Vite build. The web dashboard and the Mac app stay as they are. The phone keeps its own working set. It does not sync with the Mac.

This checkout was built with Xcode 27.2. Aaron’s install path is: pull the branch, open the Xcode project on his Mac, sign with his Apple Developer account, and install on the Duo. Do not expect this repo to sign or install on a physical phone.

```bash
npm install
npm run ios:project
open ios/SalesDashboard.xcodeproj
```

In Xcode, pick the Sales Dashboard scheme, choose Aaron’s team under Signing & Capabilities, then run on an iPhone Duo simulator or a signed device. The first build runs `npm run build` and copies `dist/` into the app.

Week, Month, and Year sit on the side. Salesperson, More, and Search are the round buttons. More holds Import raw data, Delete invoice, Reset to seed, and Department. Delete invoice asks for the invoice, then confirms. Reset to seed asks “Are you sure?”. Import raw data opens a compact window: Choose File, then Merge into current or Replace all. Choosing a file does not import yet. Replace all asks “Replace all data?” first. Review week opens Design B: year, month, then that month’s ISO weeks. The iOS icon is the approved day and dark layered mark.

To try the Duo popups in a desktop browser, open `/?iosPreview=front` or `/?iosPreview=inner-land`. That preview is for the phone layout only. The web dashboard and the Mac app keep the existing Import raw data panel.

## Data

- Runtime file: `public/data/sales-line-items.json` (~10k line items, Aug–Oct 2026).
- Re-extract from xlsx (requires `openpyxl`):

```bash
python3 scripts/extract-xlsx.py \
  /path/to/Team-Aaron-Sales-Dashboard-wGAL-202610.xlsx \
  /path/to/Team-Aaron-Sales-Dashboard-wGAL-202608-enhanced.xlsx \
  --out public/data/sales-line-items.json
```

## Try the import

1. `npm run dev` and open the app.
2. Use **Load sample export** (merge). That fetches `public/data/sample-kingdee-import.csv`, a small Kingdee-style file with Chinese headers.
3. November 2026 appears on the monthly chart at **HK$30,000**. The weekly review stays on the current week until you change it.
4. Pick a November review week (2026-W45 or 2026-W46). The sell-out pie for Nov 2026 is Aaron Chang 50%, Kelvin Lai 30%, Kenny Ma 10%, Riley Cho 10%.
5. Refresh the page. November, the import note, and the review week you picked are still there. The footer still names `sample-kingdee-import.csv`.
6. With review week `2026-W45`, **Targets and forecast** shows Nov 2026 MTD `HK$24,000`, pace **Behind**, and forecast `HK$100,800`.
7. **Replace all** with the same file leaves only those five rows. **Reset to seed** clears the browser save and restores the bundled JSON. A second refresh stays on the seed.
8. To refresh a revised invoice, stay on **Merge into current** and upload an export that includes that invoice number. That invoice’s lines become the file’s lines (qty, price, date, items, or removals). Invoices missing from the file stay. Importing the same file again does not double-count. You do not need Replace or Reset for a revision.
9. **Delete invoice** sits next to **Reset to seed**. Click it, type an invoice number or customer in **Find invoice**, and pick the invoice. Confirm with **Delete this invoice**. **Cancel** leaves the invoice in place. A confirmed deletion removes every line of that invoice number, including identical copies, and leaves other invoices. The change is saved with the working set, so a refresh or a later Mac app launch still omits it. **Reset to seed** restores the bundled file, including invoices deleted from the seed.

You can also upload your own `.csv`, `.xlsx`, classic `.xls`, or dashboard `.json`. Kingdee exports are still CSV or `.xlsx`. A Coweasy **Sales by Customers** workbook (`.xls` or `.xlsx`) is recognized from its headers and merged the same way. Merge and Replace are saved in this browser (IndexedDB). Refresh keeps that working set, including the review week, until **Reset to seed**. The seed file on disk is not rewritten.

Ambiguous numeric dates (`06/11/2026`) are read as day/month/year.

### Expected columns

| Dashboard field | Required | Accepted headers |
| --- | --- | --- |
| Date | yes | Date, 日期, 单据日期, 业务日期, 开票日期 |
| Amount | yes, or quantity × unit price | Total Amount, Amount, 金额, 价税合计, 销售金额 |
| Salesperson | needed for the pie | Salesperson, 销售员, 业务员 |
| Quantity | no | Quantity, 数量, 实发数量 |
| Unit price | no | Unit Price, 单价, 含税单价 |
| Invoice | no | Invoice, 单据编号, 发票号 |
| Customer | no | Customer Name, 客户, 客户名称. If those are empty, 往来单位 / 交易对象 is copied in (trading partner is still kept). |
| Department | no | Sales Department, 部门, 销售部门 |
| SKU | no | SKU, 物料编码, 商品编码 |
| Product model | no | 产品型号, 规格型号, Product Model |
| Product name | no | Product Name, 物料名称, 商品名称 |

A title block above the header row is skipped. Rows labeled 合计 / Total are skipped. **Merge** replaces each invoice number in the file with that file’s lines (revised qty, price, date, items, or removals) and keeps invoices the file does not mention. Repeated identical lines on one invoice are kept, because the Kingdee document total includes each of them. Importing that invoice again replaces the set, so the same file does not stack. Rows with no invoice number are still deduped. **Replace** swaps the working set and keeps the team targets from the seed.

CSV may be UTF-8 or GB18030. Excel workbooks use the sheet named `Data` when several sheets match.

## Targets and forecast

Under the weekly scorecard, **Targets and forecast** shows the review month:

- **Team target** for the month (or that rep’s split when a salesperson is selected).
- **MTD sell-out** through the end of the review week.
- **Pace** — On track when MTD is at or above a straight line from zero to the target across Hong Kong working days; Behind when it is below. Weekends and gazetted HK holidays are excluded. Elapsed days stop at the latest entry in the review month, and do not run past the review week.
- **Forecast** — MTD divided by those elapsed working days, times the working days in the month.

October 2026 on the seeded week `2026-W42` is behind: MTD `HK$725,442` against a straight-line `HK$1,155,000`, forecast `HK$2,072,690`. The latest October entry is `2026-10-12`, so the month is 7 of 20 working days.

## Year view

Under the filter bar, **View** is Week, Month, or Year. It is not saved with the review filters. A refresh returns to Week.

1. Leave View on **Week**. The scorecard, forecast, rep board, week charts, and line detail stay. Total sales by month, the sell-out share, Follow up, Monthly target by salesperson, and Achieve by month are not on this view.
2. Choose **Month**. The month-to-date scorecard, forecast, Achieve by month, Follow up, and the monthly charts are here. Total sales by month is January–December of the review month’s year. The month list under Top product models keeps every loaded month and scrolls after twelve rows. Achieve by month lists that same review year, and only Aaron, Kelvin, and Kenny. The weekly rep board, week charts, and line detail are hidden.
3. Choose **Year**. Pick a customer in the Customer field, or click a name in Top customers. Clear × returns to the team year, including By salesperson. A picked customer includes every rep who sold to them. A selected salesperson still limits the Top customers list to that rep, including that rep’s 2025. The cutoff is the same date the month-to-date view uses. On `2026-W42` that is 10-18, so the chart is January through October. 2025 is an em dash until that year is in the file. On the seed the note says both stretches are not in the app yet. After only January–April 2026 is imported, the note says 2025 is not in the app yet and that those months are from Coweasy. A customer or rep with no sales last year shows `$0k` once 2025 is loaded.
4. On a week that spans two months, such as `2026-W49` once that week is in the working set, Nov and Dec still change the year-to-date cutoff (11-30 or 12-06).
5. On **All reps**, departed names are not in the salesperson list. Their year-to-date is one **Former salesperson** row, marked Left team, and it is included in the All total. The sample export’s Riley Cho is not on the current roster, so after **Load sample export** he stays on the November sell-out pie and moves into that former row on Year.
6. On **Year**, use **Customer** or click a Top customers name. That customer’s scorecard and month chart include every rep. **×** restores the team year. Choose one salesperson: Top customers shows that rep’s 2026 and that rep’s 2025. Follow up is the top 10 customers still behind last year’s same period, showing the gap, this year, and last year. On the seed that list is empty, because 2025 is not loaded. All reps hides Follow up.
7. **Merge** a Coweasy Sales by Customers `.xls` (Apply as stays Merge into current). The Jan–Apr 2026 Galaxy file totals **HK$10,039,426.11** after the zero-dollar `009 sample` lines are skipped. Aaron’s lines are **HK$2,966,105.03** and stay on Aaron. Yan, Davy, and Jovy Lam roll into **Former salesperson**. 2025 stays an em dash until a 2025 file of the same shape is merged. The year note then reads “2025 figures are not in the app yet. January–April 2026 figures are from Coweasy.” Customer Name uses the same short labels as Kingdee, so 駿業電腦用品公司 Vision computer is Vision and the full Aeon Store name is Aeon. A refresh groups lines already saved under those long names. The sample lines are not imported, and neither is Momax Technology (including the “Technolgy (HK) Ltd” spelling) or Postage & Courier. Exhibition sales are imported as salesperson Exhibition, which rolls into Former salesperson: both the account 銷售-各展覽會(一) and a Sales line whose agent is S013 Exhibition. The one sales return (GAL26-04-23-003, HK$−423.60) is included. `KH20BR` groups as KH20, with KH20D / KH20L / KH20M, not as KH20B. Stock Description is the product name. The chart groups by the corrected 产品型号. UK and HK are region codes and are dropped (US18UKE and US18UKW are US18; UA18UKGDG is UA18GD). KH21D is KH21, not KH20. MFAP26XLY is MFAP26XL, not MRAP26XL. A code with no match stays itself.

## Stack

Vite + React + TypeScript + Recharts. Excel files are read in the browser with `read-excel-file`. No backend.
