const dateFmt = new Intl.DateTimeFormat(undefined, { month: "short", day: "numeric", year: "numeric" });
const longDateFmt = new Intl.DateTimeFormat(undefined, {
  weekday: "long",
  month: "long",
  day: "numeric",
  year: "numeric",
});
const relFmt = new Intl.RelativeTimeFormat(undefined, { numeric: "auto" });

export const formatDate = (iso: string) => dateFmt.format(new Date(iso));
export const formatLongDate = (d: Date = new Date()) => longDateFmt.format(d);

export function timeAgo(iso: string): string {
  const seconds = (new Date(iso).getTime() - Date.now()) / 1000;
  const units: [Intl.RelativeTimeFormatUnit, number][] = [
    ["year", 31536000],
    ["month", 2592000],
    ["week", 604800],
    ["day", 86400],
    ["hour", 3600],
    ["minute", 60],
  ];
  for (const [unit, size] of units) {
    if (Math.abs(seconds) >= size) return relFmt.format(Math.round(seconds / size), unit);
  }
  return "just now";
}

/** Strip the most common Markdown syntax to get readable plain text. */
export function plainText(markdown: string): string {
  return markdown
    .replace(/```[\s\S]*?```/g, " ")
    .replace(/`([^`]*)`/g, "$1")
    .replace(/!\[[^\]]*\]\([^)]*\)/g, " ")
    .replace(/\[([^\]]*)\]\([^)]*\)/g, "$1")
    .replace(/^\s{0,3}(#{1,6}|>|[-*+]|\d+\.)\s+/gm, "")
    .replace(/[*_~]{1,3}([^*_~]+)[*_~]{1,3}/g, "$1")
    .replace(/\s+/g, " ")
    .trim();
}

export function excerpt(markdown: string, length = 180): string {
  const text = plainText(markdown);
  if (text.length <= length) return text;
  return text.slice(0, text.lastIndexOf(" ", length)).replace(/[,.;:]$/, "") + "…";
}

export function wordCount(text: string): number {
  const t = plainText(text);
  return t ? t.split(" ").length : 0;
}

export function readingTime(markdown: string): string {
  return `${Math.max(1, Math.round(wordCount(markdown) / 220))} min read`;
}

export function parseTags(tags: string | null | undefined): string[] {
  if (!tags) return [];
  return [...new Set(tags.split(",").map((t) => t.trim().toLowerCase()).filter(Boolean))];
}

export function displayName(p: { username: string; first_name?: string; last_name?: string }) {
  const full = [p.first_name, p.last_name].filter(Boolean).join(" ").trim();
  return full || p.username;
}

export function plural(n: number, word: string, pluralWord = `${word}s`) {
  return `${n.toLocaleString()} ${n === 1 ? word : pluralWord}`;
}
