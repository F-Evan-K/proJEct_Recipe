import { useAuth } from "../auth/AuthContext";
import {
  createContext,
  useContext,
  useState,
  useEffect,
  useRef,
  type ReactNode,
} from "react";
import type { Page, ModalType, Food, StockItem, WasteRecord } from "../types";
import { initialFoods, initialStock, initialWastes } from "../data/demo";
import {
  apiBase,
  apiMode,
  defaultOutletSettings,
  kitchenApi,
  type OutletSettings,
} from "../services/api";
import { applyMenuEdit, type MenuEdit } from "../utils/recipe-editor";
import { aggregateRequirements, findIngredient } from "../utils/workspace";
import { menuPhotoUrl } from "../utils/image";
import { apiRequest } from "../services/api";
import { tomorrowDate } from "../types/forecast";
type SavedPlan = {
  id: number;
  status: string;
  createdAt: string;
  snapshot?: {
    items?: { menuId: number; portions: number }[];
    bufferPercent?: number;
    ingredients?: { ingredientId: number; incoming?: number }[];
  };
};
function useWorkspaceState() {
  const { isAdmin } = useAuth();
  const [page, setPage] = useState<Page>("Dashboard");
  const [foods, setFoods] = useState<Food[]>(apiMode ? [] : initialFoods);
  const [stock, setStock] = useState<StockItem[]>(apiMode ? [] : initialStock);
  const [wastes, setWastes] = useState<WasteRecord[]>(
    apiMode ? [] : initialWastes,
  );
  const [period, setPeriod] = useState("Minggu ini");
  const [search, setSearch] = useState("");
  const [toast, setToast] = useState("");
  const [modal, setModal] = useState<ModalType>(null);
  const [selected, setSelected] = useState(initialFoods[0]);
  const [approved, setApproved] = useState(false);
  const [planDate, setPlanDate] = useState(tomorrowDate);
  const [forecasted, setForecasted] = useState(false);
  const [mobile, setMobile] = useState(false);
  const [apiReady, setApiReady] = useState(!apiMode);
  const [settings, setSettings] = useState<OutletSettings>(defaultOutletSettings);
  const settingsRef = useRef(settings);
  settingsRef.current = settings;
  const [apiError, setApiError] = useState("");
  const [pending, setPending] = useState(false);
  const mutationLock = useRef(false);
  const requestKeys = useRef(new Map<string, string>());
  const toastTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const notify = (s: string) => {
    setToast(s);
    clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToast(""), 4000);
  };
  const go = (p: Page) => {
    setPage(p);
    setSearch("");
    setMobile(false);
  };
  async function refreshWorkspace() {
    setApiError("");
    try {
      const [menus, inventory, records] = await Promise.all([
        kitchenApi.menus(),
        kitchenApi.inventory(),
        kitchenApi.wastes(),
      ]);
      setFoods((current) =>
        menus
          .filter((m) => m.active)
          .map((m) => ({
            id: m.id,
            name: m.name,
            category: m.category,
            price: Number(m.price),
            emoji: m.emoji,
            photoUrl: menuPhotoUrl(apiBase, m.id, m.photo?.updatedAt),
            forecast: current.find((f) => f.id === m.id)?.forecast ?? 0,
            portions: current.find((f) => f.id === m.id)?.portions ?? 0,
            chicken: Number(
              m.recipe.find((l) => l.ingredient.name === "Daging ayam")
                ?.quantity ?? 0,
            ),
            rice: Number(
              m.recipe.find((l) => l.ingredient.name === "Beras premium")
                ?.quantity ?? 0,
            ),
            recipe: m.recipe.map((l) => ({
              ingredientId: l.ingredientId,
              name: l.ingredient.name,
              unit: l.ingredient.unit,
              quantity: Number(l.quantity),
            })),
          })),
      );
      setStock(
        inventory.map((i) => ({
          id: i.id,
          name: i.name,
          category: i.category,
          unit: i.unit,
          qty: Number(i.quantity),
          min: Number(i.minimum),
        })),
      );
      setWastes(
        records.map((r) => ({
          name: r.ingredient.name,
          qty: Number(r.quantity),
          unit: r.ingredient.unit,
          reason: r.reason,
          date: r.createdAt
            ? new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Jakarta" }).format(new Date(r.createdAt))
            : undefined,
        })),
      );
      // Settings are optional for the workspace: fall back to the defaults.
      setSettings(
        await apiRequest<OutletSettings>("/settings").catch(
          () => settingsRef.current,
        ),
      );
      setApiReady(true);
    } catch (error) {
      setApiError(error instanceof Error ? error.message : "Gagal memuat API");
      throw error;
    }
  }
  useEffect(() => {
    if (apiMode) void refreshWorkspace().catch(() => {});
  }, []);
  function requestKey(fingerprint: string) {
    if (!requestKeys.current.has(fingerprint))
      requestKeys.current.set(fingerprint, crypto.randomUUID());
    return requestKeys.current.get(fingerprint)!;
  }
  async function submitApiData(type: ModalType, data: FormData) {
    if (mutationLock.current) return false;
    mutationLock.current = true;
    setPending(true);
    if (!isAdmin && (type === "menu" || type === "stock")) {
      mutationLock.current = false;
      setPending(false);
      notify("Tindakan ini hanya untuk pemilik/admin.");
      return false;
    }
    const name = String(data.get("name"));
    const fingerprint = JSON.stringify([type, ...data.entries()]);    try {
      if (type === "menu")
        await kitchenApi.post("/menus", {
          name,
          category: "Menu baru",
          price: Number(data.get("price")),
          emoji: "🍽️",
        });
      else {
        const ingredient = findIngredient(stock, name);
        if (!ingredient?.id)
          throw Error("Pilih bahan yang sudah terdaftar di inventory.");
        await kitchenApi.post(
          type === "stock" ? "/stock-movements" : "/waste-records",
          {
            ingredientId: ingredient.id,
            quantity: Number(data.get("qty")),
            reason:
              type === "stock"
                ? "Penerimaan stok dari frontend"
                : String(data.get("reason")),
            idempotencyKey: requestKey(fingerprint),
          },
        );
      }
      await refreshWorkspace();
      requestKeys.current.delete(fingerprint);
      notify("Data tersimpan di database.");
      return true;
    } catch (error) {
      notify(error instanceof Error ? error.message : "Gagal menyimpan data");
      return false;
    } finally {
      mutationLock.current = false;
      setPending(false);
    }
  }
  async function saveMenuEdit(food: Food, edit: MenuEdit) {
    if (!isAdmin) {
      notify("Tindakan ini hanya untuk pemilik/admin.");
      return false;
    }
    if (mutationLock.current) return false;
    mutationLock.current = true;
    setPending(true);
    try {
      if (apiMode) {
        await apiRequest("/menus/" + food.id + "/details", {
          method: "PUT",
          body: JSON.stringify({
            name: edit.name,
            category: edit.category,
            price: edit.price,
            emoji: food.emoji,
            recipe: { lines: edit.lines },
          }),
        });
      } else {
        const updated = applyMenuEdit(food, edit, stock);
        setFoods((current) =>
          current.map((f) => (f.id === food.id ? updated : f)),
        );
        setSelected(updated);
      }
      setApproved(false);
      for (const key of requestKeys.current.keys())
        if (key.startsWith('["plan"')) requestKeys.current.delete(key);
      if (apiMode) {
        try {
          await refreshWorkspace();
        } catch {
          notify(
            "Menu tersimpan, tetapi data terbaru gagal dimuat. Gunakan Coba lagi.",
          );
          return true;
        }
      }
      notify(
        apiMode
          ? "Menu dan resep tersimpan di database."
          : "Menu dan resep demo diperbarui.",
      );
      return true;
    } catch (error) {
      notify(error instanceof Error ? error.message : "Gagal menyimpan menu");
      return false;
    } finally {
      mutationLock.current = false;
      setPending(false);
    }
  }
  async function archiveMenu(food: Food) {
    if (!isAdmin) {
      notify("Tindakan ini hanya untuk pemilik/admin.");
      return false;
    }
    if (mutationLock.current) return false;
    mutationLock.current = true;
    setPending(true);
    try {
      if (apiMode) await apiRequest("/menus/" + food.id, { method: "DELETE" });
      setFoods((current) => current.filter((f) => f.id !== food.id));
      setApproved(false);
      if (apiMode) {
        try {
          await refreshWorkspace();
        } catch {
          notify(
            "Menu diarsipkan, tetapi daftar terbaru gagal dimuat. Gunakan Coba lagi.",
          );
          return true;
        }
      }
      notify("Menu diarsipkan. Riwayat di database tetap tersimpan.");
      return true;
    } catch (error) {
      notify(
        error instanceof Error ? error.message : "Gagal mengarsipkan menu",
      );
      return false;
    } finally {
      mutationLock.current = false;
      setPending(false);
    }
  }
  const [bufferPercent, setBufferPercent] = useState(0);
  const [incoming, setIncoming] = useState<Record<number, number>>({});
  const [planForecastRunId, setPlanForecastRunId] = useState<number>();
  const [savedPlan, setSavedPlan] = useState<SavedPlan | null>(null);
  async function loadSavedPlan(date: string) {
    if (!apiMode) return;
    try {
      const plans = await apiRequest<SavedPlan[]>(
        "/kitchen-plans?businessDate=" + date,
      );
      const plan = plans.find((p) => p.status !== "SUPERSEDED") ?? null;
      setSavedPlan(plan);
      // Open a saved draft (e.g. one a staff member prepared) when nothing has
      // been planned in this session yet; never overwrite portions being edited.
      const snapshotItems = plan?.snapshot?.items;
      if (plan && snapshotItems && foods.every((f) => f.portions === 0)) {
        setFoods((current) =>
          current.map((f) => ({
            ...f,
            portions:
              snapshotItems.find((i) => i.menuId === f.id)?.portions ?? 0,
          })),
        );
        setBufferPercent(plan.snapshot?.bufferPercent ?? 0);
        setIncoming(
          Object.fromEntries(
            (plan.snapshot?.ingredients ?? [])
              .filter((i) => (i.incoming ?? 0) > 0)
              .map((i) => [i.ingredientId, i.incoming as number]),
          ),
        );
        setApproved(plan.status === "APPROVED");
      } else if (!plan && foods.every((f) => f.portions === 0))
        // Fresh plan for this date: start from the outlet's default buffer.
        setBufferPercent(settingsRef.current.defaultBufferPercent);
    } catch {
      setSavedPlan(null);
    }
  }
  /** True when the current portions, buffer and incoming stock are exactly
   *  what the saved plan holds, so it can be approved as it is. */
  function matchesSavedPlan(plan: SavedPlan) {
    const snap = plan.snapshot;
    if (!snap?.items) return false;
    const samePortions =
      snap.items.length === foods.length &&
      foods.every(
        (f) => snap.items!.find((i) => i.menuId === f.id)?.portions === f.portions,
      );
    const savedIncoming = Object.fromEntries(
      (snap.ingredients ?? [])
        .filter((i) => (i.incoming ?? 0) > 0)
        .map((i) => [String(i.ingredientId), i.incoming]),
    );
    const localIncoming = Object.fromEntries(
      Object.entries(incoming).filter(([, q]) => q > 0),
    );
    return (
      samePortions &&
      (snap.bufferPercent ?? 0) === bufferPercent &&
      JSON.stringify(Object.entries(savedIncoming).sort()) ===
        JSON.stringify(Object.entries(localIncoming).sort())
    );
  }
  /** Saves the plan as a draft (any signed-in user). The same content reuses
   *  the same idempotency key, so saving twice does not create two plans. */
  async function postPlan() {
    const items = foods.map((f) => ({ menuId: f.id, portions: f.portions }));
    const incomingLines = Object.entries(incoming)
      .map(([id, quantity]) => ({ ingredientId: Number(id), quantity }))
      .filter((l) => l.ingredientId > 0 && l.quantity > 0)
      .sort((a, b) => a.ingredientId - b.ingredientId);
    const fingerprint = JSON.stringify([
      "plan",
      planDate,
      items,
      bufferPercent,
      incomingLines,
      planForecastRunId ?? null,
    ]);
    const plan = await kitchenApi.post<SavedPlan>("/kitchen-plans", {
      businessDate: planDate,
      items,
      ...(bufferPercent > 0 && { bufferPercent }),
      ...(incomingLines.length && { incoming: incomingLines }),
      ...(planForecastRunId != null && { forecastRunId: planForecastRunId }),
      idempotencyKey: requestKey(fingerprint),
    });
    setSavedPlan(plan);
    return plan;
  }
  async function savePlanDraft() {
    if (!apiMode || approved || mutationLock.current) return;
    mutationLock.current = true;
    setPending(true);
    try {
      await postPlan();
      notify(
        isAdmin
          ? "Draft tersimpan. Setujui saat porsi sudah final."
          : "Draft tersimpan. Pemilik/admin dapat meninjau dan menyetujuinya.",
      );
    } catch (error) {
      notify(error instanceof Error ? error.message : "Gagal menyimpan draft");
    } finally {
      mutationLock.current = false;
      setPending(false);
    }
  }
  async function approvePlan() {
    if (!isAdmin) {
      notify("Tindakan ini hanya untuk pemilik/admin.");
      return false;
    }
    if (approved) {
      for (const key of requestKeys.current.keys())
        if (key.startsWith('["plan"')) requestKeys.current.delete(key);
      setApproved(false);
      return;
    }
    if (!apiMode) {
      setApproved(true);
      notify("Rencana demo disetujui. Tidak ada stok aktual yang berubah.");
      return;
    }
    if (mutationLock.current) return;
    mutationLock.current = true;
    setPending(true);
    try {
      const plan =
        savedPlan?.status === "DRAFT" && matchesSavedPlan(savedPlan)
          ? savedPlan
          : await postPlan();
      const approvedPlan = await kitchenApi.post<SavedPlan>(
        "/kitchen-plans/" + plan.id + "/approve",
        {},
      );
      setSavedPlan(approvedPlan);
      setApproved(true);
      notify("Rencana tersimpan di database. Stok belum dikonsumsi.");
    } catch (error) {
      notify(
        error instanceof Error ? error.message : "Gagal menyetujui rencana",
      );
    } finally {
      mutationLock.current = false;
      setPending(false);
    }
  }
  const total = foods.reduce((a, b) => a + b.portions, 0),
    chicken = foods.reduce((a, b) => a + b.chicken * b.portions, 0),
    rice = foods.reduce((a, b) => a + b.rice * b.portions, 0);
  const requirements = aggregateRequirements(foods, stock);
  const download = () => {
    const rows = [
      "tanggal,menu,estimasi_tersalin,porsi_rencana",
      ...foods.map((f) => `${planDate},"${f.name.replaceAll('"', '""')}",${f.forecast},${f.portions}`),
    ];
    const url = URL.createObjectURL(
      new Blob([rows.join("\n")], { type: "text/csv;charset=utf-8" }),
    );
    const a = document.createElement("a");
    a.href = url;
    a.download = `kitchenflow-rencana-${planDate}${apiMode ? "" : "-demo"}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    notify("Rencana berhasil diekspor");
  };

  return {
    page,
    setPage,
    foods,
    setFoods,
    stock,
    setStock,
    wastes,
    setWastes,
    period,
    setPeriod,
    search,
    setSearch,
    toast,
    setToast,
    modal,
    setModal,
    selected,
    setSelected,
    approved,
    planDate,
    setPlanDate,
    setApproved,
    forecasted,
    setForecasted,
    mobile,
    setMobile,
    notify,
    go,
    total,
    chicken,
    rice,
    download,
    apiMode,
    apiReady,
    apiError,
    pending,
    refreshWorkspace,
    submitApiData,
    saveMenuEdit,
    archiveMenu,
    approvePlan,
    requirements,
    bufferPercent,
    setBufferPercent,
    incoming,
    setIncoming,
    setPlanForecastRunId,
    savedPlan,
    loadSavedPlan,
    savePlanDraft,
    settings,
    setSettings,
  };
}
type WorkspaceState = ReturnType<typeof useWorkspaceState>;
const WorkspaceContext = createContext<WorkspaceState | null>(null);
export function WorkspaceProvider({ children }: { children: ReactNode }) {
  const state = useWorkspaceState();
  return (
    <WorkspaceContext.Provider value={state}>
      {children}
    </WorkspaceContext.Provider>
  );
}
export function useWorkspace() {
  const state = useContext(WorkspaceContext);
  if (!state) throw Error("useWorkspace must be used inside WorkspaceProvider");
  return state;
}
