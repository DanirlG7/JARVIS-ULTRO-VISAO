import React from "react";
import { Eye } from "lucide-react";

interface ChatHeaderProps {
  hideChat: boolean;
  onToggleHideChat: () => void;
}

export const ChatHeader: React.FC<ChatHeaderProps> = ({
  hideChat,
  onToggleHideChat,
}) => {
  if (!hideChat) return null;

  return (
    <header className="pointer-events-none fixed left-3 top-3 z-20 sm:left-4">
      <button
        type="button"
        onClick={onToggleHideChat}
        aria-pressed={true}
        aria-label="Mostrar chat"
        title="Mostrar chat"
        className="pointer-events-auto inline-flex h-9 items-center gap-1.5 rounded-full border border-white/15 bg-neutral-950/80 px-3 text-xs font-medium text-white backdrop-blur-md transition hover:border-white/30 hover:bg-neutral-900"
      >
        <Eye className="h-4 w-4" />
        <span>Mostrar chat</span>
      </button>
    </header>
  );
};
