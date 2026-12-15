import { openRepository, createRepository, createMemoryAdapter, requestPersistentStorage } from './storage/index.js';
import { createSession } from './app/session.js';
import { createRouter } from './app/router.js';
import { buildRoutes, menuKeyFor } from './app/routes.js';
import { dialogs, setDialogRoot } from './ui/dialogs.js';
import { createToast } from './ui/toast.js';
import { createSharing } from './share/sharing.js';
import { renderCardBlob } from './share/card.js';

async function boot() {
  const banner = document.getElementById('banner');
  let repo;
  try {
    repo = await openRepository();
    requestPersistentStorage();
  } catch {
    // Sem IndexedDB (ex.: navegação privativa em alguns navegadores): funciona, mas sem salvar.
    repo = createRepository(createMemoryAdapter());
    banner.textContent = 'Não foi possível salvar dados neste navegador. A partida será perdida se você fechar ou recarregar a página.';
    banner.hidden = false;
  }

  const session = createSession({ repo });
  await session.load();
  setDialogRoot(document.getElementById('dialog-root'));
  const services = {
    sharing: createSharing(),
    renderCard: renderCardBlob,
    notify: createToast(document.getElementById('toast')),
  };

  const router = createRouter({
    win: window,
    target: document.getElementById('app'),
    routes: buildRoutes({ session, dialogs, services }),
    onRoute(path) {
      const active = menuKeyFor(path);
      for (const link of document.querySelectorAll('[data-route]')) {
        if (link.dataset.route === active) link.setAttribute('aria-current', 'page');
        else link.removeAttribute('aria-current');
      }
    },
  });
  router.start();
}

boot();
