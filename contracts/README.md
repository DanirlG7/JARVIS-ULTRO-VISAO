# Contratos compartilhados (core Java ⇄ worker Python)

Arquivos aqui são a **fonte de verdade** para comportamentos que precisam ser idênticos
nos dois lados. Qualquer protótipo novo (Blocos 4–6) "encaixa" se passar nos testes que
leem estes arquivos:

- Java: `01-cloud-core/src/test/java/com/danirlg7/core/watcher/ContentFingerprintContractTest.java`
- Python: `03-local-worker/tests/test_watcher_contract.py`

## dedup_vectors.json (trava 11)

### `normalize_text(s)`
1. `null` → `""`.
2. Unicode **NFKC** (ex.: `Ｊａｖａ` → `Java`).
3. Toda sequência de espaço em branco Unicode (incl. `\u00a0`, `\t`, `\n`) → um espaço.
4. `trim`.
5. Minúsculas (`toLowerCase(Locale.ROOT)` / `str.lower()`).

### `canonical_url(u)`
1. `null`/vazio → `""`. Faz `trim`.
2. Se não tiver esquema `http`/`https` **e** host → devolve a string após `trim`, sem alteração.
3. Esquema e host em minúsculas; remove `userinfo`; remove porta padrão (80 em http, 443 em https).
4. Remove o fragmento (`#...`).
5. Caminho vazio → `/`; remove a barra final se o caminho tiver mais de 1 caractere.
6. Query: remove parâmetros cuja chave em minúsculas começa com `utm_` ou pertence a
   `{fbclid, gclid, dclid, msclkid, yclid, mc_cid, mc_eid, igshid, si, ref, ref_src, trk, trackingid, refid, _hsenc, _hsmi}`.
   Mantém a codificação percentual original (sem decodificar). Parâmetro sem `=` continua sem `=`.
   Ordena os restantes por (chave, valor). Sem parâmetros restantes → sem `?`.

### `dedup_key(text, url)`
- `cu = canonical_url(url)`; se `cu` for URL http(s) válida → `basis = "url:" + cu`.
- Senão, `nt = normalize_text(text)`; se não for vazio → `basis = "text:" + nt`.
- Senão, `basis = ""` e `key = ""` (o item não deve ser ingerido).
- `key = sha256_hex(basis)` em UTF-8, hex minúsculo, 64 caracteres.
- O banco garante unicidade com `UNIQUE (content_hash)` (ver `docs/contracts/V5__watcher_engine.reference.sql`).
