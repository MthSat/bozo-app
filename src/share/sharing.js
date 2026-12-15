// Compartilhamento usando o que o aparelho oferece, com alternativas:
//   texto : Web Share → copiar para a área de transferência → 'unsupported'
//   imagem: Web Share com arquivo → baixar o arquivo
// Resultados: 'shared' | 'copied' | 'downloaded' | 'cancelled' | 'unsupported'

const isAbort = (error) => error?.name === 'AbortError';

export function createSharing({
  nav = globalThis.navigator,
  doc = globalThis.document,
  urlApi = globalThis.URL,
  setTimer = globalThis.setTimeout,
} = {}) {
  function download(blob, filename) {
    const url = urlApi.createObjectURL(blob);
    const link = doc.createElement('a');
    link.href = url;
    link.download = filename;
    link.rel = 'noopener';
    doc.body.append(link);
    link.click();
    link.remove();
    setTimer(() => urlApi.revokeObjectURL(url), 10000);
  }

  return {
    async text(text) {
      if (nav?.share) {
        try {
          await nav.share({ text });
          return 'shared';
        } catch (error) {
          if (isAbort(error)) return 'cancelled';
          // outro erro: tenta copiar
        }
      }
      if (nav?.clipboard?.writeText) {
        try {
          await nav.clipboard.writeText(text);
          return 'copied';
        } catch { /* sem permissão */ }
      }
      return 'unsupported';
    },

    async image(blob, filename) {
      const file = typeof File === 'function' ? new File([blob], filename, { type: 'image/png' }) : null;
      if (file && nav?.share && nav.canShare?.({ files: [file] })) {
        try {
          await nav.share({ files: [file], title: 'Resultado do Bozó' });
          return 'shared';
        } catch (error) {
          if (isAbort(error)) return 'cancelled';
          // outro erro: baixa o arquivo
        }
      }
      download(blob, filename);
      return 'downloaded';
    },
  };
}
