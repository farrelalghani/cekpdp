import { sanitizeHtml } from "./sanitize";

export function exportHtmlAsPdf(title: string, rawHtml: string): void {
  const safeHtml = sanitizeHtml(rawHtml);
  const printWindow = window.open("", "_blank", "noopener,noreferrer,width=900,height=700");
  if (!printWindow) {
    throw new Error("Pop-up diblokir browser. Izinkan pop-up untuk mencetak/menyimpan PDF.");
  }

  const escapedTitle = title.replace(/[<>&"']/g, (ch) => {
    const map: Record<string, string> = {
      "<": "&lt;",
      ">": "&gt;",
      "&": "&amp;",
      '"': "&quot;",
      "'": "&#39;",
    };
    return map[ch] || ch;
  });

  printWindow.document.write(`<!doctype html>
<html lang="id">
<head>
  <meta charset="utf-8" />
  <title>${escapedTitle}</title>
  <style>
    body { font-family: Georgia, "Times New Roman", serif; color: #0f172a; max-width: 760px; margin: 32px auto; padding: 0 24px; line-height: 1.65; }
    h1 { font-size: 24px; margin-bottom: 12px; border-bottom: 2px solid #0f766e; padding-bottom: 8px; }
    h2 { font-size: 17px; margin-top: 22px; margin-bottom: 6px; color: #115e59; }
    ul, ol { padding-left: 22px; }
    li { margin-bottom: 4px; }
    table { width: 100%; border-collapse: collapse; margin: 14px 0; font-size: 13px; }
    th, td { border: 1px solid #94a3b8; padding: 6px 8px; text-align: left; }
    th { background: #f1f5f9; }
    hr { margin: 20px 0; border: 0; border-top: 1px solid #cbd5e1; }
    @media print { body { margin: 16px auto; } }
  </style>
</head>
<body>
  ${safeHtml}
</body>
</html>`);
  printWindow.document.close();
  printWindow.focus();
  setTimeout(() => {
    printWindow.print();
  }, 250);
}

export function downloadTextFile(filename: string, content: string, mime = "text/markdown"): void {
  const blob = new Blob([content], { type: `${mime};charset=utf-8` });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  URL.revokeObjectURL(url);
}
