import { TestBed, ComponentFixture } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { Router, provideRouter } from '@angular/router';
import { AppShellComponent } from './app-shell.component';
import { LayoutService } from '../layout.service';
import { press } from '../test-helpers';

describe('AppShellComponent', () => {
  let fixture: ComponentFixture<AppShellComponent>;
  let httpMock: HttpTestingController;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [AppShellComponent],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([{ path: 'dashboard', children: [] }]),
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(AppShellComponent);
    httpMock = TestBed.inject(HttpTestingController);
    fixture.detectChanges();
    // a sidebar não busca mais o summary desde a #48, que desativou o badge de vencidos —
    // o spec continuava esperando essa request e por isso falhava
    httpMock.verify();
  });

  // #57: o seletor de mês era `position: absolute` centrado na viewport, saía do fluxo do
  // flex e pintava por cima do toggle de tema — que ficava invisível e inclicável. Nenhum
  // teste do repo enxergava isso, porque o botão existia no DOM e estava "visível"
  it('deve manter o toggle de tema fora da área do seletor de mês', async () => {
    await TestBed.inject(Router).navigateByUrl('/dashboard');
    fixture.detectChanges();
    const header: HTMLElement = fixture.nativeElement.querySelector('app-header');
    const toggle = Array.from(header.querySelectorAll<HTMLElement>('button.btn-nav')).find((b) =>
      (b.getAttribute('title') ?? '').startsWith('Modo'),
    );
    const month = header.querySelector<HTMLElement>('.header-month');

    expect(toggle).withContext('toggle de tema não encontrado no header').toBeTruthy();
    expect(month).withContext('seletor de mês não encontrado no header').toBeTruthy();

    const t = toggle!.getBoundingClientRect();
    const m = month!.getBoundingClientRect();
    const sobrepoe = t.left < m.right && t.right > m.left && t.top < m.bottom && t.bottom > m.top;

    expect(sobrepoe)
      .withContext(
        `toggle ${JSON.stringify(t.toJSON())} sobrepõe o mês ${JSON.stringify(m.toJSON())}`,
      )
      .toBeFalse();
  });

  describe('menu em tela estreita', () => {
    const el = <T extends HTMLElement>(selector: string) => {
      fixture.detectChanges();
      return fixture.nativeElement.querySelector(selector) as T;
    };
    let layout: LayoutService;

    beforeEach(() => {
      layout = TestBed.inject(LayoutService);
      layout.isNarrow.set(true);
      layout.close();
      // como no app: a tela se atualiza antes de o foco mudar
      fixture.autoDetectChanges();
      fixture.detectChanges();
      el('[data-menu-toggle]').focus();
      el('[data-menu-toggle]').click();
      fixture.detectChanges();
      TestBed.tick();
    });

    it('deve levar o foco ao menu e tirar a página coberta do alcance', () => {
      expect(el('app-sidebar').contains(document.activeElement)).toBeTrue();
      expect(el('.app-shell-content').inert).toBeTrue();
    });

    it('deve fechar com Esc e devolver o foco ao botão', () => {
      press('Escape');
      fixture.detectChanges();
      TestBed.tick();
      expect(layout.sidebarOpen()).toBeFalse();
      expect(el('.app-shell-content').inert).toBeFalse();
      expect(document.activeElement).toBe(el('[data-menu-toggle]'));
    });

    it('deve fechar pelo botão de dentro do menu', () => {
      el('[data-menu-close]').click();
      fixture.detectChanges();
      TestBed.tick();
      expect(layout.sidebarOpen()).toBeFalse();
      expect(document.activeElement).toBe(el('[data-menu-toggle]'));
    });
  });

  it('não deve prender a página nem fechar com Esc quando o menu fica ao lado', () => {
    const layout = TestBed.inject(LayoutService);
    layout.isNarrow.set(false);
    layout.sidebarOpen.set(true);
    fixture.detectChanges();
    press('Escape');
    fixture.detectChanges();
    expect(layout.sidebarOpen()).toBeTrue();
    expect(fixture.nativeElement.querySelector('.app-shell-content').inert).toBeFalse();
    expect(fixture.nativeElement.querySelector('[data-menu-close]')).toBeNull();
  });

  it('deve criar o shell com a paleta de comando montada', () => {
    expect(fixture.nativeElement.querySelector('app-command-palette')).not.toBeNull();
  });

  // gap encontrado pelo /spec-verify (spec #38): o critério "Cmd+K funciona em
  // qualquer tela autenticada" só era provado com o CommandPaletteComponent
  // isolado, nunca de dentro do AppShellComponent — que é o que efetivamente
  // envolve toda rota autenticada do app.
  it('Cmd+K abre a paleta de comando de dentro do shell autenticado', () => {
    expect(fixture.nativeElement.querySelector('.command-palette')).toBeNull();

    press('k', { metaKey: true });
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector('.command-palette')).not.toBeNull();
  });
});
