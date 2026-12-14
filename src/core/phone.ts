/** Azerbaijani operator and city codes that follow +994. */
const MOBILE = ['10', '50', '51', '55', '60', '70', '77', '99'];
const LANDLINE = ['12', '18', '22', '24', '25'];

/**
 * Normalises an Azerbaijani phone number to E.164 (+994XXXXXXXXX).
 * Accepts "+994 50 123 45 67", "050-123-45-67", "(012) 4931234", "994501234567", "501234567".
 */
export function normalizePhone(raw: string): string | undefined {
  let d = raw.replace(/\D/g, '');
  if (d.startsWith('00994')) d = d.slice(2);
  if (d.length === 13 && d.startsWith('9940')) d = d.slice(4); // +994 (012) …
  else if (d.length === 12 && d.startsWith('994')) d = d.slice(3);
  else if (d.length === 10 && d.startsWith('0')) d = d.slice(1);
  if (d.length !== 9) return undefined;
  const code = d.slice(0, 2);
  if (!MOBILE.includes(code) && !LANDLINE.includes(code)) return undefined;
  return '+994' + d;
}

export const isMobile = (e164: string) => MOBILE.includes(e164.slice(4, 6));

/** +994501234567 → "+994 50 123 45 67". */
export function formatPhone(e164: string): string {
  const m = /^\+994(\d{2})(\d{3})(\d{2})(\d{2})$/.exec(e164);
  return m ? `+994 ${m[1]} ${m[2]} ${m[3]} ${m[4]}` : e164;
}

export const whatsappLink = (e164: string) => `https://wa.me/${e164.replace(/\D/g, '')}`;
