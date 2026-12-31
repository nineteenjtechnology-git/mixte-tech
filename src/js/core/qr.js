import qrcode from 'qrcode-generator';
// Code QR en SVG (bibliothèque embarquée, aucun appel réseau). Le résultat est un nœud DOM construit par analyse XML.
export function qrSvg(text) { const q = qrcode(0, 'M'); q.addData(text); q.make(); return q.createSvgTag({ cellSize: 8, margin: 3, scalable: true }); }
export function qrNode(text, size = 176) {
  const node = document.importNode(new DOMParser().parseFromString(qrSvg(text), 'image/svg+xml').documentElement, true);
  node.setAttribute('width', size); node.setAttribute('height', size); node.setAttribute('role', 'img'); node.setAttribute('aria-label', `Code QR vers ${text}`); return node;
}
export function downloadQr(text, filename) {
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([qrSvg(text)], { type: 'image/svg+xml' })); a.download = filename; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}
export const qrLink = (ref) => `${location.origin}/?src=flyer&ref=${ref}`;
