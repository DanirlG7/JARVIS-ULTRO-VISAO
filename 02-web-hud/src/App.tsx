import RuixenMoonChat from "@/components/ui/ruixen-moon-chat";
import { AuthProvider } from "@/context/AuthContext";
import { PersonaProvider } from "@/context/PersonaThemeContext";

export function App() {
  return (
    <PersonaProvider>
      <AuthProvider>
        <main className="flex min-h-screen w-full flex-col bg-black text-white sm:h-screen sm:overflow-hidden">
          <section className="flex min-h-0 w-full flex-1">
            <RuixenMoonChat />
          </section>

          <footer className="border-t border-neutral-900 bg-black py-2 text-center text-xs text-neutral-500">
            © {new Date().getFullYear()} J.A.R.V.I.S. // U.L.T.R.O.N. // V.I.S.Ã.O.
          </footer>
        </main>
      </AuthProvider>
    </PersonaProvider>
  );
}

export default App;
