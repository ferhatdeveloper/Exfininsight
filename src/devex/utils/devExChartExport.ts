/**
 * Grup grafik dışa aktarma — PNG / SVG / yazdır.
 * html2canvas bağımlılığı yok; Recharts SVG üzerinden çalışır.
 */

function safeFileBase(name: string): string {
  const base = String(name || 'grafik')
    .trim()
    .replace(/[^\w\-ğüşıöçĞÜŞİÖÇ]+/gi, '_')
    .replace(/_+/g, '_')
    .slice(0, 80);
  return base || 'grafik';
}

function findChartSvg(host: HTMLElement | null): SVGSVGElement | null {
  if (!host) return null;
  return host.querySelector('svg');
}

function downloadBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.rel = 'noopener';
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1500);
}

function serializeSvg(svg: SVGSVGElement): string {
  const clone = svg.cloneNode(true) as SVGSVGElement;
  if (!clone.getAttribute('xmlns')) {
    clone.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
  }
  const cssText = Array.from(document.styleSheets)
    .map((sheet) => {
      try {
        return Array.from(sheet.cssRules)
          .map((r) => r.cssText)
          .join('\n');
      } catch {
        return '';
      }
    })
    .filter(Boolean)
    .join('\n');
  if (cssText) {
    const style = document.createElementNS('http://www.w3.org/2000/svg', 'style');
    style.textContent = cssText;
    clone.insertBefore(style, clone.firstChild);
  }
  const xml = new XMLSerializer().serializeToString(clone);
  return xml.startsWith('<?xml') ? xml : `<?xml version="1.0" encoding="UTF-8"?>\n${xml}`;
}

/** Recharts SVG → .svg indirme */
export function exportChartSvg(host: HTMLElement | null, title = 'grafik'): boolean {
  const svg = findChartSvg(host);
  if (!svg) return false;
  try {
    const blob = new Blob([serializeSvg(svg)], { type: 'image/svg+xml;charset=utf-8' });
    downloadBlob(blob, `${safeFileBase(title)}.svg`);
    return true;
  } catch {
    return false;
  }
}

/** Recharts SVG → PNG (canvas) */
export async function exportChartPng(host: HTMLElement | null, title = 'grafik'): Promise<boolean> {
  const svg = findChartSvg(host);
  if (!svg) return false;
  try {
    const rect = svg.getBoundingClientRect();
    const width = Math.max(1, Math.round(rect.width || Number(svg.getAttribute('width')) || 800));
    const height = Math.max(1, Math.round(rect.height || Number(svg.getAttribute('height')) || 480));
    const xml = serializeSvg(svg);
    const url = URL.createObjectURL(new Blob([xml], { type: 'image/svg+xml;charset=utf-8' }));
    const img = new Image();
    img.decoding = 'async';
    const loaded = new Promise<void>((resolve, reject) => {
      img.onload = () => resolve();
      img.onerror = () => reject(new Error('svg_load'));
    });
    img.src = url;
    await loaded;
    const canvas = document.createElement('canvas');
    const scale = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = Math.round(width * scale);
    canvas.height = Math.round(height * scale);
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      URL.revokeObjectURL(url);
      return false;
    }
    ctx.scale(scale, scale);
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, width, height);
    ctx.drawImage(img, 0, 0, width, height);
    URL.revokeObjectURL(url);
    const blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob((b) => resolve(b), 'image/png'),
    );
    if (!blob) return false;
    downloadBlob(blob, `${safeFileBase(title)}.png`);
    return true;
  } catch {
    return false;
  }
}

/** Grafik alanını yazdır (yeni pencere) */
export function printChart(host: HTMLElement | null, title = 'Grafik'): boolean {
  if (!host) return false;
  const svg = findChartSvg(host);
  const htmlBody = svg
    ? serializeSvg(svg)
    : `<div>${host.innerHTML}</div>`;
  const win = window.open('', '_blank', 'noopener,noreferrer,width=1024,height=768');
  if (!win) return false;
  const safeTitle = String(title || 'Grafik').replace(/</g, '');
  win.document.open();
  win.document.write(`<!DOCTYPE html><html><head><meta charset="utf-8"/><title>${safeTitle}</title>
<style>
  html,body{margin:0;padding:16px;font-family:system-ui,sans-serif;background:#fff;color:#111}
  h1{font-size:14px;margin:0 0 12px}
  svg{max-width:100%;height:auto}
  @media print{body{padding:0}}
</style></head><body>
<h1>${safeTitle}</h1>
${htmlBody}
<script>window.onload=function(){setTimeout(function(){window.focus();window.print();},200)}</script>
</body></html>`);
  win.document.close();
  return true;
}
