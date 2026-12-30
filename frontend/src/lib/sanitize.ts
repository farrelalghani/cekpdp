import DOMPurify from "dompurify";

export function sanitizeHtml(rawHtml: string): string {
  if (typeof window === "undefined") {
    return "";
  }
  return DOMPurify.sanitize(rawHtml, {
    USE_PROFILES: { html: true },
    ALLOWED_URI_REGEXP: /^(?:https?|mailto):/i,
  });
}
