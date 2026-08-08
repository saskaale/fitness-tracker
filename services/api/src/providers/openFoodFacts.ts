export type GroundedProduct = {
  barcode: string;
  name: string;
  brand: string | null;
  quantity: number;
  unit: "g" | "ml" | "serving";
  grams: number | null;
  calories: number;
  proteinG: number;
  carbsG: number;
  fatG: number;
  fiberG: number | null;
  sourceDb: "open_food_facts";
  sourceRef: string;
};

type OffProduct = {
  product_name?: string;
  product_name_en?: string;
  brands?: string;
  quantity?: string;
  serving_size?: string;
  serving_quantity?: number | string;
  nutriments?: Record<string, number | undefined>;
  code?: string;
};

function num(value: unknown): number | null {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (typeof value === "string" && value.trim()) {
    const n = Number(value.replace(",", "."));
    return Number.isFinite(n) ? n : null;
  }
  return null;
}

function macrosForGrams(
  nutriments: Record<string, number | undefined>,
  grams: number,
): { calories: number; proteinG: number; carbsG: number; fatG: number; fiberG: number | null } {
  const factor = grams / 100;
  const caloriesPer100 =
    num(nutriments["energy-kcal_100g"]) ?? num(nutriments["energy-kcal"]) ?? 0;
  const proteinG = num(nutriments.proteins_100g) ?? 0;
  const carbsG = num(nutriments.carbohydrates_100g) ?? 0;
  const fatG = num(nutriments.fat_100g) ?? 0;
  const fiberG = num(nutriments.fiber_100g);

  return {
    calories: Math.round(caloriesPer100 * factor),
    proteinG: Math.round(proteinG * factor * 10) / 10,
    carbsG: Math.round(carbsG * factor * 10) / 10,
    fatG: Math.round(fatG * factor * 10) / 10,
    fiberG: fiberG == null ? null : Math.round(fiberG * factor * 10) / 10,
  };
}

export async function lookupBarcode(barcode: string): Promise<GroundedProduct | null> {
  const code = barcode.replace(/\D/g, "");
  if (code.length < 8) return null;

  const url = `https://world.openfoodfacts.org/api/v2/product/${encodeURIComponent(code)}.json`;
  const res = await fetch(url, {
    headers: {
      "User-Agent": "PlateMealTracker/0.1 (https://github.com/plate; local-dev)",
      Accept: "application/json",
    },
  });

  if (!res.ok) {
    throw new Error(`Open Food Facts error (${res.status})`);
  }

  const body = (await res.json()) as { status?: number; product?: OffProduct };
  if (body.status !== 1 || !body.product) return null;

  const product = body.product;
  const name =
    product.product_name?.trim() ||
    product.product_name_en?.trim() ||
    `Product ${code}`;
  const brand = product.brands?.split(",")[0]?.trim() || null;
  const nutriments = product.nutriments ?? {};

  const servingGrams =
    num(product.serving_quantity) ??
    (() => {
      const m = product.serving_size?.match(/([\d.]+)\s*g/i);
      return m ? num(m[1]) : null;
    })();

  const grams = servingGrams && servingGrams > 0 ? servingGrams : 100;
  const macros = macrosForGrams(nutriments, grams);

  // Reject empty nutrition
  if (macros.calories <= 0 && macros.proteinG <= 0 && macros.carbsG <= 0 && macros.fatG <= 0) {
    return null;
  }

  const displayName =
    brand && !name.toLowerCase().includes(brand.toLowerCase())
      ? `${name} (${brand})`
      : name;

  return {
    barcode: code,
    name: displayName,
    brand,
    quantity: grams,
    unit: "g",
    grams,
    ...macros,
    sourceDb: "open_food_facts",
    sourceRef: code,
  };
}
