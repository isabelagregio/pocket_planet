# Phase 1 implementation plan and architecture

1. Establish storybook-space styling and a responsive app shell with the planet as the default view.
2. Build a seed-driven WebGL globe with three growth tiers, interactive inspection, camera controls, lighting, and a contribution-driven landmark.
3. Wire demo transactions, goals, progression, and Lumi to a shared local state. Add a reversible stage preview that does not change earned progress.
4. Verify the production build and domain rules. Exercise the main demo flows at desktop and mobile sizes.

## Decisions

- React, TypeScript, and Vite provide the client shell. Three.js renders original procedural assets. The renderer owns camera and animation state outside React so pointer movement does not re-render the application.
- The visual MVP is local-first. A versioned browser storage record contains synthetic transactions, contributions, and awarded progress. Reloads reproduce the same world for the same state.
- Cash flow is computed from integer minor units. Goal contributions retain their own history and never change the cash-flow totals. Base currency is fixed for the starter demo.
- A deterministic assistant reads the same derived figures as the dashboard. The demo makes no runtime calls to an AI provider.
- The stage preview is ephemeral presentation state. Real actions award progress independently, with daily bounds and action IDs to prevent repeated awards.
- The first phase uses a root npm package for one-command setup and keeps frontend source under `frontend/`. Add backend and ML packages as their respective phases begin.

## Implemented boundaries

- Scene assets are generated from stable seeds. Three.js meshes batch static terrain decorations, while clouds, animals, and the windmill animate independently. The canvas defers off-screen drawing and respects reduced motion.
- The starter world is intentionally at stage two of three. The stage selector can display the quiet starter world and the mature world, while added expenses and goal contributions change the actual saved world.
- A single synthetic base currency is used at a time. Choosing a different currency replaces the demo record after confirmation and avoids implying an exchange-rate conversion.
- Transactions support add, edit, delete, search, filters, and local category suggestions. The local statement importer validates CSV rows and text-based Wise PDFs, keeps currencies separate, and stages changes for review before committing them to browser storage.
- The PDF reader loads PDF.js and its local worker when a PDF is selected. It uses positions in the text layer to distinguish credits, debits, and balances. Both formats share validation, categorization, and reference-based duplicate detection.
- Import IDs are derived from statement references or normalized record content. The original file and unrelated columns are discarded. Imported amounts remain in integer minor units, and unverified transfers require an explicit selection before affecting cash flow.
- Production authentication, budgets, recurring automation, a full shop, and model-backed AI remain in their planned phases.
