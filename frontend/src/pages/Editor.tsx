import { useEffect, useMemo, useRef, useState } from "react";
import { Link, useNavigate, useParams } from "react-router";
import { ArrowLeft, ImagePlus, Plus, Trash2 } from "lucide-react";
import { api, mediaUrl } from "../api/client";
import type { Article, ArticleStatus, Category } from "../api/types";
import { useAuth } from "../auth/AuthContext";
import { useFeedback } from "../components/Feedback";
import { ErrorState, FormError, Spinner } from "../components/ui";
import { parseTags, readingTime, wordCount } from "../lib/format";
import { useDocumentTitle } from "../lib/hooks";
import { renderMarkdown } from "../lib/markdown";

interface Draft {
  title: string;
  content: string;
  tags: string;
  status: ArticleStatus;
  categories: number[];
}

const EMPTY: Draft = { title: "", content: "", tags: "", status: "draft", categories: [] };

function fromArticle(a: Article): Draft {
  return {
    title: a.title,
    content: a.content,
    tags: parseTags(a.tags).join(", "),
    status: a.status,
    categories: a.categories.map((c) => c.id),
  };
}

export default function Editor() {
  const params = useParams();
  const editingId = params.id ? Number(params.id) : undefined;
  const { me } = useAuth();
  const navigate = useNavigate();
  const { toast } = useFeedback();

  const [article, setArticle] = useState<Article>();
  const [draft, setDraft] = useState<Draft>(EMPTY);
  const [saved, setSaved] = useState<Draft>(EMPTY);
  const [categories, setCategories] = useState<Category[]>([]);
  const [loadError, setLoadError] = useState<Error>();
  const [loading, setLoading] = useState(!!editingId);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string>();
  const [tab, setTab] = useState<"write" | "preview">("write");
  const [pendingCover, setPendingCover] = useState<File>();
  const [newCategory, setNewCategory] = useState("");

  useDocumentTitle(editingId ? "Edit story" : "New story");

  useEffect(() => {
    api.categories().then(setCategories).catch(() => setCategories([]));
  }, []);

  useEffect(() => {
    if (!editingId) {
      setArticle(undefined);
      setDraft(EMPTY);
      setSaved(EMPTY);
      setLoading(false);
      return;
    }
    // Keep local edits when we just created the article and switched to its edit URL.
    if (article?.id === editingId) return;
    setLoading(true);
    api
      .article(editingId)
      .then((a) => {
        if (me && a.author.id !== me.id) {
          navigate(`/articles/${a.id}`, { replace: true });
          return;
        }
        setArticle(a);
        setDraft(fromArticle(a));
        setSaved(fromArticle(a));
      })
      .catch(setLoadError)
      .finally(() => setLoading(false));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [editingId, me]);

  const dirty = JSON.stringify(draft) !== JSON.stringify(saved) || !!pendingCover;
  useEffect(() => {
    if (!dirty) return;
    const onUnload = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", onUnload);
    return () => window.removeEventListener("beforeunload", onUnload);
  }, [dirty]);

  const set = <K extends keyof Draft>(key: K, value: Draft[K]) => setDraft((d) => ({ ...d, [key]: value }));

  const save = async (status: ArticleStatus = draft.status) => {
    if (!draft.title.trim()) {
      setError("Give your story a title before saving.");
      return;
    }
    setSaving(true);
    setError(undefined);
    const payload = { ...draft, status, title: draft.title.trim(), tags: parseTags(draft.tags).join(",") };
    try {
      let result = article
        ? await api.updateArticle(article.id, payload)
        : await api.createArticle(payload);
      if (pendingCover) {
        result = await api.uploadCover(result.id, pendingCover);
        setPendingCover(undefined);
      }
      const next = fromArticle(result);
      setArticle(result);
      setDraft(next);
      setSaved(next);
      if (status === "published") {
        toast(draft.status === "published" ? "Story updated" : "Story published");
        navigate(`/articles/${result.id}`);
      } else {
        toast("Draft saved");
        if (!article) navigate(`/articles/${result.id}/edit`, { replace: true });
      }
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setSaving(false);
    }
  };

  // Ctrl/Cmd + S saves without changing the status.
  const saveRef = useRef(save);
  saveRef.current = save;
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "s") {
        e.preventDefault();
        saveRef.current();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const addCategory = async () => {
    const name = newCategory.trim();
    if (!name) return;
    try {
      const c = await api.createCategory(name);
      setCategories((all) => [...all, c].sort((a, b) => a.name.localeCompare(b.name)));
      set("categories", [...draft.categories, c.id]);
      setNewCategory("");
    } catch (e) {
      toast((e as Error).message, "error");
    }
  };

  const removeCover = async () => {
    if (pendingCover) return setPendingCover(undefined);
    if (!article) return;
    try {
      const a = await api.deleteCover(article.id);
      setArticle(a);
      toast("Cover removed");
    } catch (e) {
      toast((e as Error).message, "error");
    }
  };

  const coverPreview = useMemo(() => (pendingCover ? URL.createObjectURL(pendingCover) : undefined), [pendingCover]);
  useEffect(
    () => () => {
      if (coverPreview) URL.revokeObjectURL(coverPreview);
    },
    [coverPreview],
  );
  const coverSrc = coverPreview ?? mediaUrl(article?.cover_image);
  const preview = useMemo(() => (tab === "preview" ? renderMarkdown(draft.content) : ""), [tab, draft.content]);
  const words = wordCount(draft.content);

  if (loading) return <Spinner />;
  if (loadError)
    return (
      <div className="page">
        <ErrorState error={loadError} />
      </div>
    );

  return (
    <div className="page page--wide editor">
      <div className="editor__bar">
        <Link to={article ? `/articles/${article.id}` : "/dashboard"} className="back-link">
          <ArrowLeft size={16} /> {article ? "Back to story" : "Dashboard"}
        </Link>
        <span className="editor__state muted small">
          {saving ? "Saving…" : dirty ? "Unsaved changes" : article ? "All changes saved" : "New story"}
        </span>
      </div>

      <div className="editor__layout">
        <div className="editor__main">
          <textarea
            className="editor__title"
            placeholder="Title"
            value={draft.title}
            rows={1}
            maxLength={255}
            onChange={(e) => set("title", e.target.value)}
            aria-label="Title"
            onInput={(e) => {
              const el = e.currentTarget;
              el.style.height = "auto";
              el.style.height = `${el.scrollHeight}px`;
            }}
          />

          <div className="tabs" role="tablist">
            <button role="tab" aria-selected={tab === "write"} className="tabs__tab" onClick={() => setTab("write")}>
              Write
            </button>
            <button role="tab" aria-selected={tab === "preview"} className="tabs__tab" onClick={() => setTab("preview")}>
              Preview
            </button>
            <span className="tabs__meta muted small">
              {words.toLocaleString()} words · {readingTime(draft.content)}
            </span>
          </div>

          {tab === "write" ? (
            <textarea
              className="editor__body"
              placeholder={"Tell your story…\n\nMarkdown works here: **bold**, _italic_, ## headings, > quotes, lists, `code` and [links](https://example.com)."}
              value={draft.content}
              onChange={(e) => set("content", e.target.value)}
              aria-label="Story content"
            />
          ) : draft.content.trim() ? (
            <div className="prose editor__preview" dangerouslySetInnerHTML={{ __html: preview }} />
          ) : (
            <p className="muted editor__preview">Nothing to preview yet.</p>
          )}
        </div>

        <aside className="editor__side" aria-label="Story settings">
          <div className="panel">
            <h2 className="panel__title">Publishing</h2>
            <div className="segmented" role="radiogroup" aria-label="Status">
              {(["draft", "published"] as const).map((s) => (
                <button
                  key={s}
                  role="radio"
                  aria-checked={draft.status === s}
                  className="segmented__opt"
                  onClick={() => set("status", s)}
                >
                  {s === "draft" ? "Draft" : "Published"}
                </button>
              ))}
            </div>
            <p className="field__hint">
              {draft.status === "draft" ? "Drafts stay off the front page." : "Published stories appear on the front page."}
            </p>
            <FormError message={error} />
            <div className="panel__actions">
              {draft.status === "published" ? (
                <button className="btn btn--primary btn--block" disabled={saving} onClick={() => save("published")}>
                  {saved.status === "published" ? "Update story" : "Publish now"}
                </button>
              ) : (
                <>
                  <button className="btn btn--primary btn--block" disabled={saving} onClick={() => save("draft")}>
                    Save draft
                  </button>
                  <button className="btn btn--ghost btn--block" disabled={saving} onClick={() => save("published")}>
                    Save &amp; publish
                  </button>
                </>
              )}
            </div>
            <p className="muted small center hide-sm">⌘/Ctrl + S to save</p>
          </div>

          <div className="panel">
            <h2 className="panel__title">Cover image</h2>
            {coverSrc ? (
              <div className="cover-preview">
                <img src={coverSrc} alt="Cover preview" />
                <button className="icon-btn icon-btn--overlay" onClick={removeCover} aria-label="Remove cover">
                  <Trash2 size={16} />
                </button>
              </div>
            ) : (
              <label className="dropzone">
                <ImagePlus size={22} />
                <span>Add a cover image</span>
                <span className="muted small">JPEG, PNG, WEBP or GIF · up to 5 MB</span>
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp,image/gif"
                  className="sr-only"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f && f.size > 5 * 1024 * 1024) toast("Image must be 5 MB or smaller", "error");
                    else if (f) setPendingCover(f);
                    e.target.value = "";
                  }}
                />
              </label>
            )}
          </div>

          <div className="panel">
            <h2 className="panel__title">Categories</h2>
            <div className="chips chips--wrap">
              {categories.map((c) => {
                const on = draft.categories.includes(c.id);
                return (
                  <button
                    key={c.id}
                    className={`chip ${on ? "chip--active" : ""}`}
                    aria-pressed={on}
                    onClick={() =>
                      set("categories", on ? draft.categories.filter((x) => x !== c.id) : [...draft.categories, c.id])
                    }
                  >
                    {c.name}
                  </button>
                );
              })}
              {categories.length === 0 && <span className="muted small">No categories yet.</span>}
            </div>
            <form
              className="add-inline"
              onSubmit={(e) => {
                e.preventDefault();
                addCategory();
              }}
            >
              <input
                className="input input--sm"
                placeholder="New category"
                value={newCategory}
                maxLength={100}
                onChange={(e) => setNewCategory(e.target.value)}
                aria-label="New category name"
              />
              <button className="icon-btn" aria-label="Add category" disabled={!newCategory.trim()}>
                <Plus size={18} />
              </button>
            </form>
          </div>

          <div className="panel">
            <h2 className="panel__title">Tags</h2>
            <input
              className="input"
              placeholder="design, python, travel"
              value={draft.tags}
              maxLength={255}
              onChange={(e) => set("tags", e.target.value)}
              aria-label="Tags"
            />
            <p className="field__hint">Separate tags with commas.</p>
          </div>
        </aside>
      </div>
    </div>
  );
}
