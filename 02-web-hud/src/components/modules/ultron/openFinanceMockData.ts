export type OpenFinanceTabId =
  | "overview"
  | "accounts"
  | "cards"
  | "ledger"
  | "budgets"
  | "subscriptions"
  | "investments"
  | "finops";

export interface DemoInstitution {
  id: string;
  name: string;
  shortName: string;
  color: string;
  dotClass: string;
  status: "OK" | "SYNC";
  lastSync: string;
  accountType: string;
  branchAccount: string;
  balance: number;
  yieldNote: string;
}

export interface DemoCard {
  id: string;
  institutionId: string;
  name: string;
  brand: string;
  last4: string;
  invoice: number;
  limit: number;
  closingDay: string;
  dueDay: string;
  gradientFrom: string;
  accent: string;
  recentItems: Array<{ desc: string; date: string; amount: number; category: string }>;
}

export interface DemoCashflowPoint {
  month: string;
  fullLabel: string;
  income: number;
  expense: number;
  net: number;
}

export interface DemoCategorySlice {
  id: string;
  name: string;
  amount: number;
  percent: number;
  color: string;
  budget: number;
}

export interface DemoTransaction {
  id: string;
  date: string;
  monthKey: string;
  description: string;
  merchant: string;
  category: string;
  categoryColor: string;
  institutionId: string;
  method: string;
  amount: number; // positive = income, negative = expense
  tags: string[];
  status: "Confirmado" | "Agendado";
  recurring: boolean;
  alertNote?: string;
  yearlyTotal?: number;
}

export interface DemoSubscription {
  id: string;
  name: string;
  nextCharge: string;
  monthlyCost: number;
  category: string;
  tag: "Sem uso 28d" | "Duplicada" | "Subutilizada" | "Essencial" | "Ativa";
  color: string;
  canCancelDemo: boolean;
  reason: string;
}

export interface DemoAssetClass {
  id: string;
  name: string;
  percent: number;
  value: number;
  color: string;
  yield12m: string;
  liquidity: string;
  items: Array<{ ticker: string; name: string; value: number; sharePct: number; monthlyIncome: number }>;
}

export interface DemoGoal {
  id: string;
  name: string;
  current: number;
  target: number;
  monthlyContribution: number;
  color: string;
  note: string;
}

export const DEMO_MONTHS = ["Out 2026", "Nov 2026", "Dez 2026"] as const;

export const DEMO_INSTITUTIONS: DemoInstitution[] = [
  {
    id: "nubank",
    name: "Nubank (Fictício)",
    shortName: "Nubank",
    color: "#e4e4e7",
    dotClass: "bg-zinc-200",
    status: "OK",
    lastSync: "há 2 min",
    accountType: "Conta Corrente & Caixinhas",
    branchAccount: "0001 · ••••48-2",
    balance: 4620.15,
    yieldNote: "100% CDI nas caixinhas",
  },
  {
    id: "itau",
    name: "Itaú (Fictício)",
    shortName: "Itaú",
    color: "#a1a1aa",
    dotClass: "bg-zinc-400",
    status: "OK",
    lastSync: "há 5 min",
    accountType: "Conta Principal Salário",
    branchAccount: "3410 · ••••90-4",
    balance: 6890.0,
    yieldNote: "Isenção pacote digital",
  },
  {
    id: "xp",
    name: "XP Invest. (Fictício)",
    shortName: "XP",
    color: "#71717a",
    dotClass: "bg-zinc-500",
    status: "OK",
    lastSync: "há 8 min",
    accountType: "Conta Investimento",
    branchAccount: "0001 · ••••12-9",
    balance: 1330.0,
    yieldNote: "Saldo livre p/ aportes",
  },
];

export const DEMO_CARDS: DemoCard[] = [
  {
    id: "card-nu",
    institutionId: "nubank",
    name: "Nubank Violeta (Demo)",
    brand: "Mastercard Black",
    last4: "4821",
    invoice: 1640.0,
    limit: 6000.0,
    closingDay: "29/12",
    dueDay: "05/01",
    gradientFrom: "#1f1c24",
    accent: "#e4e4e7",
    recentItems: [
      { desc: "Mercado Bom Preço", date: "24/12", amount: 248.6, category: "Alimentação" },
      { desc: "Streaming Ultra 4K (Demo)", date: "22/12", amount: 59.9, category: "Assinatura" },
      { desc: "Farmácia Central", date: "19/12", amount: 112.4, category: "Saúde" },
      { desc: "Nuvem Extra 2TB (Demo)", date: "03/12", amount: 34.9, category: "Tech & Cloud" },
    ],
  },
  {
    id: "card-itau",
    institutionId: "itau",
    name: "Itaú Platinum (Demo)",
    brand: "Visa Platinum",
    last4: "9034",
    invoice: 745.9,
    limit: 8500.0,
    closingDay: "04/01",
    dueDay: "12/01",
    gradientFrom: "#1c191a",
    accent: "#a1a1aa",
    recentItems: [
      { desc: "Cloud Dev Hosting (Demo)", date: "19/12", amount: 89.9, category: "Tech & Cloud" },
      { desc: "Restaurante Sabor do MT", date: "14/12", amount: 164.5, category: "Alimentação" },
      { desc: "Música Família (Demo)", date: "09/12", amount: 24.0, category: "Assinatura" },
      { desc: "Equipamento Escritório", date: "05/12", amount: 467.5, category: "Outros" },
    ],
  },
];

export const DEMO_CASHFLOW: DemoCashflowPoint[] = [
  { month: "Jul", fullLabel: "Julho 2026", income: 6950, expense: 5020, net: 1930 },
  { month: "Ago", fullLabel: "Agosto 2026", income: 7320, expense: 5310, net: 2010 },
  { month: "Set", fullLabel: "Setembro 2026", income: 7100, expense: 5680, net: 1420 },
  { month: "Out", fullLabel: "Outubro 2026", income: 7780, expense: 5110, net: 2670 },
  { month: "Nov", fullLabel: "Novembro 2026", income: 7940, expense: 5410, net: 2530 },
  { month: "Dez", fullLabel: "Dezembro 2026", income: 8400, expense: 5450, net: 2950 },
];

// Restrained luxury obsidian monochrome + subtle crimson/slate tonal scale
export const DEMO_CATEGORIES: DemoCategorySlice[] = [
  { id: "moradia", name: "Moradia & Contas", amount: 1853, percent: 34, color: "#f4f4f5", budget: 1900 },
  { id: "alimentacao", name: "Alimentação", amount: 1199, percent: 22, color: "#d4d4d8", budget: 1400 },
  { id: "transporte", name: "Transporte", amount: 763, percent: 14, color: "#a1a1aa", budget: 1200 },
  { id: "lazer", name: "Lazer & Streaming", amount: 654, percent: 12, color: "#fb7185", budget: 700 },
  { id: "tech", name: "Tech & Cloud", amount: 490, percent: 9, color: "#71717a", budget: 800 },
  { id: "outros", name: "Outros", amount: 491, percent: 9, color: "#52525b", budget: 650 },
];

export const DEMO_TRANSACTIONS: DemoTransaction[] = [
  {
    id: "tx-1",
    date: "24/12",
    monthKey: "Dez 2026",
    description: "Mercado Bom Preço",
    merchant: "Supermercado Bom Preço LTDA",
    category: "Alimentação",
    categoryColor: "#d4d4d8",
    institutionId: "nubank",
    method: "Nubank · Déb.",
    amount: -248.6,
    tags: ["essencial", "mercado"],
    status: "Confirmado",
    recurring: false,
  },
  {
    id: "tx-2",
    date: "22/12",
    monthKey: "Dez 2026",
    description: "Streaming Ultra 4K (Demo)",
    merchant: "Plataforma Video Ultra SA",
    category: "Assinatura",
    categoryColor: "#fbbf24",
    institutionId: "nubank",
    method: "Nubank ••4821",
    amount: -59.9,
    tags: ["duplicada!", "cortar"],
    status: "Confirmado",
    recurring: true,
    yearlyTotal: 718.8,
    alertNote: "Você já paga outro streaming de vídeo. Cancelar poupa R$ 718,80/ano.",
  },
  {
    id: "tx-3",
    date: "20/12",
    monthKey: "Dez 2026",
    description: "Salário / Projeto Demo",
    merchant: "Recebimento Principal",
    category: "Receita",
    categoryColor: "#34d399",
    institutionId: "itau",
    method: "Itaú · TED",
    amount: 5200.0,
    tags: ["fixa", "renda"],
    status: "Confirmado",
    recurring: true,
    yearlyTotal: 62400.0,
  },
  {
    id: "tx-4",
    date: "19/12",
    monthKey: "Dez 2026",
    description: "Cloud Dev Hosting (Demo)",
    merchant: "Infra Cloud Services",
    category: "Tech & Cloud",
    categoryColor: "#71717a",
    institutionId: "itau",
    method: "Itaú ••9034",
    amount: -89.9,
    tags: ["recorrente", "infra"],
    status: "Confirmado",
    recurring: true,
    yearlyTotal: 1078.8,
  },
  {
    id: "tx-5",
    date: "18/12",
    monthKey: "Dez 2026",
    description: "Posto Avenida Cuiabá",
    merchant: "Auto Posto Avenida",
    category: "Transporte",
    categoryColor: "#a1a1aa",
    institutionId: "nubank",
    method: "Nubank · Pix",
    amount: -180.0,
    tags: ["combustível"],
    status: "Confirmado",
    recurring: false,
  },
  {
    id: "tx-6",
    date: "15/12",
    monthKey: "Dez 2026",
    description: "Dividendos FII Demo",
    merchant: "Distribuição Mensal XP",
    category: "Renda",
    categoryColor: "#34d399",
    institutionId: "xp",
    method: "XP · Corretora",
    amount: 286.4,
    tags: ["passiva", "fii"],
    status: "Confirmado",
    recurring: true,
    yearlyTotal: 3436.8,
  },
  {
    id: "tx-7",
    date: "14/12",
    monthKey: "Dez 2026",
    description: "Restaurante Sabor do MT",
    merchant: "Sabor Regional Cuiabá",
    category: "Alimentação",
    categoryColor: "#d4d4d8",
    institutionId: "itau",
    method: "Itaú ••9034",
    amount: -164.5,
    tags: ["lazer"],
    status: "Confirmado",
    recurring: false,
  },
  {
    id: "tx-8",
    date: "12/12",
    monthKey: "Dez 2026",
    description: "Aluguel & Condomínio",
    merchant: "Administradora Imobiliária Demo",
    category: "Moradia",
    categoryColor: "#f4f4f5",
    institutionId: "itau",
    method: "Itaú · Pix",
    amount: -1853.0,
    tags: ["fixa", "moradia"],
    status: "Confirmado",
    recurring: true,
    yearlyTotal: 22236.0,
  },
  {
    id: "tx-9",
    date: "10/12",
    monthKey: "Dez 2026",
    description: "Internet Fibra 600M",
    merchant: "Telecom Fibra Demo",
    category: "Moradia",
    categoryColor: "#f4f4f5",
    institutionId: "itau",
    method: "Itaú · Déb. Auto",
    amount: -109.9,
    tags: ["fixa", "essencial"],
    status: "Confirmado",
    recurring: true,
  },
  {
    id: "tx-10",
    date: "09/12",
    monthKey: "Dez 2026",
    description: "Música Família (Demo)",
    merchant: "Audio Stream Inc",
    category: "Assinatura",
    categoryColor: "#fbbf24",
    institutionId: "itau",
    method: "Itaú ••9034",
    amount: -24.0,
    tags: ["subutilizada"],
    status: "Confirmado",
    recurring: true,
    alertNote: "Plano família usado por apenas 1 conta nos últimos 60 dias.",
  },
  {
    id: "tx-11",
    date: "06/12",
    monthKey: "Dez 2026",
    description: "Freelance Automação IA (Demo)",
    merchant: "Cliente Consultoria Fictício",
    category: "Receita",
    categoryColor: "#34d399",
    institutionId: "nubank",
    method: "Nubank · Pix",
    amount: 2913.6,
    tags: ["extra", "dev"],
    status: "Confirmado",
    recurring: false,
  },
  {
    id: "tx-12",
    date: "03/12",
    monthKey: "Dez 2026",
    description: "Nuvem Extra 2TB (Demo)",
    merchant: "Storage Global Demo",
    category: "Tech & Cloud",
    categoryColor: "#fb7185",
    institutionId: "nubank",
    method: "Nubank ••4821",
    amount: -34.9,
    tags: ["duplicada!", "cortar"],
    status: "Confirmado",
    recurring: true,
    alertNote: "Armazenamento sobreposto ao backup rclone gratuito no Google Drive.",
  },
];

export const DEMO_SUBSCRIPTIONS: DemoSubscription[] = [
  {
    id: "sub-1",
    name: "Streaming Ultra 4K (Demo)",
    nextCharge: "Próx. 22/01",
    monthlyCost: 59.9,
    category: "Lazer",
    tag: "Sem uso 28d",
    color: "#fbbf24",
    canCancelDemo: true,
    reason: "Outro streaming cobre 90% dos títulos assistidos.",
  },
  {
    id: "sub-2",
    name: "Nuvem Extra 2TB (Demo)",
    nextCharge: "Próx. 03/01",
    monthlyCost: 34.9,
    category: "Tech & Cloud",
    tag: "Duplicada",
    color: "#fb7185",
    canCancelDemo: true,
    reason: "Uso real abaixo de 120 GB; backup principal já é externo.",
  },
  {
    id: "sub-3",
    name: "Música Família (Demo)",
    nextCharge: "Próx. 09/01",
    monthlyCost: 24.0,
    category: "Lazer",
    tag: "Subutilizada",
    color: "#fbbf24",
    canCancelDemo: true,
    reason: "Trocar para plano individual economiza R$ 24,00/mês.",
  },
  {
    id: "sub-4",
    name: "Internet Fibra 600M",
    nextCharge: "Próx. 10/01",
    monthlyCost: 109.9,
    category: "Moradia",
    tag: "Essencial",
    color: "#d4d4d8",
    canCancelDemo: false,
    reason: "Infraestrutura crítica do PC local e worker.",
  },
  {
    id: "sub-5",
    name: "Cloud Dev Hosting",
    nextCharge: "Próx. 19/01",
    monthlyCost: 89.9,
    category: "Tech & Cloud",
    tag: "Ativa",
    color: "#a1a1aa",
    canCancelDemo: false,
    reason: "Ativa com uso diário em projetos pessoais.",
  },
];

export const DEMO_ASSET_CLASSES: DemoAssetClass[] = [
  {
    id: "selic",
    name: "Tesouro Selic 2029",
    percent: 42,
    value: 15069.7,
    color: "#f4f4f5",
    yield12m: "+11,4%",
    liquidity: "D+1",
    items: [
      { ticker: "LFT 2029", name: "Tesouro Selic 2029 (Demo)", value: 15069.7, sharePct: 42, monthlyIncome: 132.4 },
    ],
  },
  {
    id: "cdb",
    name: "CDB Liquidez Diária",
    percent: 26,
    value: 9328.87,
    color: "#a1a1aa",
    yield12m: "+10,9%",
    liquidity: "D+0",
    items: [
      { ticker: "CDB-102%", name: "CDB Banco Demo 102% CDI", value: 9328.87, sharePct: 26, monthlyIncome: 82.1 },
    ],
  },
  {
    id: "fiis",
    name: "Fundos Imobiliários (FIIs)",
    percent: 20,
    value: 7176.05,
    color: "#71717a",
    yield12m: "+13,1%",
    liquidity: "D+2",
    items: [
      { ticker: "HGLG-DEMO", name: "Logística FII (Fictício)", value: 3820.0, sharePct: 10.6, monthlyIncome: 38.2 },
      { ticker: "MXRF-DEMO", name: "Papel FII (Fictício)", value: 3356.05, sharePct: 9.4, monthlyIncome: 33.7 },
    ],
  },
  {
    id: "etfs",
    name: "Reserva Dólar / ETFs",
    percent: 12,
    value: 4305.63,
    color: "#e11d48",
    yield12m: "+14,2%",
    liquidity: "D+2",
    items: [
      { ticker: "IVVB-DEMO", name: "ETF S&P 500 (Fictício)", value: 4305.63, sharePct: 12, monthlyIncome: 0 },
    ],
  },
];

export const DEMO_GOALS: DemoGoal[] = [
  {
    id: "goal-reserva",
    name: "Reserva de Emergência (6 meses)",
    current: 15600,
    target: 20000,
    monthlyContribution: 1200,
    color: "#34d399",
    note: "Colchão de liquidez em Selic + CDB D+0",
  },
  {
    id: "goal-gpu",
    name: "Upgrade Hardware / GPU Workstation",
    current: 3780,
    target: 7000,
    monthlyContribution: 600,
    color: "#e4e4e7",
    note: "Próximo salto local para modelos 14B/32B",
  },
  {
    id: "goal-viagem",
    name: "Viagem Férias 2027",
    current: 2800,
    target: 8000,
    monthlyContribution: 400,
    color: "#a1a1aa",
    note: "Roteiro planejado sem comprometer cartões",
  },
];

export function formatBRL(value: number, hideValues = false, showPlus = false): string {
  if (hideValues) return "R$ •••••";
  const abs = Math.abs(value);
  const formatted = abs.toLocaleString("pt-BR", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
  if (value < 0) return `-R$ ${formatted}`;
  if (showPlus && value > 0) return `+R$ ${formatted}`;
  return `R$ ${formatted}`;
}

export function splitBRLParts(
  value: number,
  hideValues = false,
  showPlus = false
): { full: string; head: string; decimals: string } {
  const full = formatBRL(value, hideValues, showPlus);
  if (hideValues) return { full, head: full, decimals: "" };
  const idx = full.lastIndexOf(",");
  if (idx === -1) return { full, head: full, decimals: "" };
  return {
    full,
    head: full.slice(0, idx),
    decimals: full.slice(idx),
  };
}

export function formatCompactBRL(value: number, hideValues = false): string {
  if (hideValues) return "•••";
  if (Math.abs(value) >= 1000) {
    return `${(value / 1000).toFixed(2).replace(".", ",")}k`;
  }
  return value.toFixed(0);
}

export function projectGoalDate(current: number, target: number, monthly: number): string {
  if (current >= target) return "Meta atingida";
  if (monthly <= 0) return "Defina aporte";
  const months = Math.ceil((target - current) / monthly);
  const d = new Date(2026, 11, 24);
  d.setMonth(d.getMonth() + months);
  return d.toLocaleDateString("pt-BR", { month: "short", year: "numeric" }).replace(".", "");
}

export function exportTransactionsCsv(rows: DemoTransaction[]): void {
  const header = "Data;Descricao;Categoria;Conta;Tags;Status;Valor";
  const lines = rows.map((r) =>
    [
      r.date,
      `"${r.description.replace(/"/g, '""')}"`,
      r.category,
      r.method,
      `"${r.tags.join(", ")}"`,
      r.status,
      r.amount.toFixed(2).replace(".", ","),
    ].join(";")
  );
  const blob = new Blob([[header, ...lines].join("\n")], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `ultron-open-finance-demo-${new Date().toISOString().slice(0, 10)}.csv`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}
