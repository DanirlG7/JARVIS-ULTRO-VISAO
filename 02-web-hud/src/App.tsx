import React from "react";
import RuixenMoonChat from "@/components/ui/ruixen-moon-chat";
import { AuthProvider, useAuth } from "@/context/AuthContext";
import { PersonaProvider } from "@/context/PersonaThemeContext";
import { LoginPage } from "@/pages/LoginPage";

const AppGate: React.FC = () => {
  const { session, initializing } = useAuth();

  if (initializing) {
    return (
      <main className="flex min-h-screen w-full items-center justify-center bg-black text-white">
        <p className="font-mono text-xs text-neutral-400">Inicializando conexão com o núcleo...</p>
      </main>
    );
  }

  if (!session) {
    return <LoginPage />;
  }

  return (
    <main className="flex min-h-screen w-full flex-col bg-black text-white">
      <section className="flex w-full flex-1">
        <RuixenMoonChat />
      </section>

      <footer className="border-t border-neutral-900 bg-black py-2 text-center text-xs text-neutral-500">
        © {new Date().getFullYear()} J.A.R.V.I.S. // U.L.T.R.O.N. // V.I.S.Ã.O.
      </footer>
    </main>
  );
};

export function App() {
  return (
    <PersonaProvider>
      <AuthProvider>
        <AppGate />
      </AuthProvider>
    </PersonaProvider>
  );
}

export default App;
