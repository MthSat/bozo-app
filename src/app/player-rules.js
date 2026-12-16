// PROVISÓRIO: regras de nome e cor usadas no cadastro de jogadores.
// Os documentos recebidos dizem que "as regras já estabelecidas" continuam válidas,
// mas não as descrevem. Estas são suposições a confirmar; ficam todas neste arquivo.

export const NAME_MAX_LENGTH = 30; // cabe nomes de duplas, ex.: "Maria Fernanda e João Pedro"

// 20 cores (uma por jogador no máximo), todas distintas entre si.
export const PALETTE = Object.freeze([
  { hex: '#E53935', name: 'Vermelho' },
  { hex: '#FB8C00', name: 'Laranja' },
  { hex: '#FDD835', name: 'Amarelo' },
  { hex: '#43A047', name: 'Verde' },
  { hex: '#00897B', name: 'Verde-água' },
  { hex: '#1E88E5', name: 'Azul' },
  { hex: '#283593', name: 'Azul-marinho' },
  { hex: '#8E24AA', name: 'Roxo' },
  { hex: '#EC407A', name: 'Rosa' },
  { hex: '#6D4C41', name: 'Marrom' },
  { hex: '#757575', name: 'Cinza' },
  { hex: '#212121', name: 'Preto' },
  { hex: '#00ACC1', name: 'Ciano' },
  { hex: '#C0CA33', name: 'Lima' },
  { hex: '#FF8A65', name: 'Salmão' },
  { hex: '#B39DDB', name: 'Lilás' },
  { hex: '#880E4F', name: 'Vinho' },
  { hex: '#81D4FA', name: 'Azul-claro' },
  { hex: '#1B5E20', name: 'Verde-escuro' },
  { hex: '#A1887F', name: 'Bege' },
]);

export function colorName(hex) {
  return PALETTE.find((c) => c.hex.toLowerCase() === String(hex).toLowerCase())?.name ?? hex;
}

export function firstFreeColor(players) {
  const used = new Set(players.map((p) => p.color.toLowerCase()));
  return PALETTE.find((c) => !used.has(c.hex.toLowerCase()))?.hex ?? null;
}

/** Cor de texto legível (preto ou branco) sobre o fundo informado. */
export function readableOn(hex) {
  const n = parseInt(String(hex).replace('#', ''), 16);
  const [r, g, b] = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => {
    const c = v / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  const luminance = 0.2126 * r + 0.7152 * g + 0.0722 * b;
  return luminance > 0.4 ? '#1b1b1b' : '#ffffff';
}

/** Valida um novo jogador contra os já listados. */
export function validateNewPlayer({ name, color }, existing) {
  const trimmed = String(name ?? '').trim();
  if (trimmed === '') return { ok: false, error: 'Digite o nome do jogador.' };
  if (trimmed.length > NAME_MAX_LENGTH) return { ok: false, error: `O nome pode ter até ${NAME_MAX_LENGTH} letras.` };
  if (existing.some((p) => p.name.toLowerCase() === trimmed.toLowerCase())) {
    return { ok: false, error: 'Já existe um jogador com esse nome.' };
  }
  if (!color) return { ok: false, error: 'Escolha uma cor.' };
  if (existing.some((p) => p.color.toLowerCase() === color.toLowerCase())) {
    return { ok: false, error: 'Essa cor já está em uso por outro jogador.' };
  }
  return { ok: true, name: trimmed, color };
}
