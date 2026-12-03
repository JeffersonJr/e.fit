import type { SetType, TrainingLevel } from '@/types';

export type AiGoal =
  | 'hypertrophy'
  | 'strength'
  | 'endurance'
  | 'fat_loss'
  | 'beginner_basics';

export type AiMuscleFocus =
  | 'Peito'
  | 'Costas'
  | 'Ombros'
  | 'Braços'
  | 'Quadríceps'
  | 'Posterior'
  | 'Glúteos'
  | 'Full Body';

export interface AiWizardParams {
  goal: AiGoal;
  focus: AiMuscleFocus;
  durationMin: 30 | 45 | 60 | 75;
  level: TrainingLevel;
  daysPerWeek: number;
  equipment: string[];
  restrictions: string[];
  preferences: string;
  secondaryFocus?: AiMuscleFocus | null;
  variationIndex?: number;
}

export interface AiGeneratedSet {
  set_type: SetType;
  target_reps: number;
  target_reps_min?: number | null;
  target_reps_max?: number | null;
  target_weight_kg: number;
  rest_seconds: number;
  rpe_target: number | null;
}

export interface AiGeneratedExercise {
  exercise_name: string;
  muscle_group: string;
  equipment: string;
  rationale: string;
  sets: AiGeneratedSet[];
}

export interface AiGeneratedWorkout {
  name: string;
  description: string;
  estimated_duration_min: number;
  tags: string[];
  exercises: AiGeneratedExercise[];
}

interface CandidateExercise {
  name: string;
  muscle_group: string;
  equipment: string;
  avoidWith: string[];
  baseWeight: Record<TrainingLevel, number>;
}

const EXERCISE_POOL: CandidateExercise[] = [
  {
    name: 'Supino Reto',
    muscle_group: 'Peito',
    equipment: 'Barra',
    avoidWith: ['Ombro'],
    baseWeight: { beginner: 30, intermediate: 60, advanced: 90 },
  },
  {
    name: 'Supino Inclinado',
    muscle_group: 'Peito',
    equipment: 'Halteres',
    avoidWith: ['Ombro'],
    baseWeight: { beginner: 12, intermediate: 22, advanced: 32 },
  },
  {
    name: 'Crucifixo Máquina',
    muscle_group: 'Peito',
    equipment: 'Máquina',
    avoidWith: [],
    baseWeight: { beginner: 25, intermediate: 45, advanced: 65 },
  },
  {
    name: 'Flexão de Braços',
    muscle_group: 'Peito',
    equipment: 'Peso Corporal',
    avoidWith: ['Punho'],
    baseWeight: { beginner: 0, intermediate: 0, advanced: 0 },
  },
  {
    name: 'Puxada Frontal',
    muscle_group: 'Costas',
    equipment: 'Polia',
    avoidWith: [],
    baseWeight: { beginner: 35, intermediate: 55, advanced: 75 },
  },
  {
    name: 'Remada Baixa',
    muscle_group: 'Costas',
    equipment: 'Polia',
    avoidWith: ['Lombar'],
    baseWeight: { beginner: 35, intermediate: 55, advanced: 75 },
  },
  {
    name: 'Barra Fixa',
    muscle_group: 'Costas',
    equipment: 'Peso Corporal',
    avoidWith: ['Ombro'],
    baseWeight: { beginner: 0, intermediate: 0, advanced: 10 },
  },
  {
    name: 'Desenvolvimento com Halter',
    muscle_group: 'Ombros',
    equipment: 'Halteres',
    avoidWith: ['Ombro'],
    baseWeight: { beginner: 8, intermediate: 16, advanced: 24 },
  },
  {
    name: 'Elevação Lateral',
    muscle_group: 'Ombros',
    equipment: 'Halteres',
    avoidWith: [],
    baseWeight: { beginner: 5, intermediate: 9, advanced: 14 },
  },
  {
    name: 'Elevação Lateral na Polia',
    muscle_group: 'Ombros',
    equipment: 'Polia',
    avoidWith: [],
    baseWeight: { beginner: 5, intermediate: 10, advanced: 15 },
  },
  {
    name: 'Rosca Direta',
    muscle_group: 'Bíceps',
    equipment: 'Barra',
    avoidWith: ['Punho'],
    baseWeight: { beginner: 16, intermediate: 28, advanced: 38 },
  },
  {
    name: 'Rosca Martelo',
    muscle_group: 'Bíceps',
    equipment: 'Halteres',
    avoidWith: [],
    baseWeight: { beginner: 8, intermediate: 14, advanced: 20 },
  },
  {
    name: 'Tríceps Corda',
    muscle_group: 'Tríceps',
    equipment: 'Polia',
    avoidWith: [],
    baseWeight: { beginner: 15, intermediate: 25, advanced: 35 },
  },
  {
    name: 'Tríceps Testa',
    muscle_group: 'Tríceps',
    equipment: 'Barra',
    avoidWith: ['Punho'],
    baseWeight: { beginner: 16, intermediate: 28, advanced: 38 },
  },
  {
    name: 'Agachamento Livre',
    muscle_group: 'Quadríceps',
    equipment: 'Barra',
    avoidWith: ['Joelho', 'Lombar'],
    baseWeight: { beginner: 40, intermediate: 80, advanced: 110 },
  },
  {
    name: 'Leg Press',
    muscle_group: 'Quadríceps',
    equipment: 'Máquina',
    avoidWith: ['Joelho'],
    baseWeight: { beginner: 80, intermediate: 140, advanced: 200 },
  },
  {
    name: 'Cadeira Extensora',
    muscle_group: 'Quadríceps',
    equipment: 'Máquina',
    avoidWith: [],
    baseWeight: { beginner: 30, intermediate: 55, advanced: 80 },
  },
  {
    name: 'Mesa Flexora',
    muscle_group: 'Posterior',
    equipment: 'Máquina',
    avoidWith: [],
    baseWeight: { beginner: 25, intermediate: 45, advanced: 65 },
  },
  {
    name: 'Levantamento Terra',
    muscle_group: 'Posterior',
    equipment: 'Barra',
    avoidWith: ['Lombar'],
    baseWeight: { beginner: 50, intermediate: 100, advanced: 140 },
  },
  {
    name: 'Hip Thrust',
    muscle_group: 'Glúteos',
    equipment: 'Barra',
    avoidWith: [],
    baseWeight: { beginner: 40, intermediate: 80, advanced: 120 },
  },
  {
    name: 'Abdominal Reto',
    muscle_group: 'Abdômen',
    equipment: 'Peso Corporal',
    avoidWith: [],
    baseWeight: { beginner: 0, intermediate: 0, advanced: 0 },
  },
  {
    name: 'Prancha',
    muscle_group: 'Abdômen',
    equipment: 'Peso Corporal',
    avoidWith: [],
    baseWeight: { beginner: 0, intermediate: 0, advanced: 0 },
  },
];

const GOAL_LABEL: Record<AiGoal, string> = {
  hypertrophy: 'Hipertrofia',
  strength: 'Força',
  endurance: 'Resistência',
  fat_loss: 'Emagrecimento',
  beginner_basics: 'Iniciante / Básicos',
};

function getTargetMuscles(focus: AiMuscleFocus): string[] {
  switch (focus) {
    case 'Braços':
      return ['Bíceps', 'Tríceps'];
    case 'Full Body':
      return ['Quadríceps', 'Peito', 'Costas', 'Ombros', 'Abdômen'];
    case 'Peito':
      return ['Peito', 'Ombros', 'Tríceps'];
    case 'Costas':
      return ['Costas', 'Bíceps'];
    case 'Ombros':
      return ['Ombros', 'Tríceps'];
    case 'Quadríceps':
      return ['Quadríceps', 'Glúteos'];
    case 'Posterior':
      return ['Posterior', 'Glúteos'];
    case 'Glúteos':
      return ['Glúteos', 'Posterior', 'Quadríceps'];
  }
}

function buildSetsForGoal(
  candidate: CandidateExercise,
  params: AiWizardParams
): AiGeneratedSet[] {
  const baseWeight = candidate.baseWeight[params.level];

  if (candidate.name === 'Prancha') {
    return [
      { set_type: 'work', target_reps: 30, target_weight_kg: 0, rest_seconds: 45, rpe_target: 7 },
      { set_type: 'work', target_reps: 45, target_weight_kg: 0, rest_seconds: 45, rpe_target: 8 },
    ];
  }

  if (params.goal === 'strength') {
    return [
      {
        set_type: 'warmup',
        target_reps: 10,
        target_weight_kg: Math.round(baseWeight * 0.5),
        rest_seconds: 60,
        rpe_target: 5,
      },
      {
        set_type: 'work',
        target_reps: 5,
        target_weight_kg: baseWeight,
        rest_seconds: 150,
        rpe_target: 8,
      },
      {
        set_type: 'top',
        target_reps: 3,
        target_weight_kg: Math.round(baseWeight * 1.1),
        rest_seconds: 180,
        rpe_target: 9,
      },
    ];
  }

  if (params.goal === 'endurance' || params.goal === 'fat_loss') {
    return [
      {
        set_type: 'work',
        target_reps: 15,
        target_weight_kg: Math.round(baseWeight * 0.8),
        rest_seconds: 45,
        rpe_target: 7.5,
      },
      {
        set_type: 'work',
        target_reps: 15,
        target_weight_kg: Math.round(baseWeight * 0.8),
        rest_seconds: 45,
        rpe_target: 8,
      },
      {
        set_type: 'work',
        target_reps: 15,
        target_weight_kg: Math.round(baseWeight * 0.8),
        rest_seconds: 45,
        rpe_target: 8.5,
      },
    ];
  }

  if (params.goal === 'beginner_basics' || params.level === 'beginner') {
    return [
      {
        set_type: 'warmup',
        target_reps: 12,
        target_weight_kg: Math.round(baseWeight * 0.5),
        rest_seconds: 60,
        rpe_target: 5,
      },
      {
        set_type: 'work',
        target_reps: 10,
        target_weight_kg: baseWeight,
        rest_seconds: 90,
        rpe_target: 7,
      },
      {
        set_type: 'work',
        target_reps: 10,
        target_weight_kg: baseWeight,
        rest_seconds: 90,
        rpe_target: 7.5,
      },
    ];
  }

  // Hypertrophy default
  const sets: AiGeneratedSet[] = [
    {
      set_type: 'warmup',
      target_reps: 12,
      target_weight_kg: Math.round(baseWeight * 0.55),
      rest_seconds: 60,
      rpe_target: 5,
    },
    {
      set_type: 'work',
      target_reps: 10,
      target_weight_kg: baseWeight,
      rest_seconds: 90,
      rpe_target: 8,
    },
    {
      set_type: 'work',
      target_reps: 10,
      target_weight_kg: baseWeight,
      rest_seconds: 90,
      rpe_target: 8.5,
    },
  ];
  if (params.level === 'advanced') {
    sets.push({
      set_type: 'top',
      target_reps: 8,
      target_weight_kg: Math.round(baseWeight * 1.1),
      rest_seconds: 120,
      rpe_target: 9.5,
    });
  }
  return sets;
}

function buildRationale(candidate: CandidateExercise, params: AiWizardParams): string {
  const goalText = GOAL_LABEL[params.goal];
  const restrictionNote =
    params.restrictions.length > 0 && !params.restrictions.includes('Nenhuma')
      ? ` Respeita suas restrições (${params.restrictions.join(', ')}).`
      : '';
  return `Selecionado para ${candidate.muscle_group} visando ${goalText.toLowerCase()} com ${candidate.equipment.toLowerCase()}.${restrictionNote}`;
}

function filterCandidates(params: AiWizardParams): CandidateExercise[] {
  const hasEquipmentFilter = params.equipment.length > 0;
  const activeRestrictions = params.restrictions.filter((r) => r !== 'Nenhuma');

  const safePool = EXERCISE_POOL.filter((item) => {
    const blockedByInjury = item.avoidWith.some((injury) =>
      activeRestrictions.includes(injury)
    );
    if (blockedByInjury) return false;
    if (hasEquipmentFilter && !params.equipment.includes(item.equipment)) {
      return false;
    }
    return true;
  });

  // Fallback relaxando equipamento se a combinação for restrita demais
  if (safePool.length >= 3) return safePool;
  return EXERCISE_POOL.filter(
    (item) =>
      !item.avoidWith.some((injury) => activeRestrictions.includes(injury))
  );
}

export function generateAiWorkoutPreview(
  params: AiWizardParams
): AiGeneratedWorkout {
  const targetCount =
    params.durationMin <= 30
      ? 3
      : params.durationMin <= 45
        ? 4
        : params.durationMin <= 60
          ? 5
          : 6;

  const emphasis = getTargetMuscles(params.focus);
  const supporting = params.secondaryFocus && params.secondaryFocus !== params.focus
    ? getTargetMuscles(params.secondaryFocus)
    : [];
  const targetMuscles = [...new Set([...emphasis, ...supporting])];
  const candidates = filterCandidates(params);
  const variationIndex = Math.max(0, params.variationIndex ?? 0);

  const chosen: CandidateExercise[] = [];
  const usedNames = new Set<string>();

  // Primeiro prioriza os grupos musculares alvo em ordem
  for (const muscle of targetMuscles) {
    const matches = candidates.filter(
      (c) => c.muscle_group === muscle && !usedNames.has(c.name)
    );
    if (matches.length > 0 && chosen.length < targetCount) {
      const pick = matches[variationIndex % matches.length];
      chosen.push(pick);
      usedNames.add(pick.name);
    }
  }

  // Completa até atingir targetCount
  for (const muscle of targetMuscles) {
    const matches = candidates.filter(
      (c) => c.muscle_group === muscle && !usedNames.has(c.name)
    );
    const offset = matches.length ? variationIndex % matches.length : 0;
    for (let matchIndex = 0; matchIndex < matches.length; matchIndex += 1) {
      if (chosen.length >= targetCount) break;
      const pick = matches[(matchIndex + offset) % matches.length];
      if (usedNames.has(pick.name)) continue;
      chosen.push(pick);
      usedNames.add(pick.name);
    }
  }

  // Último recurso caso ainda faltem exercícios
  for (const pick of candidates) {
    if (chosen.length >= targetCount) break;
    if (!usedNames.has(pick.name)) {
      chosen.push(pick);
      usedNames.add(pick.name);
    }
  }

  const exercises: AiGeneratedExercise[] = chosen.map((c) => ({
    exercise_name: c.name,
    muscle_group: c.muscle_group,
    equipment: c.equipment,
    rationale: buildRationale(c, params),
    sets: buildSetsForGoal(c, params),
  }));

  const tags = Array.from(new Set(exercises.map((e) => e.muscle_group)));

  const prefSuffix = params.preferences.trim()
    ? ` Preferências consideradas: ${params.preferences.trim()}.`
    : '';

  return {
    name: `${params.focus}${params.secondaryFocus && params.secondaryFocus !== params.focus ? ` + ${params.secondaryFocus}` : ''} · ${GOAL_LABEL[params.goal]} (IA)`,
    description: `Sessão para ${params.daysPerWeek}x/semana, duração aproximada de ${params.durationMin} min.${prefSuffix}`,
    estimated_duration_min: params.durationMin,
    tags,
    exercises,
  };
}

export function generateAiWorkoutRoutine(
  params: AiWizardParams,
  options: { mode: 'single' | 'weekly'; daysPerWeek: number; secondaryFocus?: AiMuscleFocus | null; variationOffset?: number }
): AiGeneratedWorkout[] {
  const count = options.mode === 'single' ? 1 : Math.min(6, Math.max(2, Math.round(options.daysPerWeek)));
  return Array.from({ length: count }, (_, index) => {
    const rotateEmphasis = Boolean(options.secondaryFocus && index % 2 === 1);
    const focus = rotateEmphasis ? options.secondaryFocus! : params.focus;
    const secondaryFocus = rotateEmphasis ? params.focus : options.secondaryFocus;
    const workout = generateAiWorkoutPreview({
      ...params,
      focus,
      secondaryFocus,
      variationIndex: index + (options.variationOffset ?? 0),
      daysPerWeek: options.mode === 'single' ? 1 : count,
    });
    return {
      ...workout,
      name: options.mode === 'single'
        ? workout.name
        : `Dia ${index + 1} · ${focus}${secondaryFocus && secondaryFocus !== focus ? ` + ${secondaryFocus}` : ''}`,
      description: options.mode === 'single'
        ? workout.description
        : `Sessão ${index + 1} de ${count}; alterna a ênfase entre os focos escolhidos para distribuir estímulo e recuperação. ${workout.description}`,
    };
  });
}

export function regenerateSingleExercise(
  params: AiWizardParams,
  currentExercises: AiGeneratedExercise[],
  indexToReplace: number
): AiGeneratedExercise {
  const target = currentExercises[indexToReplace];
  const candidates = filterCandidates(params);
  const existingNames = new Set(
    currentExercises.map((e) => e.exercise_name)
  );

  const sameMuscleAlternative = candidates.find(
    (c) =>
      c.muscle_group === target.muscle_group && !existingNames.has(c.name)
  );
  const focusMuscles = getTargetMuscles(params.focus);
  const focusAlternative = candidates.find(
    (c) => focusMuscles.includes(c.muscle_group) && !existingNames.has(c.name)
  );
  const anyAlternative = candidates.find((c) => !existingNames.has(c.name));

  const picked =
    sameMuscleAlternative ??
    focusAlternative ??
    anyAlternative ??
    candidates[0] ??
    EXERCISE_POOL[0];

  return {
    exercise_name: picked.name,
    muscle_group: picked.muscle_group,
    equipment: picked.equipment,
    rationale: `${buildRationale(picked, params)} (Alternativa gerada)`,
    sets: buildSetsForGoal(picked, params),
  };
}
