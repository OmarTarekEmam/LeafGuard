import { useState } from "react";

export default function LoginPage({ onLogin, initialError = "" }) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [message, setMessage] = useState(initialError);
  const [busy, setBusy] = useState(false);

  async function submit(event) {
    event.preventDefault();
    setMessage("");
    setBusy(true);
    try {
      const error = await onLogin(email, password);
      if (error) setMessage(error);
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="auth">
      <section className="auth-card">
        <img className="auth-card__logo" src="/logo.png" alt="LeafGuard" />
        <h1 className="auth-card__title">Welcome back</h1>
        <p className="auth-card__subtitle">Log in to your LeafGuard account</p>
        <form className="auth-form" onSubmit={submit}>
          <input className="input" type="email" autoComplete="username" placeholder="Email address"
            aria-label="Email address" value={email} required onChange={(e) => setEmail(e.target.value)} />
          <input className="input" type="password" autoComplete="current-password" placeholder="Password"
            aria-label="Password" value={password} required onChange={(e) => setPassword(e.target.value)} />
          <p className="form-message form-message--error" role="alert">{message}</p>
          <button className="btn btn--primary btn--block" type="submit" disabled={busy}>
            {busy ? "Signing in…" : "Log in"}
          </button>
        </form>
        <p className="login-disclaimer">Contact your administrator to get an account or reset your password.</p>
      </section>
    </main>
  );
}
