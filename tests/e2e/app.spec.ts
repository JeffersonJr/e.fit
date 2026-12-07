import { expect, test } from '@playwright/test';

const email = process.env.E2E_EMAIL;
const password = process.env.E2E_PASSWORD;
const protectedRoutes = ['/app', '/diet', '/workouts', '/social', '/profile', '/shopping', '/professionals', '/professional'];

test('página pública renderiza, alterna tema e não transborda no mobile', async ({ page }) => {
  const pageErrors: string[] = [];
  page.on('pageerror', (error) => pageErrors.push(error.message));
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/');
  await expect(page.locator('body')).toBeVisible();

  const themeToggle = page.getByRole('button', { name: /alternar para tema/i }).first();
  await expect(themeToggle).toBeVisible();
  await themeToggle.click();
  await expect(page.locator('html')).toHaveAttribute('data-theme', /light|dark/);

  const widths = await page.evaluate(() => ({ viewport: document.documentElement.clientWidth, content: document.documentElement.scrollWidth }));
  expect(widths.content).toBeLessThanOrEqual(widths.viewport);
  expect(pageErrors).toEqual([]);
});

test('sessão de QA abre as rotas protegidas sem voltar ao login', async ({ page }) => {
  test.skip(!email || !password, 'Defina E2E_EMAIL e E2E_PASSWORD para executar o bloco autenticado.');
  const pageErrors: string[] = [];
  const networkFailures: string[] = [];
  const httpFailures: string[] = [];
  const workoutListStatuses: number[] = [];
  page.on('pageerror', (error) => pageErrors.push(error.message));
  page.on('requestfailed', (request) => {
    const reason = request.failure()?.errorText ?? 'falha';
    if (/ERR_ABORTED|NS_BINDING_ABORTED|aborted/i.test(reason)) return; // cancelamento legítimo ao trocar de rota.
    networkFailures.push(`${request.method()} ${request.url()}: ${reason}`);
  });
  page.on('response', (response) => {
    if (response.url().includes('/rest/v1/workouts?')) workoutListStatuses.push(response.status());
    if (response.status() >= 400) httpFailures.push(`${response.status()} ${response.request().method()} ${response.url()}`);
  });

  await page.goto('/login');
  await page.locator('#auth-email').fill(email!);
  await page.locator('#auth-password').fill(password!);
  await page.getByRole('button', { name: 'Entrar', exact: true }).click();

  const loginOutcome = await Promise.race([
    page.waitForURL((url) => !url.pathname.startsWith('/login'), { timeout: 20_000 }).then(() => ({ ok: true as const })),
    page.getByRole('alert').waitFor({ state: 'visible', timeout: 20_000 }).then(async () => ({
      ok: false as const,
      message: (await page.getByRole('alert').innerText()).trim(),
    })).catch(() => ({ ok: false as const, message: '' })),
  ]);

  if (!loginOutcome.ok) {
    const detail = loginOutcome.message || 'nenhuma mensagem de erro apareceu em até 20 segundos.';
    throw new Error(`Login E2E não autenticou (${detail}). Confira se E2E_EMAIL e E2E_PASSWORD são credenciais reais de uma conta de QA ativa no Supabase deste ambiente.`);
  }

  for (const route of protectedRoutes) {
    await page.waitForLoadState('networkidle', { timeout: 10_000 }).catch(() => undefined);
    await page.goto(route, { waitUntil: 'load' });
    await expect(page).not.toHaveURL(/\/login(?:\?|$)/, { timeout: 15_000 });
    await expect(page.locator('body')).toBeVisible();
    await page.waitForFunction(() => document.readyState === 'complete');
    await expect(page.getByRole('main').first()).toBeVisible();
    await page.waitForLoadState('networkidle', { timeout: 10_000 }).catch(() => undefined);
    const dimensions = await page.evaluate(() => ({ viewport: document.documentElement.clientWidth, content: document.documentElement.scrollWidth }));
    expect(dimensions.content, `overflow horizontal em ${route}`).toBeLessThanOrEqual(dimensions.viewport);
  }

  expect(workoutListStatuses.length, 'a conta de QA deve consultar a lista Supabase de treinos').toBeGreaterThan(0);
  expect(workoutListStatuses, 'GET /rest/v1/workouts deve responder HTTP 200').toContain(200);
  expect(pageErrors, 'erros não tratados no browser').toEqual([]);
  expect(httpFailures, 'respostas HTTP com status 400+').toEqual([]);
  expect(networkFailures, 'falhas inesperadas de rede').toEqual([]);
});
