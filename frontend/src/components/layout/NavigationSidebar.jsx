import { LayoutDashboard, LogOut, Map } from "lucide-react";
import { DEMO_CREDENTIALS } from "../../constants/auth";

export default function NavigationSidebar({ activeView, onNavigate, onLogout, logoutError }) {
  return (
    <aside className="sidebar">
      <div className="brand">
        <span className="brand__mark"><img src="/logo.png" alt="" /></span>
        <div>
          <span className="brand__name">LeafGuard</span>
          <span className="brand__tag">FIELD MONITORING</span>
        </div>
      </div>

      <nav className="nav">
        <p className="nav__label">FIELD MANAGEMENT</p>
        <button
          type="button"
          className={`nav__link ${activeView === "fields" ? "is-active" : ""}`}
          onClick={() => onNavigate("fields")}
        >
          <Map size={18} />
          Field overview
        </button>
        <button
          type="button"
          className={`nav__link ${activeView === "satellite" ? "is-active" : ""}`}
          onClick={() => onNavigate("satellite")}
        >
          <LayoutDashboard size={18} />
          Satellite analysis
        </button>
      </nav>

      {logoutError && <p className="sidebar__error" role="alert">{logoutError}</p>}

      <div className="sidebar__user">
        <p className="sidebar__email">{DEMO_CREDENTIALS.email}</p>
        <button className="sidebar__logout" type="button" onClick={onLogout}>
          <LogOut size={16} />
          Log out
        </button>
      </div>
    </aside>
  );
}