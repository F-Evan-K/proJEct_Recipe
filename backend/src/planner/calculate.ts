import { BadRequestException } from "@nestjs/common";
import { Prisma } from "@prisma/client";
export type RecipeMenu = {
  id: number;
  name: string;
  active: boolean;
  recipe: {
    quantity: Prisma.Decimal;
    ingredient: {
      id: number;
      name: string;
      unit: string;
      quantity: Prisma.Decimal;
    };
  }[];
};
export type PlanOptions = {
  /** Safety buffer on top of the gross requirement, 0–50 %. Default 0. */
  bufferPercent?: number;
  /** Confirmed incoming stock per ingredient (same unit as the ingredient). */
  incoming?: { ingredientId: number; quantity: number }[];
};
export function calculatePlan(
  items: { menuId: number; portions: number }[],
  menus: RecipeMenu[],
  options: PlanOptions = {},
) {
  if (new Set(items.map((i) => i.menuId)).size !== items.length)
    throw new BadRequestException("Duplicate menu in plan");
  const incoming = new Map<number, Prisma.Decimal>();
  for (const line of options.incoming ?? []) {
    if (incoming.has(line.ingredientId))
      throw new BadRequestException("Duplicate ingredient in incoming stock");
    incoming.set(line.ingredientId, new Prisma.Decimal(line.quantity));
  }
  const bufferPercent = options.bufferPercent ?? 0;
  const bufferFactor = new Prisma.Decimal(bufferPercent).dividedBy(100);
  const requirements = new Map<
    number,
    {
      ingredientId: number;
      name: string;
      unit: string;
      required: Prisma.Decimal;
      available: Prisma.Decimal;
    }
  >();
  const planned = items.map((item) => {
    const menu = menus.find((m) => m.id === item.menuId);
    if (!menu || !menu.active)
      throw new BadRequestException("Unknown or inactive menu: " + item.menuId);
    if (item.portions > 0 && !menu.recipe.length)
      throw new BadRequestException("Recipe is missing for menu: " + menu.name);
    for (const line of menu.recipe) {
      const i = line.ingredient;
      const current = requirements.get(i.id) ?? {
        ingredientId: i.id,
        name: i.name,
        unit: i.unit,
        required: new Prisma.Decimal(0),
        available: i.quantity,
      };
      current.required = current.required.plus(
        line.quantity.times(item.portions),
      );
      requirements.set(i.id, current);
    }
    return {
      ...item,
      name: menu.name,
      recipe: menu.recipe.map((l) => ({
        ingredientId: l.ingredient.id,
        name: l.ingredient.name,
        unit: l.ingredient.unit,
        quantityPerPortion: l.quantity.toNumber(),
      })),
    };
  });
  return {
    totalPortions: items.reduce((sum, i) => sum + i.portions, 0),
    items: planned,
    bufferPercent,
    // `required` stays the gross requirement (portions x recipe); the buffer and
    // incoming stock are shown separately so every step can be checked.
    ingredients: [...requirements.values()].map((i) => {
      const buffer = i.required.times(bufferFactor);
      const plannedQty = i.required.plus(buffer);
      const incomingQty = incoming.get(i.ingredientId) ?? new Prisma.Decimal(0);
      return {
        ...i,
        required: i.required.toNumber(),
        buffer: buffer.toNumber(),
        planned: plannedQty.toNumber(),
        available: i.available.toNumber(),
        incoming: incomingQty.toNumber(),
        shortage: Prisma.Decimal.max(
          0,
          plannedQty.minus(i.available).minus(incomingQty),
        ).toNumber(),
      };
    }),
    stockConsumed: false,
    notice:
      "Approval records a plan only; it does not reserve or consume stock. Availability is a snapshot.",
  };
}
