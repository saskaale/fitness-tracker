import { Hono } from "hono";
import { cors } from "hono/cors";
import { env } from "./env.js";
import { handleAnalyzeText } from "./handlers/analyzeText.js";
import { handleAnalyzePhoto } from "./handlers/analyzePhoto.js";
import { handleGround } from "./handlers/ground.js";
import { PROMPT_VERSION } from "./prompts/textAnalysis.js";
import { PHOTO_PROMPT_VERSION } from "./prompts/photoAnalysis.js";

function errorStatus(err: unknown): number {
  if (typeof err === "object" && err && "status" in err) {
    return Number((err as { status: number }).status);
  }
  if (err instanceof Error && err.name === "ZodError") return 400;
  return 500;
}

type Variables = {
  deviceId: string;
};

export function createApp() {
  const app = new Hono<{ Variables: Variables }>();

  app.use(
    "*",
    cors({
      origin: "*",
      allowHeaders: ["Content-Type", "x-device-id", "x-plate-dev-secret"],
    }),
  );

  app.use("/v1/*", async (c, next) => {
    const secret = c.req.header("x-plate-dev-secret");
    const deviceId = c.req.header("x-device-id");
    if (!secret || secret !== (await env.plateDevSecret())) {
      return c.json({ error: "Unauthorized" }, 401);
    }
    if (!deviceId || deviceId.length < 8) {
      return c.json({ error: "Missing x-device-id" }, 401);
    }
    c.set("deviceId", deviceId);
    await next();
  });

  app.get("/health", (c) => c.json({ ok: true }));

  app.get("/v1/config", (c) =>
    c.json({
      aiEnabled: env.aiEnabled(),
      promptVersion: PROMPT_VERSION,
      photoPromptVersion: PHOTO_PROMPT_VERSION,
      model: env.openaiModel(),
    }),
  );

  app.post("/v1/analyze/text", async (c) => {
    try {
      const body = await c.req.json();
      const result = await handleAnalyzeText(body);
      return c.json(result);
    } catch (err) {
      const status = errorStatus(err);
      const message = err instanceof Error ? err.message : "Unknown error";
      console.error("[analyze/text]", message);
      return c.json(
        { error: message },
        status as 400 | 401 | 404 | 422 | 500 | 503,
      );
    }
  });

  app.post("/v1/analyze/photo", async (c) => {
    try {
      const body = await c.req.json();
      const result = await handleAnalyzePhoto(body);
      return c.json(result);
    } catch (err) {
      const status = errorStatus(err);
      const message = err instanceof Error ? err.message : "Unknown error";
      console.error("[analyze/photo]", message);
      return c.json(
        { error: message },
        status as 400 | 401 | 404 | 422 | 500 | 503,
      );
    }
  });

  app.post("/v1/ground", async (c) => {
    try {
      const body = await c.req.json();
      const result = await handleGround(body);
      return c.json(result);
    } catch (err) {
      const status = errorStatus(err);
      const message = err instanceof Error ? err.message : "Unknown error";
      console.error("[ground]", message);
      return c.json(
        { error: message },
        status as 400 | 401 | 404 | 422 | 500 | 503,
      );
    }
  });

  return app;
}
