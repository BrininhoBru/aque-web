import { InjectionToken, inject } from '@angular/core';
import { NavigationError, Router } from '@angular/router';
import { ToastService } from '../shared/services/toast.service';

/** Carrega a página inteira de novo. Token só para o teste não sair da própria página. */
export const OPEN_FROM_SERVER = new InjectionToken<(url: string) => void>('OPEN_FROM_SERVER', {
  factory: () => (url) => window.location.assign(url),
});

/**
 * Cada tela é baixada ao ser aberta: sem rede, o clique no menu não faria nada nem avisaria.
 * O navegador guarda a falha do arquivo, e uma versão nova publicada troca o nome dele: nos dois
 * casos tentar de novo não adianta, e com o servidor no ar a página é recarregada na tela pedida.
 */
export function explainNavigationError(error: NavigationError): void {
  console.error(`Falha ao abrir ${error.url}`, error.error);
  const toast = inject(ToastService);
  const openFromServer = inject(OPEN_FROM_SERVER);
  const explain = () =>
    toast.error('Não foi possível abrir a tela. Confira a conexão e tente de novo.');

  // na primeira tela, recarregar cairia no mesmo erro sem parar
  if (!inject(Router).navigated) {
    explain();
    return;
  }
  fetch('/', { method: 'HEAD', cache: 'no-store' }).then(
    () => openFromServer(error.url),
    () => explain(),
  );
}
