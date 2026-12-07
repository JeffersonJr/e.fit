export interface CatalogExerciseItem {
  id?: string | null;
  name: string;
  muscle_group: string;
  equipment: string;
  image_url?: string | null;
  illustration_alt_text?: string | null;
}

export const MUSCLE_GROUPS = [
  'Peito',
  'Costas',
  'Ombros',
  'Bíceps',
  'Tríceps',
  'Quadríceps',
  'Posterior',
  'Panturrilha',
  'Glúteos',
  'Adutores',
  'Abdômen',
] as const;

export const EXERCISES_CATALOG: CatalogExerciseItem[] = [
  { name: 'Supino Reto', muscle_group: 'Peito', equipment: 'Barra' },
  { name: 'Supino Inclinado', muscle_group: 'Peito', equipment: 'Halteres' },
  { name: 'Crucifixo Máquina', muscle_group: 'Peito', equipment: 'Máquina' },
  { name: 'Puxada Frontal', muscle_group: 'Costas', equipment: 'Polia' },
  { name: 'Remada Baixa', muscle_group: 'Costas', equipment: 'Polia' },
  { name: 'Barra Fixa', muscle_group: 'Costas', equipment: 'Peso Corporal' },
  { name: 'Desenvolvimento com Halter', muscle_group: 'Ombros', equipment: 'Halteres' },
  { name: 'Elevação Lateral', muscle_group: 'Ombros', equipment: 'Halteres' },
  { name: 'Rosca Direta', muscle_group: 'Bíceps', equipment: 'Barra' },
  { name: 'Rosca Martelo', muscle_group: 'Bíceps', equipment: 'Halteres' },
  { name: 'Tríceps Corda', muscle_group: 'Tríceps', equipment: 'Polia' },
  { name: 'Tríceps Testa', muscle_group: 'Tríceps', equipment: 'Barra' },
  { name: 'Agachamento Livre', muscle_group: 'Quadríceps', equipment: 'Barra' },
  { name: 'Leg Press', muscle_group: 'Quadríceps', equipment: 'Máquina' },
  { name: 'Cadeira Extensora', muscle_group: 'Quadríceps', equipment: 'Máquina' },
  { name: 'Mesa Flexora', muscle_group: 'Posterior', equipment: 'Máquina' },
  { name: 'Levantamento Terra', muscle_group: 'Posterior', equipment: 'Barra' },
  { name: 'Hip Thrust', muscle_group: 'Glúteos', equipment: 'Barra' },
  { name: 'Elevação de Panturrilha em Pé', muscle_group: 'Panturrilha', equipment: 'Máquina' },
  { name: 'Elevação de Panturrilha Sentado', muscle_group: 'Panturrilha', equipment: 'Máquina' },
  { name: 'Cadeira Adutora', muscle_group: 'Adutores', equipment: 'Máquina' },
  { name: 'Abdominal Reto', muscle_group: 'Abdômen', equipment: 'Peso Corporal' },
  { name: 'Prancha', muscle_group: 'Abdômen', equipment: 'Peso Corporal' },
];
