export interface Category {
  id: string;
  name: string;
  type: 'RECEITA' | 'DESPESA';
  predefined: boolean;
}

export interface Person {
  id: string;
  name: string;
}

export interface Transaction {
  id: string;
  description: string;
  category: Category;
  type: 'RECEITA' | 'DESPESA';
  referenceMonth: number;
  referenceYear: number;
  amountExpected: number;
  amountPaid: number | null;
  status: 'PENDENTE' | 'PAGO';
  dueDate: string | null;
  recurringId: string | null;
  isOverride: boolean;
}

export interface RecurringTransaction {
  id: string;
  description: string;
  category: Category;
  type: 'RECEITA' | 'DESPESA';
  defaultAmount: number;
  active: boolean;
  dueDay: number | null;
}

export interface SplitRuleItem {
  person: Person;
  percentage: number;
}

export interface SplitRule {
  effectiveFrom: string;
  items: SplitRuleItem[];
}

export interface DashboardSummary {
  totalIncomeExpected: number;
  totalIncomePaid: number;
  totalExpenseExpected: number;
  totalExpensePaid: number;
  balanceExpected: number;
  balancePaid: number;
  totalIncomePending: number;
  totalExpensePending: number;
  totalOverdueAmount: number;
  totalOverdueCount: number;
}

export interface CategoryTotal {
  category: Category;
  totalExpected: number;
  totalPaid: number;
}

export interface MonthEvolution {
  month: number;
  totalIncomeExpected: number;
  totalIncomePaid: number;
  totalExpenseExpected: number;
  totalExpensePaid: number;
}

export interface SplitResultItem {
  person: Person;
  percentage: number;
  amount: number;
}

export interface SplitResult {
  totalExpenseExpected: number;
  items: SplitResultItem[];
}

export type AssetType = 'RENDA_FIXA' | 'ACAO' | 'FUNDO' | 'CRIPTO' | 'IMOVEL' | 'OUTRO' | 'CONTA';

export type AssetSource = 'MANUAL' | 'PLUGGY';

export interface Asset {
  id: string;
  name: string;
  type: AssetType;
  currentValue: number;
  source: AssetSource;
  /** institution, subtype, quantity, purchaseDate e valueDate são nulos em ativo MANUAL */
  institution: string | null;
  subtype: string | null;
  quantity: number | null;
  purchaseDate: string | null;
  valueDate: string | null;
  person: Person | null;
  /** PENDING: ainda sem escolha; DISMISSED: não é de caixinha */
  goalStatus: 'PENDING' | 'LINKED' | 'DISMISSED';
  goalId: string | null;
}

export interface NetWorthSummary {
  totalValue: number;
}

export type IgnoredReason = 'WITHDRAWN' | 'ZERO_BALANCE' | 'STALE' | 'CREDIT_ACCOUNT';

export interface IgnoredPosition {
  name: string;
  reason: IgnoredReason;
}

export interface ConnectionSyncResult {
  institution: string;
  status: 'SUCCESS' | 'FAILED';
  imported: number;
  totalValue: number;
  ignored: IgnoredPosition[];
  /** código curto da falha (o code da Pluggy ou PERSON_NOT_FOUND/PLUGGY_UNAVAILABLE); nulo em SUCCESS */
  error: string | null;
}

export interface AssetSyncResult {
  syncedAt: string;
  connections: ConnectionSyncResult[];
}

export interface PluggyConnectionStatus {
  institution: string;
  lastAttemptAt: string | null;
  lastSuccessAt: string | null;
  lastError: string | null;
}

export interface Goal {
  id: string;
  name: string;
  /** targetAmount, remainingAmount e monthlyAmount são nulos em caixinha sem valor alvo */
  targetAmount: number | null;
  targetDate: string | null;
  savedAmount: number;
  remainingAmount: number | null;
  /** nulo também sem data ou com a data vencida */
  monthlyAmount: number | null;
  completedAt: string | null;
}

export interface GoalAvailability {
  year: number;
  month: number;
  /** recebido menos pago no mês */
  leftover: number;
  saved: number;
  pendingExpenses: number;
  /** livre para guardar; pode ser negativo */
  available: number;
}
