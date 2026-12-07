import { supabase } from '@/lib/supabase';
import { getLocalDateKey } from '@/services/streakService';

export interface WaterIntakeToday { amountMl: number; date: string }

function key(userId: string, date: string) { return `efit-water-v1:${userId}:${date}`; }

export async function getWaterIntakeToday(userId: string): Promise<WaterIntakeToday> {
  const date = getLocalDateKey();
  if (!supabase) {
    const amount = Number(localStorage.getItem(key(userId, date)) ?? 0);
    return { amountMl: Number.isFinite(amount) ? amount : 0, date };
  }
  const { data, error } = await supabase.from('water_intake_days').select('amount_ml').eq('user_id', userId).eq('local_date', date).maybeSingle();
  if (error) throw error;
  return { amountMl: Number(data?.amount_ml ?? 0), date };
}

export async function addWaterIntake(userId: string, amountMl: number): Promise<WaterIntakeToday> {
  if (!Number.isInteger(amountMl) || amountMl < 1 || amountMl > 30000) throw new Error('Informe uma quantidade de água válida.');
  const today = await getWaterIntakeToday(userId);
  const next = Math.min(30000, today.amountMl + amountMl);
  if (!supabase) {
    localStorage.setItem(key(userId, today.date), String(next));
    return { ...today, amountMl: next };
  }
  const { data, error } = await supabase.rpc('record_water_intake', { p_local_date: today.date, p_amount_ml: amountMl });
  if (error) throw error;
  return { ...today, amountMl: Number(data ?? next) };
}

export async function removeWaterIntake(userId: string, amountMl = 250): Promise<WaterIntakeToday> {
  if (!Number.isInteger(amountMl) || amountMl < 1 || amountMl > 5000) throw new Error('Informe uma quantidade de água válida para estornar.');
  const today = await getWaterIntakeToday(userId);
  const next = Math.max(0, today.amountMl - amountMl);
  if (!supabase) {
    localStorage.setItem(key(userId, today.date), String(next));
    return { ...today, amountMl: next };
  }
  const { data, error } = await supabase.rpc('adjust_water_intake', { p_local_date: today.date, p_delta_ml: -amountMl });
  if (error) throw error;
  return { ...today, amountMl: Number(data ?? next) };
}

export async function setWaterIntakeToday(userId: string, amountMl: number): Promise<WaterIntakeToday> {
  if (!Number.isInteger(amountMl) || amountMl < 0 || amountMl > 30000) throw new Error('Escolha um consumo entre 0 e 30.000 ml.');
  const date = getLocalDateKey();
  if (!supabase) {
    localStorage.setItem(key(userId, date), String(amountMl));
    return { amountMl, date };
  }
  const { data, error } = await supabase.rpc('set_water_intake_total', { p_local_date: date, p_amount_ml: amountMl });
  if (error) throw error;
  return { amountMl: Number(data ?? amountMl), date };
}

export async function getDietActionDates(userId: string): Promise<string[]> {
  if (!supabase) {
    try { return JSON.parse(localStorage.getItem(`efit-diet-days:${userId}`) ?? '[]') as string[]; } catch { return []; }
  }
  const { data, error } = await supabase.from('user_streak_days').select('local_date').eq('user_id', userId).eq('diet_interacted', true).order('local_date', { ascending: false });
  if (error) throw error;
  return (data ?? []).map((row) => String(row.local_date));
}
