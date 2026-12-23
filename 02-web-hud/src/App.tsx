import RuixenMoonChat from "@/components/ui/ruixen-moon-chat";
import { AuthProvider } from "@/context/AuthContext";
import { PersonaProvider } from "@/context/PersonaThemeContext";

export function App() {
  return (
    <PersonaProvider>
      <AuthProvider>
        <main className="flex min-h-[100dvh] w-full flex-col bg-black text-white sm:h-[100dvh] sm:overflow-hidden">
          <section className="flex min-h-0 w-full flex-1">
            <RuixenMoonChat />
          </section>

          <footer className="relative z-10 border-t border-neutral-900 bg-black/95 py-2 text-center text-xs text-neutral-500">
            © {new Date().getFullYear()} J.A.R.V.I.S. // U.L.T.R.O.N. // V.I.S.Ã.O.
          </footer>
        </main>
      </AuthProvider>
    </PersonaProvider>
  );
}

export default App;
