/** Size that fits inside a max×max box while keeping the aspect ratio (never upscales). */
export function fitWithin(width: number, height: number, max: number) {
  const scale = Math.min(1, max / Math.max(width, height));
  return {
    width: Math.max(1, Math.round(width * scale)),
    height: Math.max(1, Math.round(height * scale)),
  };
}

/** Photo URL with the update time appended, so a replaced photo is not served from cache. */
export function menuPhotoUrl(base: string, menuId: number, updatedAt?: string | null) {
  if (!updatedAt) return undefined;
  return `${base}/menus/${menuId}/photo?v=${encodeURIComponent(updatedAt)}`;
}

export const PHOTO_TYPES = ["image/jpeg", "image/png", "image/webp"];
export const MAX_PHOTO_BYTES = 1024 * 1024;

/** Shrinks a chosen photo in the browser before upload (WebP, JPEG fallback). */
export async function resizeImage(file: File, max = 800): Promise<Blob> {
  if (!PHOTO_TYPES.includes(file.type))
    throw Error("Pilih foto JPEG, PNG, atau WebP.");
  const bitmap = await createImageBitmap(file);
  const size = fitWithin(bitmap.width, bitmap.height, max);
  const canvas = document.createElement("canvas");
  canvas.width = size.width;
  canvas.height = size.height;
  canvas.getContext("2d")?.drawImage(bitmap, 0, 0, size.width, size.height);
  bitmap.close();
  const encode = (type: string) =>
    new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, type, 0.82));
  const blob =
    (await encode("image/webp").then((b) => (b?.type === "image/webp" ? b : null))) ??
    (await encode("image/jpeg"));
  if (!blob) throw Error("Foto tidak dapat diproses. Coba file lain.");
  if (blob.size > MAX_PHOTO_BYTES)
    throw Error("Foto masih lebih dari 1 MB setelah dikecilkan. Coba file lain.");
  return blob;
}
