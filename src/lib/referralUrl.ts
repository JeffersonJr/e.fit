export function buildReferralSignupUrl(origin: string, token: string): string {
  const url = new URL('/login', origin);
  url.searchParams.set('ref', token);
  return url.toString();
}
