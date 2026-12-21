import { useState } from "react";
import { DEMO_CREDENTIALS } from "../../constants/auth";
import { showErrorAlert } from "../../utils/sweetAlert";

export default function LoginPage({ onLogin }) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");

  const handleSubmit = async (event) => {
    event.preventDefault();
    if (!email.trim()) {
      await showErrorAlert("Email required", "Enter your username or email address.");
      return;
    }
    if (!password) {
      await showErrorAlert("Password required", "Enter your password.");
      return;
    }

    const error = await onLogin(email, password);
    if (error) await showErrorAlert("Login failed", error);
  };

  return (
    <main className="login-page">
      <section className="login-card" aria-labelledby="login-title">
        <img className="login-logo" src="/logo.png" alt="" />
        <p className="login-eyebrow">LEAFGUARD FIELD MONITORING</p>
        <h1 className="login-title" id="login-title">Welcome back</h1>
        <p className="login-subtitle">Log in to continue to your fields.</p>

        <form className="login-form" onSubmit={handleSubmit} noValidate>
          <label className="login-label" htmlFor="login-email">Email address</label>
          <input
            id="login-email"
            className="login-input"
            type="email"
            autoComplete="username"
            placeholder="Email address"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
          />

          <label className="login-label" htmlFor="login-password">Password</label>
          <input
            id="login-password"
            className="login-input"
            type="password"
            autoComplete="current-password"
            placeholder="Password"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
          />

          <button className="login-submit" type="submit">Log in</button>
        </form>

        <aside className="login-demo" aria-label="Demo login credentials">
          <strong>Demo account</strong>
          <span>{DEMO_CREDENTIALS.email}</span>
          <span>{DEMO_CREDENTIALS.password}</span>
        </aside>
        <p className="login-disclaimer">Demo access only. This static login is not production authentication.</p>
      </section>
    </main>
  );
}
