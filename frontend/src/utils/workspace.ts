import type { Food, StockItem } from "../types";

export type Requirement = {
  ingredientId?: number;
  name: string;
  unit: string;
  need: number;
  have: number;
};

type RecipeLine = NonNullable<Food["recipe"]>[number];

function legacyLines(food: Food): RecipeLine[] {
  return [
    { ingredientId: 0, name: "Daging ayam", unit: "kg", quantity: food.chicken },
    { ingredientId: 1, name: "Beras premium", unit: "kg", quantity: food.rice },
  ];
}

function findStock(stock: StockItem[], line: RecipeLine) {
  return (
    stock.find((s) => s.id != null && s.id === line.ingredientId) ??
    stock.find((s) => s.id == null && s.name === line.name && s.unit === line.unit)
  );
}

/** Ingredient needs for the planned portions, matched to stock by ingredient id
 *  (falls back to name + unit only for demo stock that has no id). */
export function aggregateRequirements(
  foods: Food[],
  stock: StockItem[],
): Requirement[] {
  const required = new Map<string, Requirement>();
  for (const food of foods) {
    for (const line of food.recipe ?? legacyLines(food)) {
      const match = findStock(stock, line);
      const key = match?.id != null ? "id:" + match.id : line.name + "|" + line.unit;
      const entry = required.get(key) ?? {
        ingredientId: match?.id,
        name: line.name,
        unit: line.unit,
        need: 0,
        have: match?.qty ?? 0,
      };
      entry.need = Number((entry.need + food.portions * line.quantity).toFixed(6));
      required.set(key, entry);
    }
  }
  return [...required.values()];
}

/** Resolve the ingredient chosen in a stock/waste form: the select submits the
 *  ingredient id when one exists, otherwise its name (demo mode). */
export function findIngredient(stock: StockItem[], ref: string) {
  return (
    stock.find((s) => s.id != null && String(s.id) === ref) ??
    stock.find((s) => s.name === ref)
  );
}

export function lowStock(stock: StockItem[]) {
  return stock.filter((s) => s.qty < s.min);
}

export function lowStockMessage(stock: StockItem[]) {
  const low = lowStock(stock);
  if (!low.length) return "Semua bahan berada di atas batas minimum.";
  const names = low.map((s) => s.name.toLowerCase());
  const listed =
    names.length <= 3
      ? names.join(", ")
      : names.slice(0, 3).join(", ") + ` dan ${names.length - 3} lainnya`;
  return `${low.length} bahan di bawah batas minimum: ${listed}.`;
}
