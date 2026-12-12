export type Kind =
  | 'expense' | 'income' | 'refund' | 'transfer' | 'saving' | 'investment' | 'card_payment' | 'loan_in';

export const KIND_LABEL: Record<Kind, string> = {
  expense: 'Gasto', income: 'Ingreso', refund: 'Reembolso', transfer: 'Transferencia',
  saving: 'Ahorro', investment: 'Inversión', card_payment: 'Pago de tarjeta', loan_in: 'Préstamo recibido',
};

export type Currency = 'ARS' | 'USD' | 'EUR';

export interface Category { id: string; name: string; parentId: string | null; keywords?: string[] }

export interface Tx {
  id: string;
  kind: Kind;
  amountMinor: number;          // centavos, siempre entero y positivo
  currency: Currency;
  fxRate: number | null;        // pesos por unidad, congelada al registrar
  categoryId: string | null;    // rubro principal
  subcategoryId: string | null;
  description: string;
  date: string;                 // AAAA-MM-DD
  payment: string | null;
  status: 'done' | 'pending';
  installments: number | null;
  goalId: string | null;
  createdAt: string;
  updatedAt: string;
  version: number;
  deletedAt: string | null;
}

export interface Budget { categoryId: string; monthlyMinor: number; owner?: string; private?: boolean }
export interface Owned { owner?: string; private?: boolean }   // private = no se comparte con el grupo
export interface Goal {
  id: string; name: string; targetMinor: number; initialMinor: number;
  monthlyMinor: number | null; targetDate: string | null; priority: number;
  owner?: string; private?: boolean;
  by?: Record<string, number>; othersMinor?: number;   // aportes de cada persona; lo aportado por los demás
}
