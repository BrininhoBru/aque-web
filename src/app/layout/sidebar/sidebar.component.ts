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
        transition:
          width 0.25s ease,
          visibility 0.25s;
        width: 15rem;
      }
      /* visibility tira os links do menu fechado da ordem do teclado */
      :host.sidebar-closed {
        width: 0;
        visibility: hidden;
      }
      @media (max-width: 767px) {
        :host {
          position: fixed;
          top: 0;
          left: 0;
          height: 100vh;
          height: 100dvh;
          z-index: 50;
          width: 15rem;
          overflow: visible;
          transition:
            transform 0.25s ease,
            visibility 0.25s;
          box-shadow: 4px 0 32px rgba(0, 0, 0, 0.25);
        }
        :host.sidebar-closed {
          width: 15rem;
          transform: translateX(-100%);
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
      .sidebar-brand {
        padding: 0 0.875rem 1.25rem;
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
    `,
  ],
})
export class SidebarComponent {
  private readonly layout = inject(LayoutService);

  readonly items = [...MAIN_NAV, ...SECONDARY_NAV];

  @HostBinding('class.sidebar-closed') get isClosed() {
    return !this.layout.sidebarOpen();
  }

  onNavClick(): void {
    if (typeof window !== 'undefined' && window.innerWidth < 768) {
      this.layout.close();
    }
  }
}
