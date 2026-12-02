import type { IngredientUnit } from '@/types';

export interface CookingYieldEstimate {
  rawName: string;
  rawPerCooked: number;
  cookedYield: string;
  preparation: string;
}

const COOKED_MARKER = /\b(cozid[oa]s?|grelhad[oa]s?|assad[oa]s?|preparad[oa]s?|refogad[oa]s?|desfiad[oa]s?|ao vapor|pront[oa]s?)\b/i;

const COOKING_YIELDS: Array<{
  food: RegExp;
  rawPerCooked: number;
  cookedYield: string;
}> = [
  { food: /\barroz\b/i, rawPerCooked: 1 / 3, cookedYield: 'aprox. 3× o peso cru' },
  { food: /\bfeij[aã]o|lentilha|gr[aã]o[- ]de[- ]bico|ervilha\b/i, rawPerCooked: 1 / 2.5, cookedYield: 'aprox. 2,5× o peso cru' },
  { food: /\bmacarr[aã]o|massa|espaguete|penne|quinoa\b/i, rawPerCooked: 1 / 2.5, cookedYield: 'aprox. 2,5× o peso cru' },
  { food: /\bfrango|peito de peru|peru\b/i, rawPerCooked: 1 / 0.75, cookedYield: 'rendimento cozido aprox. 75%' },
  { food: /\bcarne\b|patinho|ac[eé]m|alcatra|cox[aã]o|m[uú]sculo\b/i, rawPerCooked: 1 / 0.75, cookedYield: 'rendimento cozido aprox. 75%' },
  { food: /\bporco|su[ií]no|lombo\b/i, rawPerCooked: 1 / 0.77, cookedYield: 'rendimento cozido aprox. 77%' },
  { food: /\bpeixe|salm[aã]o|til[aá]pia|atum\b/i, rawPerCooked: 1 / 0.8, cookedYield: 'rendimento cozido aprox. 80%' },
  { food: /\bbatata|mandioca|aipim|inhame\b/i, rawPerCooked: 1 / 0.95, cookedYield: 'rendimento cozido aprox. 95%' },
];

/** Estimated raw purchase weight per gram of ingredient as served in the diet. */
export function estimateRawConversion(name: string, unit: IngredientUnit): CookingYieldEstimate | null {
  if (unit !== 'g' || !COOKED_MARKER.test(name)) return null;
  const yieldInfo = COOKING_YIELDS.find((item) => item.food.test(name));
  if (!yieldInfo) return null;

  const rawName = name
    .replace(COOKED_MARKER, '')
    .replace(/\s*[-–,(]+\s*$/, '')
    .replace(/\s+/g, ' ')
    .trim();

  return {
    rawName: rawName || name.trim(),
    rawPerCooked: yieldInfo.rawPerCooked,
    cookedYield: yieldInfo.cookedYield,
    preparation: name.trim(),
  };
}
