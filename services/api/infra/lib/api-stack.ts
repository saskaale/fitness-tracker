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
 * Secrets must already exist; Lambda reads them at runtime by name:
 *   - plate/{env}/openai-api-key
 *   - plate/{env}/dev-secret
 */
export class PlateApiStack extends cdk.Stack {
  constructor(scope: Construct, id: string, props: PlateApiStackProps) {
    super(scope, id, props);

    const { environmentName } = props;
    const memorySize = environmentName === "prod" ? 1024 : 512;
    const openaiModel = environmentName === "prod" ? "gpt-4o-mini" : "gpt-4o-mini";

    const openaiSecretName = `plate/${environmentName}/openai-api-key`;
    const plateSecretName = `plate/${environmentName}/dev-secret`;

    const openaiSecret = secretsmanager.Secret.fromSecretNameV2(
      this,
      "OpenAiSecret",
      openaiSecretName,
    );
    const plateSecret = secretsmanager.Secret.fromSecretNameV2(
      this,
      "PlateDevSecret",
      plateSecretName,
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
        OPENAI_API_KEY_SECRET_NAME: openaiSecretName,
        PLATE_DEV_SECRET_NAME: plateSecretName,
        PLATE_ENV: environmentName,
      },
      bundling: {
        minify: true,
        sourceMap: true,
        target: "node20",
        format: OutputFormat.CJS,
        // Bundle Secrets Manager client (not in Node 20 Lambda runtime).
        externalModules: [],
      },
      depsLockFilePath: path.join(__dirname, "../../../../pnpm-lock.yaml"),
      projectRoot: path.join(__dirname, "../../../.."),
    });

    openaiSecret.grantRead(fn);
    plateSecret.grantRead(fn);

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
