import { useMemo, useState } from "react";
import { ChevronDown, HelpCircle, Pencil, Plus, Search, Trash2 } from "lucide-react";
import { api } from "../api/client";
import type { FAQ } from "../api/types";
import { useAuth } from "../auth/AuthContext";
import { useFeedback } from "../components/Feedback";
import { EmptyState, ErrorState, Field, FormError, Spinner, TextArea } from "../components/ui";
import { useAsync, useDocumentTitle } from "../lib/hooks";
import { renderMarkdown } from "../lib/markdown";
import { Link } from "react-router";

export default function Faq() {
  useDocumentTitle("FAQ");
  const { me } = useAuth();
  const { toast, confirm } = useFeedback();
  const { data, error, loading, reload, setData } = useAsync(() => api.faqs(), []);
  const [open, setOpen] = useState<number | null>(null);
  const [editor, setEditor] = useState<{ id?: number; question: string; answer: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [formError, setFormError] = useState<string>();
  const [filter, setFilter] = useState("");

  const visible = useMemo(() => {
    const q = filter.trim().toLowerCase();
    if (!q) return data ?? [];
    return (data ?? []).filter((f) => `${f.question} ${f.answer}`.toLowerCase().includes(q));
  }, [data, filter]);

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editor) return;
    setBusy(true);
    setFormError(undefined);
    try {
      const payload = { question: editor.question.trim(), answer: editor.answer.trim() };
      if (editor.id) {
        const f = await api.updateFaq(editor.id, payload);
        setData((all) => (all ?? []).map((x) => (x.id === f.id ? f : x)));
        toast("Question updated");
      } else {
        const f = await api.createFaq(payload);
        setData((all) => [...(all ?? []), f]);
        setOpen(f.id);
        toast("Question added");
      }
      setEditor(null);
    } catch (err) {
      setFormError((err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const remove = async (f: FAQ) => {
    if (!(await confirm({ title: "Delete this question?", confirmLabel: "Delete", danger: true }))) return;
    try {
      await api.deleteFaq(f.id);
      setData((all) => (all ?? []).filter((x) => x.id !== f.id));
      toast("Question deleted");
    } catch (err) {
      toast((err as Error).message, "error");
    }
  };

  return (
    <div className="page page--narrow">
      <header className="page-head">
        <div>
          <h1 className="page-title">FAQ</h1>
          <p className="page-desc">Common questions about writing and publishing.</p>
        </div>
        {me && !editor && (
          <button className="btn btn--primary" onClick={() => setEditor({ question: "", answer: "" })}>
            <Plus size={16} /> Add question
          </button>
        )}
      </header>

      {editor && (
        <form className="panel form" onSubmit={save}>
          <h2 className="panel__title">{editor.id ? "Edit question" : "New question"}</h2>
          <Field label="Question" value={editor.question} maxLength={255} required autoFocus onChange={(e) => setEditor({ ...editor, question: e.target.value })} />
          <TextArea label="Answer" rows={4} value={editor.answer} required hint="Markdown is supported." onChange={(e) => setEditor({ ...editor, answer: e.target.value })} />
          <FormError message={formError} />
          <div className="form__actions">
            <button type="button" className="btn btn--ghost" onClick={() => setEditor(null)}>
              Cancel
            </button>
            <button className="btn btn--primary" disabled={busy}>
              {busy ? "Saving…" : "Save"}
            </button>
          </div>
        </form>
      )}

      {data && data.length > 5 && (
        <div className="faq-filter">
          <Search size={16} className="faq-filter__icon" />
          <input
            className="input"
            type="search"
            placeholder="Filter questions, e.g. “password” or “draft”"
            value={filter}
            onChange={(e) => setFilter(e.target.value)}
            aria-label="Filter questions"
          />
        </div>
      )}

      {loading ? (
        <Spinner />
      ) : error ? (
        <ErrorState error={error} onRetry={reload} />
      ) : data && data.length > 0 ? (
        visible.length === 0 ? (
          <EmptyState icon={<Search size={24} />} title="No matching questions">
            Try a different word, or clear the filter.
          </EmptyState>
        ) : (
        <div className="accordion">
          {visible.map((f) => {
            const isOpen = open === f.id || (!!filter.trim() && visible.length <= 3);
            return (
              <div key={f.id} className={`accordion__item ${isOpen ? "is-open" : ""}`}>
                <h3>
                  <button
                    className="accordion__trigger"
                    aria-expanded={isOpen}
                    aria-controls={`faq-${f.id}`}
                    onClick={() => setOpen(isOpen ? null : f.id)}
                  >
                    <span>{f.question}</span>
                    <ChevronDown size={18} className="accordion__chev" />
                  </button>
                </h3>
                {isOpen && (
                  <div id={`faq-${f.id}`} className="accordion__panel">
                    <div className="accordion__answer prose prose--ui" dangerouslySetInnerHTML={{ __html: renderMarkdown(f.answer) }} />
                    <div className="accordion__foot">
                      <span className="muted small">
                        Answered by <Link to={`/u/${f.created_by.username}`}>{f.created_by.username}</Link>
                      </span>
                      {me?.id === f.created_by.id && (
                        <span className="accordion__actions">
                          <button className="icon-btn icon-btn--sm" aria-label="Edit" onClick={() => setEditor({ id: f.id, question: f.question, answer: f.answer })}>
                            <Pencil size={14} />
                          </button>
                          <button className="icon-btn icon-btn--sm icon-btn--danger" aria-label="Delete" onClick={() => remove(f)}>
                            <Trash2 size={14} />
                          </button>
                        </span>
                      )}
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
        )
      ) : (
        <EmptyState icon={<HelpCircle size={24} />} title="No questions yet">
          {me ? "Add the first one." : "Sign in to add one."}
        </EmptyState>
      )}
    </div>
  );
}
