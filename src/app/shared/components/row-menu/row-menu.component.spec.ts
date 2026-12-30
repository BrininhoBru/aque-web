import { Component } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { RowMenuComponent } from './row-menu.component';

@Component({
  imports: [RowMenuComponent],
  template: `
    <app-row-menu label="Mais ações de Reserva">
      <button data-item (click)="focusedOnAction = active()">Editar</button>
      <button data-disabled aria-disabled="true">Subir</button>
    </app-row-menu>
    <button data-outside>Fora</button>
  `,
})
class HostComponent {
  focusedOnAction: Element | null = null;
  active = () => document.activeElement;
}

describe('RowMenuComponent', () => {
  let fixture: ComponentFixture<HostComponent>;

  function query(selector: string): HTMLElement {
    fixture.detectChanges();
    return fixture.nativeElement.querySelector(selector) as HTMLElement;
  }

  const trigger = () => query('[aria-label="Mais ações de Reserva"]');
  const isOpen = () => query('[data-item]') !== null;

  beforeEach(() => {
    fixture = TestBed.createComponent(HostComponent);
    document.body.appendChild(fixture.nativeElement);
    trigger().click();
  });

  afterEach(() => fixture.nativeElement.remove());

  it('deve abrir e fechar pelo botão, dizendo em que estado está', () => {
    expect(isOpen()).toBeTrue();
    expect(trigger().getAttribute('aria-expanded')).toBe('true');
    trigger().click();
    expect(isOpen()).toBeFalse();
    expect(trigger().getAttribute('aria-expanded')).toBe('false');
  });

  it('deve fechar com Esc e devolver o foco ao botão', () => {
    const item = query('[data-item]');
    item.focus();
    item.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    expect(isOpen()).toBeFalse();
    expect(document.activeElement).toBe(trigger());
  });

  it('deve fechar com clique fora e ao sair com Tab', () => {
    query('[data-outside]').click();
    expect(isOpen()).toBeFalse();

    trigger().click();
    query('[data-item]').focus();
    query('[data-outside]').focus();
    expect(isOpen()).toBeFalse();
  });

  // a janela aberta pela ação guarda quem estava com o foco, e o item some junto com o menu
  it('deve fechar ao escolher e já estar com o foco no botão quando a ação roda', () => {
    const item = query('[data-item]');
    item.focus();
    item.click();
    expect(fixture.componentInstance.focusedOnAction).toBe(trigger());
    expect(isOpen()).toBeFalse();
  });

  it('não deve fechar ao clicar em uma ação indisponível', () => {
    query('[data-disabled]').click();
    expect(isOpen()).toBeTrue();
  });
});
