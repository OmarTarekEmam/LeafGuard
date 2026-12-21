export default function SatelliteTopbar({ liveAreaHa, activePass, fieldName }) {
  return (
    <header className="topbar">
      <div className="topbar-title">
        <h1>Satellite analysis</h1>
        <p>{fieldName}</p>
      </div>
      <div className="pass-meta">
        Area: <strong>{liveAreaHa.toFixed(2)} ha</strong>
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