import { useState } from "react";
import { Link } from "react-router";
import { Check, FolderOpen, Pencil, Plus, Trash2, X } from "lucide-react";
import { api } from "../api/client";
import type { Category } from "../api/types";
import { useAuth } from "../auth/AuthContext";
import { useFeedback } from "../components/Feedback";
import { EmptyState, ErrorState, Spinner } from "../components/ui";
import { plural } from "../lib/format";
import { useAsync, useDocumentTitle } from "../lib/hooks";

export default function Topics() {
  useDocumentTitle("Topics");
  const { me } = useAuth();
  const { toast, confirm } = useFeedback();
  const categories = useAsync(() => api.categories(), []);
  const tags = useAsync(() => api.tags(60), []);
  const [name, setName] = useState("");
  const [editing, setEditing] = useState<{ id: number; name: string } | null>(null);

  const create = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    try {
      const c = await api.createCategory(name.trim());
      categories.setData((all) => [...(all ?? []), c].sort((a, b) => a.name.localeCompare(b.name)));
      setName("");
      toast(`Category “${c.name}” created`);
    } catch (err) {
      toast((err as Error).message, "error");
    }
  };

  const rename = async () => {
    if (!editing || !editing.name.trim()) return;
    try {
      const c = await api.renameCategory(editing.id, editing.name.trim());
      categories.setData((all) => (all ?? []).map((x) => (x.id === c.id ? { ...x, name: c.name } : x)));
      setEditing(null);
      toast("Category renamed");
    } catch (err) {
      toast((err as Error).message, "error");
    }
  };

  const remove = async (c: Category) => {
    const ok = await confirm({
      title: `Delete “${c.name}”?`,
      body: "Stories in this category are kept; they just lose this label.",
      confirmLabel: "Delete category",
      danger: true,
    });
    if (!ok) return;
    try {
      await api.deleteCategory(c.id);
      categories.setData((all) => (all ?? []).filter((x) => x.id !== c.id));
      toast("Category deleted");
    } catch (err) {
      toast((err as Error).message, "error");
    }
  };

  const maxTag = Math.max(1, ...(tags.data ?? []).map((t) => t.count));

  return (
    <div className="page">
      <header className="page-head">
        <div>
          <h1 className="page-title">Topics</h1>
          <p className="page-desc">Browse stories by category or tag.</p>
        </div>
      </header>

      <section>
        <h2 className="section-title">Categories</h2>
        {me && (
          <form className="add-inline add-inline--wide" onSubmit={create}>
            <input
              className="input"
              placeholder="Add a category…"
              value={name}
              maxLength={100}
              onChange={(e) => setName(e.target.value)}
              aria-label="New category name"
            />
            <button className="btn btn--primary" disabled={!name.trim()}>
              <Plus size={16} /> Add
            </button>
          </form>
        )}
        {categories.loading ? (
          <Spinner />
        ) : categories.error ? (
          <ErrorState error={categories.error} onRetry={categories.reload} />
        ) : categories.data && categories.data.length > 0 ? (
          <ul className="topic-grid">
            {categories.data.map((c) => (
              <li key={c.id} className="topic">
                {editing?.id === c.id ? (
                  <form
                    className="topic__edit"
                    onSubmit={(e) => {
                      e.preventDefault();
                      rename();
                    }}
                  >
                    <input
                      autoFocus
                      className="input input--sm"
                      value={editing.name}
                      maxLength={100}
                      onChange={(e) => setEditing({ ...editing, name: e.target.value })}
                      onKeyDown={(e) => e.key === "Escape" && setEditing(null)}
                      aria-label="Category name"
                    />
                    <button className="icon-btn icon-btn--sm" aria-label="Save">
                      <Check size={16} />
                    </button>
                    <button type="button" className="icon-btn icon-btn--sm" aria-label="Cancel" onClick={() => setEditing(null)}>
                      <X size={16} />
                    </button>
                  </form>
                ) : (
                  <>
                    <Link to={`/?category=${encodeURIComponent(c.name)}`} className="topic__link">
                      <span className="topic__name">{c.name}</span>
                      <span className="topic__count">{plural(c.article_count ?? 0, "story", "stories")}</span>
                    </Link>
                    {me && (
                      <div className="topic__actions">
                        <button className="icon-btn icon-btn--sm" aria-label={`Rename ${c.name}`} onClick={() => setEditing({ id: c.id, name: c.name })}>
                          <Pencil size={14} />
                        </button>
                        <button className="icon-btn icon-btn--sm icon-btn--danger" aria-label={`Delete ${c.name}`} onClick={() => remove(c)}>
                          <Trash2 size={14} />
                        </button>
                      </div>
                    )}
                  </>
                )}
              </li>
            ))}
          </ul>
        ) : (
          <EmptyState icon={<FolderOpen size={24} />} title="No categories yet">
            {me ? "Add the first one above." : "Sign in to create one."}
          </EmptyState>
        )}
      </section>

      {tags.data && tags.data.length > 0 && (
        <section>
          <h2 className="section-title">Tags</h2>
          <div className="tag-cloud">
            {tags.data.map((t) => (
              <Link
                key={t.name}
                to={`/?tag=${encodeURIComponent(t.name)}`}
                className="tag tag--lg"
                style={{ fontSize: `${0.85 + (t.count / maxTag) * 0.5}rem` }}
              >
                #{t.name} <span className="tag__count">{t.count}</span>
              </Link>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
