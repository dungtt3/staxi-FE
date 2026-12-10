/** Downloads text as a UTF-8 file (BOM so spreadsheet apps read Vietnamese). */
export function download(name: string, text: string, type: string) {
  const url = URL.createObjectURL(new Blob(['\uFEFF', text], { type }));
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 0);
}
