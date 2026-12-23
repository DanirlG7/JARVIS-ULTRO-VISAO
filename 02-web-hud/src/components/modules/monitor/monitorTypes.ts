import { CIRC } from "@/components/modules/monitorData";

export type MonitorTab = "overview" | "metrics" | "memory" | "autonomy" | "overlay";
export type SeriesKey = "g" | "t" | "c" | "r";
export type SeriesPoint = Record<SeriesKey, number>;

export interface FilteredProcessItem {
  key: string;
  name: string;
  pids: number[];
  process_count: number;
  ram_mb: number;
  vram_mb: number;
  vram_shared_mb: number;
  cpu_pct: number;
  category: "optional" | "app" | "protected";
  category_reason: string;
  canClose: boolean;
}

export const SERIES_META: Array<{ key: SeriesKey; label: string; dotVar: string }> = [
  { key: "g", label: "GPU%", dotVar: "var(--chart-1)" },
  { key: "t", label: "°C", dotVar: "var(--chart-2)" },
  { key: "c", label: "CPU%", dotVar: "var(--chart-3)" },
  { key: "r", label: "RAM%", dotVar: "var(--chart-4)" },
];

export function arcOffset(pct: number): string {
  return (CIRC * (1 - Math.max(0, Math.min(100, pct || 0)) / 100)).toFixed(2);
}
