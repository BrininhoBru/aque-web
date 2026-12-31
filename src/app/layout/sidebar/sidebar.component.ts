import { Component, HostBinding, inject } from '@angular/core';
import { RouterLink, RouterLinkActive } from '@angular/router';
import { LayoutService } from '../layout.service';
import { MAIN_NAV, SECONDARY_NAV } from '../nav-items';

@Component({
  selector: 'app-sidebar',
  standalone: true,
  imports: [RouterLink, RouterLinkActive],
  templateUrl: './sidebar.component.html',
  styles: [
    `
      :host {
        display: flex;
        flex-shrink: 0;
        overflow: hidden;
        /* sem atrasar visibility ao abrir: o foco não entra num menu ainda invisível */
        transition: width 0.25s ease;
        width: 15rem;
      }
      /* visibility tira os links do menu fechado da ordem do teclado */
      :host.sidebar-closed {
        width: 0;
        visibility: hidden;
        transition:
          width 0.25s ease,
          visibility 0.25s;
      }
      @media (max-width: 47.9375rem) {
        :host {
          position: fixed;
          top: 0;
          left: 0;
          height: 100vh;
          height: 100dvh;
          z-index: 50;
          width: 15rem;
          overflow: visible;
          transition: transform 0.25s ease;
          box-shadow: 4px 0 32px rgba(0, 0, 0, 0.25);
        }
        :host.sidebar-closed {
          width: 15rem;
          transform: translateX(-100%);
          transition:
            transform 0.25s ease,
            visibility 0.25s;
        }
      }
      .sidebar {
        display: flex;
        flex-direction: column;
        width: 15rem;
        min-width: 15rem;
        height: 100%;
        padding: 1.5rem 1.125rem;
        overflow-y: auto;
        background: var(--color-ledger-side-bg);
      }
      .sidebar-head {
        display: flex;
        align-items: center;
        justify-content: space-between;
        padding: 0 0 1.25rem 0.875rem;
      }
      .sidebar-brand {
        font-family: var(--font-serif);
        font-size: 1.75rem;
        font-weight: 700;
        line-height: 1;
        color: var(--color-ledger-side-active);
      }
      .sidebar-nav {
        display: flex;
        flex-direction: column;
        gap: 4px;
      }
      .nav-link {
        padding: 0.625rem 0.875rem;
        border-radius: var(--radius-ledger-md);
        font-weight: 500;
        color: var(--color-ledger-side-text);
        text-decoration: none;
        transition: background 0.15s ease;
      }
      .nav-link:hover {
        background: var(--color-ledger-surface);
        color: var(--color-ledger-side-active);
      }
      .nav-link.nav-active {
        background: var(--color-ledger-side-on);
        color: var(--color-ledger-side-active);
        font-weight: 600;
      }
      /* o alto contraste do sistema apaga o fundo que marca a tela atual */
      @media (forced-colors: active) {
        .nav-link.nav-active {
          forced-color-adjust: none;
          background: Highlight;
          color: HighlightText;
        }
      }
    `,
  ],
})
export class SidebarComponent {
  protected readonly layout = inject(LayoutService);

  readonly items = [...MAIN_NAV, ...SECONDARY_NAV];

  @HostBinding('class.sidebar-closed') get isClosed() {
    return !this.layout.sidebarOpen();
  }

  onNavClick(): void {
    if (this.layout.isNarrow()) this.layout.close();
  }
}
