export function formatDate(timestamp) {
  return new Date(timestamp).toLocaleDateString('pt-BR');
}

export function formatDateTime(timestamp) {
  const time = new Date(timestamp).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
  return `${formatDate(timestamp)} às ${time}`;
}

/** ['Ana'] → 'Ana' · ['Ana','Bia'] → 'Ana e Bia' · ['Ana','Bia','Caio'] → 'Ana, Bia e Caio' */
export function joinNames(names) {
  if (names.length <= 1) return names.join('');
  return `${names.slice(0, -1).join(', ')} e ${names.at(-1)}`;
}

export const points = (n) => `${n} ${n === 1 ? 'ponto' : 'pontos'}`;

/** 2026-12-12 (data local), para nomes de arquivo. */
export function isoDate(timestamp) {
  const d = new Date(timestamp);
  const pad = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}
