import type { SetType } from '@/types';

export interface WorkoutTemplateSet {
  set_type: SetType;
  target_reps: number;
  target_weight_kg: number;
  rest_seconds: number;
}

export interface WorkoutTemplateExercise {
  exercise_name: string;
  muscle_group: string;
  sets: WorkoutTemplateSet[];
}

export interface WorkoutTemplate {
  id: string;
  name: string;
  description: string;
  estimated_duration_min: number;
  tags: string[];
  exercises: WorkoutTemplateExercise[];
}

export const WORKOUT_TEMPLATES: WorkoutTemplate[] = [
  {
    id: 'tpl-push-day',
    name: 'Push Day Clássico',
    description: 'Treino focado em empurrar: peito, ombros e tríceps.',
    estimated_duration_min: 60,
    tags: ['Peito', 'Ombros', 'Tríceps'],
    exercises: [
      {
        exercise_name: 'Supino Reto',
        muscle_group: 'Peito',
        sets: [
          { set_type: 'warmup', target_reps: 15, target_weight_kg: 40, rest_seconds: 60 },
          { set_type: 'work', target_reps: 10, target_weight_kg: 70, rest_seconds: 120 },
          { set_type: 'work', target_reps: 8, target_weight_kg: 80, rest_seconds: 120 },
          { set_type: 'top', target_reps: 6, target_weight_kg: 90, rest_seconds: 180 },
        ],
      },
      {
        exercise_name: 'Supino Inclinado',
        muscle_group: 'Peito',
        sets: [
          { set_type: 'work', target_reps: 10, target_weight_kg: 60, rest_seconds: 120 },
          { set_type: 'work', target_reps: 10, target_weight_kg: 60, rest_seconds: 120 },
        ],
      },
      {
        exercise_name: 'Desenvolvimento com Halter',
        muscle_group: 'Ombros',
        sets: [
          { set_type: 'work', target_reps: 12, target_weight_kg: 18, rest_seconds: 90 },
          { set_type: 'work', target_reps: 10, target_weight_kg: 20, rest_seconds: 90 },
          { set_type: 'top', target_reps: 8, target_weight_kg: 22, rest_seconds: 120 },
        ],
      },
      {
        exercise_name: 'Elevação Lateral',
        muscle_group: 'Ombros',
        sets: [
          { set_type: 'work', target_reps: 15, target_weight_kg: 8, rest_seconds: 60 },
          { set_type: 'work', target_reps: 15, target_weight_kg: 10, rest_seconds: 60 },
        ],
      },
      {
        exercise_name: 'Tríceps Corda',
        muscle_group: 'Tríceps',
        sets: [
          { set_type: 'work', target_reps: 15, target_weight_kg: 22, rest_seconds: 60 },
          { set_type: 'work', target_reps: 12, target_weight_kg: 25, rest_seconds: 60 },
        ],
      },
    ],
  },
  {
    id: 'tpl-pull-day',
    name: 'Pull Day Clássico',
    description: 'Treino focado em puxar: costas e bíceps.',
    estimated_duration_min: 60,
    tags: ['Costas', 'Bíceps'],
    exercises: [
      {
        exercise_name: 'Puxada Frontal',
        muscle_group: 'Costas',
        sets: [
          { set_type: 'warmup', target_reps: 12, target_weight_kg: 40, rest_seconds: 60 },
          { set_type: 'work', target_reps: 10, target_weight_kg: 60, rest_seconds: 120 },
          { set_type: 'work', target_reps: 8, target_weight_kg: 70, rest_seconds: 120 },
          { set_type: 'top', target_reps: 6, target_weight_kg: 75, rest_seconds: 180 },
        ],
      },
      {
        exercise_name: 'Remada Baixa',
        muscle_group: 'Costas',
        sets: [
          { set_type: 'work', target_reps: 10, target_weight_kg: 60, rest_seconds: 120 },
          { set_type: 'work', target_reps: 10, target_weight_kg: 65, rest_seconds: 120 },
        ],
      },
      {
        exercise_name: 'Barra Fixa',
        muscle_group: 'Costas',
        sets: [
          { set_type: 'work', target_reps: 8, target_weight_kg: 0, rest_seconds: 120 },
          { set_type: 'work', target_reps: 6, target_weight_kg: 0, rest_seconds: 120 },
        ],
      },
      {
        exercise_name: 'Rosca Direta',
        muscle_group: 'Bíceps',
        sets: [
          { set_type: 'work', target_reps: 12, target_weight_kg: 28, rest_seconds: 90 },
          { set_type: 'work', target_reps: 10, target_weight_kg: 30, rest_seconds: 90 },
        ],
      },
      {
        exercise_name: 'Rosca Martelo',
        muscle_group: 'Bíceps',
        sets: [
          { set_type: 'work', target_reps: 12, target_weight_kg: 14, rest_seconds: 60 },
          { set_type: 'work', target_reps: 12, target_weight_kg: 14, rest_seconds: 60 },
        ],
      },
    ],
  },
  {
    id: 'tpl-leg-day',
    name: 'Leg Day',
    description: 'Treino completo de inferiores: quadríceps, posterior e glúteos.',
    estimated_duration_min: 75,
    tags: ['Quadríceps', 'Posterior', 'Glúteos'],
    exercises: [
      {
        exercise_name: 'Agachamento Livre',
        muscle_group: 'Quadríceps',
        sets: [
          { set_type: 'warmup', target_reps: 15, target_weight_kg: 40, rest_seconds: 90 },
          { set_type: 'feeder', target_reps: 10, target_weight_kg: 70, rest_seconds: 120 },
          { set_type: 'work', target_reps: 8, target_weight_kg: 100, rest_seconds: 180 },
          { set_type: 'top', target_reps: 5, target_weight_kg: 120, rest_seconds: 240 },
        ],
      },
      {
        exercise_name: 'Leg Press',
        muscle_group: 'Quadríceps',
        sets: [
          { set_type: 'work', target_reps: 12, target_weight_kg: 160, rest_seconds: 120 },
          { set_type: 'work', target_reps: 10, target_weight_kg: 180, rest_seconds: 150 },
        ],
      },
      {
        exercise_name: 'Cadeira Extensora',
        muscle_group: 'Quadríceps',
        sets: [
          { set_type: 'work', target_reps: 15, target_weight_kg: 50, rest_seconds: 90 },
          { set_type: 'work', target_reps: 12, target_weight_kg: 60, rest_seconds: 90 },
        ],
      },
      {
        exercise_name: 'Mesa Flexora',
        muscle_group: 'Posterior',
        sets: [
          { set_type: 'work', target_reps: 15, target_weight_kg: 40, rest_seconds: 90 },
          { set_type: 'work', target_reps: 12, target_weight_kg: 50, rest_seconds: 90 },
        ],
      },
      {
        exercise_name: 'Hip Thrust',
        muscle_group: 'Glúteos',
        sets: [
          { set_type: 'work', target_reps: 12, target_weight_kg: 80, rest_seconds: 120 },
          { set_type: 'work', target_reps: 10, target_weight_kg: 90, rest_seconds: 120 },
        ],
      },
    ],
  },
  {
    id: 'tpl-full-body-express',
    name: 'Full Body Express',
    description: 'Corpo todo em 30 minutos com exercícios compostos.',
    estimated_duration_min: 30,
    tags: ['Quadríceps', 'Peito', 'Costas', 'Ombros', 'Abdômen'],
    exercises: [
      {
        exercise_name: 'Agachamento Livre',
        muscle_group: 'Quadríceps',
        sets: [
          { set_type: 'work', target_reps: 12, target_weight_kg: 60, rest_seconds: 60 },
          { set_type: 'work', target_reps: 12, target_weight_kg: 60, rest_seconds: 60 },
        ],
      },
      {
        exercise_name: 'Supino Reto',
        muscle_group: 'Peito',
        sets: [
          { set_type: 'work', target_reps: 10, target_weight_kg: 60, rest_seconds: 60 },
          { set_type: 'work', target_reps: 10, target_weight_kg: 60, rest_seconds: 60 },
        ],
      },
      {
        exercise_name: 'Puxada Frontal',
        muscle_group: 'Costas',
        sets: [
          { set_type: 'work', target_reps: 10, target_weight_kg: 50, rest_seconds: 60 },
          { set_type: 'work', target_reps: 10, target_weight_kg: 50, rest_seconds: 60 },
        ],
      },
      {
        exercise_name: 'Desenvolvimento com Halter',
        muscle_group: 'Ombros',
        sets: [
          { set_type: 'work', target_reps: 12, target_weight_kg: 15, rest_seconds: 60 },
          { set_type: 'work', target_reps: 12, target_weight_kg: 15, rest_seconds: 60 },
        ],
      },
      {
        exercise_name: 'Abdominal Reto',
        muscle_group: 'Abdômen',
        sets: [
          { set_type: 'work', target_reps: 20, target_weight_kg: 0, rest_seconds: 45 },
          { set_type: 'work', target_reps: 20, target_weight_kg: 0, rest_seconds: 45 },
        ],
      },
    ],
  },
  {
    id: 'tpl-upper-strength',
    name: 'Upper Body Força',
    description: 'Foco em força máxima para tronco e cadeia posterior.',
    estimated_duration_min: 75,
    tags: ['Peito', 'Costas', 'Ombros', 'Posterior'],
    exercises: [
      {
        exercise_name: 'Supino Reto',
        muscle_group: 'Peito',
        sets: [
          { set_type: 'warmup', target_reps: 10, target_weight_kg: 50, rest_seconds: 90 },
          { set_type: 'feeder', target_reps: 5, target_weight_kg: 80, rest_seconds: 120 },
          { set_type: 'work', target_reps: 3, target_weight_kg: 100, rest_seconds: 180 },
          { set_type: 'top', target_reps: 1, target_weight_kg: 115, rest_seconds: 240 },
        ],
      },
      {
        exercise_name: 'Levantamento Terra',
        muscle_group: 'Posterior',
        sets: [
          { set_type: 'warmup', target_reps: 8, target_weight_kg: 70, rest_seconds: 120 },
          { set_type: 'work', target_reps: 4, target_weight_kg: 130, rest_seconds: 240 },
          { set_type: 'top', target_reps: 2, target_weight_kg: 150, rest_seconds: 300 },
        ],
      },
      {
        exercise_name: 'Desenvolvimento com Halter',
        muscle_group: 'Ombros',
        sets: [
          { set_type: 'warmup', target_reps: 10, target_weight_kg: 14, rest_seconds: 60 },
          { set_type: 'work', target_reps: 5, target_weight_kg: 24, rest_seconds: 180 },
          { set_type: 'top', target_reps: 3, target_weight_kg: 28, rest_seconds: 240 },
        ],
      },
      {
        exercise_name: 'Barra Fixa',
        muscle_group: 'Costas',
        sets: [
          { set_type: 'work', target_reps: 6, target_weight_kg: 10, rest_seconds: 180 },
          { set_type: 'work', target_reps: 5, target_weight_kg: 15, rest_seconds: 180 },
          { set_type: 'top', target_reps: 3, target_weight_kg: 20, rest_seconds: 240 },
        ],
      },
    ],
  },
  {
    id: 'tpl-glutes-posterior',
    name: 'Glúteos & Posterior',
    description: 'Ênfase em cadeia posterior e força de glúteos.',
    estimated_duration_min: 60,
    tags: ['Glúteos', 'Posterior', 'Quadríceps'],
    exercises: [
      {
        exercise_name: 'Hip Thrust',
        muscle_group: 'Glúteos',
        sets: [
          { set_type: 'warmup', target_reps: 15, target_weight_kg: 40, rest_seconds: 60 },
          { set_type: 'work', target_reps: 12, target_weight_kg: 80, rest_seconds: 120 },
          { set_type: 'work', target_reps: 10, target_weight_kg: 90, rest_seconds: 120 },
          { set_type: 'top', target_reps: 8, target_weight_kg: 100, rest_seconds: 180 },
        ],
      },
      {
        exercise_name: 'Agachamento Livre',
        muscle_group: 'Quadríceps',
        sets: [
          { set_type: 'warmup', target_reps: 15, target_weight_kg: 40, rest_seconds: 90 },
          { set_type: 'work', target_reps: 10, target_weight_kg: 70, rest_seconds: 120 },
          { set_type: 'work', target_reps: 10, target_weight_kg: 70, rest_seconds: 120 },
        ],
      },
      {
        exercise_name: 'Mesa Flexora',
        muscle_group: 'Posterior',
        sets: [
          { set_type: 'work', target_reps: 15, target_weight_kg: 40, rest_seconds: 90 },
          { set_type: 'work', target_reps: 12, target_weight_kg: 50, rest_seconds: 90 },
          { set_type: 'top', target_reps: 10, target_weight_kg: 55, rest_seconds: 120 },
        ],
      },
      {
        exercise_name: 'Levantamento Terra',
        muscle_group: 'Posterior',
        sets: [
          { set_type: 'work', target_reps: 10, target_weight_kg: 60, rest_seconds: 120 },
          { set_type: 'work', target_reps: 8, target_weight_kg: 80, rest_seconds: 150 },
        ],
      },
      {
        exercise_name: 'Cadeira Extensora',
        muscle_group: 'Quadríceps',
        sets: [
          { set_type: 'work', target_reps: 15, target_weight_kg: 50, rest_seconds: 60 },
          { set_type: 'work', target_reps: 12, target_weight_kg: 60, rest_seconds: 60 },
        ],
      },
    ],
  },
  {
    id: 'tpl-arms-complete',
    name: 'Braços Completos',
    description: 'Bíceps, tríceps e antebraços com alto estímulo.',
    estimated_duration_min: 45,
    tags: ['Bíceps', 'Tríceps'],
    exercises: [
      {
        exercise_name: 'Rosca Direta',
        muscle_group: 'Bíceps',
        sets: [
          { set_type: 'warmup', target_reps: 15, target_weight_kg: 20, rest_seconds: 60 },
          { set_type: 'work', target_reps: 10, target_weight_kg: 30, rest_seconds: 90 },
          { set_type: 'work', target_reps: 10, target_weight_kg: 32, rest_seconds: 90 },
          { set_type: 'top', target_reps: 6, target_weight_kg: 36, rest_seconds: 120 },
        ],
      },
      {
        exercise_name: 'Tríceps Testa',
        muscle_group: 'Tríceps',
        sets: [
          { set_type: 'warmup', target_reps: 15, target_weight_kg: 20, rest_seconds: 60 },
          { set_type: 'work', target_reps: 10, target_weight_kg: 30, rest_seconds: 90 },
          { set_type: 'work', target_reps: 10, target_weight_kg: 32, rest_seconds: 90 },
          { set_type: 'top', target_reps: 6, target_weight_kg: 36, rest_seconds: 120 },
        ],
      },
      {
        exercise_name: 'Rosca Martelo',
        muscle_group: 'Bíceps',
        sets: [
          { set_type: 'work', target_reps: 12, target_weight_kg: 14, rest_seconds: 60 },
          { set_type: 'work', target_reps: 12, target_weight_kg: 16, rest_seconds: 60 },
        ],
      },
      {
        exercise_name: 'Tríceps Corda',
        muscle_group: 'Tríceps',
        sets: [
          { set_type: 'work', target_reps: 15, target_weight_kg: 22, rest_seconds: 60 },
          { set_type: 'work', target_reps: 12, target_weight_kg: 25, rest_seconds: 60 },
        ],
      },
    ],
  },
  {
    id: 'tpl-core-abs',
    name: 'Core & Abdômen',
    description: 'Estabilidade de core e força abdominal.',
    estimated_duration_min: 35,
    tags: ['Abdômen', 'Quadríceps'],
    exercises: [
      {
        exercise_name: 'Prancha',
        muscle_group: 'Abdômen',
        sets: [
          { set_type: 'work', target_reps: 30, target_weight_kg: 0, rest_seconds: 45 },
          { set_type: 'work', target_reps: 45, target_weight_kg: 0, rest_seconds: 45 },
          { set_type: 'top', target_reps: 60, target_weight_kg: 0, rest_seconds: 60 },
        ],
      },
      {
        exercise_name: 'Abdominal Reto',
        muscle_group: 'Abdômen',
        sets: [
          { set_type: 'work', target_reps: 20, target_weight_kg: 0, rest_seconds: 45 },
          { set_type: 'work', target_reps: 20, target_weight_kg: 0, rest_seconds: 45 },
          { set_type: 'work', target_reps: 20, target_weight_kg: 0, rest_seconds: 45 },
        ],
      },
      {
        exercise_name: 'Agachamento Livre',
        muscle_group: 'Quadríceps',
        sets: [
          { set_type: 'work', target_reps: 15, target_weight_kg: 50, rest_seconds: 90 },
          { set_type: 'work', target_reps: 15, target_weight_kg: 50, rest_seconds: 90 },
        ],
      },
    ],
  },
];
