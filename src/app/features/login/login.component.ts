import {
  Component,
  ElementRef,
  Injector,
  afterNextRender,
  computed,
  inject,
  signal,
  viewChild,
} from '@angular/core';
import { HttpErrorResponse } from '@angular/common/http';
import { Router } from '@angular/router';
import { form, FormField, required } from '@angular/forms/signals';
import { AuthService } from '../../core/auth/auth.service';
import { notBlank } from '../../shared/validators/not-blank.validator';

@Component({
  selector: 'app-login',
  standalone: true,
  imports: [FormField],
  templateUrl: './login.component.html',
  styleUrl: './login.component.css',
})
export class LoginComponent {
  protected readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  private readonly injector = inject(Injector);

  private readonly formElement = viewChild.required<ElementRef<HTMLFormElement>>('formElement');

  readonly loading = signal(false);
  readonly errorMessage = signal('');
  readonly isPasswordVisible = signal(false);

  // Model signal — fonte de verdade do formulário
  private readonly model = signal({ username: '', password: '' });

  readonly loginForm = form(this.model, (f) => {
    notBlank(f.username, { message: 'Usuário obrigatório' });
    required(f.username, { message: 'Usuário obrigatório' });
    required(f.password, { message: 'Senha obrigatória' });
  });

  constructor() {
    // o atributo autofocus só vale na carga da página, não ao chegar aqui por "Sair"
    afterNextRender(() => this.formElement().nativeElement.querySelector('input')?.focus());
  }

  readonly showSessionEnded = computed(() => this.auth.sessionEnded() && !this.errorMessage());

  hasError(field: { touched(): boolean; invalid(): boolean }): boolean {
    return field.touched() && field.invalid();
  }

  onSubmit(): void {
    if (this.loading()) return;
    this.errorMessage.set('');
    if (this.loginForm().invalid()) {
      this.showErrors();
      return;
    }

    this.loading.set(true);
    // a senha não fica à vista enquanto carrega nem depois de um erro
    this.isPasswordVisible.set(false);

    const { username, password } = this.model();

    this.auth.login(username, password).subscribe({
      next: () => {
        this.loading.set(false);
        this.router.navigate(['/dashboard']);
      },
      error: (error: HttpErrorResponse) => {
        this.errorMessage.set(
          error.status === 401
            ? 'Usuário ou senha incorretos.'
            : 'Não foi possível entrar agora. Confira a conexão e tente de novo.',
        );
        this.loading.set(false);
      },
    });
  }

  private showErrors(): void {
    this.loginForm.username().markAsTouched();
    this.loginForm.password().markAsTouched();
    afterNextRender(
      () =>
        this.formElement()
          .nativeElement.querySelector<HTMLElement>('[aria-invalid="true"]')
          ?.focus(),
      { injector: this.injector },
    );
  }
}
