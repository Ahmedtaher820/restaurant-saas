/**
 * Builds a stable fingerprint for draft dedupe across pages/files.
 * Uses normalized names + price when present; never invents missing data.
 */
export function buildProductFingerprint(input: {
  nameAr?: string | null;
  nameEn?: string | null;
  priceMinor?: number | null;
  sizeLabel?: string | null;
}): string {
  const name = normalizeText(input.nameEn) || normalizeText(input.nameAr) || 'unnamed';
  const price =
    input.priceMinor === null || input.priceMinor === undefined
      ? 'noprice'
      : String(input.priceMinor);
  const size = normalizeText(input.sizeLabel) || 'nosize';
  return `${name}|${price}|${size}`;
}

/**
 * Category fingerprint from bilingual names.
 */
export function buildCategoryFingerprint(input: {
  nameAr?: string | null;
  nameEn?: string | null;
}): string {
  return normalizeText(input.nameEn) || normalizeText(input.nameAr) || 'uncategorized';
}

function normalizeText(value?: string | null): string {
  return (value ?? '')
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim()
    .replace(/\s+/g, ' ');
}
