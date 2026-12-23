# Regra de Inicializacao para Agentes e IAs

Antes de executar qualquer acao neste repositorio:
1. Leia integralmente o arquivo `CONTEXTO_PROJETO.md` localizado na raiz.
2. Siga com rigor as instrucoes contidas na secao `## 4. REGRAS PARA IAs`.
3. Ao finalizar sua sessao ou tarefa, atualize obrigatoriamente a secao `## 8. HANDOFF` no `CONTEXTO_PROJETO.md` e realize o commit no Git com a mensagem padrao (`tipo(escopo): resumo`).
4. **Rotacao de chat e handoff:** recomende abrir um chat novo **somente** quando a conversa ficar realmente longa (~60-80 turnos do usuario), quando ocorrer compactacao/truncamento automatico de contexto ou ao trocar para uma frente/sprint totalmente diferente (ex.: sair do frontend para backend/infra). **Nao** sugira rotacao apenas por concluir 1-2 funcoes, correcoes ou refatoracoes. Quando atingir um desses gatilhos:
   - Avise proativamente o usuario para abrir um chat novo (nao espere ele pedir).
   - Atualize `## 8. HANDOFF` no `CONTEXTO_PROJETO.md` (+ `HANDOFF_<FRENTE>.md` quando aplicavel) com: branch, ultimo commit, decisoes travadas, arquivos alterados, testes/metricas validadas e proximos passos.
   - Faca commit/push do ponto de restauracao (se o usuario autorizar), usando Conventional Commits (`tipo(escopo): resumo`).
   - Entregue um README curto pronto para colar no novo chat.
