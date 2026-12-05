export const apiMode =
  (import.meta as ImportMeta & { env: Record<string, string | undefined> }).env
    .VITE_DATA_MODE === "api";
export class ApiError extends Error {
  constructor(
    message: string,
    public status: number,
  ) {
    super(message);
  }
}
const base =
  (import.meta as ImportMeta & { env: Record<string, string | undefined> }).env
    .VITE_API_URL ?? "/api/v1";
/** Base URL for things the browser fetches directly, such as menu photos. */
export const apiBase = base;
export async function apiRequest<T>(
  path: string,
  options: RequestInit = {},
): Promise<T> {
  const response = await fetch(base + path, {
    ...options,
    credentials: "include",
    signal: options.signal ?? AbortSignal.timeout(15000),
    headers: {
      // FormData (photo upload) needs the browser to set its own multipart boundary.
      ...(options.body instanceof FormData
        ? {}
        : { "Content-Type": "application/json" }),
      "X-KitchenFlow-Request": "1",
      ...options.headers,
    },
  });
  const text = response.status === 204 ? "" : await response.text();
  let data: {
    error?: string | { message?: string | string[] };
  } | null = null;
  if (text) {
    try {
      data = JSON.parse(text);
    } catch {
      if (response.ok)
        throw new ApiError("Respons server tidak dapat dibaca.", response.status);
    }
  }
  if (!response.ok) {
    const error = data?.error;
    if (response.status === 401 && !path.startsWith("/auth/"))
      window.dispatchEvent(new Event("kitchenflow:unauthorized"));
    throw new ApiError(
      typeof error === "string"
        ? error
        : Array.isArray(error?.message)
          ? error.message.join(", ")
          : (error?.message ?? "API request failed (" + response.status + ")"),
      response.status,
    );
  }
  return data as unknown as T;
}
export type ApiIngredient = {
  id: number;
  name: string;
  category: string;
  unit: string;
  quantity: string;
  minimum: string;
};
export type ApiMenu = {
  id: number;
  name: string;
  category: string;
  price: string;
  emoji: string;
  active: boolean;
  photo?: { updatedAt: string } | null;
  recipe: {
    ingredientId: number;
    quantity: string;
    ingredient: ApiIngredient;
  }[];
};
export type ApiWaste = {
  createdAt?: string;
  quantity: string;
  reason: string;
  ingredient: ApiIngredient;
};
export type OutletSettings = {
  outletName: string;
  location: string;
  outletCode: string;
  defaultBufferPercent: number;
  updatedAt?: string | null;
};
/** Shown in demo mode and until the API answers. */
export const defaultOutletSettings: OutletSettings = {
  outletName: "Dapur Nusantara",
  location: "Jakarta Selatan",
  outletCode: "Outlet 01",
  defaultBufferPercent: 0,
};
export const kitchenApi = {
  menus: () => apiRequest<ApiMenu[]>("/menus"),
  inventory: () => apiRequest<ApiIngredient[]>("/inventory"),
  wastes: () => apiRequest<ApiWaste[]>("/waste-records"),
  post: <T>(path: string, data: unknown) =>
    apiRequest<T>(path, { method: "POST", body: JSON.stringify(data) }),
};
