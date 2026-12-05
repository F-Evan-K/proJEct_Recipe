import { useAuth } from "../auth/AuthContext";
import { Bell, Menu } from "lucide-react";
import { useWorkspace } from "../state/WorkspaceContext";
import { lowStock, lowStockMessage } from "../utils/workspace";
export function Header() {
  const { user } = useAuth();
  const { page, mobile, setMobile, notify, apiMode, stock } = useWorkspace();
  const lowCount = lowStock(stock).length;
  return (
    <header className="topbar">
      <div className="breadcrumb">
        <button
          className="mobile-toggle"
          aria-label="Buka navigasi"
          onClick={() => setMobile(!mobile)}
        >
          <Menu size={20} />
        </button>
        Workspace <span>/</span>
        <b>{page}</b>
      </div>
      <div className="top-actions">
        <span className="demo">
          <i />
          {apiMode ? "Local workspace" : "Demo workspace"}
        </span>
        <button
          className="icon-btn"
          aria-label={
            lowCount
              ? `Notifikasi: ${lowCount} bahan di bawah minimum`
              : "Notifikasi"
          }
          onClick={() => notify(lowStockMessage(stock))}
        >
          <Bell size={19} />
          {lowCount > 0 && <i />}
        </button>
        <div className="avatar small" title={user?.name}>
          {user?.name.slice(0, 2).toUpperCase()}
        </div>
      </div>
    </header>
  );
}
