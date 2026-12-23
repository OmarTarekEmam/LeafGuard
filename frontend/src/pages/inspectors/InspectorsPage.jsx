import { useEffect, useState } from "react";
import { Search, UserPlus, Users, MapPin } from "lucide-react";
import { assignInspectorFields, createInspector, listInspectors, resetInspectorPassword } from "../../services/api";

function FieldPicker({ fields, selected, onChange }) {
  const [query, setQuery] = useState("");
  const visible = fields.filter((field) => field.name.toLowerCase().includes(query.trim().toLowerCase()));
  function toggle(id) {
    onChange(selected.includes(id) ? selected.filter((value) => value !== id) : [...selected, id]);
  }
  return (
    <fieldset className="ip-picker">
      <legend><MapPin size={16} /> Field access</legend>
      <p>Select the fields this inspector can view and manage.</p>
      {fields.length > 0 ? (
        <>
          <label className="ip-search">
            <Search size={17} />
            <input aria-label="Search fields" placeholder="Search fields" value={query}
              onChange={(event) => setQuery(event.target.value)} />
          </label>
          <div className="ip-picker__tools">
            <span>{selected.length} selected</span>
            <button type="button" onClick={() => onChange([...new Set([...selected, ...visible.map((f) => f.id)])])}>
              Select shown
            </button>
            <button type="button" onClick={() => onChange([])}>Clear</button>
          </div>
          <div className="ip-picker__list">
            {visible.map((field) => (
              <label className={selected.includes(field.id) ? "ip-option is-selected" : "ip-option"} key={field.id}>
                <input type="checkbox" checked={selected.includes(field.id)} onChange={() => toggle(field.id)} />
                <span>{field.name}</span>
              </label>
            ))}
            {!visible.length && <p>No matching fields.</p>}
          </div>
        </>
      ) : <p className="ip-empty">No active fields yet. You can assign fields later.</p>}
    </fieldset>
  );
}

const emptyForm = () => ({ name: "", email: "", password: "", phone: "", fieldIds: [] });

export default function InspectorsPage({ fields }) {
  const [inspectors, setInspectors] = useState([]);
  const [form, setForm] = useState(emptyForm);
  const [editing, setEditing] = useState(null);
  const [selected, setSelected] = useState([]);
  const [resetId, setResetId] = useState(null);
  const [password, setPassword] = useState("");
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    listInspectors().then(setInspectors).catch((err) => setError(err.message));
  }, []);
  async function perform(action, success) {
    setBusy(true);
    setError("");
    setMessage("");
    try {
      await action();
      setMessage(success);
      setInspectors(await listInspectors());
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }
  function submit(event) {
    event.preventDefault();
    perform(async () => {
      await createInspector(form);
      setForm(emptyForm());
    }, "Inspector account created.");
  }
  function saveAssignments(event) {
    event.preventDefault();
    perform(async () => {
      await assignInspectorFields(editing, selected);
      setEditing(null);
    }, "Field assignments saved.");
  }
  function resetPassword(event) {
    event.preventDefault();
    perform(async () => {
      await resetInspectorPassword(resetId, password);
      setResetId(null);
      setPassword("");
    }, "Password reset. Previous sessions were revoked.");
  }
  return (
    <section className="inspector-page">
      <header className="ip-header">
        <span className="ip-eyebrow">FIELD MANAGEMENT</span>
        <h1>Inspectors</h1>
        <p>Create inspector accounts and control their field access.</p>
      </header>
      {error && <p className="ip-alert ip-alert--error" role="alert">{error}</p>}
      {message && <p className="ip-alert" role="status">{message}</p>}
      <div className="ip-layout">
        <form className="ip-card" onSubmit={submit}>
          <div className="ip-card__heading">
            <span className="ip-icon"><UserPlus size={21} /></span>
            <div><h2>Add inspector</h2><p>Set up a new sign-in account.</p></div>
          </div>
          <div className="ip-section">
            <h3>Account details</h3>
            <div className="ip-inputs">
              {[
                ["name", "Full name", "text", "e.g. Sarah Ahmed"],
                ["email", "Email address", "email", "sarah@example.com"],
                ["phone", "Phone (optional)", "tel", "Phone number"],
                ["password", "Initial password", "password", "At least 12 characters"],
              ].map(([key, label, type, placeholder]) => (
                <label key={key}>
                  <span>{label}</span>
                  <input type={type} required={key !== "phone"} placeholder={placeholder}
                    minLength={key === "password" ? 12 : undefined}
                    maxLength={key === "password" ? 128 : undefined}
                    autoComplete={key === "password" ? "new-password" : "off"}
                    value={form[key]} onChange={(e) => setForm({ ...form, [key]: e.target.value })} />
                </label>
              ))}
            </div>
          </div>
          <div className="ip-section">
            <FieldPicker fields={fields} selected={form.fieldIds} onChange={(fieldIds) => setForm({ ...form, fieldIds })} />
          </div>
          <div className="ip-footer">
            <button className="ip-primary" disabled={busy}>Create inspector</button>
          </div>
        </form>
        <div className="ip-card ip-accounts">
          <div className="ip-card__heading">
            <span className="ip-icon"><Users size={21} /></span>
            <div><h2>Inspector accounts</h2><p>{inspectors.length} accounts</p></div>
          </div>
          {!inspectors.length && <p className="ip-empty">No inspectors yet.</p>}
          {inspectors.map((inspector) => (
            <article className="ip-account" key={inspector.inspector_id}>
              <strong>{inspector.name}</strong>
              <p>{inspector.email}</p>
              <span className="ip-badge">{inspector.fieldIds.length} fields</span>
              <div className="ip-actions">
                <button type="button" onClick={() => {
                  setEditing(inspector.inspector_id); setSelected(inspector.fieldIds);
                  setResetId(null); setPassword(""); setMessage(""); setError("");
                }}>Manage fields</button>
                <button type="button" onClick={() => {
                  setResetId(inspector.inspector_id); setPassword(""); setEditing(null);
                  setMessage(""); setError("");
                }}>Reset password</button>
              </div>
            </article>
          ))}
        </div>
      </div>
      {editing !== null && (
        <form className="ip-card ip-edit" onSubmit={saveAssignments}>
          <h2>Manage fields for {inspectors.find((i) => i.inspector_id === editing)?.name}</h2>
          <FieldPicker fields={fields} selected={selected} onChange={setSelected} />
          <div className="ip-actions">
            <button className="ip-primary" disabled={busy}>Save assignments</button>
            <button type="button" onClick={() => setEditing(null)}>Cancel</button>
          </div>
        </form>
      )}
      {resetId !== null && (
        <form className="ip-card ip-edit" onSubmit={resetPassword}>
          <h2>Reset password for {inspectors.find((i) => i.inspector_id === resetId)?.name}</h2>
          <div className="ip-inputs">
            <label><span>New password</span>
              <input type="password" autoComplete="new-password" minLength={12} maxLength={128}
                required value={password} onChange={(e) => setPassword(e.target.value)} />
            </label>
          </div>
          <div className="ip-actions">
            <button className="ip-primary" disabled={busy}>Reset password</button>
            <button type="button" onClick={() => { setResetId(null); setPassword(""); }}>Cancel</button>
          </div>
        </form>
      )}
    </section>
  );
}
