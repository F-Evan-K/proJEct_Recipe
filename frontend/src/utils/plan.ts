/** One ingredient line of the kitchen plan, mirroring backend calculatePlan:
 *  gross need → + safety buffer → planned → minus stock and confirmed incoming. */
export function planLine(
  need: number,
  have: number,
  bufferPercent: number,
  incoming: number,
) {
  const round = (n: number) => Number(n.toFixed(6));
  const buffer = round((need * bufferPercent) / 100);
  const planned = round(need + buffer);
  return {
    need,
    buffer,
    planned,
    have,
    incoming,
    shortage: round(Math.max(0, planned - have - incoming)),
  };
}

export function clampBuffer(value: number) {
  if (!Number.isFinite(value)) return 0;
  return Math.min(50, Math.max(0, Math.round(value * 100) / 100));
}

export const planStatusText: Record<string, string> = {
  DRAFT: "Draft tersimpan",
  APPROVED: "Disetujui",
  SUPERSEDED: "Digantikan rencana baru",
};
