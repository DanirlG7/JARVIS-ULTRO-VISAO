import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { isStructuredReport, parseMarkdownBlocks, tableToCsv } from "@/components/chat/markdownParser";
import { ReportMarkdown } from "@/components/chat/ReportMarkdown";
import { MessageList } from "@/components/MessageList";
import { PersonaProvider, usePersona } from "@/context/PersonaThemeContext";

function ReportFixture({ content }: { content: string }) {
  const { theme } = usePersona();
  const blocks = parseMarkdownBlocks(content);
  return <ReportMarkdown blocks={blocks} theme={theme} />;
}

describe("ReportMarkdown e renderização de relatórios no chat", () => {
  it("renderiza briefing com itálico, seções, timeline horária e badge de prioridade", () => {
    const briefing = [
      "Senhor, segue o briefing.",
      "",
      "Status do Sistema:",
      "- **Pendências**: Nenhuma tarefa pendente no *inbox*.",
      "",
      "Agenda do Dia:",
      "1. **06:30**: Verificação do backup automático.",
      "2. **06:35**: Verificação de integridade (Prioridade: ALTA).",
    ].join("\n");

    const blocks = parseMarkdownBlocks(briefing);
    expect(isStructuredReport(blocks, briefing)).toBe(true);

    render(
      <PersonaProvider>
        <ReportFixture content={briefing} />
      </PersonaProvider>
    );

    const italicEl = screen.getByText("inbox");
    expect(italicEl.tagName.toLowerCase()).toBe("em");
    expect(screen.getByText("Status do Sistema")).toBeInTheDocument();
    expect(screen.getByText("06:30")).toBeInTheDocument();
    expect(screen.getByText("06:35")).toBeInTheDocument();
    expect(screen.getByText("Prioridade alta")).toBeInTheDocument();
  });

  it("renderiza tabelas GFM com alinhamento numérico, código, callout e bloqueia links javascript:", () => {
    const md = [
      "| Serviço | Status | Uso |",
      "| :--- | :---: | ---: |",
      "| Ollama | Online | 4.8 GB |",
      "| Core | Online | 640 MB |",
      "",
      "> [!WARNING] Atenção RAM",
      "> Uso acima de 85%.",
      "",
      "```bash",
      "git status -sb",
      "```",
      "",
      "[Clique](javascript:alert(1)) e [Obsidian](obsidian://open?vault=Notas)",
    ].join("\n");

    render(
      <PersonaProvider>
        <ReportFixture content={md} />
      </PersonaProvider>
    );

    expect(screen.getByRole("table")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /CSV/i })).toBeInTheDocument();
    expect(screen.getByText("4.8 GB").closest("td")).toHaveClass("text-right");
    expect(screen.getByText("Atenção RAM")).toBeInTheDocument();
    expect(document.querySelector("pre code")).toHaveTextContent("git status -sb");
    const obsidianLink = screen.getByRole("link", { name: "Obsidian" });
    expect(obsidianLink).toHaveAttribute("href", "obsidian://open?vault=Notas");
    expect(screen.queryByRole("link", { name: "Clique" })).not.toBeInTheDocument();
    expect(obsidianLink.closest("p")).toHaveTextContent("Clique e Obsidian");
    expect(tableToCsv(["Item", "Valor"], [["A,B", "10"]])).toBe('Item,Valor\n"A,B",10');
  });

  it("permite marcar e desmarcar checklists interativos atualizando progresso", async () => {
    const user = userEvent.setup();
    const md = [
      "- [x] Backup das 03:00",
      "- [ ] Revisar prazos UNIC",
    ].join("\n");

    render(
      <PersonaProvider>
        <ReportFixture content={md} />
      </PersonaProvider>
    );

    expect(screen.getByText("1/2")).toBeInTheDocument();
    const second = screen.getByRole("checkbox", { name: /Revisar prazos UNIC/i });
    expect(second).toHaveAttribute("aria-checked", "false");

    await user.click(second);
    expect(second).toHaveAttribute("aria-checked", "true");
    expect(screen.getByText("2/2")).toBeInTheDocument();
  });

  it("exibe selo Relatório e ações Baixar .md / Imprimir PDF no MessageList", () => {
    render(
      <PersonaProvider>
        <MessageList
          messages={[
            {
              id: "local-a-1",
              role: "assistant",
              persona: "JARVIS",
              provider: "google:gemini-3.1-flash-lite",
              content: "Resumo:\n- **Backup**: OK\n- **RAM**: OK\n- **Disco**: OK",
            },
          ]}
          loadingMessages={false}
          copiedId={null}
          confirmingActionKey={null}
          onCopy={() => {}}
          onConfirmAction={() => {}}
        />
      </PersonaProvider>
    );

    expect(screen.getByText("Relatório")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Baixar \.md/i })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Imprimir \/ PDF/i })).toBeInTheDocument();
  });

  it("aplica syntax highlighting em codigo Go e alterna quebra de linha", async () => {
    const user = userEvent.setup();
    const goCode = [
      "```go",
      "package main",
      "// Verifica saude",
      'func checkHealth(url string) { ch <- "ok" }',
      "```",
    ].join("\n");

    render(
      <PersonaProvider>
        <ReportFixture content={goCode} />
      </PersonaProvider>
    );

    expect(screen.getByText("package")).toHaveClass("text-[#c4b5fd]");
    expect(screen.getByText("// Verifica saude")).toHaveClass("italic");
    expect(screen.getByText("checkHealth")).toHaveClass("text-[#7dd3fc]");
    expect(screen.getByText('"ok"')).toHaveClass("text-[#6ee7b7]");
    expect(screen.getByText("<-")).toHaveClass("text-[#f9a8d4]");

    const wrapBtn = screen.getByRole("button", { name: /Quebrar/i });
    expect(wrapBtn).toHaveAttribute("aria-pressed", "false");
    await user.click(wrapBtn);
    expect(wrapBtn).toHaveAttribute("aria-pressed", "true");
  });
});
