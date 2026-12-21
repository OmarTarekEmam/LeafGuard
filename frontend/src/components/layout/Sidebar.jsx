import { LayoutDashboard, LogOut, Map } from "lucide-react";

export default function Sidebar({ activeView, onNavigate, onLogout, logoutError }) {
  return (
    <aside className="sidebar">
      <div className="brand">
        <span className="brand__mark"><img src="/logo.svg" alt="" /></span>
        <div>
          <span className="brand__name">LeafGuard</span>
          <span className="brand__tag">FIELD MONITORING</span>
        </div>
      </div>

      <nav className="nav">
        <p className="nav__label">MONITOR</p>
        <button
          type="button"
          className={`nav__link ${activeView === "fields" ? "is-active" : ""}`}
          onClick={() => onNavigate("fields")}
        >
          <Map size={18} />
          My fields
        </button>
        <button
          type="button"
          className={`nav__link ${activeView === "satellite" ? "is-active" : ""}`}
          onClick={() => onNavigate("satellite")}
        >
          <LayoutDashboard size={18} />
          Satellite
        </button>
        <button
          type="button"
          className="nav__link nav__link--logout"
          onClick={onLogout}
          aria-label="Log out"
          title="Log out"
        >
          <LogOut size={18} />
          <span>Log out</span>
        </button>
      </nav>

      {logoutError && <p className="sidebar__error" role="alert">{logoutError}</p>}

      <div className="sidebar__user">
        <p className="sidebar__status">Signed in · Static demo account</p>
      </div>
    </aside>
  );
}