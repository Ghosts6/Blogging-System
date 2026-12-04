import { Link, useParams } from "react-router";
import { CalendarDays, Globe, Feather } from "lucide-react";
import { api } from "../api/client";
import { ArticleCard } from "../components/ArticleCard";
import { Avatar, EmptyState, ErrorState, Spinner } from "../components/ui";
import { useAuth } from "../auth/AuthContext";
import { displayName, formatDate, plural } from "../lib/format";
import { useAsync, useDocumentTitle } from "../lib/hooks";

export default function Profile() {
  const username = useParams().username!;
  const { me } = useAuth();
  const profile = useAsync(() => api.profile(username), [username]);
  const stories = useAsync(
    () => api.articles({ author: username, status: "published", sort: "newest", limit: 100 }),
    [username],
  );
  useDocumentTitle(profile.data ? displayName(profile.data) : username);

  if (profile.loading) return <Spinner />;
  if (profile.error || !profile.data)
    return (
      <div className="page">
        <ErrorState error={profile.error ?? new Error("User not found")} />
      </div>
    );

  const p = profile.data;
  const name = displayName(p);
  const website = p.website ? p.website.replace(/^https?:\/\//, "").replace(/\/$/, "") : "";

  return (
    <div className="page">
      <header className="profile card">
        <Avatar user={p} size={80} />
        <div className="profile__info">
          <h1 className="profile__name">{name}</h1>
          {name !== p.username && <p className="muted">@{p.username}</p>}
          {p.bio && <p className="profile__bio">{p.bio}</p>}
          <ul className="profile__facts">
            <li>
              <Feather size={15} /> {plural(p.article_count, "story", "stories")}
            </li>
            <li>
              <CalendarDays size={15} /> Joined {formatDate(p.date_joined)}
            </li>
            {website && (
              <li>
                <Globe size={15} />
                <a href={p.website} target="_blank" rel="noopener noreferrer nofollow">
                  {website}
                </a>
              </li>
            )}
          </ul>
          {me?.id === p.id && (
            <Link to="/dashboard?tab=profile" className="btn btn--ghost btn--sm">
              Edit profile
            </Link>
          )}
        </div>
      </header>

      <h2 className="section-title">Stories</h2>
      {stories.loading ? (
        <Spinner />
      ) : stories.error ? (
        <ErrorState error={stories.error} onRetry={stories.reload} />
      ) : stories.data && stories.data.items.length > 0 ? (
        <div className="post-list">
          {stories.data.items.map((a) => (
            <ArticleCard key={a.id} article={a} showAuthor={false} />
          ))}
        </div>
      ) : (
        <EmptyState icon={<Feather size={24} />} title="No published stories yet" />
      )}
    </div>
  );
}
