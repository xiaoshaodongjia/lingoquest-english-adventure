/** Shared by the author compiler and directory; it never coerces foreign query objects. */
export function normalizeCourseSearch(value) {
  return typeof value === 'string'
    ? value
        .normalize('NFKC')
        .toLowerCase()
        .replace(/[’‘ʼ＇`´]/gu, "'")
        .replace(/([\p{L}\p{N}])'(?=[\p{L}\p{N}])/gu, '$1')
        .replace(/[^\p{L}\p{N}\s-]+/gu, ' ')
        .replace(/[\u200B-\u200D\uFEFF]/gu, ' ')
        .replace(/\s+/gu, ' ')
        .trim()
    : '';
}
