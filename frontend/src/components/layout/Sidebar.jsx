import { Sprout, LayoutDashboard } from "lucide-react";

export default function Sidebar() {
  return (
    <aside className="sidemenu">
      <div className="brand">
        <Sprout size={24} className="brand-icon" />
        <span>LeafGuard</span>
      </div>

      <nav className="nav-list">
        <button type="button" className="nav-item active">
          <LayoutDashboard size={18} />
          <span>Dashboard</span>
        </button>
      </nav>

      <div className="sidebar-footer">
        <div className="api-pill">
          <span className="dot-online" />
          Sentinel-2 L2A Live
        </div>
        <p className="hint-text">
          Potato spectral screening &amp; LeafGuard IoT placement
        </p>
      </div>
    </aside>
  );
}