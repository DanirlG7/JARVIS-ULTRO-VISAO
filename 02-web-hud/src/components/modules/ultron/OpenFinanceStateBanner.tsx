import React from "react";
import { AlertCircle, Clock, Landmark, RefreshCw, ShieldOff, Upload } from "lucide-react";

export type OpenFinanceDemoState = "normal" | "empty" | "partial" | "expired" | "revoked" | "error";

interface StateNoticeProps {
  demoState: OpenFinanceDemoState;
  onRetryItau: () => void;
  onRestoreDemo: () => void;
  onClearRevokedLocal: () => void;
}

export const OpenFinanceStateBanner: React.FC<StateNoticeProps> = ({
  demoState,
  onRetryItau,
  onRestoreDemo,
  onClearRevokedLocal,
}) => {
  if (demoState === "normal" || demoState === "empty" || demoState === "revoked" || demoState === "error") {
    return null;
  }

  if (demoState === "partial") {
    return (
      <div
        role="alert"
        className="of-panel-enter flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-amber-400/30 bg-amber-500/[0.08] px-4 py-3 text-xs text-amber-100 backdrop-blur-md"
      >
        <div className="flex min-w-0 items-center gap-2.5">
          <AlertCircle className="h-4 w-4 shrink-0 text-amber-300" />
          <p>
            <strong className="font-semibold">Atualização parcial:</strong> Itaú está temporariamente
            indisponível. Exibindo Nubank e XP atualizados e o último saldo salvo do Itaú (há 4h).
          </p>
        </div>
        <button
          type="button"
          onClick={onRetryItau}
          className="inline-flex h-8 shrink-0 items-center gap-1.5 rounded-full border border-amber-300/35 bg-amber-500/15 px-3 text-xs font-medium text-amber-100 transition hover:bg-amber-500/25 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-300/50"
        >
          <RefreshCw className="h-3.5 w-3.5" />
          Atualizar só Itaú
        </button>
      </div>
    );
  }

  return (
    <div
      role="alert"
      className="of-panel-enter flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-amber-400/30 bg-amber-500/[0.08] px-4 py-3 text-xs text-amber-100 backdrop-blur-md"
    >
      <div className="flex min-w-0 items-center gap-2.5">
        <Clock className="h-4 w-4 shrink-0 text-amber-300" />
        <p>
          <strong className="font-semibold">Acesso expirado em 20/12/2026:</strong> nenhum dado novo
          está sendo buscado. O histórico exibido continua visível para consulta.
        </p>
      </div>
      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={onClearRevokedLocal}
          className="h-8 rounded-full border border-white/15 bg-white/[0.04] px-3 text-xs text-zinc-200 transition hover:border-white/30"
        >
          Apagar cópia
        </button>
        <button
          type="button"
          onClick={onRestoreDemo}
          className="h-8 rounded-full bg-amber-400/90 px-3.5 text-xs font-semibold text-zinc-950 transition hover:bg-amber-300"
        >
          Renovar acesso
        </button>
      </div>
    </div>
  );
};

export const OpenFinanceFullStateCard: React.FC<{
  demoState: "empty" | "revoked" | "error";
  onRestoreDemo: () => void;
  onRetryAll: () => void;
  onOpenFinOps: () => void;
}> = ({ demoState, onRestoreDemo, onRetryAll, onOpenFinOps }) => {
  if (demoState === "empty") {
    return (
      <section className="of-glass of-panel-enter mx-auto flex max-w-xl flex-col items-center rounded-3xl px-8 py-12 text-center">
        <span className="flex h-12 w-12 items-center justify-center rounded-full border border-white/10 bg-white/[0.04] text-zinc-300">
          <Landmark className="h-5 w-5" />
        </span>
        <h2 className="mt-4 text-lg font-semibold text-white">Nenhuma conta conectada</h2>
        <p className="mt-2 text-xs leading-relaxed text-zinc-400">
          Para uso pessoal (PF), você pode visualizar dados fictícios ou importar extratos CSV/OFX
          processados somente no seu PC via Ollama local.
        </p>
        <div className="mt-6 flex flex-wrap justify-center gap-2.5">
          <button
            type="button"
            onClick={onRestoreDemo}
            className="inline-flex h-9 items-center gap-2 rounded-full bg-red-500/90 px-4 text-xs font-semibold text-white transition hover:bg-red-500"
          >
            <Upload className="h-3.5 w-3.5" />
            Carregar demonstração
          </button>
          <button
            type="button"
            onClick={onOpenFinOps}
            className="h-9 rounded-full border border-white/15 bg-white/[0.04] px-4 text-xs font-medium text-zinc-200 transition hover:border-white/30"
          >
            Ver FinOps IA real
          </button>
        </div>
      </section>
    );
  }

  if (demoState === "revoked") {
    return (
      <section className="of-glass of-panel-enter mx-auto flex max-w-xl flex-col items-center rounded-3xl px-8 py-12 text-center">
        <span className="flex h-12 w-12 items-center justify-center rounded-full border border-red-400/30 bg-red-500/10 text-red-300">
          <ShieldOff className="h-5 w-5" />
        </span>
        <h2 className="mt-4 text-lg font-semibold text-white">Acesso revogado</h2>
        <p className="mt-2 text-xs leading-relaxed text-zinc-400">
          Nenhuma nova coleta será realizada e a cópia temporária foi limpa desta visualização. Você
          pode reconectar quando quiser ou acompanhar apenas as cotas reais de IA.
        </p>
        <div className="mt-6 flex flex-wrap justify-center gap-2.5">
          <button
            type="button"
            onClick={onRestoreDemo}
            className="h-9 rounded-full bg-white px-4 text-xs font-semibold text-zinc-950 transition hover:bg-zinc-200"
          >
            Conectar novamente
          </button>
          <button
            type="button"
            onClick={onOpenFinOps}
            className="h-9 rounded-full border border-white/15 bg-white/[0.04] px-4 text-xs font-medium text-zinc-200 transition hover:border-white/30"
          >
            Ir para FinOps IA
          </button>
        </div>
      </section>
    );
  }

  return (
    <section
      role="alert"
      className="of-glass of-panel-enter mx-auto flex max-w-xl flex-col items-center rounded-3xl border-red-400/30 px-8 py-12 text-center"
    >
      <span className="flex h-12 w-12 items-center justify-center rounded-full border border-red-400/35 bg-red-500/10 text-red-300">
        <AlertCircle className="h-5 w-5" />
      </span>
      <h2 className="mt-4 text-lg font-semibold text-white">Não foi possível atualizar os dados</h2>
      <p className="mt-2 text-xs leading-relaxed text-zinc-400">
        As instituições financeiras não responderam dentro do tempo esperado. Seus dados salvos
        continuam protegidos — tente novamente em instantes.
      </p>
      <div className="mt-6 flex flex-wrap justify-center gap-2.5">
        <button
          type="button"
          onClick={onRetryAll}
          className="inline-flex h-9 items-center gap-2 rounded-full bg-red-500/90 px-4 text-xs font-semibold text-white transition hover:bg-red-500"
        >
          <RefreshCw className="h-3.5 w-3.5" />
          Tentar novamente
        </button>
        <button
          type="button"
          onClick={onOpenFinOps}
          className="h-9 rounded-full border border-white/15 bg-white/[0.04] px-4 text-xs font-medium text-zinc-200 transition hover:border-white/30"
        >
          Ver FinOps IA real
        </button>
      </div>
    </section>
  );
};
