import { useId, type InputHTMLAttributes, type ReactNode, type TextareaHTMLAttributes } from "react";
import { Link } from "react-router";
import { mediaUrl } from "../api/client";

const AVATAR_TONES = ["#c2502e", "#3a6b5c", "#5b5ea6", "#a0712b", "#8a4f7d", "#2f6690"];

export function Avatar({
  user,
  size = 32,
}: {
  user: { username: string; avatar: string | null };
  size?: number;
}) {
  const src = mediaUrl(user.avatar);
  const style = { width: size, height: size, fontSize: Math.round(size * 0.42) };
  if (src) return <img className="avatar" src={src} alt="" style={style} loading="lazy" />;
  const tone = AVATAR_TONES[[...user.username].reduce((a, c) => a + c.charCodeAt(0), 0) % AVATAR_TONES.length];
  return (
    <span className="avatar avatar--initials" style={{ ...style, background: tone }} aria-hidden="true">
      {user.username.slice(0, 1).toUpperCase()}
    </span>
  );
}

export function Spinner({ label = "Loading" }: { label?: string }) {
  return (
    <div className="spinner" role="status">
      <span className="spinner__dot" />
      <span className="spinner__dot" />
      <span className="spinner__dot" />
      <span className="sr-only">{label}</span>
    </div>
  );
}

export function EmptyState({
  icon,
  title,
  children,
  action,
}: {
  icon?: ReactNode;
  title: string;
  children?: ReactNode;
  action?: ReactNode;
}) {
  return (
    <div className="empty">
      {icon && <div className="empty__icon">{icon}</div>}
      <h3 className="empty__title">{title}</h3>
      {children && <p className="empty__body">{children}</p>}
      {action}
    </div>
  );
}

export function ErrorState({ error, onRetry }: { error: Error; onRetry?: () => void }) {
  return (
    <div className="empty empty--error">
      <h3 className="empty__title">Something went wrong</h3>
      <p className="empty__body">{error.message}</p>
      {onRetry && (
        <button className="btn btn--ghost" onClick={onRetry}>
          Try again
        </button>
      )}
    </div>
  );
}

type FieldProps = {
  label: string;
  hint?: ReactNode;
  error?: string;
  aside?: ReactNode;
};

export function Field({
  label,
  hint,
  error,
  aside,
  ...input
}: FieldProps & InputHTMLAttributes<HTMLInputElement>) {
  const id = useId();
  return (
    <div className="field">
      <div className="field__top">
        <label htmlFor={id} className="field__label">
          {label}
        </label>
        {aside}
      </div>
      <input id={id} className="input" aria-invalid={!!error} {...input} />
      {error ? <p className="field__error">{error}</p> : hint && <p className="field__hint">{hint}</p>}
    </div>
  );
}

export function TextArea({ label, hint, ...input }: FieldProps & TextareaHTMLAttributes<HTMLTextAreaElement>) {
  const id = useId();
  return (
    <div className="field">
      <label htmlFor={id} className="field__label">
        {label}
      </label>
      <textarea id={id} className="input input--area" {...input} />
      {hint && <p className="field__hint">{hint}</p>}
    </div>
  );
}

export function FormError({ message }: { message?: string }) {
  if (!message) return null;
  return (
    <div className="form-error" role="alert">
      {message}
    </div>
  );
}

export function TagLink({ tag }: { tag: string }) {
  return (
    <Link className="tag" to={`/?tag=${encodeURIComponent(tag)}`}>
      #{tag}
    </Link>
  );
}
