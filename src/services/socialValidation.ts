const BLOCKED_TERMS = /\b(?:puta|puto|putaria|merda|bosta|cuzao|cuzão|idiota|retardado|arrombado|vadia|viado|foda-se|fdp)\b/i;

export function validateSocialText(text: string, maxLength: number): string | null {
  if (text.trim().length > maxLength) return `Use no máximo ${maxLength} caracteres.`;
  if (BLOCKED_TERMS.test(text)) return 'O texto contém termos que não podem ser publicados. Revise e tente novamente.';
  return null;
}
