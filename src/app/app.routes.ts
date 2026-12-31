import { Routes } from '@angular/router';
import { authGuard } from './core/auth/auth.guard';

export const routes: Routes = [
  {
    path: 'login',
    title: 'Entrar · Aque',
    loadComponent: () => import('./features/login/login.component').then((m) => m.LoginComponent),
  },
  {
    path: '',
    loadComponent: () =>
      import('./layout/app-shell/app-shell.component').then((m) => m.AppShellComponent),
    canActivate: [authGuard],
    children: [
      { path: '', redirectTo: 'dashboard', pathMatch: 'full' },
      {
        path: 'dashboard',
        title: 'Dashboard · Aque',
        loadComponent: () =>
          import('./features/dashboard/dashboard.component').then((m) => m.DashboardComponent),
      },
      {
        path: 'transactions',
        title: 'Lançamentos · Aque',
        loadComponent: () =>
          import('./features/transactions/transactions.component').then(
            (m) => m.TransactionsComponent,
          ),
      },
      {
        path: 'transactions/form',
        title: 'Novo lançamento · Aque',
        loadComponent: () =>
          import('./features/transactions/transaction-form/transaction-form.component').then(
            (m) => m.TransactionFormComponent,
          ),
      },
      {
        path: 'transactions/form/:id',
        title: 'Editar lançamento · Aque',
        loadComponent: () =>
          import('./features/transactions/transaction-form/transaction-form.component').then(
            (m) => m.TransactionFormComponent,
          ),
      },
      {
        path: 'recurring',
        title: 'Recorrentes · Aque',
        loadComponent: () =>
          import('./features/recurring/recurring.component').then((m) => m.RecurringComponent),
      },
      {
        path: 'categories',
        title: 'Categorias · Aque',
        loadComponent: () =>
          import('./features/categories/categories.component').then((m) => m.CategoriesComponent),
      },
      {
        path: 'persons',
        title: 'Pessoas · Aque',
        loadComponent: () =>
          import('./features/persons/persons.component').then((m) => m.PersonsComponent),
      },
      {
        path: 'split',
        title: 'Divisão · Aque',
        loadComponent: () =>
          import('./features/split/split.component').then((m) => m.SplitComponent),
      },
      {
        path: 'assets',
        title: 'Patrimônio · Aque',
        loadComponent: () =>
          import('./features/assets/assets.component').then((m) => m.AssetsComponent),
      },
      {
        path: 'goals',
        title: 'Metas · Aque',
        loadComponent: () =>
          import('./features/goals/goals.component').then((m) => m.GoalsComponent),
      },
    ],
  },
  { path: '**', redirectTo: '' },
];
