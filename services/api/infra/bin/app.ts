#!/usr/bin/env node
import * as cdk from "aws-cdk-lib";
import { PlateApiStack } from "../lib/api-stack.js";

const app = new cdk.App();

const environmentName = String(app.node.tryGetContext("env") ?? process.env.PLATE_ENV ?? "dev");
if (environmentName !== "dev" && environmentName !== "prod") {
  throw new Error(`Invalid env "${environmentName}". Use "dev" or "prod".`);
}

const account =
  app.node.tryGetContext("account") ??
  process.env.CDK_DEFAULT_ACCOUNT ??
  process.env.AWS_ACCOUNT_ID;
const region =
  app.node.tryGetContext("region") ??
  process.env.CDK_DEFAULT_REGION ??
  process.env.AWS_REGION ??
  "eu-central-1";

new PlateApiStack(app, `PlateApi-${environmentName}`, {
  env: {
    account,
    region,
  },
  environmentName,
  description: `Plate analysis API (${environmentName})`,
  tags: {
    App: "plate",
    Environment: environmentName,
  },
});
