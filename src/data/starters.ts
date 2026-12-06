export interface StarterPrompt {
  id: string;
  title: string;
  category: string;
  prompt: string;
}

export const STARTER_PROMPTS: StarterPrompt[] = [
  {
    id: 'finflow',
    title: 'Painel Financeiro B2B',
    category: 'SaaS · Finanças',
    prompt:
      'Crie um painel financeiro B2B chamado FinFlow em tema claro minimalista com barra lateral, 4 métricas principais com valores em reais, gráfico de barras SVG interativo de receita mensal vs despesas, filtro por trimestre e tabela de transações recentes com busca ao vivo e modal para lançar nova despesa.',
  },
  {
    id: 'atelier-moda',
    title: 'Catálogo Editorial de Design',
    category: 'E-commerce · Mobiliário',
    prompt:
      'Crie uma loja virtual editorial minimalista para a marca "Atelier Nobre" vendendo luminárias e móveis autorais brasileiros, com filtro por categoria (Luminárias, Mesas, Cadeiras), busca instantânea, seleção de acabamento, gaveta lateral de carrinho funcional com cálculo de frete e subtotal.',
  },
  {
    id: 'clinica-agenda',
    title: 'Gestão de Clínica & Agenda',
    category: 'Saúde · Operações',
    prompt:
      'Crie um sistema completo de agendamento para clínica odontológica chamado OdontoPrime, com visão de agenda diária por profissional, status de consulta (Confirmada, Em espera, Concluída), filtro por dentista, busca de pacientes e formulário lateral para marcar nova consulta.',
  },
  {
    id: 'logistica-frota',
    title: 'Torre de Controle Logístico',
    category: 'Operações · Frota',
    prompt:
      'Crie uma torre de controle logístico para entregas urbanas chamada RotaCerta, com lista filtrável de veículos e entregas ativas, mapa esquemático interativo em SVG das rotas da cidade, indicadores de pontualidade e painel de detalhes da entrega selecionada.',
  },
];

export const SAMPLE_LOCAL_APP = {
  appName: 'FinFlow Brasil',
  slug: 'finflow-brasil',
  htmlTitle: 'FinFlow Brasil — Gestão Financeira',
  summary: 'Painel financeiro interativo carregado localmente para demonstração imediata.',
  indexCss: `@import "tailwindcss";`,
  appTsx: `import React, { useMemo, useState } from 'react';
import {
  ArrowDownRight,
  ArrowUpRight,
  Building2,
  CreditCard,
  Filter,
  Plus,
  Search,
  Wallet,
  X,
} from 'lucide-react';

interface Transaction {
  id: string;
  description: string;
  category: string;
  date: string;
  amount: number;
  type: 'receita' | 'despesa';
  status: 'Liquidado' | 'Agendado';
}

const INITIAL_TRANSACTIONS: Transaction[] = [
  { id: '1', description: 'Assinatura Enterprise · Grupo Vértice', category: 'Recorrente', date: '2026-12-03', amount: 18400, type: 'receita', status: 'Liquidado' },
  { id: '2', description: 'Infraestrutura Google Cloud Run', category: 'Nuvem', date: '2026-12-02', amount: 2340, type: 'despesa', status: 'Liquidado' },
  { id: '3', description: 'Licença Anual · Construtora Horizonte', category: 'Contratos', date: '2026-12-01', amount: 32000, type: 'receita', status: 'Liquidado' },
  { id: '4', description: 'Folha de Engenharia · Dezembro', category: 'Pessoal', date: '2026-11-30', amount: 24500, type: 'despesa', status: 'Agendado' },
  { id: '5', description: 'Consultoria API · Banco Atlântico', category: 'Serviços', date: '2026-11-28', amount: 11200, type: 'receita', status: 'Liquidado' },
];

const MONTHLY_DATA = [
  { month: 'Jul', receita: 42000, despesa: 26000 },
  { month: 'Ago', receita: 48500, despesa: 27400 },
  { month: 'Set', receita: 51200, despesa: 29100 },
  { month: 'Out', receita: 56800, despesa: 30200 },
  { month: 'Nov', receita: 61400, despesa: 28900 },
  { month: 'Dez', receita: 68900, despesa: 31400 },
];

function formatBRL(value: number) {
  return value.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
}

export default function App() {
  const [transactions, setTransactions] = useState<Transaction[]>(INITIAL_TRANSACTIONS);
  const [query, setQuery] = useState('');
  const [typeFilter, setTypeFilter] = useState<'todos' | 'receita' | 'despesa'>('todos');
  const [modalOpen, setModalOpen] = useState(false);
  const [desc, setDesc] = useState('');
  const [category, setCategory] = useState('Operacional');
  const [amount, setAmount] = useState('');
  const [txType, setTxType] = useState<'receita' | 'despesa'>('despesa');

  const filtered = useMemo(() => {
    return transactions.filter((tx) => {
      const matchesType = typeFilter === 'todos' || tx.type === typeFilter;
      const q = query.trim().toLowerCase();
      const matchesQuery =
        !q || tx.description.toLowerCase().includes(q) || tx.category.toLowerCase().includes(q);
      return matchesType && matchesQuery;
    });
  }, [transactions, query, typeFilter]);

  const totals = useMemo(() => {
    const receitas = transactions.filter((t) => t.type === 'receita').reduce((s, t) => s + t.amount, 0);
    const despesas = transactions.filter((t) => t.type === 'despesa').reduce((s, t) => s + t.amount, 0);
    return {
      receitas,
      despesas,
      saldo: receitas - despesas,
      margem: receitas > 0 ? Math.round(((receitas - despesas) / receitas) * 100) : 0,
    };
  }, [transactions]);

  const handleAdd = (e: React.FormEvent) => {
    e.preventDefault();
    const numeric = Number(amount.replace(',', '.'));
    if (!desc.trim() || !Number.isFinite(numeric) || numeric <= 0) return;
    setTransactions((prev) => [
      {
        id: String(Date.now()),
        description: desc.trim(),
        category,
        date: new Date().toISOString().slice(0, 10),
        amount: numeric,
        type: txType,
        status: 'Liquidado',
      },
      ...prev,
    ]);
    setDesc('');
    setAmount('');
    setModalOpen(false);
  };

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 font-sans">
      <header className="bg-white border-b border-slate-200 px-6 py-4">
        <div className="max-w-6xl mx-auto flex items-center justify-between gap-6">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-slate-900 text-white flex items-center justify-center">
              <Building2 className="w-4 h-4" />
            </div>
            <span className="text-lg font-bold tracking-tight">FinFlow Brasil</span>
          </div>
          <button
            onClick={() => setModalOpen(true)}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-blue-600 text-white text-sm font-medium hover:bg-blue-700 transition-colors cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            Novo Lançamento
          </button>
        </div>
      </header>

      <main className="max-w-6xl mx-auto px-6 py-8 space-y-8">
        <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="bg-white border border-slate-200 rounded-xl p-5">
            <div className="flex items-center justify-between text-xs font-medium text-slate-500">
              <span>Saldo Operacional</span>
              <Wallet className="w-4 h-4 text-slate-400" />
            </div>
            <p className="mt-2 text-2xl font-bold tracking-tight tabular-nums">{formatBRL(totals.saldo)}</p>
            <p className="mt-1 text-xs text-emerald-600 font-medium">Margem líquida de {totals.margem}%</p>
          </div>
          <div className="bg-white border border-slate-200 rounded-xl p-5">
            <div className="flex items-center justify-between text-xs font-medium text-slate-500">
              <span>Receitas no Período</span>
              <ArrowUpRight className="w-4 h-4 text-emerald-600" />
            </div>
            <p className="mt-2 text-2xl font-bold tracking-tight tabular-nums">{formatBRL(totals.receitas)}</p>
            <p className="mt-1 text-xs text-slate-500">{transactions.filter((t) => t.type === 'receita').length} entradas confirmadas</p>
          </div>
          <div className="bg-white border border-slate-200 rounded-xl p-5">
            <div className="flex items-center justify-between text-xs font-medium text-slate-500">
              <span>Despesas Totais</span>
              <ArrowDownRight className="w-4 h-4 text-rose-600" />
            </div>
            <p className="mt-2 text-2xl font-bold tracking-tight tabular-nums">{formatBRL(totals.despesas)}</p>
            <p className="mt-1 text-xs text-slate-500">{transactions.filter((t) => t.type === 'despesa').length} saídas registradas</p>
          </div>
          <div className="bg-white border border-slate-200 rounded-xl p-5">
            <div className="flex items-center justify-between text-xs font-medium text-slate-500">
              <span>Previsão Próximo Mês</span>
              <CreditCard className="w-4 h-4 text-blue-600" />
            </div>
            <p className="mt-2 text-2xl font-bold tracking-tight tabular-nums">{formatBRL(totals.saldo * 1.12)}</p>
            <p className="mt-1 text-xs text-slate-500">Baseado na recorrência atual</p>
          </div>
        </section>

        <section className="bg-white border border-slate-200 rounded-xl p-6">
          <div className="flex flex-wrap items-center justify-between gap-4 mb-6">
            <div>
              <h2 className="text-base font-semibold text-slate-900">Fluxo de Caixa Semestral</h2>
              <p className="text-xs text-slate-500 mt-0.5">Comparativo mensal entre receitas e despesas operacionais</p>
            </div>
            <div className="flex items-center gap-4 text-xs text-slate-600">
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-sm bg-blue-600" /> Receitas
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-sm bg-slate-300" /> Despesas
              </span>
            </div>
          </div>

          <div className="grid grid-cols-6 gap-4 items-end h-44 pt-4">
            {MONTHLY_DATA.map((item) => {
              const recH = Math.round((item.receita / 72000) * 100);
              const despH = Math.round((item.despesa / 72000) * 100);
              return (
                <div key={item.month} className="flex flex-col items-center gap-2 h-full justify-end">
                  <div className="w-full flex items-end justify-center gap-1.5 h-32">
                    <div
                      className="w-4 sm:w-5 bg-blue-600 rounded-t transition-all"
                      style={{ height: recH + '%' }}
                      title={'Receita: ' + formatBRL(item.receita)}
                    />
                    <div
                      className="w-4 sm:w-5 bg-slate-300 rounded-t transition-all"
                      style={{ height: despH + '%' }}
                      title={'Despesa: ' + formatBRL(item.despesa)}
                    />
                  </div>
                  <span className="text-xs font-medium text-slate-500">{item.month}</span>
                </div>
              );
            })}
          </div>
        </section>

        <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="p-5 border-b border-slate-200 flex flex-wrap items-center justify-between gap-4">
            <div className="relative flex-1 min-w-[220px] max-w-sm">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Buscar por descrição ou categoria..."
                className="w-full pl-9 pr-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>
            <div className="flex items-center gap-1 bg-slate-100 p-1 rounded-lg">
              {(['todos', 'receita', 'despesa'] as const).map((tab) => (
                <button
                  key={tab}
                  onClick={() => setTypeFilter(tab)}
                  className={\`px-3 py-1.5 text-xs font-medium rounded-md capitalize transition-colors cursor-pointer \${
                    typeFilter === tab ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
                  }\`}
                >
                  {tab === 'todos' ? 'Todos' : tab === 'receita' ? 'Receitas' : 'Despesas'}
                </button>
              ))}
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-500">
                  <th className="py-3 px-5">Descrição</th>
                  <th className="py-3 px-5">Categoria</th>
                  <th className="py-3 px-5">Data</th>
                  <th className="py-3 px-5">Status</th>
                  <th className="py-3 px-5 text-right">Valor</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {filtered.map((tx) => (
                  <tr key={tx.id} className="hover:bg-slate-50">
                    <td className="py-3.5 px-5 font-medium text-slate-900">{tx.description}</td>
                    <td className="py-3.5 px-5 text-slate-500">{tx.category}</td>
                    <td className="py-3.5 px-5 text-slate-500 tabular-nums">{tx.date}</td>
                    <td className="py-3.5 px-5 text-slate-600">{tx.status}</td>
                    <td
                      className={\`py-3.5 px-5 text-right font-semibold tabular-nums \${
                        tx.type === 'receita' ? 'text-emerald-600' : 'text-slate-900'
                      }\`}
                    >
                      {tx.type === 'receita' ? '+' : '-'} {formatBRL(tx.amount)}
                    </td>
                  </tr>
                ))}
                {filtered.length === 0 && (
                  <tr>
                    <td colSpan={5} className="py-10 text-center text-sm text-slate-500">
                      Nenhum lançamento encontrado para os filtros aplicados.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </section>
      </main>

      {modalOpen && (
        <div className="fixed inset-0 bg-slate-900/50 flex items-center justify-center p-4 z-50">
          <div className="bg-white border border-slate-200 rounded-xl w-full max-w-md p-6">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-base font-semibold">Novo Lançamento</h3>
              <button onClick={() => setModalOpen(false)} className="text-slate-400 hover:text-slate-700 cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleAdd} className="space-y-4">
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">Descrição</label>
                <input
                  required
                  value={desc}
                  onChange={(e) => setDesc(e.target.value)}
                  placeholder="Ex: Contrato SaaS Anual"
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">Tipo</label>
                  <select
                    value={txType}
                    onChange={(e) => setTxType(e.target.value as 'receita' | 'despesa')}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white"
                  >
                    <option value="receita">Receita</option>
                    <option value="despesa">Despesa</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">Valor (R$)</label>
                  <input
                    required
                    type="number"
                    step="0.01"
                    min="1"
                    value={amount}
                    onChange={(e) => setAmount(e.target.value)}
                    placeholder="2500"
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">Categoria</label>
                <input
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="px-4 py-2 text-sm text-slate-600 hover:text-slate-900 cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 text-sm font-medium bg-blue-600 text-white rounded-lg hover:bg-blue-700 cursor-pointer"
                >
                  Salvar Lançamento
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
`,
};
