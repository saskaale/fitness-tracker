import {
  GetSecretValueCommand,
  SecretsManagerClient,
} from "@aws-sdk/client-secrets-manager";

const client = new SecretsManagerClient({});
const cache = new Map<string, Promise<string>>();

/** Fetch a plain-string secret; cached for the Lambda warm lifetime. */
export function getSecretString(secretId: string): Promise<string> {
  let pending = cache.get(secretId);
  if (!pending) {
    pending = (async () => {
      const out = await client.send(
        new GetSecretValueCommand({ SecretId: secretId }),
      );
      if (!out.SecretString) {
        throw new Error(`Secret ${secretId} has no string value`);
      }
      return out.SecretString;
    })();
    cache.set(secretId, pending);
  }
  return pending;
}
