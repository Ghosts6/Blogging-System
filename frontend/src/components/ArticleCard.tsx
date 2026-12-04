import { Link } from "react-router";
import { MessageCircle } from "lucide-react";
import { mediaUrl } from "../api/client";
import type { Article } from "../api/types";
import { excerpt, formatDate, readingTime } from "../lib/format";
import { Avatar } from "./ui";

/** A story in a feed: author line, title, short excerpt, meta — and a thumbnail when there's a cover. */
export function ArticleCard({ article, showAuthor = true }: { article: Article; showAuthor?: boolean }) {
  const cover = mediaUrl(article.cover_image);
  const href = `/articles/${article.id}`;
  const category = article.categories[0];

  return (
    <article className="post">
      <div className="post__main">
        {showAuthor && (
          <Link to={`/u/${article.author.username}`} className="post__author">
            <Avatar user={article.author} size={22} />
            <span>{article.author.username}</span>
            <span className="post__dot" aria-hidden="true">
              ·
            </span>
            <time dateTime={article.published_date}>{formatDate(article.published_date)}</time>
          </Link>
        )}
        <h2 className="post__title">
          <Link to={href}>{article.title}</Link>
        </h2>
        <p className="post__excerpt">{excerpt(article.content, 160)}</p>
        <div className="post__meta">
          {category && (
            <Link to={`/?category=${encodeURIComponent(category.name)}`} className="badge badge--link">
              {category.name}
            </Link>
          )}
          {!showAuthor && <time dateTime={article.published_date}>{formatDate(article.published_date)}</time>}
          <span>{readingTime(article.content)}</span>
          {article.comment_count > 0 && (
            <span className="post__comments" title={`${article.comment_count} responses`}>
              <MessageCircle size={14} /> {article.comment_count}
            </span>
          )}
        </div>
      </div>
      {cover && (
        <Link to={href} className="post__thumb" tabIndex={-1} aria-hidden="true">
          <img src={cover} alt="" loading="lazy" />
        </Link>
      )}
    </article>
  );
}

export function ArticleCardSkeleton() {
  return (
    <div className="post post--skeleton" aria-hidden="true">
      <div className="post__main">
        <div className="sk sk--author" />
        <div className="sk sk--title" />
        <div className="sk sk--line" />
        <div className="sk sk--line sk--short" />
      </div>
    </div>
  );
}
