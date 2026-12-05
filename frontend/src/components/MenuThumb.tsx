import { useState } from "react";
import type { Food } from "../types";

/** Menu photo when one is uploaded; otherwise (or if it fails to load) the menu's emoji. */
export function MenuThumb({ food }: { food: Pick<Food, "name" | "emoji" | "photoUrl"> }) {
  const [failed, setFailed] = useState<string | null>(null);
  if (!food.photoUrl || failed === food.photoUrl) return <>{food.emoji}</>;
  return (
    <img
      className="menu-thumb"
      src={food.photoUrl}
      alt={"Foto " + food.name}
      loading="lazy"
      onError={() => setFailed(food.photoUrl ?? null)}
    />
  );
}
