# Plate

AI-first meal tracker. Mobile app (Expo / React Native) with local SQLite storage.
AI analysis runs through an API proxy (`services/api`) that calls OpenAI — no API keys in the app.

## Cost model

Paid only when you choose to:

- **OpenAI API** — meal analysis
- **AWS infra** — Lambda Function URL (dev / prod)

Local Expo Go + `pnpm api:dev` are free aside from OpenAI usage.

## Monorepo

```
apps/mobile              Expo app
packages/contracts       Shared zod schemas
packages/nutrition       Macro math + TDEE (pure, tested)
services/api             Hono analysis API
services/api/infra       AWS CDK (Lambda Function URL)
docs/                    Product / design / technical specs
```

## Phase 1 (current)

- Photo + text meal logging → AI structured analysis → review / confirm
- Photos resized to 1024px JPEG before upload
- Durable local job queue (retries with backoff)
- Manual entry as a secondary path
- CI deploys API to AWS (develop / master)

## Local setup

```bash
pnpm install

cp services/api/.env.example services/api/.env
# set OPENAI_API_KEY and optionally PLATE_DEV_SECRET

pnpm api:dev          # http://localhost:8787 (optional local API)
pnpm mobile:start     # Expo
```

### API URLs

| Env | URL |
| --- | --- |
| Dev | `https://7rkvhi7yo6r3s443sr4idyclmu0dbryp.lambda-url.eu-north-1.on.aws/` |
| Prod | `https://o6ltgysyu6e7zkslgx5zehqx5e0gwbku.lambda-url.eu-north-1.on.aws/` |

Mobile defaults to **dev**. Override with:

```bash
cp apps/mobile/.env.example apps/mobile/.env
# or:
EXPO_PUBLIC_API_URL=https://o6ltgysyu6e7zkslgx5zehqx5e0gwbku.lambda-url.eu-north-1.on.aws/
EXPO_PUBLIC_PLATE_DEV_SECRET=dev-secret-change-me
```

## Deploy pipelines (GitHub Actions)

| Workflow | Branch | Environment | When |
| --- | --- | --- | --- |
| [deploy-api-dev.yml](.github/workflows/deploy-api-dev.yml) | `develop` | GitHub `development` → AWS `dev` | push (API paths), manual |
| [deploy-api-prod.yml](.github/workflows/deploy-api-prod.yml) | `master` | GitHub `production` → AWS `prod` | push (API paths), manual |

Both use the composite [deploy-api](.github/actions/deploy-api) action: typecheck → AWS creds → `cdk deploy` → `/health` smoke test.

### Required GitHub setup

1. Environments **`development`** and **`production`** with:
   - Secrets: `AWS_ACCESS_KEY_ID`, `AWS_SECRET_ACCESS_KEY`
   - Vars: `AWS_ACCOUNT_ID`, `AWS_REGION` (e.g. `eu-north-1`)
2. Prefer required reviewers on **production**.
3. Pre-create Secrets Manager secrets and CDK bootstrap — see [services/api/infra/README.md](services/api/infra/README.md).

## Scripts

| Command | What it does |
| --- | --- |
| `pnpm api:dev` | Local analysis API |
| `pnpm api:deploy:dev` | CDK deploy `PlateApi-dev` |
| `pnpm api:deploy:prod` | CDK deploy `PlateApi-prod` |
| `pnpm mobile:start` | Expo dev server |
| `pnpm typecheck` | Typecheck all packages |
