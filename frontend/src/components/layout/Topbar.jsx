export default function Topbar({ liveAreaHa, activePass }) {
  return (
    <header className="topbar">
      <h1>Dashboard</h1>
      <div className="pass-meta">
        Field Area: <strong>{liveAreaHa.toFixed(2)} ha</strong>
        {activePass && (
          <>
            {" "}
            · Pass: <strong>{activePass.date}</strong> ({activePass.dap} DAP)
          </>
        )}
      </div>
    </header>
  );
}