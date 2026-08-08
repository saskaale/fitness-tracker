import { z } from "zod";
import { lookupBarcode } from "../providers/openFoodFacts.js";

const BodySchema = z.object({
  barcode: z.string().min(8).max(32).optional(),
  items: z
    .array(
      z.object({
        barcode: z.string().min(8).max(32).optional(),
        name: z.string().optional(),
      }),
    )
    .max(20)
    .optional(),
});

export type GroundResponse = {
  product: Awaited<ReturnType<typeof lookupBarcode>>;
};

export async function handleGround(raw: unknown): Promise<GroundResponse> {
  const body = BodySchema.parse(raw);
  const barcode = body.barcode ?? body.items?.find((i) => i.barcode)?.barcode;
  if (!barcode) {
    const err = new Error("barcode is required");
    (err as Error & { status: number }).status = 400;
    throw err;
  }

  const product = await lookupBarcode(barcode);
  if (!product) {
    const err = new Error("Product not found");
    (err as Error & { status: number }).status = 404;
    throw err;
  }

  return { product };
}
