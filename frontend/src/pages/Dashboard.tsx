import { useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router";
import { Camera, ExternalLink, FileText, LogOut, Pencil, Trash2 } from "lucide-react";
import { api } from "../api/client";
import type { Article } from "../api/types";
import { useAuth } from "../auth/AuthContext";
import { useFeedback } from "../components/Feedback";
import { Avatar, EmptyState, ErrorState, Field, FormError, Spinner, TextArea } from "../components/ui";
import { formatDate, plural, readingTime } from "../lib/format";
import { useAsync, useDocumentTitle } from "../lib/hooks";

const TABS = [
  { id: "stories", label: "Stories" },
  { id: "profile", label: "Profile" },
  { id: "security", label: "Security" },
] as const;
type Tab = (typeof TABS)[number]["id"];

export default function Dashboard() {
  const [params, setParams] = useSearchParams();
  const tab = (TABS.find((t) => t.id === params.get("tab"))?.id ?? "stories") as Tab;
  const { me } = useAuth();
  useDocumentTitle("Dashboard");
  if (!me) return null;

  return (
    <div className="page">
      <header className="page-head">
        <div>
          <h1 className="page-title">My stories</h1>
          <p className="page-desc">Manage your stories, profile and account.</p>
        </div>
        <SignOutButton />
      </header>

      <div className="tabs tabs--page" role="tablist">
        {TABS.map((t) => (
          <button
            key={t.id}
            role="tab"
            aria-selected={tab === t.id}
            className="tabs__tab"
            onClick={() => setParams(t.id === "stories" ? {} : { tab: t.id })}
          >
            {t.label}
          </button>
        ))}
      </div>

      {tab === "stories" && <MyStories />}
      {tab === "profile" && <ProfileSettings />}
      {tab === "security" && <SecuritySettings />}
    </div>
  );
}

/** Mobile only: the sidebar (which has sign out) is hidden on small screens. */
function SignOutButton() {
  const { logout } = useAuth();
  const { toast } = useFeedback();
  const navigate = useNavigate();
  return (
    <button
      className="btn btn--ghost btn--sm show-sm"
      onClick={async () => {
        await logout();
        toast("You've been signed out");
        navigate("/");
      }}
    >
      <LogOut size={15} /> Sign out
    </button>
  );
}

function MyStories() {
  const { me } = useAuth();
  const { confirm, toast } = useFeedback();
  const [filter, setFilter] = useState<"published" | "draft">("published");
  const { data, error, loading, reload, setData } = useAsync(
    () => api.articles({ author: me!.username, status: filter, sort: "newest", limit: 100 }),
    [filter, me?.username],
  );

  const remove = async (a: Article) => {
    const ok = await confirm({
      title: `Delete “${a.title}”?`,
      body: "This can't be undone.",
      confirmLabel: "Delete",
      danger: true,
    });
    if (!ok) return;
    try {
      await api.deleteArticle(a.id);
      setData((d) => ({ items: d!.items.filter((x) => x.id !== a.id), total: d!.total - 1 }));
      toast("Story deleted");
    } catch (e) {
      toast((e as Error).message, "error");
    }
  };

  return (
    <section>
      <div className="segmented segmented--inline" role="radiogroup" aria-label="Filter stories">
        {(["published", "draft"] as const).map((s) => (
          <button key={s} role="radio" aria-checked={filter === s} className="segmented__opt" onClick={() => setFilter(s)}>
            {s === "published" ? "Published" : "Drafts"}
          </button>
        ))}
      </div>

      {loading ? (
        <Spinner />
      ) : error ? (
        <ErrorState error={error} onRetry={reload} />
      ) : !data || data.items.length === 0 ? (
        <EmptyState
          icon={<FileText size={24} />}
          title={filter === "draft" ? "No drafts" : "Nothing published yet"}
          action={
            <Link to="/write" className="btn btn--primary">
              Start writing
            </Link>
          }
        >
          {filter === "draft" ? "Drafts you save will show up here." : "Your published stories will show up here."}
        </EmptyState>
      ) : (
        <>
          <p className="muted small">{plural(data.total, filter === "draft" ? "draft" : "story", filter === "draft" ? "drafts" : "stories")}</p>
          <ul className="story-list">
            {data.items.map((a) => (
              <li key={a.id} className="story-row">
                <div className="story-row__main">
                  <Link to={`/articles/${a.id}`} className="story-row__title">
                    {a.title}
                  </Link>
                  <p className="muted small">
                    {formatDate(a.published_date)} · {readingTime(a.content)} · {plural(a.comment_count, "response")}
                    {a.categories.length > 0 && <> · {a.categories.map((c) => c.name).join(", ")}</>}
                  </p>
                </div>
                <div className="story-row__actions">
                  <Link className="icon-btn" to={`/articles/${a.id}`} aria-label="View">
                    <ExternalLink size={17} />
                  </Link>
                  <Link className="icon-btn" to={`/articles/${a.id}/edit`} aria-label="Edit">
                    <Pencil size={17} />
                  </Link>
                  <button className="icon-btn icon-btn--danger" aria-label="Delete" onClick={() => remove(a)}>
                    <Trash2 size={17} />
                  </button>
                </div>
              </li>
            ))}
          </ul>
        </>
      )}
    </section>
  );
}

function ProfileSettings() {
  const { me, setMe } = useAuth();
  const { toast } = useFeedback();
  const [form, setForm] = useState({
    first_name: me!.first_name,
    last_name: me!.last_name,
    email: me!.email,
    bio: me!.bio,
    website: me!.website,
  });
  const [busy, setBusy] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string>();
  const set = (k: keyof typeof form) => (e: { target: { value: string } }) => setForm((f) => ({ ...f, [k]: e.target.value }));

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(undefined);
    try {
      setMe(await api.updateMe(form));
      toast("Profile saved");
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const upload = async (file: File) => {
    setUploading(true);
    try {
      setMe(await api.uploadAvatar(file));
      toast("Photo updated");
    } catch (err) {
      toast((err as Error).message, "error");
    } finally {
      setUploading(false);
    }
  };

  return (
    <section className="settings">
      <div className="settings__avatar">
        <Avatar user={me!} size={88} />
        <div>
          <label className="btn btn--ghost btn--sm">
            <Camera size={15} /> {uploading ? "Uploading…" : "Change photo"}
            <input
              type="file"
              className="sr-only"
              accept="image/jpeg,image/png,image/webp,image/gif"
              disabled={uploading}
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) upload(f);
                e.target.value = "";
              }}
            />
          </label>
          {me!.avatar && (
            <button
              className="btn btn--link btn--sm"
              onClick={async () => {
                setMe(await api.deleteAvatar());
                toast("Photo removed");
              }}
            >
              Remove
            </button>
          )}
          <p className="field__hint">JPEG, PNG, WEBP or GIF, up to 5 MB.</p>
        </div>
      </div>

      <form className="form form--wide" onSubmit={save}>
        <div className="form__row">
          <Field label="First name" value={form.first_name} onChange={set("first_name")} autoComplete="given-name" maxLength={150} />
          <Field label="Last name" value={form.last_name} onChange={set("last_name")} autoComplete="family-name" maxLength={150} />
        </div>
        <Field label="Email" type="email" value={form.email} onChange={set("email")} autoComplete="email" hint="Private — never shown on your public profile." required />
        <Field label="Website" type="url" value={form.website} onChange={set("website")} placeholder="https://" maxLength={200} />
        <TextArea label="Bio" rows={4} value={form.bio} onChange={set("bio")} placeholder="A sentence or two about you." hint="Shown on your public profile." />
        <FormError message={error} />
        <div className="form__actions">
          <Link to={`/u/${me!.username}`} className="btn btn--ghost">
            View public profile
          </Link>
          <button className="btn btn--primary" disabled={busy}>
            {busy ? "Saving…" : "Save profile"}
          </button>
        </div>
      </form>
    </section>
  );
}

function SecuritySettings() {
  const { setToken, logout } = useAuth();
  const { toast, confirm } = useFeedback();
  const navigate = useNavigate();
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [again, setAgain] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (next !== again) return setError("New passwords don't match.");
    setBusy(true);
    setError(undefined);
    try {
      const res = await api.changePassword(current, next);
      setToken(res.access_token);
      setCurrent("");
      setNext("");
      setAgain("");
      toast("Password changed. Other devices have been signed out.");
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="settings">
      <form className="form form--wide" onSubmit={submit}>
        <h2 className="panel__title">Change password</h2>
        <Field label="Current password" type="password" value={current} onChange={(e) => setCurrent(e.target.value)} autoComplete="current-password" required />
        <div className="form__row">
          <Field label="New password" type="password" value={next} onChange={(e) => setNext(e.target.value)} autoComplete="new-password" required />
          <Field label="Confirm new password" type="password" value={again} onChange={(e) => setAgain(e.target.value)} autoComplete="new-password" required />
        </div>
        <FormError message={error} />
        <div className="form__actions">
          <button className="btn btn--primary" disabled={busy}>
            {busy ? "Updating…" : "Update password"}
          </button>
        </div>
      </form>

      <div className="danger-zone">
        <div>
          <h2 className="panel__title">Sign out everywhere</h2>
          <p className="muted small">Revokes your access token on every device, including this one.</p>
        </div>
        <button
          className="btn btn--ghost"
          onClick={async () => {
            if (!(await confirm({ title: "Sign out of all devices?", confirmLabel: "Sign out" }))) return;
            await logout();
            toast("Signed out of all devices");
            navigate("/login");
          }}
        >
          Sign out everywhere
        </button>
      </div>
    </section>
  );
}
