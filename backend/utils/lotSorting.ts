/**
 * Sorting helpers for auction lot numbers.
 *
 * Lot numbers are catalog strings that may carry a French suffix
 * ("9", "9bis", "9ter", "9quater"). A suffixed number must sort right
 * after its plain number and before the next integer.
 */

type ParsedLotNumber = { base: number; suffixOrder: number };

const SUFFIX_ORDER: Record<string, number> = { bis: 1, ter: 2, quater: 3 };

export const parseLotNumber = (value: unknown, fallback: unknown = ''): ParsedLotNumber => {
  const raw = (value ?? fallback ?? '').toString().trim();
  const match = raw.match(/^(\d+)([a-zA-Z]*)$/);
  if (!match) return { base: 0, suffixOrder: 0 };
  return {
    base: parseInt(match[1], 10),
    suffixOrder: SUFFIX_ORDER[match[2].toLowerCase()] ?? 0
  };
};

/** Returns a new array of lots sorted by their catalog number (suffix-aware). */
export const sortLotsByNumber = <T extends { number?: string | null; id?: number }>(lots: T[]): T[] => {
  return [...lots].sort((a, b) => {
    const aParsed = parseLotNumber(a.number, a.id);
    const bParsed = parseLotNumber(b.number, b.id);
    if (aParsed.base !== bParsed.base) return aParsed.base - bParsed.base;
    return aParsed.suffixOrder - bParsed.suffixOrder;
  });
};
