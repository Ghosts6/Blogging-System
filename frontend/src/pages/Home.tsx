import { useState } from "react";
import { Link, useSearchParams } from "react-router";
import { ChevronLeft, ChevronRight, FileText, Search, X } from "lucide-react";
import { api } from "../api/client";
import { ArticleCard, ArticleCardSkeleton } from "../components/ArticleCard";
import { EmptyState, ErrorState } from "../components/ui";
import { useAuth } from "../auth/AuthContext";
import { plural } from "../lib/format";
import { useAsync, useDocumentTitle } from "../lib/hooks";

const PAGE_SIZE = 10;

export default function Home() {
  const [params, setParams] = useSearchParams();
  const { me } = useAuth();
  const q = params.get("q") ?? "";
  const category = params.get("category") ?? "";
  const tag = params.get("tag") ?? "";
  const page = Math.max(1, Number(params.get("page")) || 1);
  const filtered = !!(q || category || tag);

  useDocumentTitle(q ? `Search: ${q}` : category || (tag ? `#${tag}` : undefined));

  const feed = useAsync(
    () =>
      api.articles({
        status: "published",
        sort: "newest",
        search: q || undefined,
        category: category || undefined,
        tags: tag || undefined,
        skip: (page - 1) * PAGE_SIZE,
        limit: PAGE_SIZE,
      }),
    [q, category, tag, page],
  );
  const categories = useAsync(() => api.categories(), []);

  const update = (changes: Record<string, string | null>) => {
    const next = new URLSearchParams(params);
    for (const [k, v] of Object.entries(changes)) {
      if (v) next.set(k, v);
      else next.delete(k);
    }
    if (!("page" in changes)) next.delete("page");
    setParams(next);
  };

  const items = feed.data?.items ?? [];
  const total = feed.data?.total ?? 0;
  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const visibleCategories = categories.data?.filter((c) => (c.article_count ?? 0) > 0 || c.name === category) ?? [];

  return (
    <div className="page page--feed">
      <header className="page-head page-head--search">
        <div>
          <h1 className="page-title">{q ? "Search results" : "Home"}</h1>
          <p className="page-desc">
            {feed.loading
              ? filtered
                ? "Searching…"
                : "Loading stories…"
              : filtered
                ? describeFilter(total, q, category, tag)
                : `${plural(total, "story", "stories")} from the community`}
          </p>
        </div>
        <SearchBox key={q} initial={q} onSearch={(v) => update({ q: v || null })} />
      </header>

      {visibleCategories.length > 0 && (
        <div className="chips" role="group" aria-label="Filter by category">
          <button
            className={`chip ${!category ? "chip--active" : ""}`}
            aria-pressed={!category}
            onClick={() => update({ category: null })}
          >
            All
          </button>
          {visibleCategories.map((c) => (
            <button
              key={c.id}
              className={`chip ${category === c.name ? "chip--active" : ""}`}
              aria-pressed={category === c.name}
              onClick={() => update({ category: category === c.name ? null : c.name })}
            >
              {c.name}
            </button>
          ))}
        </div>
      )}

      {(q || tag) && (
        <div className="active-filters">
          {q && (
            <button className="filter-pill" onClick={() => update({ q: null })}>
              “{q}” <X size={14} />
            </button>
          )}
          {tag && (
            <button className="filter-pill" onClick={() => update({ tag: null })}>
              #{tag} <X size={14} />
            </button>
          )}
          <button className="btn btn--link btn--sm" onClick={() => setParams({})}>
            Clear all
          </button>
        </div>
      )}

      {feed.error ? (
        <ErrorState error={feed.error} onRetry={feed.reload} />
      ) : feed.loading && !feed.data ? (
        <div className="post-list">
          {Array.from({ length: 4 }, (_, i) => (
            <ArticleCardSkeleton key={i} />
          ))}
        </div>
      ) : items.length === 0 ? (
        <EmptyState
          icon={<FileText size={24} />}
          title={filtered ? "No stories found" : "No stories yet"}
          action={
            filtered ? (
              <button className="btn btn--ghost" onClick={() => setParams({})}>
                Clear filters
              </button>
            ) : (
              <Link to={me ? "/write" : "/signup"} className="btn btn--primary">
                {me ? "Write the first story" : "Create an account to write"}
              </Link>
            )
          }
        >
          {filtered ? "Try another search or category." : "Be the first to publish something."}
        </EmptyState>
      ) : (
        <>
          <div className={`post-list ${feed.loading ? "is-refreshing" : ""}`}>
            {items.map((a) => (
              <ArticleCard key={a.id} article={a} />
            ))}
          </div>

          {pages > 1 && (
            <nav className="pager" aria-label="Pagination">
              <button
                className="btn btn--ghost btn--sm"
                disabled={page <= 1}
                onClick={() => update({ page: page > 2 ? String(page - 1) : null })}
              >
                <ChevronLeft size={16} /> Previous
              </button>
              <span className="pager__info">
                Page {page} of {pages}
              </span>
              <button
                className="btn btn--ghost btn--sm"
                disabled={page >= pages}
                onClick={() => update({ page: String(page + 1) })}
              >
                Next <ChevronRight size={16} />
              </button>
            </nav>
          )}
        </>
      )}
    </div>
  );
}

function SearchBox({ initial, onSearch }: { initial: string; onSearch: (q: string) => void }) {
  const [value, setValue] = useState(initial);
  return (
    <form
      className="search"
      role="search"
      onSubmit={(e) => {
        e.preventDefault();
        onSearch(value.trim());
      }}
    >
      <Search size={16} className="search__icon" />
      <input
        className="search__input"
        type="search"
        placeholder="Search stories"
        value={value}
        onChange={(e) => {
          setValue(e.target.value);
          if (!e.target.value) onSearch(""); // clearing the box (✕) resets the results
        }}
        aria-label="Search stories"
      />
    </form>
  );
}

function describeFilter(total: number, q: string, category: string, tag: string) {
  const parts = [plural(total, "story", "stories")];
  if (q) parts.push(`matching “${q}”`);
  if (category) parts.push(`in ${category}`);
  if (tag) parts.push(`tagged #${tag}`);
  return parts.join(" ");
}
