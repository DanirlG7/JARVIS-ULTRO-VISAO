import React, { lazy, Suspense } from "react";
import { type ModuleId } from "@/components/modules/moduleRegistry";
import { CircuitLoader } from "@/components/ui/CircuitLoader";

const JarvisFilesModule = lazy(() =>
  import("@/components/modules/jarvis/JarvisFilesModule").then((m) => ({
    default: m.JarvisFilesModule,
  }))
);
const JarvisMonitorModule = lazy(() =>
  import("@/components/modules/jarvis/JarvisMonitorModule").then((m) => ({
    default: m.JarvisMonitorModule,
  }))
);
const JarvisBriefingsModule = lazy(() =>
  import("@/components/modules/jarvis/JarvisOpsModules").then((m) => ({
    default: m.JarvisBriefingsModule,
  }))
);
const JarvisRadarModule = lazy(() =>
  import("@/components/modules/jarvis/JarvisOpsModules").then((m) => ({
    default: m.JarvisRadarModule,
  }))
);
const JarvisRoutinesModule = lazy(() =>
  import("@/components/modules/jarvis/JarvisOpsModules").then((m) => ({
    default: m.JarvisRoutinesModule,
  }))
);
const UltronDebateModule = lazy(() =>
  import("@/components/modules/ultron/UltronDebateOverlay").then((m) => ({
    default: m.UltronDebateOverlay,
  }))
);
const UltronFactoryModule = lazy(() =>
  import("@/components/modules/UltronModules").then((m) => ({
    default: m.UltronFactoryModule,
  }))
);
const UltronFinOpsModule = lazy(() =>
  import("@/components/modules/ultron/UltronOpenFinanceOverlay").then((m) => ({
    default: m.UltronOpenFinanceOverlay,
  }))
);
const UltronOverridesModule = lazy(() =>
  import("@/components/modules/UltronModules").then((m) => ({
    default: m.UltronOverridesModule,
  }))
);
const VisaoObsidianModule = lazy(() =>
  import("@/components/modules/VisaoModules").then((m) => ({
    default: m.VisaoObsidianModule,
  }))
);
const VisaoPreferencesModule = lazy(() =>
  import("@/components/modules/VisaoModules").then((m) => ({
    default: m.VisaoPreferencesModule,
  }))
);
const VisaoProfilesModule = lazy(() =>
  import("@/components/modules/VisaoModules").then((m) => ({
    default: m.VisaoProfilesModule,
  }))
);
const VisaoRagModule = lazy(() =>
  import("@/components/modules/VisaoModules").then((m) => ({
    default: m.VisaoRagModule,
  }))
);

interface ModuleRouterProps {
  moduleId: ModuleId;
  onClose: () => void;
  onQuotasRefresh?: () => void;
  onSendPromptToChat?: (prompt: string, opts?: { forceSensitive?: boolean }) => void;
}

export const ModuleRouter: React.FC<ModuleRouterProps> = ({
  moduleId,
  onClose,
  onQuotasRefresh,
  onSendPromptToChat,
}) => {
  let content: React.ReactNode;
  switch (moduleId) {
    case "jarvis:monitor":
      content = <JarvisMonitorModule onClose={onClose} />;
      break;
    case "jarvis:files":
      content = <JarvisFilesModule onClose={onClose} />;
      break;
    case "jarvis:radar":
      content = <JarvisRadarModule onClose={onClose} />;
      break;
    case "jarvis:briefings":
      content = <JarvisBriefingsModule onClose={onClose} />;
      break;
    case "jarvis:routines":
      content = <JarvisRoutinesModule onClose={onClose} />;
      break;
    case "ultron:finops":
      content = (
        <UltronFinOpsModule
          onClose={onClose}
          onQuotasRefresh={onQuotasRefresh}
          onSendPromptToChat={onSendPromptToChat}
        />
      );
      break;
    case "ultron:debate":
      content = (
        <UltronDebateModule
          onClose={onClose}
          onQuotasRefresh={onQuotasRefresh}
          onSendPromptToChat={onSendPromptToChat}
        />
      );
      break;
    case "ultron:overrides":
      content = <UltronOverridesModule onClose={onClose} />;
      break;
    case "ultron:factory":
      content = <UltronFactoryModule onClose={onClose} />;
      break;
    case "visao:obsidian":
      content = <VisaoObsidianModule onClose={onClose} />;
      break;
    case "visao:rag":
      content = <VisaoRagModule onClose={onClose} />;
      break;
    case "visao:preferences":
      content = <VisaoPreferencesModule onClose={onClose} />;
      break;
    case "visao:profiles":
      content = <VisaoProfilesModule onClose={onClose} />;
      break;
  }

  return (
    <Suspense
      fallback={
        <div className="w-full max-w-4xl px-2">
          <CircuitLoader label="Carregando módulo..." />
        </div>
      }
    >
      {content}
    </Suspense>
  );
};
