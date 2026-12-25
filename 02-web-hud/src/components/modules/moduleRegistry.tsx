import React from "react";
import {
  AlertTriangle,
  BookOpen,
  Calendar,
  Cpu,
  Database,
  FolderOpen,
  Gauge,
  GitCompare,
  Inbox,
  Radar,
  Sliders,
  Terminal,
  UserCog,
} from "lucide-react";
import { type PersonaMode } from "@/context/PersonaThemeContext";

export type ModuleId =
  | "jarvis:monitor"
  | "jarvis:files"
  | "jarvis:radar"
  | "jarvis:briefings"
  | "jarvis:routines"
  | "ultron:finops"
  | "ultron:debate"
  | "ultron:overrides"
  | "ultron:factory"
  | "visao:obsidian"
  | "visao:rag"
  | "visao:preferences"
  | "visao:profiles";

export interface ModuleDef {
  id: ModuleId;
  persona: PersonaMode;
  label: string;
  title: string;
  subtitle: string;
  icon: React.ReactNode;
  fullscreen?: boolean;
}

export const PERSONA_MODULES: Record<PersonaMode, ModuleDef[]> = {
  JARVIS: [
    {
      id: "jarvis:monitor",
      persona: "JARVIS",
      label: "Monitor do PC",
      title: "Monitor de Hardware & Processos",
      subtitle: "Telemetria ao vivo de CPU, GPU RX 6600, temperaturas, planos de energia e apps",
      icon: <Cpu className="h-3.5 w-3.5" />,
    },
    {
      id: "jarvis:files",
      persona: "JARVIS",
      label: "Organizador de Arquivos",
      subtitle: "Navegador local seguro e faxina FILE_JANITOR com simulação (dry_run) antes da quarentena",
      title: "Organizador de Arquivos",
      icon: <FolderOpen className="h-3.5 w-3.5" />,
    },
    {
      id: "jarvis:radar",
      persona: "JARVIS",
      label: "Radar de Urgências",
      title: "Radar de Urgências",
      subtitle: "Alertas críticos de rotina, prazos vencendo, backups e saúde operacional",
      icon: <Radar className="h-3.5 w-3.5" />,
    },
    {
      id: "jarvis:briefings",
      persona: "JARVIS",
      label: "Briefings & Inbox",
      title: "Briefings, Inbox & Backups",
      subtitle: "Resumos diários Manhã/Fechamento, fila unificada e snapshots do PostgreSQL",
      icon: <Inbox className="h-3.5 w-3.5" />,
    },
    {
      id: "jarvis:routines",
      persona: "JARVIS",
      label: "Rotinas & Gmail",
      title: "Rotinas & Triagem Gmail",
      subtitle: "Compromissos recorrentes (Cuiabá) e triagem inteligente de e-mails",
      icon: <Calendar className="h-3.5 w-3.5" />,
    },
  ],
  ULTRON: [
    {
      id: "ultron:finops",
      persona: "ULTRON",
      label: "FinOps & Cotas",
      title: "Central Open Finance & FinOps IA",
      subtitle: "Overlay fullscreen com Open Finance (demo) e telemetria real de cotas/provedores",
      icon: <Gauge className="h-3.5 w-3.5" />,
      fullscreen: true,
    },
    {
      id: "ultron:debate",
      persona: "ULTRON",
      label: "Arena de Debate",
      title: "Arena de Debate Multi-Agente",
      subtitle: "Confronto tático Opção A vs Opção B com síntese e registro em overrides",
      icon: <GitCompare className="h-3.5 w-3.5" />,
      fullscreen: true,
    },
    {
      id: "ultron:overrides",
      persona: "ULTRON",
      label: "Overrides & Cobranças",
      title: "Overrides & Responsabilidade Técnica",
      subtitle: "Decisões tomadas contra recomendação e rastreamento de falhas posteriores",
      icon: <AlertTriangle className="h-3.5 w-3.5" />,
    },
    {
      id: "ultron:factory",
      persona: "ULTRON",
      label: "Fábrica de Código",
      title: "Fábrica de Código & Relatórios",
      subtitle: "Enfileiramento de tarefas CODE_FACTORY no worker local e dossiês gerados",
      icon: <Terminal className="h-3.5 w-3.5" />,
    },
  ],
  VISAO: [
    {
      id: "visao:obsidian",
      persona: "VISAO",
      label: "Vaults Obsidian",
      title: "Vaults Obsidian & Memória",
      subtitle: "Busca híbrida nos cofres locais, captura em Nota Diária e sincronização do cérebro",
      icon: <BookOpen className="h-3.5 w-3.5" />,
    },
    {
      id: "visao:rag",
      persona: "VISAO",
      label: "Busca RAG",
      title: "Busca Semântica RAG (pgvector)",
      subtitle: "Consulta direta nos fragmentos indexados por pilar e reindexação local",
      icon: <Database className="h-3.5 w-3.5" />,
    },
    {
      id: "visao:preferences",
      persona: "VISAO",
      label: "Lições & Preferências",
      title: "Lições Aprendidas & Preferências",
      subtitle: "Diretrizes persistentes do operador, filtros sensíveis e reforço automático",
      icon: <Sliders className="h-3.5 w-3.5" />,
    },
    {
      id: "visao:profiles",
      persona: "VISAO",
      label: "Perfis & Memória",
      title: "Perfis das Personas & Prompt",
      subtitle: "Calibração de tom, verbosidade, sarcasmo, complexidade padrão e system prompt",
      icon: <UserCog className="h-3.5 w-3.5" />,
    },
  ],
};

const MODULE_MAP: Record<ModuleId, ModuleDef> = Object.values(PERSONA_MODULES)
  .flat()
  .reduce((acc, item) => {
    acc[item.id] = item;
    return acc;
  }, {} as Record<ModuleId, ModuleDef>);

export function getModuleMeta(id: ModuleId): ModuleDef {
  return MODULE_MAP[id];
}

export function isModuleForPersona(id: ModuleId, persona: PersonaMode): boolean {
  return MODULE_MAP[id].persona === persona;
}
