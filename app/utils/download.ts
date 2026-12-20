/** Keep the object URL alive while mobile browsers hand the file to Downloads. */
export function downloadText(content: string, filename: string) {
  const csv = filename.toLowerCase().endsWith(".csv");
  const url = URL.createObjectURL(new Blob([content], {
    type: csv ? "text/csv;charset=utf-8" : "application/json",
  }));
  const link = document.createElement("a");
  link.href = url;
  link.download = filename.replace(/[/\\:*?"<>|]/g, "-");
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
}
