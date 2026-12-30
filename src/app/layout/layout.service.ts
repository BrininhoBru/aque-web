import { Injectable, signal } from '@angular/core';

// em rem, como no CSS do menu: quem aumenta a letra do navegador também recebe a gaveta
const NARROW_SCREEN = '(max-width: 47.9375rem)';

@Injectable({ providedIn: 'root' })
export class LayoutService {
  private readonly narrowScreen = window.matchMedia(NARROW_SCREEN);

  /** Em tela estreita o menu é uma gaveta sobre a página, e não uma coluna ao lado. */
  readonly isNarrow = signal(this.narrowScreen.matches);
  readonly sidebarOpen = signal(!this.narrowScreen.matches);

  constructor() {
    this.narrowScreen.addEventListener('change', ({ matches }) => {
      this.isNarrow.set(matches);
      this.sidebarOpen.set(!matches);
    });
  }

  toggle(): void {
    this.sidebarOpen.update((v) => !v);
  }

  close(): void {
    this.sidebarOpen.set(false);
  }
}
