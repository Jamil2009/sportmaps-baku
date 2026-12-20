const AZ: Record<string, string> = {
  ə: 'a',
  ı: 'i',
  i̇: 'i',
  ş: 's',
  ç: 'c',
  ğ: 'g',
  ö: 'o',
  ü: 'u',
  x: 'h',
  q: 'g',
  é: 'e',
};

const RU: Record<string, string> = {
  а: 'a', б: 'b', в: 'v', г: 'g', д: 'd', е: 'ye', ё: 'yo', ж: 'j', з: 'z', и: 'i', й: 'y',
  к: 'k', л: 'l', м: 'm', н: 'n', о: 'o', п: 'p', р: 'r', с: 's', т: 't', у: 'u', ф: 'f',
  х: 'h', ц: 'ts', ч: 'c', ш: 's', щ: 's', ъ: '', ы: 'i', ь: '', э: 'e', ю: 'yu', я: 'ya',
};

const SOFT: Record<string, string> = { я: 'a', е: 'e', ё: 'o', ю: 'u' };

/**
 * Folds Azerbaijani Latin and Russian Cyrillic into one plain Latin form, so "Ясамал",
 * "Yasamal" and "yasamal" all match, and "Xətai" matches "Хатаи".
 */
export function fold(text: string): string {
  let s = text.toLowerCase().replace(/дж/g, 'c').replace(/kh/g, 'h').replace(/sh/g, 's').replace(/ch/g, 'c');
  s = s.replace(/i̇/g, 'i');
  let out = '';
  let prev = ' ';
  for (const ch of s) {
    // я/е/ё/ю read as "ya, ye…" only at the start of a word or after a vowel: Ясамал → yasamal,
    // but Гянджлик → ganclik and Дарнагюль → darnagul, as in Azerbaijani spelling.
    const soft = SOFT[ch];
    out += soft && !/[\s\p{P}аеёиоуыэюяaeiou]/u.test(prev) ? soft : (AZ[ch] ?? RU[ch] ?? ch);
    prev = ch;
  }
  return out.replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
}

/** Every word of the query must appear somewhere in the (already folded) haystack. */
export function matches(haystack: string, query: string): boolean {
  return matchesWords(haystack, queryWords(query));
}

/** The query split into folded words: work this out once, then test many venues with it. */
export const queryWords = (query: string) => fold(query).split(' ').filter(Boolean);
export const matchesWords = (haystack: string, words: string[]) => words.every((w) => haystack.includes(w));
