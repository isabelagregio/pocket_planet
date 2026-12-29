# Pocket Planet contributor guide

- Write source code, documentation, and test names in English. Add user-facing strings to the English and Brazilian Portuguese dictionaries.
- Keep finance, progression, and persistence in the domain layer. Scene components consume derived state and never award rewards.
- Store currency values as integer minor units. Goals are tracked separately from income and expenses. Treat calendar dates as local dates.
- Keep demo data synthetic and visitor-local. Never add credentials, analytics, or external data processing to the demo.
- Use seeded procedural assets for repeatable planets, keyboard-accessible controls for essential scene actions, and reduced-motion support.
- Run `npm run check`, `npm test`, and `npm run build`. Verify scene and workflows in a browser at desktop and mobile sizes when available.
