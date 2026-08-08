import * as cdk from "aws-cdk-lib";
import * as lambda from "aws-cdk-lib/aws-lambda";
import { NodejsFunction, OutputFormat } from "aws-cdk-lib/aws-lambda-nodejs";
import * as secretsmanager from "aws-cdk-lib/aws-secretsmanager";
import { Construct } from "constructs";
import * as path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));

export type PlateApiStackProps = cdk.StackProps & {
  environmentName: "dev" | "prod";
};

/**
 * Minimal API stack: Lambda (Hono) + Function URL.
 * Secrets are looked up by name and must already exist:
 *   - plate/{env}/openai-api-key
 *   - plate/{env}/dev-secret
 */
export class PlateApiStack extends cdk.Stack {
  constructor(scope: Construct, id: string, props: PlateApiStackProps) {
    super(scope, id, props);

    const { environmentName } = props;
    const memorySize = environmentName === "prod" ? 1024 : 512;
    const openaiModel = environmentName === "prod" ? "gpt-4o-mini" : "gpt-4o-mini";

    const openaiSecret = secretsmanager.Secret.fromSecretNameV2(
      this,
      "OpenAiSecret",
      `plate/${environmentName}/openai-api-key`,
    );
    const plateSecret = secretsmanager.Secret.fromSecretNameV2(
      this,
      "PlateDevSecret",
      `plate/${environmentName}/dev-secret`,
    );

    const fn = new NodejsFunction(this, "AnalyzeFn", {
      functionName: `plate-api-${environmentName}`,
      entry: path.join(__dirname, "../../src/lambda.ts"),
      handler: "handler",
      runtime: lambda.Runtime.NODEJS_20_X,
      memorySize,
      timeout: cdk.Duration.seconds(30),
      environment: {
        OPENAI_MODEL: openaiModel,
        AI_ENABLED: "true",
        // Resolved at runtime from Secrets Manager via Lambda env from grant — see below
        OPENAI_API_KEY: openaiSecret.secretValue.unsafeUnwrap(),
        PLATE_DEV_SECRET: plateSecret.secretValue.unsafeUnwrap(),
        PLATE_ENV: environmentName,
      },
      bundling: {
        minify: true,
        sourceMap: true,
        target: "node20",
        format: OutputFormat.CJS,
        externalModules: ["@aws-sdk/*"],
      },
      depsLockFilePath: path.join(__dirname, "../../../../pnpm-lock.yaml"),
      projectRoot: path.join(__dirname, "../../../.."),
    });

    const url = fn.addFunctionUrl({
      authType: lambda.FunctionUrlAuthType.NONE,
      cors: {
        allowedOrigins: ["*"],
        allowedHeaders: ["Content-Type", "x-device-id", "x-plate-dev-secret"],
        allowedMethods: [lambda.HttpMethod.ALL],
      },
    });

    new cdk.CfnOutput(this, "ApiUrl", {
      value: url.url,
      description: `Plate API Function URL (${environmentName})`,
      exportName: `plate-api-url-${environmentName}`,
    });

    new cdk.CfnOutput(this, "FunctionName", {
      value: fn.functionName,
      exportName: `plate-api-fn-${environmentName}`,
    });
  }
}
