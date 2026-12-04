import { useCallback, useEffect, useRef, useState, useSyncExternalStore, type DependencyList } from "react";

interface AsyncState<T> {
  data: T | undefined;
  error: Error | undefined;
  loading: boolean;
  reload: () => void;
  setData: (updater: T | ((prev: T | undefined) => T)) => void;
}

/** Run an async loader whenever `deps` change; ignores results from stale runs. */
export function useAsync<T>(loader: () => Promise<T>, deps: DependencyList): AsyncState<T> {
  const [data, setData] = useState<T>();
  const [error, setError] = useState<Error>();
  const [loading, setLoading] = useState(true);
  const [nonce, setNonce] = useState(0);
  const runId = useRef(0);
  // Which inputs the current data was loaded for. If the inputs changed but the effect
  // hasn't run yet, report "loading" right away so stale data is never shown as fresh.
  const key = JSON.stringify(deps);
  const [loadedKey, setLoadedKey] = useState<string>();

  useEffect(() => {
    const id = ++runId.current;
    setLoading(true);
    setError(undefined);
    loader()
      .then((d) => id === runId.current && setData(d))
      .catch((e: Error) => id === runId.current && setError(e))
      .finally(() => {
        if (id !== runId.current) return;
        setLoading(false);
        setLoadedKey(key);
      });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [...deps, nonce]);

  const reload = useCallback(() => setNonce((n) => n + 1), []);
  return { data, error, loading: loading || loadedKey !== key, reload, setData: setData as AsyncState<T>["setData"] };
}

export function useDocumentTitle(title: string | undefined) {
  useEffect(() => {
    document.title = title ? `${title} · Blogging System` : "Blogging System";
  }, [title]);
}

type Theme = "light" | "dark";

// One shared theme store, so every toggle (sidebar, top bar) stays in sync.
const themeListeners = new Set<() => void>();

function currentTheme(): Theme {
  const saved = document.documentElement.dataset.theme as Theme | undefined;
  return saved ?? (window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light");
}

function setTheme(next: Theme) {
  document.documentElement.dataset.theme = next;
  try {
    localStorage.setItem("bs.theme", next);
  } catch {
    /* ignore */
  }
  themeListeners.forEach((fn) => fn());
}

export function useTheme() {
  const theme = useSyncExternalStore(
    (fn) => {
      themeListeners.add(fn);
      return () => themeListeners.delete(fn);
    },
    currentTheme,
  );
  const toggle = useCallback(() => setTheme(currentTheme() === "dark" ? "light" : "dark"), []);
  return { theme, toggle };
}
