import { Component, ElementRef, afterRenderEffect, computed, inject } from '@angular/core';
import { RouterOutlet } from '@angular/router';
import { SidebarComponent } from '../sidebar/sidebar.component';
import { HeaderComponent } from '../header/header.component';
import { ToastComponent } from '../../shared/components/toast/toast.component';
import { CommandPaletteComponent } from '../command-palette/command-palette.component';
import { LayoutService } from '../layout.service';

@Component({
  selector: 'app-shell',
  standalone: true,
  imports: [
    RouterOutlet,
    SidebarComponent,
    HeaderComponent,
    ToastComponent,
    CommandPaletteComponent,
  ],
  templateUrl: './app-shell.component.html',
  host: { '(window:keydown.escape)': 'closeDrawer()' },
  styles: [
    `
      .app-shell-layout {
        display: flex;
        height: 100vh;
        overflow: hidden;
        background: var(--color-ledger-page);
      }
      .app-shell-content {
        display: flex;
        flex-direction: column;
        flex: 1;
        min-width: 0;
        overflow: hidden;
      }
      .app-shell-header {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 0.5rem;
        padding: 0 2rem;
        height: 4.5rem;
        flex-shrink: 0;
      }
      .app-shell-main {
        flex: 1;
        overflow-y: auto;
        padding: 0.5rem 2rem 2rem;
      }
      .sidebar-backdrop {
        display: none;
      }
      @media (max-width: 47.9375rem) {
        .app-shell-header {
          flex-wrap: wrap;
          height: auto;
          padding: 0.75rem 1rem;
        }
        .app-shell-main {
          padding: 0.5rem 1rem 1.5rem;
        }
        .sidebar-backdrop {
          display: block;
          z-index: 40;
          background: rgba(0, 0, 0, 0.5);
        }
      }
    `,
  ],
})
export class AppShellComponent {
  readonly layout = inject(LayoutService);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);

  /** Aberta, a gaveta cobre a página: o teclado e o leitor de tela ficam só nela. */
  readonly isDrawerOpen = computed(() => this.layout.isNarrow() && this.layout.sidebarOpen());

  constructor() {
    let wasOpen = false;
    afterRenderEffect(() => {
      const isOpen = this.isDrawerOpen();
      if (isOpen === wasOpen) return;
      wasOpen = isOpen;
      this.focus(isOpen ? 'app-sidebar a' : '[data-menu-toggle]');
    });
  }

  private focus(selector: string): void {
    this.host.nativeElement.querySelector<HTMLElement>(selector)?.focus();
  }

  closeDrawer(): void {
    if (this.isDrawerOpen()) this.layout.close();
  }
}
