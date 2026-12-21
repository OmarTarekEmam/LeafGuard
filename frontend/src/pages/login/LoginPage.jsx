import { useState } from "react";
import { ArrowLeft, Lock } from "lucide-react";
import { DEMO_CREDENTIALS } from "../../constants/auth";

export default function LoginPage({ onLogin }) {
  const [view, setView] = useState("login");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [message, setMessage] = useState("");
  const [forgotEmail, setForgotEmail] = useState("");
  const [forgotMessage, setForgotMessage] = useState("");

  const submitLogin = async (nextEmail, nextPassword) => {
    setMessage("");
    if (!nextEmail.trim()) {
      setMessage("Enter your email address.");
      return;
    }
    if (!nextPassword) {
      setMessage("Enter your password.");
      return;
    }

    const error = await onLogin(nextEmail, nextPassword);
    if (error) setMessage(error);
  };

  const handleSubmit = (event) => {
    event.preventDefault();
    submitLogin(email, password);
  };

  const handleForgot = (event) => {
    event.preventDefault();
    const address = forgotEmail.trim();
    if (!address || !address.includes("@")) {
      setForgotMessage("Enter a valid email address, like name@example.com.");
      return;
    }
    setForgotMessage(
      `This demo does not send reset emails. Sign in with ${DEMO_CREDENTIALS.email}.`
    );
  };

  if (view === "forgot") {
    return (
      <main className="auth">
        <section className="auth-card auth-card--narrow">
          <img className="auth-card__logo" src="/logo.png" alt="LeafGuard" />
          <div className="auth-card__icon" aria-hidden="true">
            <Lock size={26} />
          </div>
          <h1 className="auth-card__title">Forgot your password?</h1>
          <p className="auth-card__text">
            Enter your email and we’ll send you a verification code to reset it.
          </p>
          <form className="auth-form" onSubmit={handleForgot} noValidate>
            <label className="field">
              <span className="field__label">Email address</span>
              <input
                className="input"
                type="email"
                autoComplete="email"
                value={forgotEmail}
                onChange={(event) => {
                  setForgotEmail(event.target.value);
                  setForgotMessage("");
                }}
              />
            </label>
            <p
              className={`form-message ${forgotMessage.startsWith("This demo") ? "form-message--success" : "form-message--error"}`}
              role="status"
            >
              {forgotMessage}
            </p>
            <button className="btn btn--primary btn--block" type="submit">Send code</button>
          </form>
          <button type="button" className="auth-back" onClick={() => setView("login")}>
            <ArrowLeft size={16} />
            Back to login
          </button>
        </section>
      </main>
    );
  }

  return (
    <main className="auth">
      <section className="auth-card">
        <img className="auth-card__logo" src="/logo.png" alt="LeafGuard" />
        <h1 className="auth-card__title">Welcome back</h1>
        <p className="auth-card__subtitle">Log in to your account</p>

        <form className="auth-form" onSubmit={handleSubmit} noValidate>
          <input
            className="input"
            type="email"
            autoComplete="username"
            placeholder="Email address"
            aria-label="Email address"
            aria-invalid={Boolean(message)}
            value={email}
            onChange={(event) => {
              setEmail(event.target.value);
              setMessage("");
            }}
          />
          <input
            className="input"
            type="password"
            autoComplete="current-password"
            placeholder="Password"
            aria-label="Password"
            aria-invalid={Boolean(message)}
            value={password}
            onChange={(event) => {
              setPassword(event.target.value);
              setMessage("");
            }}
          />
          <button type="button" className="auth-form__link" onClick={() => setView("forgot")}>
            Forgot password?
          </button>
          <p className="form-message form-message--error" role="alert">{message}</p>
          <button className="btn btn--primary btn--block" type="submit">Log in</button>
          <p className="auth-divider">or</p>
          <button
            className="btn btn--light btn--block"
            type="button"
            onClick={() => "submitLogin(DEMO_CREDENTIALS.email, DEMO_CREDENTIALS.password)"}
          >
            Continue with Google
          </button>
        </form>
        <p className="login-disclaimer">
          Demo access: {DEMO_CREDENTIALS.email} · {DEMO_CREDENTIALS.password}
        </p>
      </section>
    </main>
  );
}
