const ENTITIES: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " ", ndash: "–", mdash: "—", rsquo: "’", lsquo: "‘", ldquo: "“", rdquo: "”", hellip: "…", ntilde: "ñ", Ntilde: "Ñ", peso: "₱" };

export const decode = (html: string): string => html.replace(/&(#x[\da-f]+|#\d+|\w+);/gi, (whole, code: string) => {
  if (code[0] !== "#") return ENTITIES[code] ?? whole;
  const point = /^#x/i.test(code) ? parseInt(code.slice(2), 16) : Number(code.slice(1));
  return point > 0 && point <= 0x10ffff ? String.fromCodePoint(point) : whole;
});

const squash = (text: string) => text.replace(/[\s\u00a0\u200b]+/g, " ").trim();

/** The words a reader would see, on one line. */
export const htmlToText = (html: string): string =>
  squash(decode(html.replace(/<!--[\s\S]*?-->/g, " ").replace(/<(script|style|noscript)\b[\s\S]*?<\/\1>/gi, " ").replace(/<\/?(b|strong|em|i|u|span|a|sup|sub)\b[^>]*>/gi, "").replace(/<[^>]+>/g, " ")));

export function links(html: string, base: string): { url: string; text: string }[] {
  const found = [];
  for (const [, href, inner] of html.matchAll(/<a\b[^>]*?href\s*=\s*["']([^"']+)["'][^>]*>([\s\S]*?)<\/a>/gi)) {
    const text = htmlToText(inner!);
    if (text && URL.canParse(decode(href!), base)) found.push({ url: new URL(decode(href!), base).href, text });
  }
  return found;
}

const SCALE: Record<string, number> = { b: 1e9, billion: 1e9, m: 1e6, million: 1e6, k: 1e3, thousand: 1e3 };
/** "84.68" and "billion" become 84680000000, without rounding errors. */
export function toNumber(digits: string, unit = ""): number {
  const value = Number(digits.replaceAll(",", ""));
  if (!Number.isFinite(value)) throw new Error(`"${digits}" is not a number`);
  return Number((value * (SCALE[unit.toLowerCase()] ?? 1)).toPrecision(12));
}
