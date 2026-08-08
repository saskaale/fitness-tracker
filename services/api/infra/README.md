# Plate API infra (AWS CDK)

Deploys the Hono analysis API as a Lambda Function URL.

| Context `env` | Stack name | GitHub Environment | Trigger |
| --- | --- | --- | --- |
| `dev` | `PlateApi-dev` | `development` | push to `develop`, nightly cron, manual |
| `prod` | `PlateApi-prod` | `production` | push to `master`, manual |

## One-time AWS setup

1. Create (or use) AWS accounts for **dev** and **prod**.
2. Create an IAM user (or role keys) for GitHub Actions deploys with permission to run CDK in this account.
3. Create Secrets Manager secrets (plain string values):

```bash
# Dev
aws secretsmanager create-secret --name plate/dev/openai-api-key --secret-string "sk-..."
aws secretsmanager create-secret --name plate/dev/dev-secret --secret-string "long-random-string"

# Prod
aws secretsmanager create-secret --name plate/prod/openai-api-key --secret-string "sk-..."
aws secretsmanager create-secret --name plate/prod/dev-secret --secret-string "long-random-string"
```

4. Bootstrap CDK once per account/region:

```bash
npx cdk bootstrap aws://ACCOUNT_ID/eu-central-1
```

## GitHub Environments

Create environments **`development`** and **`production`** with:

| Kind | Name | Example |
| --- | --- | --- |
| Secret | `AWS_ACCESS_KEY_ID` | `AKIA...` |
| Secret | `AWS_SECRET_ACCESS_KEY` | `...` |
| Variable | `AWS_REGION` | `eu-north-1` |
| Variable | `AWS_ACCOUNT_ID` | `123456789012` |

On **production**, enable required reviewers for a manual approval gate.

## Local deploy

```bash
pnpm install
pnpm api:deploy:dev    # needs AWS creds + secrets
pnpm api:deploy:prod
```
