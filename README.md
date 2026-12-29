# Pocket Planet

Grow your planet. Grow your financial future.

Pocket Planet is a cozy personal finance game. Logging expenses grows a miniature world. Savings contributions build the Harbor Lighthouse and Sakura Garden. This repository contains the local Phase 1 visual MVP.

## Run locally

Use Node.js 20.19 or newer and npm.

```sh
npm ci
npm run dev
```

Open [localhost:5173](http://localhost:5173). The app opens in a synthetic demo world, Verdantia. The planet uses WebGL 2 and original procedural geometry. The rest of the app remains usable if WebGL is unavailable.

## Explore the demo

- Drag or pinch to explore the globe and select a landmark to learn about it. Focus the scene to rotate with arrow keys and zoom with the plus and minus keys. The scene toolbar also has a landmark list, day and night lighting, and a PNG download.
- Use Planet evolution to preview all three stages. Return to the live world to see the progress that your actions have earned.
- From a fresh demo, record an expense and make a goal contribution to move Verdantia from Growing Grove to Living World. Further contributions extend the associated landmark without changing cash flow.
- In Add transaction, select a recent expense to reuse its description and category, or enter a line like `34.90 groceries` in Description and apply the amount. Review the fields before saving.
- Select Lumi beside the planet or open the chat to ask about spending, cash flow, subscriptions, and goal progress. Lumi’s demo answers come from local calculations.
- Browse three months of sample transactions, edit or delete entries, view category totals, and claim the weekly reward after logging three expenses.
- Open Settings to switch between English and Brazilian Portuguese, export a JSON copy, or restore the demo. Switching base currency starts a new synthetic demo in USD, BRL, CAD, or EUR.

The app uses browser storage and makes no runtime requests to external services. Project setup downloads dependencies from npm. Use synthetic data for public demonstrations.

## Import a statement

1. In Wise, use **Statements and reports → Statements → Create a statement**. Choose a balance and download a CSV or a PDF with selectable text in English or Brazilian Portuguese.
2. Match the workspace currency to the statement. Changing it in Settings starts a new demo after confirmation, so set it before adding transactions to that workspace.
3. In **Finances → Import statement**, select the CSV and review the selected rows, types, and suggested categories. You can remove the sample transactions as part of the import.

The importer also accepts CSVs with date, description or merchant, and amount columns. Use ISO or day-first dates and signed amounts, or include a debit/credit direction column. A currency column is recommended. Generic CSVs without one use the workspace currency. Each file can contain up to 1,500 records and be up to 2 MB.

The preview excludes identifiable duplicates, internal movements, currency conversions, and incompatible currencies. It leaves ambiguous transfers and matches with manual entries unselected for review. Suggestions use merchant rules and the latest category saved for matching descriptions. The app stores only the approved transaction fields in the browser.

PDF import recognizes the Wise balance statement layout and checks dates, transaction references, and amount columns. Each PDF can be up to 5 MB and 80 pages. Itemized PDF fees start unselected because they may already be included in a previously imported transaction. For scans, password-locked PDFs, or a different bank layout, export a CSV instead. [Wise statement formats](https://wise.com/pt/help/articles/2736049/como-posso-baixar-um-extrato)

## Verify and build

```sh
npm run check
npm test
npm run build
npm run preview
```

The frontend source is in [frontend/src](frontend/src), and Vite writes the production build to `dist/`. Finance and progression tests are in [tests](tests).

The [architecture notes](docs/architecture.md) describe the implementation decisions. The [roadmap](ROADMAP.md) tracks backend, full finance workflows, AI evaluation, and production deployment.

The planet geometry, textures by vertex color, and Lumi design are original procedural assets. The frontend uses the DM Sans and Outfit fonts under the SIL Open Font License and Lucide icons under the ISC License.
