// Categorias do tabuleiro e valores permitidos (spec seção 2.3).
// A ordem do array é a ordem oficial das categorias.

export const GENERAL_ID = 'general';
export const GENERAL_DE_BOCA_VALUE = 45;
export const GENERAL_DE_BOCA_DISPLAY = 999;

export const CATEGORIES = Object.freeze([
  { id: 'as',       label: 'Às',       values: Object.freeze([0, 1, 2, 3, 4, 5]) },
  { id: 'full',     label: 'Full',     values: Object.freeze([0, 10, 15]) },      // 15 = de boca
  { id: 'quadra',   label: 'Quadra',   values: Object.freeze([0, 4, 8, 12, 16, 20]) },
  { id: 'duque',    label: 'Duque',    values: Object.freeze([0, 2, 4, 6, 8, 10]) },
  { id: 'seguida',  label: 'Seguida',  values: Object.freeze([0, 20, 25]) },      // 25 = de boca
  { id: 'quina',    label: 'Quina',    values: Object.freeze([0, 5, 10, 15, 20, 25]) },
  { id: 'terno',    label: 'Terno',    values: Object.freeze([0, 3, 6, 9, 12, 15]) },
  { id: 'quadrada', label: 'Quadrada', values: Object.freeze([0, 30, 35]) },      // 35 = de boca
  { id: 'sena',     label: 'Sena',     values: Object.freeze([0, 6, 12, 18, 24, 30]) },
  { id: 'general',  label: 'General',  values: Object.freeze([0, 40, 45]) },      // 45 = General de boca
]);

export const CATEGORY_IDS = Object.freeze(CATEGORIES.map((c) => c.id));

export function getCategory(id) {
  return CATEGORIES.find((c) => c.id === id) ?? null;
}

export function isValidValue(categoryId, value) {
  const cat = getCategory(categoryId);
  return cat !== null && cat.values.includes(value);
}
