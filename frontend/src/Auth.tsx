import { FormEvent, useEffect, useState } from "react";
import {
  ArrowRight,
  Landmark,
  LockKeyhole,
  Mail,
  ShieldCheck,
  UserRound,
} from "lucide-react";
import { supabase, supabaseConfigured } from "./supabase";

type Mode = "login" | "register" | "forgot" | "reset";
export default function Auth() {
  const path = location.pathname;
  const initial: Mode = path.includes("reset-password")
    ? "reset"
    : path.includes("register")
    ? "register"
    : path.includes("forgot")
      ? "forgot"
      : "login";
  const [mode, setMode] = useState<Mode>(initial),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(""),
    [notice, setNotice] = useState("");
  useEffect(() => {
    supabase?.auth.getSession().then(({ data }) => {
      if (data.session && mode !== "reset") location.replace("/dashboard");
    });
  }, [mode]);
  function navigate(next: Mode) {
    setMode(next);
    setError("");
    setNotice("");
    history.pushState(
      {},
      "",
      next === "login"
        ? "/login"
        : next === "register"
          ? "/register"
          : next === "forgot"
            ? "/forgot-password"
            : "/reset-password",
    );
  }
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!supabase) {
      setError(
        "Supabase is not configured yet. Add the project URL and anon key to frontend/.env.",
      );
      return;
    }
    setBusy(true);
    setError("");
    setNotice("");
    const form = new FormData(event.currentTarget);
    const email = String(form.get("email") || "");
    const password = String(form.get("password") || "");
    try {
      if (mode === "reset") {
        const { error } = await supabase.auth.updateUser({ password });
        if (error) throw error;
        setNotice("Your password has been updated. Redirecting to your account…");
        setTimeout(() => location.replace("/dashboard"), 1200);
      } else if (mode === "register") {
        const { data, error } = await supabase.auth.signUp({
          email,
          password,
          options: {
            data: { full_name: String(form.get("name")) },
            emailRedirectTo: `${location.origin}/dashboard`,
          },
        });
        if (error) throw error;
        if (data.user?.identities?.length === 0) {
          setNotice(
            "An account may already exist for this email. Sign in or use password recovery instead.",
          );
        } else {
          setNotice(
            "Registration completed. You can now sign in with the email and password you chose.",
          );
        }
      } else if (mode === "forgot") {
        const { error } = await supabase.auth.resetPasswordForEmail(email, {
          redirectTo: `${location.origin}/reset-password`,
        });
        if (error) throw error;
        setNotice("If the account exists, a recovery email has been sent.");
      } else {
        const { error } = await supabase.auth.signInWithPassword({
          email,
          password,
        });
        if (error) throw error;
        location.replace("/dashboard");
      }
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="auth-page">
      <section className="auth-story">
        <a className="bank-brand" href="/">
          <span>
            <Landmark />
          </span>{" "}
          Northstar Bank
        </a>
        <div>
          <p className="eyebrow">INTELLIGENT DIGITAL BANKING</p>
          <h1>
            Bank confidently.
            <br />
            Get help instantly.
          </h1>
          <p className="story-copy">
            Secure demo banking with an evidence-driven support agent and a real
            human escalation path.
          </p>
          <div className="trust-list">
            <span>
              <ShieldCheck /> Customer data isolation
            </span>
            <span>
              <LockKeyhole /> Supabase authentication
            </span>
            <span>
              <UserRound /> Human support when needed
            </span>
          </div>
        </div>
        <small>
          Simulated banking environment. No real money is processed.
        </small>
      </section>
      <section className="auth-panel">
        <div className="auth-card">
          <p className="eyebrow">
            {mode === "register"
              ? "CREATE YOUR ACCOUNT"
              : mode === "forgot"
                ? "ACCOUNT RECOVERY"
                : mode === "reset"
                  ? "CHOOSE A NEW PASSWORD"
                  : "WELCOME BACK"}
          </p>
          <h2>
            {mode === "register"
              ? "Start banking"
              : mode === "forgot"
                ? "Reset your password"
                : mode === "reset"
                  ? "Secure your account"
                  : "Sign in to your account"}
          </h2>
          <p>
            {mode === "register"
              ? "Your identity will be secured by Supabase Auth."
              : mode === "forgot"
                ? "We will send a secure recovery link."
                : mode === "reset"
                  ? "Enter a new password for your authenticated recovery session."
                  : "Access your accounts, cards and support."}
          </p>
          {!supabaseConfigured && (
            <div className="config-warning">
              <strong>Supabase setup required</strong>
              <span>
                Add your project URL and anon key to enable authentication.
              </span>
            </div>
          )}
          {error && <div className="form-error">{error}</div>}
          {notice && <div className="form-notice">{notice}</div>}
          <form onSubmit={submit}>
            {mode === "register" && (
              <label>
                Full name
                <input
                  name="name"
                  required
                  minLength={2}
                  placeholder="Your full name"
                />
              </label>
            )}
            {mode !== "reset" && (
              <label>
                Email address
                <div className="input-icon">
                  <Mail />
                  <input
                    name="email"
                    type="email"
                    required
                    placeholder="you@example.com"
                  />
                </div>
              </label>
            )}
            {mode !== "forgot" && (
              <label>
                Password
                <div className="input-icon">
                  <LockKeyhole />
                  <input
                    name="password"
                    type="password"
                    required
                    minLength={8}
                    placeholder="At least 8 characters"
                  />
                </div>
              </label>
            )}
            {mode === "login" && (
              <button
                className="text-button"
                type="button"
                onClick={() => navigate("forgot")}
              >
                Forgot password?
              </button>
            )}
            <button className="primary-button" disabled={busy}>
              {busy
                ? "Please wait…"
                : mode === "reset"
                  ? "Update password"
                  : mode === "register"
                  ? "Create account"
                  : mode === "forgot"
                    ? "Send recovery link"
                    : "Sign in"}
              <ArrowRight />
            </button>
          </form>
          <div className="auth-switch">
            {mode === "login" ? (
              <>
                New to Northstar?{" "}
                <button onClick={() => navigate("register")}>
                  Create an account
                </button>
              </>
            ) : (
              <>
                Already registered?{" "}
                <button onClick={() => navigate("login")}>Sign in</button>
              </>
            )}
          </div>
        </div>
      </section>
    </div>
  );
}
