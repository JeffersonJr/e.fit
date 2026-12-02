import type { IngredientUnit, SetType, TrainingLevel } from '@/types';

export interface OnboardingLevelOption {
  value: TrainingLevel;
  title: string;
  description: string;
  tags: [string, string, string];
}

export const ONBOARDING_LEVELS: OnboardingLevelOption[] = [
  {
    value: 'beginner',
    title: 'Iniciante',
    description: 'Menos de 1 ano de treino ou retornando após pausa longa',
    tags: [
      'Foco em aprender a técnica correta',
      'Treinos 3x por semana',
      'Exercícios básicos e compostos',
    ],
  },
  {
    value: 'intermediate',
    title: 'Intermediário',
    description: '1 a 3 anos de treino consistente',
    tags: [
      'Periodização e progressão de cargas',
      'Treinos 4-5x por semana',
      'Variação de estímulos',
    ],
  },
  {
    value: 'advanced',
    title: 'Avançado',
    description: 'Mais de 3 anos de treino estruturado',
    tags: [
      'Técnicas avançadas (drop sets, supersets)',
      'Treinos 5-6x por semana',
      'Planejamento detalhado',
    ],
  },
];

export interface InitialWorkoutSeed {
  name: string;
  description: string;
  estimated_duration_min: number;
  tags: string[];
  exercises: Array<{
    exercise_name: string;
    muscle_group: string;
    notes: string | null;
    sets: Array<{
      set_type: SetType;
      target_reps: number;
      target_weight_kg: number;
      rest_seconds: number;
      notes: string | null;
    }>;
  }>;
}

export const INITIAL_WORKOUT_SEED: InitialWorkoutSeed = {
  name: 'Treino Exemplo - Full Body',
  description: 'Treino de exemplo para começar. Edite ou crie novos treinos!',
  estimated_duration_min: 45,
  tags: ['Peito', 'Costas', 'Quadríceps'],
  exercises: [
    {
      exercise_name: 'Supino Reto',
      muscle_group: 'Peito',
      notes: null,
      sets: [
        {
          set_type: 'warmup',
          target_reps: 15,
          target_weight_kg: 0,
          rest_seconds: 60,
          notes: 'Aquecimento controlado',
        },
        {
          set_type: 'work',
          target_reps: 12,
          target_weight_kg: 0,
          rest_seconds: 90,
          notes: '10 a 12 reps',
        },
      ],
    },
    {
      exercise_name: 'Puxada Frontal',
      muscle_group: 'Costas',
      notes: null,
      sets: [
        {
          set_type: 'work',
          target_reps: 12,
          target_weight_kg: 0,
          rest_seconds: 90,
          notes: '10 a 12 reps',
        },
      ],
    },
    {
      exercise_name: 'Agachamento Livre',
      muscle_group: 'Quadríceps',
      notes: null,
      sets: [
        {
          set_type: 'work',
          target_reps: 10,
          target_weight_kg: 0,
          rest_seconds: 120,
          notes: '8 a 10 reps',
        },
      ],
    },
  ],
};

export interface InitialDietSeed {
  name: string;
  description: string;
  meals: Array<{
    name: string;
    time: string;
    icon: string;
    notes: string | null;
    ingredients: Array<{
      category: string;
      variants: Array<{
        name: string;
        quantity: number;
        unit: IngredientUnit;
        calories: number;
        protein_g: number;
        carbs_g: number;
        fat_g: number;
        is_default: boolean;
      }>;
    }>;
  }>;
}

export const INITIAL_DIET_SEED: InitialDietSeed = {
  name: 'Dieta Exemplo',
  description:
    'Plano inicial de exemplo. Troque as pílulas de opção e as variantes sem salvar.',
  meals: [
    {
      name: 'Café da Manhã',
      time: '07:00',
      icon: 'coffee',
      notes: 'Refeição inicial balanceada',
      ingredients: [
        {
          category: 'Carboidratos',
          variants: [
            {
              name: 'Aveia',
              quantity: 50,
              unit: 'g',
              calories: 190,
              protein_g: 7,
              carbs_g: 33,
              fat_g: 3.5,
              is_default: true,
            },
            {
              name: 'Pão Integral',
              quantity: 2,
              unit: 'un',
              calories: 135,
              protein_g: 6,
              carbs_g: 24,
              fat_g: 1.5,
              is_default: false,
            },
          ],
        },
        {
          category: 'Proteínas',
          variants: [
            {
              name: 'Ovos',
              quantity: 3,
              unit: 'un',
              calories: 215,
              protein_g: 18,
              carbs_g: 1.5,
              fat_g: 15,
              is_default: true,
            },
            {
              name: 'Whey Protein',
              quantity: 30,
              unit: 'g',
              calories: 120,
              protein_g: 24,
              carbs_g: 3,
              fat_g: 1.5,
              is_default: false,
            },
          ],
        },
      ],
    },
    {
      name: 'Almoço - Opção 1',
      time: '12:30',
      icon: 'utensils',
      notes: 'Prato principal com arroz e frango.',
      ingredients: [
        {
          category: 'Carboidratos',
          variants: [
            {
              name: 'Arroz Branco Cozido',
              quantity: 150,
              unit: 'g',
              calories: 195,
              protein_g: 4,
              carbs_g: 42,
              fat_g: 0.4,
              is_default: true,
            },
          ],
        },
        {
          category: 'Proteínas',
          variants: [
            {
              name: 'Peito de Frango Grelhado',
              quantity: 150,
              unit: 'g',
              calories: 240,
              protein_g: 45,
              carbs_g: 0,
              fat_g: 5,
              is_default: true,
            },
            {
              name: 'Patinho Moído',
              quantity: 140,
              unit: 'g',
              calories: 255,
              protein_g: 37,
              carbs_g: 0,
              fat_g: 11,
              is_default: false,
            },
          ],
        },
      ],
    },
    {
      name: 'Almoço - Opção 2',
      time: '12:30',
      icon: 'utensils',
      notes: 'Versão com batata-doce e ovos.',
      ingredients: [
        {
          category: 'Carboidratos',
          variants: [
            {
              name: 'Batata-doce Cozida',
              quantity: 200,
              unit: 'g',
              calories: 178,
              protein_g: 2.8,
              carbs_g: 40,
              fat_g: 0.2,
              is_default: true,
            },
          ],
        },
        {
          category: 'Proteínas',
          variants: [
            {
              name: 'Ovos',
              quantity: 4,
              unit: 'un',
              calories: 286,
              protein_g: 24,
              carbs_g: 2,
              fat_g: 20,
              is_default: true,
            },
          ],
        },
      ],
    },
    {
      name: 'Ceia',
      time: '21:30',
      icon: 'moon',
      notes: null,
      ingredients: [
        {
          category: 'Proteínas',
          variants: [
            {
              name: 'Iogurte Grego Zero',
              quantity: 170,
              unit: 'g',
              calories: 95,
              protein_g: 15,
              carbs_g: 7,
              fat_g: 0.5,
              is_default: true,
            },
          ],
        },
      ],
    },
  ],
};
