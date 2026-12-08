import { expect, test, type Page } from '@playwright/test';

type Credentials = { email?: string; password?: string };

const accounts: Record<'user' | 'personal' | 'student' | 'admin', Credentials> = {
  user: { email: process.env.E2E_USER_EMAIL ?? process.env.E2E_EMAIL, password: process.env.E2E_USER_PASSWORD ?? process.env.E2E_PASSWORD },
  personal: { email: process.env.E2E_PERSONAL_EMAIL, password: process.env.E2E_PERSONAL_PASSWORD },
  student: { email: process.env.E2E_STUDENT_EMAIL, password: process.env.E2E_STUDENT_PASSWORD },
  admin: { email: process.env.E2E_ADMIN_EMAIL, password: process.env.E2E_ADMIN_PASSWORD },
};
const corsHeaders = {
  'access-control-allow-origin': '*',
  'access-control-allow-headers': 'authorization, x-client-info, apikey, content-type',
  'access-control-allow-methods': 'GET, POST, PATCH, DELETE, OPTIONS',
};

async function login(page: Page, credentials: Credentials) {
  await page.goto('/login');
  await page.locator('#auth-email').fill(credentials.email!);
  await page.locator('#auth-password').fill(credentials.password!);
  await page.getByRole('button', { name: 'Entrar', exact: true }).click();
  const outcome = await Promise.race([
    page.waitForURL((url) => !url.pathname.startsWith('/login'), { timeout: 20_000 }).then(() => ({ ok: true as const })),
    page.getByRole('alert').waitFor({ state: 'visible', timeout: 20_000 }).then(async () => ({ ok: false as const, text: (await page.getByRole('alert').innerText()).trim() })).catch(() => ({ ok: false as const, text: '' })),
  ]);
  if (!outcome.ok) throw new Error(`Login E2E falhou: ${outcome.text || 'não houve retorno de autenticação em 20 segundos'}. Verifique as credenciais desta conta QA.`);
}

function requireAccount(role: keyof typeof accounts) {
  const { email, password } = accounts[role];
  test.skip(!email || !password, `Configure E2E_${role.toUpperCase()}_EMAIL e E2E_${role.toUpperCase()}_PASSWORD com uma conta QA real.`);
  if (role === 'admin') test.skip(email?.toLowerCase() !== 'contato@jeffersonjunior.com.br', 'A conta E2E_ADMIN precisa ser o administrador do projeto.');
}

test('onboarding apresenta Usuário padrão, Personal e Aluno', async ({ page }) => {
  const email = process.env.E2E_ONBOARDING_EMAIL;
  const password = process.env.E2E_ONBOARDING_PASSWORD;
  test.skip(!email || !password, 'Use conta nova não configurada via E2E_ONBOARDING_EMAIL/PASSWORD para validar o onboarding.');
  await login(page, { email, password });
  await expect(page).toHaveURL(/\/onboarding/);
  const options = page.getByRole('radiogroup', { name: 'Tipo de perfil inicial' });
  await expect(options.getByRole('radio', { name: /Usuário.*padrão/ })).toHaveAttribute('aria-checked', 'true');
  await expect(options.getByRole('radio', { name: 'Personal' })).toBeVisible();
  await expect(options.getByRole('radio', { name: 'Aluno' })).toBeVisible();
  await options.getByRole('radio', { name: 'Personal' }).click();
  await expect(options.getByRole('radio', { name: 'Personal' })).toHaveAttribute('aria-checked', 'true');
  await options.getByRole('radio', { name: 'Aluno' }).click();
  await expect(options.getByRole('radio', { name: 'Aluno' })).toHaveAttribute('aria-checked', 'true');
  if (process.env.E2E_MUTATING_TESTS === '1') {
    const accountType = process.env.E2E_ONBOARDING_ACCOUNT_TYPE ?? 'user';
    await options.getByRole('radio', { name: new RegExp(accountType === 'personal' ? 'Personal' : accountType === 'student' ? 'Aluno' : 'Usuário') }).click();
    await page.getByLabel('Nome ou apelido').fill('Conta QA e.fit');
    await page.getByRole('button', { name: 'Continuar' }).click();
    await page.getByLabel('Idade (anos)').fill('30');
    await page.getByLabel('Peso (kg)').fill('70');
    await page.getByLabel('Altura (cm)').fill('170');
    await page.getByRole('button', { name: 'Continuar' }).click();
    await page.getByRole('radiogroup', { name: 'Perfil corporal' }).getByRole('radio', { name: 'Homem' }).click();
    await page.getByRole('button', { name: 'Continuar' }).click();
    await page.getByRole('radiogroup', { name: 'Rotina diária' }).getByRole('radio').first().click();
    await page.getByRole('button', { name: 'Continuar' }).click();
    await page.getByRole('radiogroup', { name: 'Nível atual de condicionamento' }).getByRole('radio').first().click();
    await page.getByRole('button', { name: 'Continuar' }).click();
    await page.getByRole('button', { name: /Salvar e começar/ }).click();
    await expect(page).toHaveURL(/\/app/);
    await page.goto('/professional');
    if (accountType === 'personal') await expect(page).toHaveURL(/\/professional/);
    else await expect(page).toHaveURL(/\/app/);
  }
});

test('Usuário não acessa portal profissional nem edição assistida exclusiva', async ({ page }) => {
  requireAccount('user');
  await login(page, accounts.user);
  await page.goto('/professional');
  await expect(page).toHaveURL(/\/app/);
  await page.goto('/create/ai/workout');
  await expect(page).toHaveURL(/\/create\/ai\/workout/);
  await expect(page.getByRole('heading', { name: /1\. Objetivo e Nível/ })).toBeVisible();
});

test('Personal acessa carteira e painel de acompanhamento', async ({ page }) => {
  requireAccount('personal');
  await login(page, accounts.personal);
  await page.goto('/professional');
  await expect(page).toHaveURL(/\/professional/);
  await expect(page.getByRole('heading', { name: /portal de profissionais/i })).toBeVisible();
  await page.goto('/professional/students');
  await expect(page.getByRole('heading', { name: 'Meus Alunos' })).toBeVisible();
  await expect(page.getByTestId('trainer-student-cards').or(page.getByText('Sua carteira está vazia'))).toBeVisible();
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/app');
  const bottom = page.getByRole('navigation', { name: 'Navegação inferior' });
  await expect(bottom.getByRole('link')).toHaveCount(5);
  for (const label of ['Meus Alunos', 'Minha Vitrine', 'Social', 'Perfil']) await expect(bottom.getByRole('link', { name: label })).toBeVisible();
  for (const label of ['Treinos', 'Dieta', 'Evolução']) await expect(bottom.getByRole('link', { name: label })).toHaveCount(0);
  await bottom.getByRole('link', { name: 'Minha Vitrine' }).click();
  await expect(page.getByLabel('Imagem do anúncio (URL)')).toBeVisible();
  await expect(page.getByText('Prévia do anúncio')).toBeVisible();
  await page.goto('/profile');
  await expect(page.getByRole('heading', { name: 'Academias onde dou aula' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Notificações' })).toBeVisible();
  for (const removedLabel of ['Meta diária de água', 'Perfil corporal', 'Lista de compras familiar', 'Seus focos de treino', 'Ofensiva atual']) {
    await expect(page.getByText(removedLabel, { exact: true })).toHaveCount(0);
  }
  for (const route of ['/create', '/create/import', '/create/ai', '/create/ai/workout', '/create/ai/diet', '/create/ai/combined']) {
    await page.goto(route);
    await expect(page).toHaveURL(new RegExp(`${route}(?:$|[?#])`));
    await expect(page.getByRole('main').first()).toBeVisible();
  }
});

test('Aluno acompanha o plano e não acessa edição de prescrição', async ({ page }) => {
  requireAccount('student');
  await login(page, accounts.student);
  await page.goto('/student');
  await expect(page).toHaveURL(/\/student/);
  await expect(page.getByTestId('student-consumption-view')).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Meu Acompanhamento' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Treino de hoje' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Plano alimentar' })).toBeVisible();
  await expect(page.locator('body')).not.toContainText(/Prescrever treino|Criar novo|Editar dieta|Perfil profissional e vitrine/i);
  await page.goto('/professional');
  await expect(page).toHaveURL(/\/student/);
  for (const route of ['/create', '/create/import', '/create/ai', '/create/ai/workout', '/create/ai/diet', '/create/ai/combined', '/edit-workout/new']) {
    await page.goto(route);
    await expect(page).toHaveURL(/\/(student|app)(?:$|[?#])/, { timeout: 20_000 });
    await expect(page.getByRole('heading', { name: /1\. Objetivo e Nível/ })).toHaveCount(0);
  }
  await page.goto('/workouts');
  await expect(page.locator('body')).toContainText(/treino|rotina/i);
  await expect(page.getByRole('button', { name: /Arquivados|Novo/i })).toHaveCount(0);
  await expect(page.getByRole('button', { name: /Duplicar|Excluir|Arquivar/i })).toHaveCount(0);
  const playbackLinks = await page.locator('a[href^="/active-workout/"]').count();
  expect(playbackLinks).toBeLessThanOrEqual(1);
  await page.goto('/diet');
  await expect(page.getByRole('button', { name: 'Editar', exact: true })).toHaveCount(0);
  await page.goto('/professionals');
  await expect(page.getByRole('heading', { name: 'Encontre seu profissional de saúde' })).toBeVisible();
});

test('Usuário padrão pode abrir a Vitrine e gerar convite por indicação', async ({ page }) => {
  requireAccount('user');
  await login(page, accounts.user);
  await page.goto('/professionals');
  await expect(page.getByRole('heading', { name: 'Encontre seu profissional de saúde' })).toBeVisible();
  await page.goto('/profile');
  await expect(page.getByRole('heading', { name: 'Convide alguém para o e.fit' })).toBeVisible();
  await expect(page.getByLabel('E-mail de quem deseja convidar')).toBeVisible();
});

test('Admin mantém acesso ao painel e portal profissional', async ({ page }) => {
  requireAccount('admin');
  await login(page, accounts.admin);
  await page.goto('/dashboardefit');
  await expect(page).toHaveURL(/\/dashboardefit/);
  await page.goto('/professional');
  await expect(page).toHaveURL(/\/professional/);
  await expect(page.getByRole('heading', { name: /portal de profissionais/i })).toBeVisible();
  await page.goto('/profile');
  const roleSwitcher = page.getByLabel('Alternador de Visão');
  await expect(roleSwitcher).toBeVisible();
  const primaryNavigation = page.getByRole('navigation', { name: 'Navegação principal' });
  await roleSwitcher.selectOption('personal');
  await expect(primaryNavigation.getByRole('link', { name: 'Meus Alunos' })).toBeVisible();
  await expect(primaryNavigation.getByRole('link', { name: 'Minha Vitrine' })).toBeVisible();
  await roleSwitcher.selectOption('student');
  await expect(primaryNavigation.getByRole('link', { name: 'Meu acompanhamento' })).toBeVisible();
  await expect(primaryNavigation.getByRole('link', { name: 'Criar' })).toHaveCount(0);
  const studentNavLinks = primaryNavigation.getByRole('link').filter({ hasText: /^(Início|Treinos|Dieta|Evolução|Social)$/ });
  await expect(studentNavLinks).toHaveCount(5);
  await expect(primaryNavigation.getByRole('link', { name: 'Início' })).toHaveAttribute('href', '/student');
  for (const label of ['Treinos', 'Dieta', 'Evolução', 'Social']) await expect(primaryNavigation.getByRole('link', { name: label })).toBeVisible();
  await roleSwitcher.selectOption('user');
  await expect(primaryNavigation.getByRole('link', { name: 'Meu acompanhamento' })).toHaveCount(0);
  await roleSwitcher.selectOption('admin');
  await page.goto('/app');
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(page.getByRole('banner').getByLabel('Alternador de Visão')).toHaveCount(0);
  await expect(page.locator('body')).not.toContainText(/Modo Visualização|Voltar ao Admin/);
  await page.goto('/profile');
  const mobileRoleSwitcher = page.getByLabel('Alternador de Visão');
  await mobileRoleSwitcher.selectOption('personal');
  const roleBottomNav = page.getByRole('navigation', { name: 'Navegação inferior' });
  await expect(roleBottomNav.getByRole('link', { name: 'Meus Alunos' })).toBeVisible();
  await expect(roleBottomNav.getByRole('link', { name: 'Minha Vitrine' })).toBeVisible();
  await mobileRoleSwitcher.selectOption('admin');
  await expect(mobileRoleSwitcher).toHaveValue('admin');
});

test('Personal abre o Hub do aluno ao selecionar um card da carteira', async ({ page }) => {
  requireAccount('personal');
  await login(page, accounts.personal);
  await page.goto('/professional/students');
  await expect(page.getByRole('heading', { name: 'Meus Alunos' })).toBeVisible();
  const cards = page.getByTestId('trainer-student-cards').getByRole('button');
  test.skip(await cards.count() === 0, 'Vincule ao menos um aluno aceito à conta E2E_PERSONAL para testar a abertura do Hub.');
  await cards.first().click();
  await expect(page.getByRole('heading', { name: /Hub do Aluno/ })).toBeVisible();
  await expect(page.getByRole('navigation', { name: 'Seções do aluno' })).toBeVisible();
  await expect(page.getByRole('button', { name: /Treinos/ })).toHaveAttribute('aria-pressed', 'true');
  await page.getByRole('button', { name: /Dietas/ }).click();
  await expect(page.getByRole('heading', { name: 'Planos alimentares' })).toBeVisible();
  await page.getByRole('button', { name: /Evolução/ }).click();
  await expect(page.getByRole('heading', { name: 'Evolução & Check-ins' })).toBeVisible();
});

test('Slider de água atualiza o total diário com a meta escolhida', async ({ page }) => {
  requireAccount('user');
  await login(page, accounts.user);
  await page.goto('/app');
  const slider = page.getByRole('slider', { name: 'Consumo de água hoje' });
  await expect(slider).toBeVisible();
  const max = Number(await slider.getAttribute('max'));
  expect(max).toBeGreaterThan(0);
  await expect(page.getByRole('button', { name: /250 ml|500 ml|Estornar/i })).toHaveCount(0);
  let rpcBody: { p_amount_ml?: number } | null = null;
  await page.route('**/rest/v1/rpc/set_water_intake_total', async (route) => {
    rpcBody = route.request().postDataJSON() as { p_amount_ml?: number };
    await route.fulfill({ status: 200, contentType: 'application/json', body: String(max) });
  });
  const write = page.waitForRequest((request) => request.url().includes('/rest/v1/rpc/set_water_intake_total') && request.method() === 'POST');
  await slider.evaluate((element, value) => {
    const input = element as HTMLInputElement;
    const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set;
    setter?.call(input, String(value));
    input.dispatchEvent(new Event('input', { bubbles: true }));
    input.dispatchEvent(new Event('change', { bubbles: true }));
  }, max);
  await write;
  await expect.poll(() => rpcBody?.p_amount_ml).toBe(max);
  await expect(page.getByText(new RegExp(`${max}\\s*ml\\s*de\\s*${max}\\s*ml`, 'i'))).toBeVisible();
});

test('Núcleo de IA aparece na Home e acompanha geração até sucesso', async ({ page }) => {
  const credentials = accounts.user.email && accounts.user.password ? accounts.user : accounts.personal;
  test.skip(!credentials.email || !credentials.password, 'Configure uma conta de usuário padrão ou Personal para exercitar a geração de treino por IA.');
  await login(page, credentials);
  await page.goto('/app');
  await expect(page.getByRole('img', { name: 'Núcleo de IA em repouso' })).toBeVisible();
  await page.goto('/create/ai/workout');
  await expect(page.getByRole('heading', { name: /1\. Objetivo e Nível/ })).toBeVisible({ timeout: 15_000 });
  await page.getByRole('button', { name: 'Próximo', exact: true }).click();
  await expect(page.getByRole('heading', { name: /2\. Foco Muscular e Duração/ })).toBeVisible();
  await page.getByRole('button', { name: 'Próximo', exact: true }).click();
  await expect(page.getByRole('heading', { name: /3\. Frequência e Equipamentos/ })).toBeVisible();
  await page.getByRole('button', { name: 'Próximo', exact: true }).click();
  await expect(page.getByRole('heading', { name: /4\. Restrições e Preferências/ })).toBeVisible();
  await page.getByRole('button', { name: /Gerar rotina de/ }).click();
  await expect(page.getByRole('img', { name: 'IA pensando' })).toBeVisible({ timeout: 2_000 });
  await expect(page.getByRole('img', { name: 'IA concluiu com sucesso' })).toBeVisible({ timeout: 5_000 });
  await expect(page.locator('body')).not.toContainText(/TypeError|stack trace|undefined is not/i);
});

test('Skeletons de Dieta, Treino, Social, Perfil, Compras e Vitrine suportam tema claro e escuro', async ({ page }) => {
  requireAccount('user');
  await login(page, accounts.user);
  await page.waitForLoadState('networkidle', { timeout: 10_000 }).catch(() => undefined);
  const targets = [
    ['/diet', 'Carregando sua dieta', '/rest/v1/diets?'],
    ['/workouts', 'Carregando seus treinos', '/rest/v1/workouts?'],
    ['/social', 'Carregando feed social', '/rest/v1/rpc/social_feed'],
    ['/profile', 'Carregando atividade do perfil', '/rest/v1/workout_sessions?'],
    ['/shopping', 'Carregando sua lista de compras', '/rest/v1/shopping_checklist_items?'],
    ['/professionals', 'Carregando vitrine de profissionais', '/rest/v1/rpc/professional_public_directory'],
  ] as const;
  for (const [route, label, requestPath] of targets) {
    let releaseResponse!: () => void;
    const responseGate = new Promise<void>((resolve) => { releaseResponse = resolve; });
    let intercepted = false;
    const pendingRoutes = new Set<Promise<void>>();
    const routePattern = `**${requestPath}*`;
    const holdDataResponse = (requestRoute: import('@playwright/test').Route) => {
      intercepted = true;
      let continued = false;
      const completion = (async () => {
        await responseGate;
        if (continued) return;
        continued = true;
        try {
          await requestRoute.continue();
        } catch (error) {
          const message = error instanceof Error ? error.message : String(error);
          // Navigation can cancel a held request, or Playwright can close the
          // route while the page/context is shutting down. Those are expected;
          // unexpected route failures should still fail the test.
          if (!/route is already handled|target page, context or browser has been closed|page was closed|net::ERR_ABORTED/i.test(message)) {
            throw error;
          }
        }
      })();
      pendingRoutes.add(completion);
      void completion.then(
        () => pendingRoutes.delete(completion),
        () => pendingRoutes.delete(completion),
      );
      return completion;
    };
    await page.route(routePattern, holdDataResponse);
    try {
      // Observe and hold the exact request that controls this module's loading
      // state. Other background PostgREST calls must not create false positives.
      const dataRequest = page.waitForRequest((request) => request.url().includes(requestPath), { timeout: 15_000 });
      await Promise.all([page.goto(route, { waitUntil: 'domcontentloaded' }), dataRequest]);
      await expect.poll(() => intercepted, { message: `a consulta ${requestPath} de ${route} deve ser interceptada` }).toBe(true);
      await expect(page.getByRole('status', { name: label })).toBeVisible({ timeout: 5_000 });
      for (const theme of ['light', 'dark']) {
        await page.evaluate((value) => { document.documentElement.dataset.theme = value; }, theme);
        await expect(page.getByRole('status', { name: label })).toBeVisible();
        const dimensions = await page.evaluate(() => ({ width: document.documentElement.clientWidth, scroll: document.documentElement.scrollWidth }));
        expect(dimensions.scroll, `overflow em ${route} no tema ${theme}`).toBeLessThanOrEqual(dimensions.width);
      }
    } finally {
      releaseResponse();
      // Drain every handler before removing the route so no continuation is
      // left racing with page.unroute() or the next navigation.
      await Promise.allSettled([...pendingRoutes]);
      await page.unroute(routePattern, holdDataResponse);
    }
  }
});

test('Perfil oferece preferências, conexões, região, academias e vínculo familiar', async ({ page }) => {
  requireAccount('user');
  await login(page, accounts.user);
  await page.goto('/profile');
  await expect(page.getByLabel(/Cidade ou região/)).toBeVisible();
  await expect(page.getByRole('button', { name: /\d+ seguidores/ })).toBeVisible();
  await expect(page.getByRole('button', { name: /\d+ seguindo/ })).toBeVisible();
  await expect(page.getByLabel('Handle do Instagram da academia')).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Lista de compras familiar' })).toBeVisible();
  await expect(page.getByPlaceholder('E-mail da pessoa')).toBeVisible();
  await page.getByRole('button', { name: /seguidores/ }).click();
  const communitySection = page.locator('section').filter({ hasText: 'Comunidade e preferências' });
  // In this section the first divided panel is Connections; the second is Gyms.
  const connectionsPanel = communitySection.locator('div.border-t').first();
  await expect(connectionsPanel.locator('div.mt-3.space-y-2')).toBeVisible();
});

test('Convites de família e indicação geram vínculo/link compartilhável', async ({ page }) => {
  requireAccount('user');
  test.skip(process.env.E2E_MUTATING_TESTS !== '1', 'Defina E2E_MUTATING_TESTS=1 para criar e cancelar um convite de família e gerar um link de indicação.');
  await login(page, accounts.user);
  await page.goto('/profile');
  const uniqueEmail = `family-${Date.now()}@example.test`;
  await page.getByLabel('E-mail do familiar').fill(uniqueEmail);
  await page.getByRole('button', { name: 'Convidar', exact: true }).click();
  await expect(page.getByText(`Convite pendente · ${uniqueEmail}`)).toBeVisible();
  await page.getByRole('button', { name: 'Cancelar' }).click();
  await page.getByLabel('E-mail de quem deseja convidar').fill(`referral-${Date.now()}@example.test`);
  await page.getByRole('button', { name: 'Gerar convite' }).click();
  await expect(page.getByLabel('Link do convite')).toHaveValue(/\/login\?ref=/);
});

test('Personal pode corrigir e excluir convite de aluno pendente', async ({ page }) => {
  requireAccount('personal');
  test.skip(process.env.E2E_MUTATING_TESTS !== '1', 'Defina E2E_MUTATING_TESTS=1 para criar, editar e remover um convite de teste.');
  await login(page, accounts.personal);
  // A database invite requires an active professional profile. Prepare the
  // profile through the same public form used by Personal accounts before
  // testing the student invitation UI.
  await page.goto('/professional/showcase');
  const publicName = page.getByLabel('Nome público');
  await expect(publicName).toBeVisible();
  if (!(await publicName.inputValue()).trim()) await publicName.fill('Personal QA e.fit');
  const profileSave = page.waitForResponse((response) => response.url().includes('/rest/v1/rpc/professional_save_profile') && response.request().method() === 'POST');
  await page.getByRole('button', { name: 'Salvar perfil' }).click();
  const profileResponse = await profileSave;
  expect(profileResponse.status(), await profileResponse.text()).toBeLessThan(400);
  await expect(page.getByRole('status').filter({ hasText: 'Perfil profissional salvo' })).toBeVisible();
  await page.goto('/professional/students');
  await page.getByRole('button', { name: 'Cadastrar aluno' }).first().click();
  const email = `student-${Date.now()}@example.test`;
  await page.getByLabel('Nome completo').fill('Aluno QA temporário');
  await page.getByLabel('E-mail', { exact: true }).fill(email);
  const inviteResponse = page.waitForResponse((response) => response.url().includes('/rest/v1/rpc/trainer_send_invite') && response.request().method() === 'POST');
  await page.getByRole('button', { name: 'Salvar e convidar' }).click();
  const response = await inviteResponse;
  expect(response.status(), await response.text()).toBeLessThan(400);
  await expect(page.getByRole('status').filter({ hasText: /Convite registrado|Pré-cadastro salvo/ })).toBeVisible();
  const inviteCard = page.getByTestId('trainer-student-cards').locator('article').filter({ hasText: email });
  await expect(inviteCard).toBeVisible({ timeout: 10_000 });
  await inviteCard.getByRole('button', { name: `Editar convite para ${email}` }).click();
  await page.getByLabel('Nome completo').fill('Aluno QA atualizado');
  await page.getByRole('button', { name: 'Salvar alterações' }).click();
  await expect(page.getByText('Aluno QA atualizado')).toBeVisible();
  await page.locator('article').filter({ hasText: email }).getByRole('button', { name: `Excluir convite para ${email}` }).click();
  await expect(page.getByText(email)).toHaveCount(0);
});

test('Perfil salva e exibe academia por Instagram com resposta CORS válida', async ({ page }) => {
  requireAccount('user');
  await login(page, accounts.user);
  const edgeUrl = /\/functions\/v1\/instagram-gym-lookup(?:\?|$)/;
  let savedHandle: string | undefined;
  const functionFailures: string[] = [];
  page.on('requestfailed', (request) => {
    if (edgeUrl.test(request.url())) functionFailures.push(`${request.method()} ${request.failure()?.errorText ?? 'request failed'}`);
  });
  await page.route('**/functions/v1/instagram-gym-lookup**', async (route) => {
    if (route.request().method() === 'OPTIONS') {
      await route.fulfill({ status: 204, headers: corsHeaders });
      return;
    }
    savedHandle = (route.request().postDataJSON() as { handle?: string }).handle;
    await route.fulfill({
      status: 200,
      headers: { ...corsHeaders, 'content-type': 'application/json' },
      body: JSON.stringify({ gym: { id: 'e2e-gym', instagram_handle: 'fit.qa.e2e', display_name: 'Academia QA e.fit', logo_url: null, metadata_source: 'fallback' }, lookup: 'fallback' }),
    });
  });

  await page.goto('/profile');
  await expect(page.getByRole('heading', { name: 'Academias onde você treina' })).toBeVisible();
  await page.getByLabel('Handle do Instagram da academia').fill('@Fit.QA.E2E');
  const previewResponse = page.waitForResponse((response) => edgeUrl.test(response.url()) && response.request().method() === 'POST');
  await page.getByRole('button', { name: 'Buscar' }).click();
  const preview = await previewResponse;
  expect(preview.status()).toBe(200);
  await expect(page.getByLabel('Prévia da academia encontrada')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Confirmar e Vincular' })).toBeVisible();
  const linkResponse = page.waitForResponse((response) => edgeUrl.test(response.url()) && response.request().method() === 'POST');
  await page.getByRole('button', { name: 'Confirmar e Vincular' }).click();
  const response = await linkResponse;
  expect(response.status()).toBe(200);
  expect(await response.headerValue('access-control-allow-origin')).toBe('*');
  const savedGym = page.locator('article').filter({ has: page.getByRole('button', { name: 'Remover Academia QA e.fit' }) });
  await expect(savedGym).toBeVisible();
  await expect(savedGym.getByText(/@?fit\.qa\.e2e/i)).toBeVisible();
  expect(savedHandle).toBe('fit.qa.e2e');
  expect(functionFailures).toEqual([]);
  await page.unroute('**/functions/v1/instagram-gym-lookup**');
});

test('erro crítico no feed mostra UX amigável e chama a Edge Function de alerta', async ({ page }) => {
  requireAccount('user');
  await login(page, accounts.user);
  let capturedAlert: Record<string, unknown> | null = null;
  await page.route('**/rest/v1/rpc/social_feed*', async (route) => {
    if (route.request().method() === 'OPTIONS') {
      await route.fulfill({ status: 204, headers: corsHeaders });
      return;
    }
    await route.fulfill({ status: 500, headers: corsHeaders, contentType: 'application/json', body: JSON.stringify({ code: 'XX000', message: 'RAW_DATABASE_INTERNAL_ERROR' }) });
  });
  await page.route('**/functions/v1/error-alert**', async (route) => {
    if (route.request().method() === 'OPTIONS') {
      await route.fulfill({ status: 204, headers: corsHeaders });
      return;
    }
    capturedAlert = route.request().postDataJSON() as Record<string, unknown>;
    await route.fulfill({ status: 200, headers: corsHeaders, contentType: 'application/json', body: JSON.stringify({ ok: true }) });
  });
  const [request] = await Promise.all([
    page.waitForRequest((candidate) => candidate.url().includes('/functions/v1/error-alert') && candidate.method() === 'POST', { timeout: 15_000 }),
    page.goto('/social'),
  ]);
  const message = page.getByRole('alert');
  await expect(message).toContainText('Não foi possível carregar a comunidade.');
  await expect(message).not.toContainText('RAW_DATABASE_INTERNAL_ERROR');
  expect(request.url()).toMatch(/\/functions\/v1\/error-alert(?:\?|$)/);
  await expect.poll(() => capturedAlert).toMatchObject({ severity: 'critical', context: 'social-feed.load' });
});

test('Aluno tem formulário de feedback em periodicidades diária, semanal e mensal', async ({ page }) => {
  requireAccount('student');
  test.skip(process.env.E2E_STUDENT_LINKED !== '1', 'A conta de aluno precisa ter convite de Personal aceito; defina E2E_STUDENT_LINKED=1 após preparar o vínculo QA.');
  await login(page, accounts.student);
  await page.goto('/student');
  const frequency = page.getByLabel('Periodicidade');
  await expect(frequency).toBeVisible();
  await expect(frequency.locator('option')).toHaveCount(3);
  await expect(frequency.locator('option').nth(0)).toHaveText('Diário');
  await expect(frequency.locator('option').nth(1)).toHaveText('Semanal');
  await expect(frequency.locator('option').nth(2)).toHaveText('Mensal');
});

test('Social bloqueia texto impróprio antes de publicar e mostra copy amigável', async ({ page }) => {
  requireAccount('user');
  await login(page, accounts.user);
  await page.goto('/social');
  await page.getByPlaceholder('Conte como foi seu treino ou sua refeição…').fill('conteúdo de merda');
  await page.locator('input[type="file"]').setInputFiles({ name: 'qa.png', mimeType: 'image/png', buffer: Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jF0QAAAAASUVORK5CYII=', 'base64') });
  const postRequest = page.waitForRequest((request) => request.url().includes('/rest/v1/social_posts') && request.method() === 'POST', { timeout: 1_500 }).catch(() => null);
  await page.getByRole('button', { name: 'Publicar' }).click();
  await expect(page.getByText('O texto contém termos que não podem ser publicados. Revise e tente novamente.')).toBeVisible();
  expect(await postRequest, 'conteúdo bloqueado não deve criar registro no feed').toBeNull();
});

test('rotas centrais renderizam e mantêm layout sem overflow nos temas claro e escuro', async ({ page }) => {
  requireAccount('user');
  await login(page, accounts.user);
  const targets = ['/diet', '/workouts', '/social', '/profile', '/shopping', '/professionals'];
  for (const route of targets) {
    await page.goto(route);
    await expect(page.getByRole('main').first()).toBeVisible();
    await expect(page.getByRole('main')).toHaveCount(1);
    for (const theme of ['light', 'dark']) {
      await page.evaluate((value) => { document.documentElement.dataset.theme = value; }, theme);
      const dimensions = await page.evaluate(() => ({ width: document.documentElement.clientWidth, scroll: document.documentElement.scrollWidth }));
      expect(dimensions.scroll, `overflow em ${route}, tema ${theme}`).toBeLessThanOrEqual(dimensions.width);
    }
  }
});
