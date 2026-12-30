import { TestBed, ComponentFixture } from '@angular/core/testing';
import { ToastComponent } from './toast.component';
import { ToastService } from '../../services/toast.service';

describe('ToastComponent', () => {
  let component: ToastComponent;
  let fixture: ComponentFixture<ToastComponent>;
  let toastService: ToastService;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [ToastComponent],
    }).compileComponents();

    fixture = TestBed.createComponent(ToastComponent);
    component = fixture.componentInstance;
    toastService = TestBed.inject(ToastService);
    fixture.detectChanges();
  });

  it('deve criar o componente', () => {
    expect(component).toBeTruthy();
  });

  it('não deve renderizar nada sem toasts', () => {
    const items = fixture.nativeElement.querySelectorAll('.animate-slide-in');
    expect(items.length).toBe(0);
  });

  it('deve renderizar um item por toast, com mensagem e ícone corretos', () => {
    toastService.success('Salvo com sucesso!');
    toastService.error('Algo deu errado.');
    fixture.detectChanges();

    const items = fixture.nativeElement.querySelectorAll('.animate-slide-in');
    expect(items.length).toBe(2);
    expect(items[0].textContent).toContain('Salvo com sucesso!');
    const icon = (item: Element) => item.querySelector('svg path')!.getAttribute('d')!;
    expect(icon(items[0])).toBe(component.toastIcon('success'));
    expect(items[1].textContent).toContain('Algo deu errado.');
    expect(icon(items[1])).toBe(component.toastIcon('error'));
  });

  it('deve remover o toast ao clicar no botão de fechar', () => {
    toastService.success('Salvo!');
    fixture.detectChanges();

    const closeButton: HTMLButtonElement = fixture.nativeElement.querySelector(
      '.animate-slide-in button',
    );
    closeButton.click();
    fixture.detectChanges();

    expect(toastService.toasts().length).toBe(0);
    expect(fixture.nativeElement.querySelectorAll('.animate-slide-in').length).toBe(0);
  });

  it('deve renderizar um botão de ação quando o toast tem action, e chamar onClick + dismiss ao clicar', () => {
    const onClick = jasmine.createSpy('onClick');
    toastService.actionable('Excluído.', 'warning', { label: 'Desfazer', onClick });
    fixture.detectChanges();

    const actionButton: HTMLButtonElement = fixture.nativeElement.querySelector(
      '.animate-slide-in button.toast-action',
    );
    expect(actionButton).not.toBeNull();
    expect(actionButton.textContent).toContain('Desfazer');

    actionButton.click();
    fixture.detectChanges();

    expect(onClick).toHaveBeenCalled();
    expect(toastService.toasts().length).toBe(0);
  });

  it('não deve renderizar botão de ação quando o toast não tem action', () => {
    toastService.success('Salvo!');
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector('.animate-slide-in button.toast-action')).toBeNull();
  });

  describe('toastClass()', () => {
    it('deve retornar uma classe distinta por tipo', () => {
      const success = component.toastClass({ id: 1, message: '', type: 'success' });
      const error = component.toastClass({ id: 2, message: '', type: 'error' });
      const warning = component.toastClass({ id: 3, message: '', type: 'warning' });

      expect(success).not.toBe(error);
      expect(error).not.toBe(warning);
    });

    it('deve usar os tokens semânticos do ledger por tipo, sem cor fixa', () => {
      const cases = [
        ['success', 'positive'],
        ['error', 'negative'],
        ['warning', 'pending'],
      ] as const;
      for (const [type, token] of cases) {
        const css = component.toastClass({ id: 1, message: '', type });
        expect(css).toContain(`--color-ledger-${token}-bg`);
        expect(css).toContain(`--color-ledger-${token}-bd`);
        expect(css).not.toMatch(/#[0-9a-f]{3,8}/i);
      }
    });
  });

  it('deve dar nome acessível ao botão de fechar', () => {
    toastService.success('Salvo!');
    fixture.detectChanges();

    const closeButton: HTMLButtonElement = fixture.nativeElement.querySelector(
      '.animate-slide-in button:last-of-type',
    );
    expect(closeButton.getAttribute('aria-label')).toBe('Fechar aviso');
  });

  describe('toastIcon()', () => {
    it('deve retornar o ícone correto por tipo', () => {
      const icons = ['success', 'error', 'warning'].map((type) => component.toastIcon(type));
      expect(new Set(icons).size).toBe(3);
      expect(component.toastIcon('desconhecido')).toBe(component.toastIcon('success'));
    });
  });
});
