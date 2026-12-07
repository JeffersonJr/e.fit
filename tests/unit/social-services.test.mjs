import assert from 'node:assert/strict';
import test from 'node:test';
import { lookupAndLinkInstagramGym, normalizeInstagramHandle } from '../../src/services/instagramGymLookup.ts';
import { validateSocialText } from '../../src/services/socialValidation.ts';
import { generateAiWorkoutRoutine } from '../../src/services/aiWorkoutGenerator.ts';

const gym = {
  id: 'gym-qa',
  instagram_handle: 'fit.academy',
  display_name: '@fit.academy',
  logo_url: null,
  metadata_source: 'fallback',
};

test('normaliza handles do Instagram com ou sem arroba', () => {
  assert.equal(normalizeInstagramHandle('  @Fit.Academy  '), 'fit.academy');
  assert.equal(normalizeInstagramHandle('FIT_ACADEMY'), 'fit_academy');
  assert.throws(() => normalizeInstagramHandle('https://instagram.com/fit'), /Confira o @handle/);
  assert.throws(() => normalizeInstagramHandle('@@'), /Confira o @handle/);
});

test('lookup retorna a academia e envia o handle normalizado à Edge Function', async () => {
  let call;
  const client = {
    functions: { invoke: async (...args) => { call = args; return { data: { gym }, error: null }; } },
    rpc: async () => assert.fail('RPC fallback não deveria ser chamado'),
  };
  assert.deepEqual(await lookupAndLinkInstagramGym(client, '@Fit.Academy'), gym);
  assert.deepEqual(call, ['instagram-gym-lookup', { body: { handle: 'fit.academy' } }]);
});

test('falha da Edge Function salva pelo RPC seguro usando o handle como fallback', async () => {
  let rpcCall;
  const client = {
    functions: { invoke: async () => ({ data: null, error: new Error('CORS') }) },
    rpc: async (...args) => { rpcCall = args; return { data: gym, error: null }; },
  };
  assert.deepEqual(await lookupAndLinkInstagramGym(client, '@FIT.ACADEMY'), gym);
  assert.deepEqual(rpcCall, ['link_partner_gym_by_handle', { p_handle: 'fit.academy' }]);
});

test('falha de rede na Edge Function também tenta o fallback local', async () => {
  const client = {
    functions: { invoke: async () => { throw new TypeError('Failed to fetch'); } },
    rpc: async () => ({ data: [gym], error: null }),
  };
  assert.deepEqual(await lookupAndLinkInstagramGym(client, 'fit.academy'), gym);
});

test('falha de lookup e RPC vira mensagem amigável sem detalhe técnico', async () => {
  const client = {
    functions: { invoke: async () => ({ data: null, error: new Error('RAW_CORS_ERROR') }) },
    rpc: async () => ({ data: null, error: new Error('RAW_RLS_ERROR') }),
  };
  await assert.rejects(lookupAndLinkInstagramGym(client, 'fit.academy'), (error) => {
    assert.equal(error.message, 'Não foi possível salvar esta academia agora. Confira o @handle e tente novamente.');
    assert.doesNotMatch(error.message, /RAW_CORS|RAW_RLS/);
    return true;
  });
});

test('valida texto social para tamanho e termos impróprios', () => {
  assert.equal(validateSocialText('Treino concluído!', 100), null);
  assert.equal(validateSocialText('x'.repeat(11), 10), 'Use no máximo 10 caracteres.');
  assert.match(validateSocialText('isso é uma merda', 100), /termos que não podem ser publicados/);
});

test('serviço gerador cria uma rotina semanal com número de sessões e exercícios válidos', () => {
  const routine = generateAiWorkoutRoutine({
    goal: 'hypertrophy', focus: 'Peito', durationMin: 45, level: 'beginner',
    daysPerWeek: 3, equipment: ['Halteres', 'Máquina', 'Peso Corporal'],
    restrictions: [], preferences: '',
  }, { mode: 'weekly', daysPerWeek: 3 });
  assert.equal(routine.length, 3);
  assert.ok(routine.every((workout) => workout.exercises.length >= 3));
  assert.ok(routine.every((workout) => workout.exercises.every((exercise) => exercise.sets.length > 0)));
});
