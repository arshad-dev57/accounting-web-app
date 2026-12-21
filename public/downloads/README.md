# Desktop installers are not stored in this repo

Large `.dmg` / `.exe` files are published via **GitHub Releases** on `accounting-desktop`.

Push to `accounting-desktop` `main` → GitHub Actions publishes a new release → ERP POS (`/pos` and `/download/pos`) serves that latest build through `/api/download/pos`.

User-facing download page: `/download/pos`

Do not add installers here for Vercel deployment.
