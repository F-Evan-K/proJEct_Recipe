import { useRef, useState } from "react";
import { useAuth } from "../auth/AuthContext";
import { HelpDialog } from "./HelpDialog";
import { Users, LogOut, Settings } from "lucide-react";
import {
  LayoutDashboard,
  Package,
  UtensilsCrossed,
  ChartNoAxesCombined,
  ClipboardList,
  Leaf,
  ArrowUpRight,
  ChevronDown,
  ChefHat,
  CircleHelp,
} from "lucide-react";
import { useWorkspace } from "../state/WorkspaceContext";
import { pages } from "../data/navigation";
const icons = [
  LayoutDashboard,
  Package,
  UtensilsCrossed,
  ChartNoAxesCombined,
  ClipboardList,
  Leaf,
  Users,
  Settings,
];
export function Sidebar() {
  const { user, isAdmin, logout, busy, error } = useAuth();
  const { page, mobile, go, notify, settings } = useWorkspace();
  const [help, setHelp] = useState(false);
  const helpButton = useRef<HTMLButtonElement>(null);
  return (
    <aside className={mobile ? "sidebar open" : "sidebar"}>
      <a className="brand" onClick={() => go("Dashboard")}>
        <span className="brand-icon">
          <ChefHat size={25} />
        </span>
        <div>
          kitchenflow<span>by proJEct_Recipe</span>
        </div>
      </a>
      <button
        className="workspace"
        onClick={() =>
          notify(
            "KitchenFlow memakai satu outlet: " +
              settings.outletName +
              ". Ubah namanya di Pengaturan.",
          )
        }
      >
        <span className="outlet">
          {settings.outletName.trim().charAt(0).toUpperCase() || "D"}
        </span>
        <span className="workspace-name" title={settings.outletName + " · " + settings.location}>
          {settings.outletName}
          <small>
            {settings.location} · {settings.outletCode}
          </small>
        </span>
        <ChevronDown size={15} />
      </button>
      <div className="nav-label">WORKSPACE</div>
      <nav>
        {pages
          .filter((p) => p !== "Kelola Akun" || isAdmin)
          .map((p) => {
            const Icon = icons[pages.indexOf(p)];
            return (
              <button
                key={p}
                className={p === page ? "active" : ""}
                onClick={() => go(p)}
              >
                <Icon size={19} />
                {p}
                {p === "AI Forecasting" && <span className="tiny">AI</span>}
              </button>
            );
          })}
      </nav>
      <div className="side-bottom">
        <div className="side-promo">
          <span className="mini-leaf">
            <Leaf size={18} />
          </span>
          <b>Less waste. More possibility.</b>
          <p>Langkah kecil untuk dapur yang lebih berkelanjutan.</p>
          <span>
            Cook smarter, every day <ArrowUpRight size={13} />
          </span>
        </div>
        <button
          className="help"
          ref={helpButton}
          aria-haspopup="dialog"
          onClick={() => setHelp(true)}
        >
          <CircleHelp size={18} /> Pusat bantuan <ArrowUpRight size={14} />
        </button>
        {error && (
          <p className="editor-error" role="alert">
            {error}
          </p>
        )}
        <div className="profile">
          <div className="avatar">{user?.name.slice(0, 2).toUpperCase()}</div>
          <div className="profile-name" title={user?.name}>
            {user?.name}
            <small>{isAdmin ? "Pemilik / Admin" : "Staf"}</small>
          </div>
          <button
            className="icon-btn"
            aria-label="Keluar akun"
            disabled={busy}
            onClick={() => void logout()}
          >
            <LogOut size={16} />
          </button>
        </div>
      </div>
      {help && <HelpDialog
          onClose={() => {
            setHelp(false);
            helpButton.current?.focus();
          }}
        />}
    </aside>
  );
}
