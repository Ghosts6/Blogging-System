import { useEffect, useMemo, useState } from "react";
import { Link, useNavigate, useParams } from "react-router";
import { ArrowLeft, Link2, MessageCircle, Pencil, Trash2 } from "lucide-react";
import { api, mediaUrl } from "../api/client";
import type { Comment } from "../api/types";
import { useAuth } from "../auth/AuthContext";
import { useFeedback } from "../components/Feedback";
import { Avatar, ErrorState, FormError, Spinner, TagLink } from "../components/ui";
import { formatDate, parseTags, readingTime, timeAgo } from "../lib/format";
import { useAsync, useDocumentTitle } from "../lib/hooks";
import { renderMarkdown } from "../lib/markdown";

export default function ArticlePage() {
  const id = Number(useParams().id);
  const { me } = useAuth();
  const navigate = useNavigate();
  const { confirm, toast } = useFeedback();
  const { data: article, error, loading, reload } = useAsync(() => api.article(id), [id]);
  const html = useMemo(() => (article ? renderMarkdown(article.content) : ""), [article]);
  useDocumentTitle(article?.title);

  if (loading) return <Spinner />;
  if (error || !article)
    return (
      <div className="page page--read">
        <ErrorState error={error ?? new Error("Story not found")} onRetry={reload} />
      </div>
    );

  const isOwner = me?.id === article.author.id;
  const cover = mediaUrl(article.cover_image);
  const tags = parseTags(article.tags);

  const remove = async () => {
    const ok = await confirm({
      title: "Delete this story?",
      body: "It will be removed permanently along with its comments.",
      confirmLabel: "Delete story",
      danger: true,
    });
    if (!ok) return;
    try {
      await api.deleteArticle(article.id);
      toast("Story deleted");
      navigate("/dashboard");
    } catch (e) {
      toast((e as Error).message, "error");
    }
  };

  const share = async () => {
    try {
      await navigator.clipboard.writeText(window.location.href);
      toast("Link copied to clipboard");
    } catch {
      toast("Couldn't copy the link", "error");
    }
  };

  return (
    <article className="page page--read story">
      <ReadingProgress />
      <header className="story__header">
        <Link to="/" className="back-link">
          <ArrowLeft size={16} /> Back
        </Link>
        {article.status === "draft" && (
          <div className="notice notice--warn">This is a draft. Only people with the link can see it.</div>
        )}
        <h1 className="story__title">{article.title}</h1>
        {article.categories.length > 0 && (
          <div className="story__badges">
            {article.categories.map((c) => (
              <Link key={c.id} className="badge badge--link" to={`/?category=${encodeURIComponent(c.name)}`}>
                {c.name}
              </Link>
            ))}
          </div>
        )}
        <div className="byline">
          <Link to={`/u/${article.author.username}`} className="byline__author">
            <Avatar user={article.author} size={40} />
            <div>
              <strong>{article.author.username}</strong>
              <span>
                <time dateTime={article.published_date}>{formatDate(article.published_date)}</time> ·{" "}
                {readingTime(article.content)}
              </span>
            </div>
          </Link>
          <div className="byline__actions">
            <button className="icon-btn" onClick={share} aria-label="Copy link">
              <Link2 size={18} />
            </button>
            <a className="icon-btn" href="#comments" aria-label="Jump to comments">
              <MessageCircle size={18} />
            </a>
            {isOwner && (
              <>
                <Link className="btn btn--ghost btn--sm" to={`/articles/${article.id}/edit`}>
                  <Pencil size={14} /> Edit
                </Link>
                <button className="icon-btn icon-btn--danger" onClick={remove} aria-label="Delete story">
                  <Trash2 size={18} />
                </button>
              </>
            )}
          </div>
        </div>
      </header>

      {cover && (
        <figure className="story__cover">
          <img src={cover} alt="" />
        </figure>
      )}

      <div>
        <div className="prose" dangerouslySetInnerHTML={{ __html: html }} />

        {tags.length > 0 && (
          <div className="story__tags">
            {tags.map((t) => (
              <TagLink key={t} tag={t} />
            ))}
          </div>
        )}

        <Comments articleId={article.id} articleAuthorId={article.author.id} />
      </div>
    </article>
  );
}

function ReadingProgress() {
  const [progress, setProgress] = useState(0);
  useEffect(() => {
    const onScroll = () => {
      const el = document.documentElement;
      const max = el.scrollHeight - el.clientHeight;
      setProgress(max > 0 ? Math.min(1, el.scrollTop / max) : 0);
    };
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);
  return <div className="progress" style={{ transform: `scaleX(${progress})` }} aria-hidden="true" />;
}

function Comments({ articleId, articleAuthorId }: { articleId: number; articleAuthorId: number }) {
  const { me } = useAuth();
  const { confirm, toast } = useFeedback();
  const { data: comments, error, loading, reload, setData } = useAsync(() => api.comments(articleId), [articleId]);
  const [draft, setDraft] = useState("");
  const [sending, setSending] = useState(false);
  const [formError, setFormError] = useState<string>();

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!draft.trim()) return;
    setSending(true);
    setFormError(undefined);
    try {
      const c = await api.addComment(articleId, draft.trim());
      setData((prev) => [...(prev ?? []), c]);
      setDraft("");
    } catch (err) {
      setFormError((err as Error).message);
    } finally {
      setSending(false);
    }
  };

  const remove = async (c: Comment) => {
    if (!(await confirm({ title: "Delete this comment?", confirmLabel: "Delete", danger: true }))) return;
    try {
      await api.deleteComment(articleId, c.id);
      setData((prev) => (prev ?? []).filter((x) => x.id !== c.id));
      toast("Comment deleted");
    } catch (err) {
      toast((err as Error).message, "error");
    }
  };

  return (
    <section id="comments" className="comments" aria-label="Comments">
      <h2 className="comments__title">
        Responses {comments && comments.length > 0 && <span className="muted">({comments.length})</span>}
      </h2>

      {me ? (
        <form className="comment-form" onSubmit={submit}>
          <Avatar user={me} size={36} />
          <div className="comment-form__body">
            <textarea
              className="input input--area"
              rows={3}
              placeholder="Add to the conversation…"
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              aria-label="Your response"
              onKeyDown={(e) => {
                if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) submit(e);
              }}
            />
            <FormError message={formError} />
            <div className="comment-form__actions">
              <span className="muted small hide-sm">⌘/Ctrl + Enter to post</span>
              <button className="btn btn--primary btn--sm" disabled={sending || !draft.trim()}>
                {sending ? "Posting…" : "Respond"}
              </button>
            </div>
          </div>
        </form>
      ) : (
        <div className="callout">
          <Link to="/login">Sign in</Link> or <Link to="/signup">create an account</Link> to respond.
        </div>
      )}

      {loading ? (
        <Spinner />
      ) : error ? (
        <ErrorState error={error} onRetry={reload} />
      ) : comments && comments.length > 0 ? (
        <ol className="comment-list">
          {comments.map((c) => (
            <li key={c.id} className="comment">
              <Link to={`/u/${c.user.username}`}>
                <Avatar user={c.user} size={36} />
              </Link>
              <div className="comment__body">
                <div className="comment__head">
                  <Link to={`/u/${c.user.username}`} className="comment__author">
                    {c.user.username}
                  </Link>
                  {c.user.id === articleAuthorId && <span className="badge">Author</span>}
                  <time className="muted small" dateTime={c.created_at} title={formatDate(c.created_at)}>
                    {timeAgo(c.created_at)}
                  </time>
                  {me && (me.id === c.user.id || me.id === articleAuthorId) && (
                    <button className="icon-btn icon-btn--sm comment__delete" aria-label="Delete comment" onClick={() => remove(c)}>
                      <Trash2 size={14} />
                    </button>
                  )}
                </div>
                <p className="comment__text">{c.content}</p>
              </div>
            </li>
          ))}
        </ol>
      ) : (
        <p className="muted">No responses yet{me ? " — start the conversation." : "."}</p>
      )}
    </section>
  );
}
