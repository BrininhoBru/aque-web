import {
  Component,
  ElementRef,
  Injector,
  OnInit,
  afterNextRender,
  afterRenderEffect,
  inject,
  signal,
  viewChild,
} from '@angular/core';
import { HttpErrorResponse } from '@angular/common/http';
import { RouterLink } from '@angular/router';
import { form, FormField, validate } from '@angular/forms/signals';
import { PersonService } from '../../core/services/person.service';
import { ToastService } from '../../shared/services/toast.service';
import { Person } from '../../core/models';

const MIN_NAME_LENGTH = 2;
// tamanho da coluna no banco: passar disso volta como erro interno
const MAX_NAME_LENGTH = 100;

@Component({
  selector: 'app-persons',
  standalone: true,
  imports: [FormField, RouterLink],
  templateUrl: './persons.component.html',
  styles: `
    .person-list {
      padding: 0.375rem 1.75rem;
    }
    .person-link {
      display: inline-block;
      min-height: 1.5rem;
    }
    .person-skeleton {
      height: 8.5rem;
    }
    @media (max-width: 40rem) {
      .person-list {
        padding-inline: 1.25rem;
      }
    }
  `,
})
export class PersonsComponent implements OnInit {
  private readonly personService = inject(PersonService);
  private readonly toast = inject(ToastService);
  private readonly injector = inject(Injector);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);

  private readonly pageTitle = viewChild.required<ElementRef<HTMLElement>>('pageTitle');
  private readonly nameInput = viewChild.required<ElementRef<HTMLInputElement>>('nameInput');
  private readonly formDialog = viewChild.required<ElementRef<HTMLDialogElement>>('formDialog');
  private readonly deleteDialog = viewChild.required<ElementRef<HTMLDialogElement>>('deleteDialog');

  readonly persons = signal<Person[]>([]);
  readonly loading = signal(true);
  readonly loadError = signal(false);
  readonly saving = signal(false);
  // dentro das janelas: o aviso comum fica atrás delas, desfocado e fora do alcance
  readonly saveError = signal('');
  readonly deleteError = signal('');
  readonly showForm = signal(false);
  readonly editingId = signal<string | null>(null);
  readonly deleting = signal<Person | null>(null);

  private readonly model = signal({ name: '' });

  readonly personForm = form(this.model, (f) => {
    validate(f.name, ({ value }) => {
      const length = value().trim().length;
      if (length === 0) return { kind: 'blank', message: 'Nome obrigatório' };
      if (length < MIN_NAME_LENGTH) {
        return { kind: 'short', message: `Mínimo ${MIN_NAME_LENGTH} caracteres` };
      }
      return length > MAX_NAME_LENGTH
        ? { kind: 'long', message: `Máximo ${MAX_NAME_LENGTH} caracteres` }
        : undefined;
    });
  });

  constructor() {
    afterRenderEffect(() => {
      if (this.showForm()) this.openDialog(this.formDialog());
      if (this.deleting()) this.openDialog(this.deleteDialog());
    });
  }

  private openDialog({ nativeElement }: ElementRef<HTMLDialogElement>): void {
    if (!nativeElement.open) nativeElement.showModal();
  }

  ngOnInit(): void {
    this.load();
  }

  /** Só a primeira carga e a nova tentativa mostram o carregamento; depois de uma ação, não. */
  private load(afterLoad?: () => void): void {
    this.personService.getAll().subscribe({
      next: (data) => {
        // o banco devolve em outra ordem depois de cada edição
        this.persons.set(data.sort((a, b) => a.name.localeCompare(b.name, 'pt-BR')));
        this.loading.set(false);
        this.loadError.set(false);
        if (afterLoad) afterNextRender(afterLoad, { injector: this.injector });
      },
      error: () => {
        this.loading.set(false);
        this.loadError.set(true);
      },
    });
  }

  retry(): void {
    this.loadError.set(false);
    this.loading.set(this.persons().length === 0);
    // o botão de tentar some
    this.focusTitle();
    this.load();
  }

  private focusTitle(): void {
    this.pageTitle().nativeElement.focus();
  }

  private focusRow(id: string | null): void {
    const editButton = this.host.nativeElement.querySelector<HTMLElement>(`[data-edit="${id}"]`);
    (editButton ?? this.pageTitle().nativeElement).focus();
  }

  hasNameError(): boolean {
    const name = this.personForm.name();
    return name.touched() && name.invalid();
  }

  openCreate(): void {
    this.openForm(null, '');
  }

  openEdit(person: Person): void {
    this.openForm(person.id, person.name);
  }

  private openForm(id: string | null, name: string): void {
    this.editingId.set(id);
    this.model.set({ name });
    // sem isto, os erros da vez anterior já apareceriam na abertura
    this.personForm().reset();
    this.saveError.set('');
    this.showForm.set(true);
  }

  // método, e não expressão no template: o Angular cancela o evento que devolve false, e o
  // Esc nunca fecharia a janela
  keepOpenWhileSaving(event: Event): void {
    if (this.saving()) event.preventDefault();
  }

  // fechar devolve o foco ao botão que abriu a janela
  closeForm(): void {
    this.formDialog().nativeElement.close();
    this.showForm.set(false);
  }

  save(): void {
    if (this.saving()) return;
    this.saveError.set('');
    if (this.personForm.name().invalid()) {
      this.personForm.name().markAsTouched();
      this.nameInput().nativeElement.focus();
      return;
    }
    this.saving.set(true);

    const payload = { name: this.model().name.trim() };
    const id = this.editingId();
    const request$ = id
      ? this.personService.update(id, payload)
      : this.personService.create(payload);

    request$.subscribe({
      next: () => {
        this.toast.success(id ? 'Pessoa atualizada!' : 'Pessoa criada!');
        this.saving.set(false);
        this.closeForm();
        // a linha muda de lugar com o nome, e o botão que tinha o foco o perde
        this.load(() => {
          if (document.activeElement === document.body) this.focusRow(id);
        });
      },
      error: (error: HttpErrorResponse) => {
        this.saving.set(false);
        this.saveError.set(this.refusalOf(error) ?? 'Não foi possível salvar. Tente de novo.');
      },
    });
  }

  askDelete(person: Person): void {
    this.deleteError.set('');
    this.deleting.set(person);
  }

  closeDelete(): void {
    this.deleteDialog().nativeElement.close();
    this.deleting.set(null);
  }

  confirmDelete(): void {
    const person = this.deleting();
    if (!person || this.saving()) return;
    this.saving.set(true);
    this.deleteError.set('');

    this.personService.delete(person.id).subscribe({
      next: () => {
        this.toast.success('Pessoa excluída.');
        this.saving.set(false);
        this.closeDelete();
        // o botão que abriu a confirmação some junto com a linha
        this.load(() => this.focusTitle());
      },
      error: (error: HttpErrorResponse) => {
        this.saving.set(false);
        this.deleteError.set(this.deleteErrorOf(person, error));
      },
    });
  }

  /** Motivo que o backend escreve quando recusa por regra de negócio. */
  private refusalOf(error: HttpErrorResponse): string | null {
    const message = error.error?.message;
    return error.status === 400 && typeof message === 'string' ? `${message}.` : null;
  }

  private deleteErrorOf(person: Person, error: HttpErrorResponse): string {
    const refusal = this.refusalOf(error);
    if (!refusal) return 'Não foi possível excluir. Tente de novo.';
    if (refusal.includes('regra de divisão')) {
      return `Não dá para excluir: ${person.name} está em uma divisão, deste ou de outro mês.`;
    }
    if (refusal.includes('ativo')) {
      return `Não dá para excluir: ${person.name} tem um ativo em Patrimônio.`;
    }
    return refusal;
  }
}
