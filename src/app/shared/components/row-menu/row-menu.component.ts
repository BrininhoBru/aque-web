import { Component, ElementRef, inject, input, signal, viewChild } from '@angular/core';

/** "Mais ações" de uma linha: os botões entram como conteúdo. */
@Component({
  selector: 'app-row-menu',
  template: `
    <button
      #trigger
      type="button"
      class="btn-ghost row-menu-button"
      data-row-focus
      [attr.aria-label]="label()"
      [attr.aria-expanded]="isOpen()"
      (click)="isOpen.set(!isOpen())"
    >
      <svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="currentColor">
        <circle cx="5" cy="12" r="1.75" />
        <circle cx="12" cy="12" r="1.75" />
        <circle cx="19" cy="12" r="1.75" />
      </svg>
    </button>
    @if (isOpen()) {
      <div class="row-menu-list"><ng-content /></div>
    }
  `,
  host: {
    class: 'row-menu',
    '(document:click)': 'closeOutside($event.target)',
    '(keydown.escape)': 'close()',
    '(focusout)': 'closeOnBlur($event)',
  },
})
export class RowMenuComponent {
  readonly label = input.required<string>();
  protected readonly isOpen = signal(false);

  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  private readonly trigger = viewChild.required<ElementRef<HTMLButtonElement>>('trigger');

  constructor() {
    // na captura, antes da ação: uma janela que ela abra devolve o foco a quem o tinha, e o
    // item clicado some junto com o menu
    this.host.addEventListener(
      'click',
      ({ target }) => {
        const item = (target as Element).closest('.row-menu-list > button');
        if (item && item.getAttribute('aria-disabled') !== 'true') this.close();
      },
      { capture: true },
    );
  }

  protected close(): void {
    if (!this.isOpen()) return;
    this.trigger().nativeElement.focus({ preventScroll: true });
    this.isOpen.set(false);
  }

  protected closeOutside(target: EventTarget | null): void {
    if (!this.host.contains(target as Node)) this.isOpen.set(false);
  }

  // sair do menu com Tab também o fecha; sem relatedTarget é clique, que closeOutside trata
  protected closeOnBlur({ relatedTarget }: FocusEvent): void {
    if (relatedTarget && !this.host.contains(relatedTarget as Node)) this.isOpen.set(false);
  }
}
