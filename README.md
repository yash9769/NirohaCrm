# Niroha Solar CRM, Quotation and Billing

User manual for the team: `docs/user-manual.md`.

Static React + TypeScript (Vite) app on Firebase Spark (Hosting, Firestore, Auth). See `CLAUDE.md` for the brief and decisions, `docs/` for design.

## Commands
| Command | What it does |
|---|---|
| `npm install` | Install pinned dependencies |
| `npm run typecheck` / `npm run build` | Type-check / production build into `dist/` |
| `npm run test:unit` | Quotation engine unit tests |
| `npm run test:rules` | Firestore security-rules tests in the emulator (needs Java) |
| `npm run test:layout` | Phone (360/390 px) and laptop (1280/1366 px) audit: every button, link and field fully on screen, not covered, and at least 44 px on phones |
| `npm run test:e2e` | Builds against emulators and drives the real app in Chromium (needs Playwright's Chromium). Set `E2E_PDF_DIR=/some/dir` to also save the printed quotation PDFs |

## First-time Firebase setup (once a project exists)
1. Create a **new, separate** Firebase project (Spark plan; never add a billing account). Enable Authentication → Email/Password and Firestore (production mode).
2. Register a Web app; copy the config into `.env.local` (see `.env.example`).
3. Create the first admin by hand: add a user in Authentication, then in Firestore create `users/<that uid>` with `email, displayName, role: "admin", active: true, createdAt, createdBy: "bootstrap"`.
4. `.firebaserc` project id, then `npx firebase deploy --only firestore,hosting`.
5. Add the subdomain in Hosting → Add custom domain, and in Authentication → Settings → Authorized domains.
