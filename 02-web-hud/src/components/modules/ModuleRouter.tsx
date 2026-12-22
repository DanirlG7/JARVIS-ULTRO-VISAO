import React from "react";
import { JarvisFilesModule } from "@/components/modules/JarvisFilesModule";
import { JarvisMonitorModule } from "@/components/modules/JarvisMonitorModule";
import {
  JarvisBriefingsModule,
  JarvisRadarModule,
  JarvisRoutinesModule,
} from "@/components/modules/JarvisOpsModules";
import { type ModuleId } from "@/components/modules/moduleRegistry";
import {
  UltronDebateModule,
  UltronFactoryModule,
  UltronFinOpsModule,
  UltronOverridesModule,
} from "@/components/modules/UltronModules";
import {
  VisaoObsidianModule,
  VisaoPreferencesModule,
  VisaoProfilesModule,
  VisaoRagModule,
} from "@/components/modules/VisaoModules";

interface ModuleRouterProps {
  moduleId: ModuleId;
  onClose: () => void;
  onQuotasRefresh?: () => void;
}

export const ModuleRouter: React.FC<ModuleRouterProps> = ({
  moduleId,
  onClose,
  onQuotasRefresh,
}) => {
  switch (moduleId) {
    case "jarvis:monitor":
      return <JarvisMonitorModule onClose={onClose} />;
    case "jarvis:files":
      return <JarvisFilesModule onClose={onClose} />;
    case "jarvis:radar":
      return <JarvisRadarModule onClose={onClose} />;
    case "jarvis:briefings":
      return <JarvisBriefingsModule onClose={onClose} />;
    case "jarvis:routines":
      return <JarvisRoutinesModule onClose={onClose} />;
    case "ultron:finops":
      return <UltronFinOpsModule onClose={onClose} onQuotasRefresh={onQuotasRefresh} />;
    case "ultron:debate":
      return <UltronDebateModule onClose={onClose} onQuotasRefresh={onQuotasRefresh} />;
    case "ultron:overrides":
      return <UltronOverridesModule onClose={onClose} />;
    case "ultron:factory":
      return <UltronFactoryModule onClose={onClose} />;
    case "visao:obsidian":
      return <VisaoObsidianModule onClose={onClose} />;
    case "visao:rag":
      return <VisaoRagModule onClose={onClose} />;
    case "visao:preferences":
      return <VisaoPreferencesModule onClose={onClose} />;
    case "visao:profiles":
      return <VisaoProfilesModule onClose={onClose} />;
  }
};
