/**
 * Türkçe Başlık Düzeni (Title Case TR).
 * Her kelimenin ilk harfi büyük; bilinen 2–4 harfli kısaltmalar (KDV, SQL, …) büyük kalır.
 */

const TR_LOWER: Record<string, string> = {
  İ: 'i',
  I: 'ı',
  Ş: 'ş',
  Ğ: 'ğ',
  Ü: 'ü',
  Ö: 'ö',
  Ç: 'ç',
};

const TR_UPPER: Record<string, string> = {
  i: 'İ',
  ı: 'I',
  ş: 'Ş',
  ğ: 'Ğ',
  ü: 'Ü',
  ö: 'Ö',
  ç: 'Ç',
};

const ABBREVS = new Set([
  'KDV',
  'SQL',
  'API',
  'BI',
  'KPI',
  'WIP',
  'NL',
  'IQD',
  'USD',
  'ERP',
  'CRM',
  'PDF',
  'XML',
  'JSON',
  'REST',
  'COM',
  'DLL',
  'SKU',
  'VAT',
  'GIB',
  'EFT',
  'POS',
  'ROI',
  'SSO',
  'JWT',
  'HTTP',
  'URL',
  'UI',
  'UX',
  'AI',
  'ML',
  'ID',
  'OK',
  'CSV',
  'ETL',
  'SLA',
  'SIGN',
  'AMOUNT',
]);

function mapChars(s: string, table: Record<string, string>): string {
  return [...s].map((ch) => table[ch] ?? ch).join('');
}

function trLower(s: string): string {
  return mapChars(s, TR_LOWER).toLowerCase();
}

function isAsciiWord(s: string): boolean {
  return /^[A-Za-z]+$/.test(s);
}

function alphaCore(s: string): string {
  return s.replace(/[^0-9A-Za-zİıŞşĞğÜüÖöÇç]+/g, '');
}

function titleMid(mid: string): string {
  if (!mid) return mid;
  if (/^[\d./:%+\-xX]+$/.test(mid)) return mid;
  const core = alphaCore(mid);
  if (isAsciiWord(core) && ABBREVS.has(core.toUpperCase())) {
    return core.toUpperCase();
  }
  if (isAsciiWord(core) && /^[A-Z]{2,}$/.test(core) && !ABBREVS.has(core)) {
    const fl = core.toLowerCase();
    return fl.charAt(0).toUpperCase() + fl.slice(1);
  }
  const fl = trLower(mid);
  const ch0 = fl.charAt(0);
  let first: string;
  if (ch0 === 'i') first = 'İ';
  else if (ch0 === 'ı') first = 'I';
  else if (ch0 in TR_UPPER) first = TR_UPPER[ch0];
  else first = ch0.toUpperCase();
  return first + fl.slice(1);
}

function titleToken(tok: string): string {
  if (!tok || /^\s+$/.test(tok)) return tok;
  if (/^[\d./:%+\-]+$/.test(tok)) return tok;
  return tok
    .split(/([/\-])/)
    .map((p) => {
      if (p === '/' || p === '-') return p;
      if (!p) return p;
      const m = p.match(/^([^0-9A-Za-zİıŞşĞğÜüÖöÇç]*)(.*?)([^0-9A-Za-zİıŞşĞğÜüÖöÇç]*)$/);
      if (!m) return p;
      const [, pre, mid, post] = m;
      if (!mid) return p;
      return pre + titleMid(mid) + post;
    })
    .join('');
}

export function titleCaseTr(input: string): string {
  const s = String(input || '').trim();
  if (!s) return s;
  return s
    .split(/(\s+)/)
    .map((w) => (/^\s+$/.test(w) ? w : titleToken(w)))
    .join('');
}

/** Latin ALL CAPS / bağıran yazım mı? (uzak havuz kalıntıları için) */
export function isShoutyLatinTitle(s: string): boolean {
  const letters = [...s].filter((c) => /\p{L}/u.test(c));
  if (letters.length < 4) return false;
  const upper = letters.filter((c) => c === c.toUpperCase() && c !== c.toLowerCase()).length;
  return upper / letters.length >= 0.7;
}
