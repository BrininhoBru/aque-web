import {
  Component,
  ElementRef,
  Injector,
  OnInit,
  afterNextRender,
  afterRenderEffect,
  computed,
  inject,
  signal,
  viewChild,
} from '@angular/core';
import { HttpErrorResponse } from '@angular/common/http';
import { form, FormField, validate } from '@angular/forms/signals';
import { CategoryService } from '../../core/services/category.service';
import { ToastService } from '../../shared/services/toast.service';
import { Category } from '../../core/models';

const MIN_NAME_LENGTH = 2;
// tamanho da coluna no banco: passar disso volta como erro interno
const MAX_NAME_LENGTH = 100;

type CategoryType = Category['type'];

const GROUPS: { type: CategoryType; title: string }[] = [
  { type: 'DESPESA', title: 'Despesas' },
  { type: 'RECEITA', title: 'Receitas' },
];

@Component({
  selector: 'app-categories',
  standalone: true,
  imports: [FormField],
  templateUrl: './categories.component.html',
  styleUrl: './categories.component.css',
})
export class CategoriesComponent implements OnInit {
  private readonly categoryService = inject(CategoryService);
  private readonly toast = inject(ToastService);
  private readonly injector = inject(Injector);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);

  private readonly pageTitle = viewChild.required<ElementRef<HTMLElement>>('pageTitle');
  private readonly nameInput = viewChild.required<ElementRef<HTMLInputElement>>('nameInput');
  private readonly formDialog = viewChild.required<ElementRef<HTMLDialogElement>>('formDialog');
  private readonly deleteDialog = viewChild.required<ElementRef<HTMLDialogElement>>('deleteDialog');

  readonly categories = signal<Category[]>([]);
  readonly loading = signal(true);
  readonly loadError = signal(false);
  readonly saving = signal(false);
  // dentro das janelas: o aviso comum fica atrás delas, desfocado e fora do alcance
  readonly saveError = signal('');
  readonly deleteError = signal('');
  readonly showForm = signal(false);
  readonly editingId = signal<string | null>(null);
  readonly deleting = signal<Category | null>(null);

  private readonly model = signal({ name: '', type: 'DESPESA' as CategoryType });

  readonly categoryForm = form(this.model, (f) => {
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

  readonly groups = computed(() =>
    GROUPS.map((group) => {
      const items = this.categories().filter((c) => c.type === group.type);
      return {
        ...group,
        custom: items.filter((c) => !c.predefined),
        predefined: items
          .filter((c) => c.predefined)
          .map((c) => c.name)
          .join(', '),
      };
    }),
  );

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
    this.categoryService.getAll().subscribe({
      next: (data) => {
        // o banco devolve em outra ordem depois de cada edição
        this.categories.set(data.sort((a, b) => a.name.localeCompare(b.name, 'pt-BR')));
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
    this.loading.set(this.categories().length === 0);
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
    const name = this.categoryForm.name();
    return name.touched() && name.invalid();
  }

  openCreate(): void {
    this.openForm(null, { name: '', type: 'DESPESA' });
  }

  openEdit(category: Category): void {
    this.openForm(category.id, { name: category.name, type: category.type });
  }

  private openForm(id: string | null, model: { name: string; type: CategoryType }): void {
    this.editingId.set(id);
    this.model.set(model);
    // sem isto, os erros da vez anterior já apareceriam na abertura
    this.categoryForm().reset();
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

  setType(type: CategoryType): void {
    this.categoryForm.type().value.set(type);
  }

  save(): void {
    if (this.saving()) return;
    this.saveError.set('');
    if (this.categoryForm.name().invalid()) {
      this.categoryForm.name().markAsTouched();
      this.nameInput().nativeElement.focus();
      return;
    }
    this.saving.set(true);

    const payload = { ...this.model(), name: this.model().name.trim() };
    const id = this.editingId();
    const request$ = id
      ? this.categoryService.update(id, payload)
      : this.categoryService.create(payload);

    request$.subscribe({
      next: () => {
        this.toast.success(id ? 'Categoria atualizada!' : 'Categoria criada!');
        this.saving.set(false);
        this.closeForm();
        // a linha muda de lugar com o nome, e o botão que tinha o foco o perde
        this.load(() => {
          if (document.activeElement === document.body) this.focusRow(id);
        });
      },
      error: () => {
        this.saving.set(false);
        this.saveError.set('Não foi possível salvar. Tente de novo.');
      },
    });
  }

  askDelete(category: Category): void {
    this.deleteError.set('');
    this.deleting.set(category);
  }

  closeDelete(): void {
    this.deleteDialog().nativeElement.close();
    this.deleting.set(null);
  }

  confirmDelete(): void {
    const category = this.deleting();
    if (!category || this.saving()) return;
    this.saving.set(true);
    this.deleteError.set('');

    this.categoryService.delete(category.id).subscribe({
      next: () => {
        this.toast.success('Categoria excluída.');
        this.saving.set(false);
        this.closeDelete();
        // o botão que abriu a confirmação some junto com a linha
        this.load(() => this.focusTitle());
      },
      error: (error: HttpErrorResponse) => {
        this.saving.set(false);
        // o backend responde 500 quando a categoria está em uso, sem dizer o motivo
        this.deleteError.set(
          error.status === 500
            ? 'Não foi possível excluir. Uma categoria já usada em lançamentos ou recorrentes não pode ser excluída.'
            : 'Não foi possível excluir. Tente de novo.',
        );
      },
    });
  }
}
