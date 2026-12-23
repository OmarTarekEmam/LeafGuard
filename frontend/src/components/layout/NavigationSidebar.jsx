import { useState } from "react";
import { LayoutDashboard, LogOut, Map, Menu, Users, X } from "lucide-react";

export default function NavigationSidebar({ activeView, onNavigate, onLogout, logoutError, user }) {
  const [menuOpen, setMenuOpen] = useState(false);
  function navigate(view) {
    setMenuOpen(false);
    onNavigate(view);
  }
  return (
    <aside className="sidebar lg-sidebar">
      <div className="lg-sidebar__inner">
        <div className="lg-sidebar__header">
          <div className="brand">
            <span className="brand__mark"><img src="/logo.png" alt="" /></span>
            <div>
              <span className="brand__name">LeafGuard</span>
              <span className="brand__tag">FIELD MONITORING</span>
            </div>
          </div>
          <button type="button" className="lg-sidebar__toggle" aria-label={menuOpen ? "Close menu" : "Open menu"}
            aria-expanded={menuOpen} aria-controls="leafguard-navigation" onClick={() => setMenuOpen(!menuOpen)}>
            {menuOpen ? <X size={22} /> : <Menu size={22} />}
          </button>
        </div>
        <div id="leafguard-navigation" className={`lg-sidebar__body ${menuOpen ? "is-open" : ""}`}>
          <nav className="nav" aria-label="Main navigation">
            <p className="nav__label">FIELD MANAGEMENT</p>
            {[
              ["fields", "Field overview", Map],
              ...(user.role === "admin" ? [["inspectors", "Inspectors", Users]] : []),
              ["satellite", "Satellite analysis", LayoutDashboard],
            ].map(([view, label, Icon]) => (
              <button key={view} type="button" className={`nav__link ${activeView === view ? "is-active" : ""}`}
                aria-current={activeView === view ? "page" : undefined} onClick={() => navigate(view)}>
                <Icon size={18} /> <span>{label}</span>
              </button>
            ))}
          </nav>
          {logoutError && <p className="sidebar__error" role="alert">{logoutError}</p>}
          <div className="sidebar__user">
            <p className="sidebar__email" title={user.email}>{user.email}</p>
            <button className="sidebar__logout" type="button" onClick={onLogout}>
              <LogOut size={16} /> Log out
            </button>
          </div>
        </div>
      </div>
    </aside>
  );
}
