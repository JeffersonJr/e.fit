import test from 'node:test';
import assert from 'node:assert/strict';
import { getScheduledWorkoutIdForDay, isWorkoutScheduledForDay } from '../../src/lib/studentWorkoutAccess.ts';

const routine = [
  { weekday: 0, routine_type: 'workout', workout_id: 'upper-a' },
  { weekday: 1, routine_type: 'rest', workout_id: null },
  { weekday: 2, routine_type: 'workout', workout_id: 'legs-b' },
];

test('somente o treino agendado no dia fica liberado para o aluno', () => {
  assert.equal(getScheduledWorkoutIdForDay(routine, 0), 'upper-a');
  assert.equal(isWorkoutScheduledForDay(routine, 0, 'upper-a'), true);
  assert.equal(isWorkoutScheduledForDay(routine, 0, 'legs-b'), false);
});

test('dia de descanso ou dia sem rotina não libera reprodução', () => {
  assert.equal(getScheduledWorkoutIdForDay(routine, 1), null);
  assert.equal(isWorkoutScheduledForDay(routine, 1, 'upper-a'), false);
  assert.equal(isWorkoutScheduledForDay(routine, 6, 'upper-a'), false);
});
