import { useState, type FormEvent, type ReactNode } from "react";
import { Link, useLocation, useNavigate, useSearchParams } from "react-router";
import { Eye, EyeOff, MailCheck } from "lucide-react";
import { api } from "../api/client";
import { useAuth } from "../auth/AuthContext";
import { useFeedback } from "../components/Feedback";
import { Field, FormError } from "../components/ui";
import { useDocumentTitle } from "../lib/hooks";

function AuthShell({ title, subtitle, children, foot }: { title: string; subtitle?: ReactNode; children: ReactNode; foot?: ReactNode }) {
  useDocumentTitle(title);
  return (
    <div className="auth">
      <div className="auth__card">
        <h1 className="auth__title">{title}</h1>
        {subtitle && <p className="auth__subtitle">{subtitle}</p>}
        {children}
      </div>
      {foot && <p className="auth__foot">{foot}</p>}
    </div>
  );
}

function PasswordField({
  label = "Password",
  value,
  onChange,
  autoComplete,
  aside,
  hint,
}: {
  label?: string;
  value: string;
  onChange: (v: string) => void;
  autoComplete: string;
  aside?: ReactNode;
  hint?: string;
}) {
  const [show, setShow] = useState(false);
  return (
    <div className="password-field">
      <Field
        label={label}
        type={show ? "text" : "password"}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        autoComplete={autoComplete}
        required
        aside={aside}
        hint={hint}
      />
      <button
        type="button"
        className="password-field__toggle icon-btn icon-btn--sm"
        aria-label={show ? "Hide password" : "Show password"}
        onClick={() => setShow((s) => !s)}
      >
        {show ? <EyeOff size={16} /> : <Eye size={16} />}
      </button>
    </div>
  );
}

function useSubmit() {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  const run = (fn: () => Promise<void>) => async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(undefined);
    try {
      await fn();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  };
  return { busy, error, run };
}

export function Login() {
  const { login } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const { toast } = useFeedback();
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const { busy, error, run } = useSubmit();
  const from = (location.state as { from?: string } | null)?.from ?? "/";

  return (
    <AuthShell
      title="Welcome back"
      subtitle="Sign in to write, comment and manage your stories."
      foot={
        <>
          New here? <Link to="/signup">Create an account</Link>
        </>
      }
    >
      <form
        className="form"
        onSubmit={run(async () => {
          await login(username.trim(), password);
          toast(`Signed in as ${username.trim()}`);
          navigate(from, { replace: true });
        })}
      >
        <Field label="Username" value={username} onChange={(e) => setUsername(e.target.value)} autoComplete="username" required autoFocus />
        <PasswordField
          value={password}
          onChange={setPassword}
          autoComplete="current-password"
          aside={
            <Link to="/forgot-password" className="small">
              Forgot?
            </Link>
          }
        />
        <FormError message={error} />
        <button className="btn btn--primary btn--block" disabled={busy}>
          {busy ? "Signing in…" : "Sign in"}
        </button>
      </form>
    </AuthShell>
  );
}

export function Signup() {
  const { login } = useAuth();
  const navigate = useNavigate();
  const { toast } = useFeedback();
  const [form, setForm] = useState({ username: "", email: "", password: "" });
  const { busy, error, run } = useSubmit();
  const set = (k: keyof typeof form) => (v: string) => setForm((f) => ({ ...f, [k]: v }));

  return (
    <AuthShell
      title="Start writing"
      subtitle="Create a free account to publish stories and join the conversation."
      foot={
        <>
          Already have an account? <Link to="/login">Sign in</Link>
        </>
      }
    >
      <form
        className="form"
        onSubmit={run(async () => {
          await api.signup({ ...form, username: form.username.trim() });
          await login(form.username.trim(), form.password);
          toast("Welcome aboard! Your account is ready.");
          navigate("/dashboard?tab=profile");
        })}
      >
        <Field
          label="Username"
          value={form.username}
          onChange={(e) => set("username")(e.target.value)}
          autoComplete="username"
          pattern="[\w.@+\-]+"
          title="Letters, digits and @ . + - _ only"
          maxLength={150}
          required
          autoFocus
        />
        <Field label="Email" type="email" value={form.email} onChange={(e) => set("email")(e.target.value)} autoComplete="email" required />
        <PasswordField value={form.password} onChange={set("password")} autoComplete="new-password" hint="At least 8 characters. Avoid common passwords." />
        <FormError message={error} />
        <button className="btn btn--primary btn--block" disabled={busy}>
          {busy ? "Creating account…" : "Create account"}
        </button>
      </form>
    </AuthShell>
  );
}

export function ForgotPassword() {
  const [email, setEmail] = useState("");
  const [sent, setSent] = useState<{ token?: string }>();
  const { busy, error, run } = useSubmit();

  if (sent)
    return (
      <AuthShell title="Check your inbox" foot={<Link to="/login">Back to sign in</Link>}>
        <div className="notice">
          <MailCheck size={22} />
          <p>
            If an account exists for <strong>{email}</strong>, we've sent a reset code. It expires in one hour.
          </p>
        </div>
        {sent.token && (
          <div className="callout callout--dev">
            <strong>Development mode:</strong> the server returned the reset token directly because no mail server is
            configured.
            <Link className="btn btn--ghost btn--sm" to={`/reset-password?token=${encodeURIComponent(sent.token)}`}>
              Continue to reset
            </Link>
          </div>
        )}
        <Link className="btn btn--primary btn--block" to="/reset-password">
          I have a reset code
        </Link>
      </AuthShell>
    );

  return (
    <AuthShell
      title="Reset your password"
      subtitle="Enter the email on your account and we'll send you a reset code."
      foot={
        <>
          Remembered it? <Link to="/login">Sign in</Link>
        </>
      }
    >
      <form
        className="form"
        onSubmit={run(async () => {
          const res = await api.requestPasswordReset(email.trim());
          setSent({ token: res.token });
        })}
      >
        <Field label="Email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" required autoFocus />
        <FormError message={error} />
        <button className="btn btn--primary btn--block" disabled={busy}>
          {busy ? "Sending…" : "Send reset code"}
        </button>
      </form>
    </AuthShell>
  );
}

export function ResetPassword() {
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const { toast } = useFeedback();
  const [token, setToken] = useState(params.get("token") ?? "");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const { busy, error, run } = useSubmit();

  return (
    <AuthShell title="Choose a new password" foot={<Link to="/login">Back to sign in</Link>}>
      <form
        className="form"
        onSubmit={run(async () => {
          if (password !== confirm) throw new Error("Passwords don't match.");
          await api.confirmPasswordReset(token.trim(), password);
          toast("Password updated — sign in with your new password");
          navigate("/login");
        })}
      >
        <Field label="Reset code" value={token} onChange={(e) => setToken(e.target.value)} autoComplete="one-time-code" required />
        <PasswordField label="New password" value={password} onChange={setPassword} autoComplete="new-password" />
        <PasswordField label="Confirm new password" value={confirm} onChange={setConfirm} autoComplete="new-password" />
        <FormError message={error} />
        <button className="btn btn--primary btn--block" disabled={busy}>
          {busy ? "Updating…" : "Update password"}
        </button>
      </form>
    </AuthShell>
  );
}
