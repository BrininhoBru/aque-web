export interface NavItem {
  path: string;
  label: string;
  // chave que a sidebar usa pra decidir qual badge (se algum) mostrar nesse item —
  // evita comparar item.path por string literal fora deste arquivo
  badgeKey?: string;
}

export const MAIN_NAV: NavItem[] = [
  {
    path: '/dashboard',
    label: 'Dashboard',
  },
  {
    path: '/transactions',
    label: 'Lançamentos',
    // ponytail: badge de "vencidos" (badgeKey: 'overdue') desativada — o dado é global, não por
    // mês, e confundia o usuário no dashboard mensal. Redesenhar antes de reativar.
  },
];

export const SECONDARY_NAV: NavItem[] = [
  {
    path: '/recurring',
    label: 'Recorrentes',
  },
  {
    path: '/split',
    label: 'Divisão',
  },
  {
    path: '/assets',
    label: 'Patrimônio',
  },
  {
    path: '/goals',
    label: 'Metas',
  },
  {
    path: '/categories',
    label: 'Categorias',
  },
  {
    path: '/persons',
    label: 'Pessoas',
  },
];
