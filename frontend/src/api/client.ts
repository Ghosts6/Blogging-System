import type {
  Article,
  ArticleInput,
  ArticleQuery,
  Category,
  Comment,
  Diagnostics,
  FAQ,
  Me,
  Profile,
  Tag,
} from "./types";

const BASE = (import.meta.env.VITE_API_URL ?? "/api").replace(/\/$/, "");
const TOKEN_KEY = "bs.token";

export const tokenStore = {
  get(): string | null {
    try {
      return localStorage.getItem(TOKEN_KEY);
    } catch {
      return null;
    }
  },
  set(token: string | null) {
    try {
      if (token) localStorage.setItem(TOKEN_KEY, token);
      else localStorage.removeItem(TOKEN_KEY);
    } catch {
      /* storage unavailable: token lives for this page only */
    }
  },
};

export class ApiError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}

type ValidationItem = { loc?: (string | number)[]; msg?: string };

function errorMessage(detail: unknown, fallback: string): string {
  if (typeof detail === "string") return detail;
  if (Array.isArray(detail)) {
    return detail
      .map((d: ValidationItem) => {
        const field = d.loc?.filter((p) => p !== "body").join(".");
        return field ? `${field}: ${d.msg}` : (d.msg ?? "");
      })
      .join("; ");
  }
  return fallback;
}

/** Called when the server rejects our token, so the auth layer can sign out. */
let onUnauthorized: () => void = () => {};
export function setUnauthorizedHandler(fn: () => void) {
  onUnauthorized = fn;
}

interface RequestOptions {
  method?: string;
  json?: unknown;
  form?: FormData;
}

async function raw(path: string, { method = "GET", json, form }: RequestOptions = {}) {
  const headers: Record<string, string> = { Accept: "application/json" };
  const token = tokenStore.get();
  if (token) headers.Authorization = `Bearer ${token}`;
  let body: BodyInit | undefined;
  if (json !== undefined) {
    headers["Content-Type"] = "application/json";
    body = JSON.stringify(json);
  } else if (form) {
    body = form;
  }

  let res: Response;
  try {
    res = await fetch(`${BASE}${path}`, { method, headers, body });
  } catch {
    throw new ApiError(0, "Can't reach the server. Check your connection and try again.");
  }

  if (!res.ok) {
    let detail: unknown;
    try {
      detail = (await res.json()).detail;
    } catch {
      /* non-JSON error */
    }
    if (res.status === 401 && token) onUnauthorized();
    throw new ApiError(res.status, errorMessage(detail, `Request failed (${res.status})`));
  }
  return res;
}

async function request<T>(path: string, opts?: RequestOptions): Promise<T> {
  const res = await raw(path, opts);
  return (await res.json()) as T;
}

function qs(params: object): string {
  const search = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) {
    if (v !== undefined && v !== null && v !== "") search.set(k, String(v));
  }
  const s = search.toString();
  return s ? `?${s}` : "";
}

function fileForm(file: File) {
  const form = new FormData();
  form.append("file", file);
  return form;
}

type Message = { message: string };

export const api = {
  // Auth & account
  signup: (data: { username: string; email: string; password: string }) =>
    request<Message>("/signup/", { method: "POST", json: data }),
  login: (data: { username: string; password: string }) =>
    request<{ access_token: string }>("/login/", { method: "POST", json: data }),
  logout: () => request<Message>("/logout/", { method: "POST" }),
  requestPasswordReset: (email: string) =>
    request<Message & { token?: string }>("/password-reset-request/", { method: "POST", json: { email } }),
  confirmPasswordReset: (token: string, new_password: string) =>
    request<Message>("/password-reset-confirm/", { method: "POST", json: { token, new_password } }),
  changePassword: (current_password: string, new_password: string) =>
    request<Message & { access_token: string }>("/me/password/", {
      method: "POST",
      json: { current_password, new_password },
    }),
  me: () => request<Me>("/me/"),
  updateMe: (data: Partial<Pick<Me, "email" | "first_name" | "last_name" | "bio" | "website">>) =>
    request<Me>("/me/", { method: "PUT", json: data }),
  uploadAvatar: (file: File) => request<Me>("/me/avatar/", { method: "POST", form: fileForm(file) }),
  deleteAvatar: () => request<Me>("/me/avatar/", { method: "DELETE" }),
  profile: (username: string) => request<Profile>(`/users/${encodeURIComponent(username)}/`),

  // Articles
  async articles(query: ArticleQuery = {}): Promise<{ items: Article[]; total: number }> {
    const res = await raw(`/articles/${qs(query)}`);
    const items = (await res.json()) as Article[];
    const total = Number(res.headers.get("X-Total-Count") ?? items.length);
    return { items, total };
  },
  article: (id: number) => request<Article>(`/articles/${id}/`),
  createArticle: (data: ArticleInput) => request<Article>("/articles/", { method: "POST", json: data }),
  updateArticle: (id: number, data: ArticleInput) =>
    request<Article>(`/articles/${id}/`, { method: "PUT", json: data }),
  deleteArticle: (id: number) => request<Message>(`/articles/${id}/`, { method: "DELETE" }),
  uploadCover: (id: number, file: File) =>
    request<Article>(`/articles/${id}/cover/`, { method: "POST", form: fileForm(file) }),
  deleteCover: (id: number) => request<Article>(`/articles/${id}/cover/`, { method: "DELETE" }),

  // Comments
  comments: (articleId: number) => request<Comment[]>(`/articles/${articleId}/comments/`),
  addComment: (articleId: number, content: string) =>
    request<Comment>(`/articles/${articleId}/comments/`, { method: "POST", json: { content } }),
  deleteComment: (articleId: number, commentId: number) =>
    request<Message>(`/articles/${articleId}/comments/${commentId}/`, { method: "DELETE" }),

  // Taxonomy
  categories: () => request<Category[]>("/categories/"),
  createCategory: (name: string) => request<Category>("/categories/", { method: "POST", json: { name } }),
  renameCategory: (id: number, name: string) =>
    request<Category>(`/categories/${id}/`, { method: "PUT", json: { name } }),
  deleteCategory: (id: number) => request<Message>(`/categories/${id}/`, { method: "DELETE" }),
  tags: (limit = 30) => request<Tag[]>(`/tags/${qs({ limit })}`),

  // FAQs
  faqs: () => request<FAQ[]>("/faqs/"),
  createFaq: (data: { question: string; answer: string }) =>
    request<FAQ>("/faqs/", { method: "POST", json: data }),
  updateFaq: (id: number, data: { question: string; answer: string }) =>
    request<FAQ>(`/faqs/${id}/`, { method: "PUT", json: data }),
  deleteFaq: (id: number) => request<Message>(`/faqs/${id}/`, { method: "DELETE" }),

  // System
  health: () => request<{ status: string }>("/health"),
  diagnostics: () => request<Diagnostics>("/diagnostics"),
};

/** Resolve a media path returned by the API to a URL the browser can load. */
export function mediaUrl(path: string | null | undefined): string | undefined {
  // Media is served same-origin: proxied by Vite in dev and by nginx in Docker.
  return path ?? undefined;
}
