export type OrganizerTabId =
  | "overview"
  | "compare"
  | "explorer"
  | "dups"
  | "watcher"
  | "apps"
  | "disk"
  | "jarvis"
  | "history"
  | "all";

export const TAB_TITLES: Record<OrganizerTabId, string> = {
  overview: "Resumo Geral",
  compare: "Antes × Depois",
  explorer: "Pastas por Categoria (A-Z)",
  dups: "Duplicados (SHA-256)",
  watcher: "Nuvem OneDrive & Guardas",
  apps: "Apps Instalados",
  disk: "Mapa do Disco C:",
  jarvis: "Integracao J.A.R.V.I.S.",
  history: "Historico & Rollback",
  all: "Tudo em Uma Tela",
};

export const CATEGORY_COLORS: Record<string, string> = {
  "01_Instaladores": "var(--chart-4)",
  "02_Documentos": "var(--chart-1)",
  "03_Planilhas_e_Slides": "var(--chart-2)",
  "04_Imagens": "var(--chart-5)",
  "05_Videos": "var(--chart-6)",
  "06_Audios": "var(--chart-1)",
  "07_Compactados": "var(--chart-2)",
  "08_Codigo_e_Dados": "var(--chart-3)",
  "98_Outros": "var(--muted-foreground)",
  "99_Duplicados": "var(--error)",
  Arquivos_Vazios_0B: "var(--warning)",
};

export const ZONE_MESSAGES: Record<string, string> = {
  opt: "Ate 70%: faixa verde ampla para caches de compilacao e SSD.",
  ideal: "Ate 80%: preserva >= 20% livres p/ Windows Update, pagefile e TRIM.",
  warn: "80-90%: sistema aperta cache de disco; revise 99_Duplicados.",
  crit: "Acima de 90%: controlador SSD perde margem de escrita.",
};

export const POLICY_LABELS: Record<string, string> = {
  protegido_sistema: "Protegido (Sistema)",
  protegido_app: "Protegido (App/Jogo)",
  protegido_codigo: "Protegido (Codigo/IDE)",
  protegido_plugin: "Protegido (Plugin/IA)",
  cache_dev_revisavel: "Cache Dev (Revisar via CLI)",
  organizavel_local: "Organizavel Local",
  protegido_pessoal: "Protegido (Pessoal)",
};

export function formatBytes(bytes: number | null | undefined): string {
  const n = Number(bytes) || 0;
  if (n === 0) return "0 B";
  const units = ["B", "KB", "MB", "GB", "TB"];
  let idx = 0;
  let cur = n;
  while (cur >= 1024 && idx < units.length - 1) {
    cur /= 1024;
    idx += 1;
  }
  return idx === 0 ? `${Math.round(cur)} B` : `${cur.toFixed(cur >= 100 ? 1 : 2)} ${units[idx]}`;
}

export function formatMb(mb: number | null | undefined): string {
  const n = Number(mb) || 0;
  if (n <= 0) return "--";
  return n >= 1024 ? `${(n / 1024).toFixed(1)} GB` : `${n.toFixed(1)} MB`;
}

export function parsePathParts(rawPath: string): {
  clean: string;
  fileName: string;
  parent: string;
  folder: string;
  ext: string;
} {
  const clean = String(rawPath || "").trim();
  const segs = clean.split(/[\\/]/).filter(Boolean);
  const fileName = segs.length ? segs[segs.length - 1] : clean;
  const parent = segs.length > 1 ? segs[segs.length - 2] : "Raiz";
  const folder = segs.length > 1 ? segs.slice(0, -1).join("\\") : "Organizado";
  const dotIdx = fileName.lastIndexOf(".");
  const ext = dotIdx > 0 ? fileName.slice(dotIdx + 1).toUpperCase().slice(0, 5) : "ARQ";
  return { clean, fileName, parent, folder, ext };
}

export function prettyGroupName(name: string): string {
  return String(name || "").replace(/^Grupo_/, "").replace(/_/g, " ").trim();
}
