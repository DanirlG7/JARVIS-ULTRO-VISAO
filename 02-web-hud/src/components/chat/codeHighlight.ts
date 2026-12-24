export type SyntaxTokenKind =
  | "plain"
  | "keyword"
  | "string"
  | "comment"
  | "function"
  | "type"
  | "number"
  | "operator"
  | "punctuation";

export type SyntaxToken = {
  kind: SyntaxTokenKind;
  value: string;
};

export const LANG_DOT_COLOR: Record<string, string> = {
  go: "#22d3ee",
  golang: "#22d3ee",
  ts: "#60a5fa",
  tsx: "#60a5fa",
  typescript: "#60a5fa",
  js: "#facc15",
  jsx: "#facc15",
  javascript: "#facc15",
  py: "#4ade80",
  python: "#4ade80",
  java: "#fb923c",
  rs: "#f97316",
  rust: "#f97316",
  sql: "#a78bfa",
  json: "#fbbf24",
  yaml: "#fbbf24",
  yml: "#fbbf24",
  bash: "#34d399",
  sh: "#34d399",
  shell: "#34d399",
  ps1: "#38bdf8",
  powershell: "#38bdf8",
  css: "#f472b6",
  html: "#fb7185",
  xml: "#fb7185",
  md: "#a1a1aa",
};

const KEYWORDS = new Set([
  // Go
  "package", "import", "func", "var", "const", "type", "struct", "interface", "map",
  "chan", "go", "defer", "select", "range", "fallthrough",
  // Shared control flow
  "if", "else", "for", "while", "do", "switch", "case", "default", "break",
  "continue", "return", "try", "catch", "finally", "throw", "throws", "new",
  // JS/TS/Java/Python/Rust
  "function", "let", "export", "from", "as", "async", "await", "class", "extends",
  "implements", "super", "this", "self", "def", "lambda", "with", "yield", "pass",
  "elif", "except", "raise", "and", "or", "not", "in", "is", "global", "nonlocal",
  "public", "private", "protected", "static", "final", "abstract", "override",
  "fn", "mut", "pub", "use", "mod", "impl", "trait", "match", "where", "ref",
  // SQL
  "SELECT", "FROM", "WHERE", "INSERT", "INTO", "VALUES", "UPDATE", "SET", "DELETE",
  "CREATE", "TABLE", "INDEX", "ALTER", "DROP", "JOIN", "LEFT", "RIGHT", "INNER",
  "ON", "GROUP", "BY", "ORDER", "LIMIT", "OFFSET", "AS", "AND", "OR", "NOT", "NULL",
  "PRIMARY", "KEY", "REFERENCES", "DEFAULT", "CHECK", "UNIQUE", "EXISTS", "CASCADE",
]);

const TYPES_AND_CONSTS = new Set([
  "string", "int", "int8", "int16", "int32", "int64", "uint", "uint8", "uint16",
  "uint32", "uint64", "float32", "float64", "complex64", "complex128", "byte",
  "rune", "bool", "error", "any", "void", "number", "boolean", "object", "symbol",
  "bigint", "unknown", "never", "str", "float", "dict", "list", "set", "tuple",
  "String", "Integer", "Long", "Double", "Boolean", "List", "Map", "Set", "Optional",
  "Promise", "Array", "Record", "React", "true", "false", "nil", "null", "undefined",
  "True", "False", "None", "make", "len", "cap", "append", "copy", "close", "delete",
  "print", "println", "printf", "console", "fmt", "http", "time", "err",
]);

function usesHashComment(lang: string): boolean {
  return /^(py|python|sh|bash|shell|zsh|yaml|yml|toml|ps1|powershell|dockerfile|ruby|rb)$/i.test(lang);
}

function usesDashComment(lang: string): boolean {
  return /^(sql|lua|haskell|hs)$/i.test(lang);
}

function tokenizeLine(line: string, lang: string): SyntaxToken[] {
  const tokens: SyntaxToken[] = [];
  const hashComment = usesHashComment(lang);
  const dashComment = usesDashComment(lang);
  const isSql = /^sql$/i.test(lang);
  const isJson = /^json$/i.test(lang);
  let i = 0;

  while (i < line.length) {
    const ch = line[i];
    const next = line[i + 1] ?? "";

    // Line comments
    if (
      (ch === "/" && next === "/") ||
      (hashComment && ch === "#") ||
      (dashComment && ch === "-" && next === "-")
    ) {
      tokens.push({ kind: "comment", value: line.slice(i) });
      break;
    }

    // Inline block comment /* ... */
    if (ch === "/" && next === "*") {
      const end = line.indexOf("*/", i + 2);
      if (end !== -1) {
        tokens.push({ kind: "comment", value: line.slice(i, end + 2) });
        i = end + 2;
      } else {
        tokens.push({ kind: "comment", value: line.slice(i) });
        break;
      }
      continue;
    }

    // Strings ("...", '...', `...`)
    if (ch === '"' || ch === "'" || ch === "`") {
      const quote = ch;
      let j = i + 1;
      while (j < line.length) {
        if (line[j] === "\\" && j + 1 < line.length) {
          j += 2;
          continue;
        }
        if (line[j] === quote) {
          j += 1;
          break;
        }
        j += 1;
      }
      const literal = line.slice(i, j);
      if (isJson && quote === '"' && /^\s*:/.test(line.slice(j))) {
        tokens.push({ kind: "function", value: literal });
      } else {
        tokens.push({ kind: "string", value: literal });
      }
      i = j;
      continue;
    }

    // Numbers (hex, float, int)
    if (/[0-9]/.test(ch) && (i === 0 || !/[A-Za-z0-9_$]/.test(line[i - 1]))) {
      let j = i + 1;
      while (j < line.length && /[0-9a-fA-FxXoObB._]/.test(line[j])) j += 1;
      tokens.push({ kind: "number", value: line.slice(i, j) });
      i = j;
      continue;
    }

    // Identifiers, keywords, types, function calls
    if (/[A-Za-z_$]/.test(ch)) {
      let j = i + 1;
      while (j < line.length && /[A-Za-z0-9_$]/.test(line[j])) j += 1;
      const word = line.slice(i, j);
      const after = line.slice(j);

      if (KEYWORDS.has(word) || (isSql && KEYWORDS.has(word.toUpperCase()))) {
        tokens.push({ kind: "keyword", value: word });
      } else if (/^\s*\(/.test(after)) {
        tokens.push({ kind: "function", value: word });
      } else if (TYPES_AND_CONSTS.has(word) || (/^[A-Z][a-zA-Z0-9]*$/.test(word) && word.length > 1)) {
        tokens.push({ kind: "type", value: word });
      } else {
        tokens.push({ kind: "plain", value: word });
      }
      i = j;
      continue;
    }

    // Multi-char operators
    const two = line.slice(i, i + 2);
    const three = line.slice(i, i + 3);
    if (three === "===" || three === "!==" || three === "..." || three === "->-") {
      tokens.push({ kind: "operator", value: three });
      i += 3;
      continue;
    }
    if (
      two === ":=" ||
      two === "<-" ||
      two === "->" ||
      two === "=>" ||
      two === "!=" ||
      two === "==" ||
      two === "<=" ||
      two === ">=" ||
      two === "&&" ||
      two === "||" ||
      two === "++" ||
      two === "--"
    ) {
      tokens.push({ kind: "operator", value: two });
      i += 2;
      continue;
    }

    // Single-char operators
    if ("=+-*/%&|!<>?:~^".includes(ch)) {
      tokens.push({ kind: "operator", value: ch });
      i += 1;
      continue;
    }

    // Punctuation
    if ("{}()[].,;".includes(ch)) {
      tokens.push({ kind: "punctuation", value: ch });
      i += 1;
      continue;
    }

    // Whitespace / other chars
    let j = i + 1;
    while (j < line.length && /\s/.test(ch) && /\s/.test(line[j])) j += 1;
    tokens.push({ kind: "plain", value: line.slice(i, j) });
    i = j;
  }

  return tokens;
}

export function highlightCode(code: string, language: string): SyntaxToken[][] {
  const normLang = language.trim().toLowerCase();
  return code.split("\n").map((line) => tokenizeLine(line, normLang));
}

export function getLanguageColor(language: string): string {
  return LANG_DOT_COLOR[language.trim().toLowerCase()] || "#94a3b8";
}
