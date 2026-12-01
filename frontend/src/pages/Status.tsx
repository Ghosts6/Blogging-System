import { Activity, FileText, MessageCircle, RefreshCw, Users } from "lucide-react";
import { api } from "../api/client";
import { Spinner } from "../components/ui";
import { useAsync, useDocumentTitle } from "../lib/hooks";

export default function Status() {
  useDocumentTitle("System status");
  const health = useAsync(() => api.health(), []);
  const diag = useAsync(() => api.diagnostics(), []);
  const ok = health.data?.status === "ok";
  const reload = () => {
    health.reload();
    diag.reload();
  };

  return (
    <div className="page page--narrow">
      <header className="page-head">
        <div>
          <h1 className="page-title">System status</h1>
          <p className="page-desc">Health of the API and a few numbers about this blog.</p>
        </div>
        <button className="btn btn--ghost" onClick={reload}>
          <RefreshCw size={16} /> Refresh
        </button>
      </header>

      <div className={`status-banner ${health.loading ? "" : ok ? "status-banner--ok" : "status-banner--down"}`}>
        <Activity size={20} />
        <div>
          <strong>{health.loading ? "Checking…" : ok ? "All systems operational" : "API unreachable"}</strong>
          <span className="small">{health.error ? health.error.message : "GET /health"}</span>
        </div>
      </div>

      {diag.loading ? (
        <Spinner />
      ) : diag.data ? (
        <>
          <div className="stats">
            <Stat icon={<FileText size={18} />} label="Articles" value={diag.data.article_count} />
            <Stat icon={<Users size={18} />} label="Writers" value={diag.data.user_count} />
            <Stat icon={<MessageCircle size={18} />} label="Comments" value={diag.data.comment_count} />
          </div>
          <dl className="kv">
            <dt>Django</dt>
            <dd>{diag.data.django_version}</dd>
            <dt>Python</dt>
            <dd>{diag.data.python_version.split(" ")[0]}</dd>
          </dl>
        </>
      ) : null}
    </div>
  );
}

function Stat({ icon, label, value }: { icon: React.ReactNode; label: string; value: number }) {
  return (
    <div className="stat">
      <span className="stat__icon">{icon}</span>
      <span className="stat__value">{value.toLocaleString()}</span>
      <span className="stat__label">{label}</span>
    </div>
  );
}
