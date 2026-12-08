import test from 'node:test';
import assert from 'node:assert/strict';
import { buildReferralSignupUrl } from '../../src/lib/referralUrl.ts';

test('link de indicação aponta para cadastro e preserva token sem expor credenciais', () => {
  const url = new URL(buildReferralSignupUrl('https://app.efit.example', 'token com espaço'));
  assert.equal(url.pathname, '/login');
  assert.equal(url.searchParams.get('ref'), 'token com espaço');
  assert.equal(url.searchParams.has('password'), false);
});
