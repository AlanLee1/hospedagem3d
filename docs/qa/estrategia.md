# Estratégia de testes e qualidade (F1-QA)

> Dono: Agente de QA · Status: **rascunho v0.2** (F1) · 2026-12-08
> Fontes: `docs/prompts/00`, `01`, `06`, `07`; `docs/plan/f0-plano.md`; ADR-0001 a 0006 (ADR-0006: produção na Vercel com PostgreSQL gerenciado padrão e storage S3).
> Escopo desta versão: níveis de teste, matriz de dispositivos, dados de teste, checklists de parecer, método de medição de cada meta transversal, template C11 e convenções de `docs/qa/`. O projeto Playwright (`tests/e2e/`) vem depois do F1-FE.

---

## 1. Princípios

1. **O QA é o portão.** Nada chega ao Orquestrador sem parecer C11. Defeito S1/S2 aberto impede APROVADO, sem exceção.
2. **Evidência reproduzível ou não aconteceu.** Todo item marcado no checklist aponta para um comando, um artefato de CI, um print ou um trace.
3. **Um teste e2e que nunca falhou não prova nada.** Cada suíte nova é validada com uma quebra proposital (rota, seletor ou contrato) e o resultado vermelho é registrado no parecer.
4. **Medir com perfil fixo.** Métrica sem perfil de rede, CPU e dispositivo declarado não entra no parecer.
5. **Não duplicar dados.** A fonte única do resort fictício é o seed do backend (`apps/api/src/seed/`). O QA só mantém **cenários** que referenciam esses dados.
6. **Três ambientes, um banco.** Dev = `docker compose` (no PC, Docker Engine no WSL2); teste = CI do GitHub com o mesmo compose; produção = Vercel + PostgreSQL gerenciado padrão + storage S3 (ADR-0006). Como o Postgres é o mesmo nos três, o que passa no compose vale para produção, exceto o que é próprio do serverless (seção 6.6). A seção 7 separa o que é verificável em cada lugar.

## 2. Níveis de teste e responsáveis

| Nível | Quem escreve | Ferramenta (premissa ADR-0001) | Onde roda | Papel do QA |
|---|---|---|---|---|
| Unidade do domínio e casos de uso (backend) | Backend | Jest ou Vitest do Nest, com cobertura | Local + CI | Auditar asserções reais (sem testar implementação, sem snapshot de objeto inteiro), cobertura ≥ 80% no domínio, invariantes listadas no checklist |
| Unidade do domínio (frontend, `packages/domain`) | Frontend | Vitest | Local + CI | Idem; foco em "mesmo filtro → mesmo conjunto de quartos" |
| Arquitetura (dependências apontam para dentro) | Backend / Frontend | dependency-cruiser; regra ESLint `no-restricted-imports` para `three` fora de `packages/scene` | Local + CI | Confirmar que a regra existe e falha com import proibido |
| Contrato OpenAPI (C3, C4) | Backend (provedor) e Frontend (consumidor) | Lint: Redocly ou Spectral. Provedor: respostas reais validadas contra o schema em teste. Consumidor: tipos gerados + mock MSW gerado do mesmo arquivo | Local + CI | Garantir que roda **nos dois lados**; exemplos válidos e inválidos para cada operação |
| Contrato JSON Schema (C1, C5, C9) | Dono do schema | ajv (draft 2020-12) com exemplos `valid` e `invalid` | Local + CI | Verificar que exemplos inválidos são de fato rejeitados |
| Contrato de porta (C6, C7) | Frontend (C6), Backend (C7) | Suíte de conformidade única executada contra cada implementação (`Null`, `Plan2D`, `Three`; `FakeBookingEngine`, adaptador real) | Local + CI (a `Three` só no CI/navegador) | Exigir que uma implementação nova passe pela mesma suíte |
| Integração com banco (RLS, migrações) | Backend | Testes de integração com Postgres 17 + Redis 7 reais (compose), só SQL padrão | L (compose no WSL2) + **CI oficial** | Isolamento entre tenants em todo endpoint do painel |
| Componentes de UI | Frontend | Vitest + Testing Library | Local + CI | Auditar estados cobertos contra o inventário do Design (carregando, vazio, sem disponibilidade, erro, sem WebGL, lento, sucesso) |
| **E2E dos fluxos S1–S7** | **QA** | Playwright | Local (build estático + MSW) e CI (compose completo) | Escrever e manter |
| **Acessibilidade automatizada** | **QA** | `@axe-core/playwright` dentro do e2e | Local + CI | Escrever e manter |
| **Regressão visual** | **QA** | Playwright `toHaveScreenshot`, dois temas de tenant | **Só CI** (baseline Linux) | Escrever e manter baseline |
| **Performance de front** | **QA** | Lighthouse CI + Playwright com CDP (rede e CPU) + marcas `performance.mark` | Local (indicativo) + CI (oficial) + aparelho físico (F4) | Definir cenários, medir por fatia |
| **Carga da API** | **QA** com DevOps | k6 | **CI oficial** (L só indicativo) | Definir cenários, rodar por fatia que toque a busca |
| Segurança automatizada | DevOps | gitleaks (segredos), Trivy (imagens), `npm audit`, CodeQL | CI (`npm audit` também local) | Conferir que roda e bloqueia |
| Exploratório | QA | Sessão de 45 min com roteiro (charter) | Local / aparelho físico | Uma sessão por fatia: hóspede família e gestor |

Regras de suíte (valem para todos os níveis):
- `forbidOnly` ligado no CI; `skip`/`fixme` só com ID de defeito no comentário; teste desabilitado sem ID reprova a entrega.
- Retentativas: 0 localmente; 1 no CI. Teste que passa só na retentativa é registrado como defeito S3 "instável" para o dono do teste.
- Seletores e2e por papel e nome acessível (`getByRole`, `getByLabel`). `data-testid` só para elementos sem papel (canvas, formas SVG da planta), no padrão `data-testid="room-<número>"`, `poi-<id>`.

## 3. Matriz de dispositivos e perfis

### 3.1 Projetos automatizados (Playwright)

| Projeto | Motor | Emulação | Viewport | Rede / CPU | Uso |
|---|---|---|---|---|---|
| `android-mid-4g` | Chromium | Pixel 5 (UA Android, touch, DPR 2,75) | 393 × 851 | **Perfil 4G emulado** (3.2) + CPU 4× | Fluxos S1–S4, performance, axe |
| `android-mid` | Chromium | Pixel 5 | 393 × 851 | Sem limitação | Fluxos completos (rápido, base do CI) |
| `iphone-safari` | WebKit | iPhone 13 | 390 × 844 | Sem limitação | Fluxos completos |
| `desktop-chrome` | Chromium | Desktop Chrome | 1440 × 900 | Sem limitação | Fluxos completos, axe, visual |
| `desktop-firefox` | Firefox | Desktop Firefox | 1440 × 900 | Sem limitação | Fluxos completos |
| `sem-webgl` | Chromium | Pixel 5 | 393 × 851 | Sem limitação | **Todo fluxo S1–S4 sem 3D.** Lançado com `--disable-webgl --disable-3d-apis`; teste de guarda confirma `canvas.getContext('webgl2')` e `('webgl')` retornam `null` |
| `sem-webgl-desktop` | Firefox | Desktop Firefox | 1440 × 900 | Sem limitação | Fumaça sem WebGL em outro motor: preferência `webgl.disabled=true` |
| `movimento-reduzido` | Chromium | Desktop Chrome | 1440 × 900 | Sem limitação | `reducedMotion: 'reduce'`: sem animação de câmera, `setReducedMotion(true)` chamado |

Idiomas: pt-BR em todos os projetos; es e en em um subconjunto (fumaça de cada rota + verificação de chave faltando) no `desktop-chrome`.
Temas: `resort-demo` em todos; `resort-teste` no `desktop-chrome` e `android-mid` para a regressão visual.

### 3.2 Perfil de rede "4G emulado" (`android-mid-4g`)

Igual ao "Slow 4G" do Lighthouse móvel, para que Playwright e Lighthouse meçam a mesma coisa:

| Parâmetro | Valor |
|---|---|
| RTT | 150 ms |
| Download | 1,6 Mbit/s (≈ 204 800 B/s) |
| Upload | 750 kbit/s (≈ 96 000 B/s) |
| CPU | desaceleração 4× (`Emulation.setCPUThrottlingRate`) |
| Cache | frio (contexto novo por execução) |
| Execuções | 5 por cenário; vale a **mediana** |

No Playwright é aplicado via sessão CDP (`Network.emulateNetworkConditions` + `Emulation.setCPUThrottlingRate`); no Lighthouse CI via `throttlingMethod: "simulate"` com os mesmos números e também `devtools` para conferência. Só existe em Chromium.

### 3.3 Aparelhos físicos (manual)

| Perfil | Aparelho de referência | Quando |
|---|---|---|
| Android intermediário | Classe Moto G / Galaxy A (≈ 4 GB RAM, SoC Snapdragon 6xx ou Helio G8x), Chrome estável · modelo exato `[A_PREENCHER]` pelo Alan | Fatias que mexem no 3D (S1, S2, S3, S7) e F4. Depuração remota USB (`chrome://inspect`) |
| iPhone | iPhone com iOS atual, Safari · `[A_PREENCHER]` se houver aparelho | S1–S4 e F4; VoiceOver |
| Desktop Windows | PC de desenvolvimento, Chrome + NVDA | Cada fatia: leitor de tela na lista e na planta 2D |

Sem aparelho físico disponível, a meta "30 fps" fica **não verificada** e o parecer da fatia sai no máximo como APROVADO COM RESSALVAS, com o item escalado ao Orquestrador. Nenhum serviço pago de nuvem de dispositivos é usado sem aprovação do Alan.

## 4. Dados de teste

### 4.1 Tenants (fonte: seed do backend)

| Tenant | Host local | Conteúdo | Para que serve |
|---|---|---|---|
| `resort-demo` | `resort-demo.localhost` | 3 blocos (A, B, C) × 4 andares × 10 quartos = 120 quartos; 6 categorias (Standard Jardim, Superior Piscina, Luxo Vista Lago, Família Conjugado, Suíte Master, Acessível Térreo); 8 POIs; tema verde-mata/terracota | Todos os fluxos, performance, visual |
| `resort-teste` | `resort-teste.localhost` | 1 bloco, 12 quartos, 2 categorias, tema com cores bem diferentes | **Isolamento entre tenants** e segundo tema da regressão visual |

Pedidos ao Backend (via Orquestrador) para o seed ser testável:
1. **IDs estáveis** (UUID v5 derivado de `slug` + número do quarto ou da categoria), para cenários e baselines não mudarem entre execuções.
2. `resort-teste` reutiliza **os mesmos números de quarto** de parte do `resort-demo` (ex.: `A-101` a `A-112`) e uma categoria com o mesmo nome. Assim, uma busca por número ou nome no tenant errado vaza de forma visível.
3. Atributos suficientes para todos os filtros terem resultado e não resultado: pelo menos um quarto pet friendly, quartos acessíveis só no térreo, vistas `lake`/`pool`/`garden`, distâncias a POIs variadas.
4. Usuários do painel: um gestor por tenant + um usuário interno do SaaS. Credenciais **só** no seed e no `.env.example` de teste, nunca em `docs/`.
5. `FakeBookingEngine` com **cenário controlável em teste**: `normal`, `lento` (5 s), `fora-do-ar` (503), `dados-invalidos` (preço ausente ou negativo), `esgotado`. Seleção por variável de ambiente e, só quando `FAKE_ENGINE_SCENARIOS=enabled`, por cabeçalho `X-Fake-Engine-Scenario`. Desligado por padrão.
6. Preços determinísticos por data (função da data e da categoria), para o teste calcular o total esperado sem chamar o fake.

### 4.2 Cenários canônicos de busca (mantidos pelo QA em `tests/e2e/fixtures/`)

Datas **relativas** ao dia da execução (D = hoje), para os testes não expirarem. Relógio do navegador fixado com `page.clock` quando o teste depende de "hoje".

| ID | Busca | Resultado esperado |
|---|---|---|
| DS-01 | D+30 a D+34, 2 adultos | Várias categorias; preço por noite e total em BRL visíveis sem clique |
| DS-02 | D+30 a D+34, 2 adultos + crianças `[4, 9]` | Família Conjugado entre os resultados; idades enviadas ao motor |
| DS-03 | D+30 a D+32, 2 adultos + crianças `[0, 17]` | Bordas de idade aceitas |
| DS-04 | 2 adultos + criança `[18]` ou `[-1]` | 400 Problem Details; UI mostra erro no campo, sem chamada ao motor |
| DS-05 | check-out ≤ check-in; check-in no passado | 400 Problem Details; UI bloqueia antes de enviar |
| DS-06 | 6 adultos + 4 crianças | Estado "sem disponibilidade" com sugestão, nunca uma lista vazia sem explicação |
| DS-07 | Filtro acessível + térreo | Só Acessível Térreo; o mesmo conjunto no 3D, na planta 2D e na lista |
| DS-08 | Filtro pet friendly + vista `lake` | Conjunto pequeno e conhecido |
| DS-09 | Período marcado como esgotado no fake | Estado "sem disponibilidade" |
| DS-10 | DS-01 com fake `lento` / `fora-do-ar` / `dados-invalidos` | Estado "lento" e depois erro; **nenhum preço exibido** que não veio do motor |

Estado na URL: cada cenário tem a URL canônica correspondente, usada para os testes de recarregar, voltar do checkout e abrir link compartilhado.

### 4.3 Temas para teste

- `contracts/design-tokens/examples/tenant-theme.valid.json`: tema aplicado sem ajuste.
- `contracts/design-tokens/examples/tenant-theme.bad-contrast.json`: deve acionar o fallback com os números de contraste esperados que o Design publica. Usado no teste de contrato (C1) e em um teste visual.

### 4.4 Dados pessoais

Nenhum. O MVP não armazena dado pessoal do hóspede. Fixtures não contêm nome, e-mail, telefone, CPF ou documento real. E-mails do painel usam o domínio reservado `example.test`.

## 5. Checklists de parecer por tipo de entrega

Cada item tem o **como** e o **onde** (L = local sem Docker, CI = GitHub Actions, M = manual). Item não verificável no ambiente disponível é marcado "não verificado" com motivo, nunca como aprovado.

### 5.0 Triagem (antes de qualquer análise)
- [ ] Relatório no formato de `01-orquestrador.md` com todos os campos (status, entregue, contratos, decisões/ADRs, suposições, riscos, como reproduzir, próximo passo). Faltou campo → volta sem análise.
- [ ] "Como reproduzir" tem comando e commit.

### 5.1 Todas as entregas
- [ ] Cada critério de aceite do envelope com evidência própria (L/CI).
- [ ] Contratos na versão vigente; mudança tem pedido aprovado e changelog (L: diff de `contracts/`).
- [ ] CI verde no commit informado, sem `only`, `skip` ou `fixme` sem ID de defeito (CI; L: `grep` por `.only(`, `.skip(`, `xit(`, `describe.skip`).
- [ ] Suposições sobre `A_DEFINIR` registradas no relatório.
- [ ] Nenhum arquivo fora da pasta de posse do agente sem pedido ao Orquestrador (L: `git diff --stat`).

### 5.2 Design (C1, C2)
- [ ] Inventário com todos os estados (carregando, vazio, sem disponibilidade, erro, sem WebGL, lento, sucesso) para cada tela da fatia (M).
- [ ] Mobile 390 px e desktop 1440 px para cada tela (M).
- [ ] Contraste ≥ 4,5:1 (texto) e ≥ 3:1 (componentes e foco) calculado para todos os pares de token; alvos ≥ 44 × 44 px; estados do quarto distinguíveis sem cor (padrão, ícone ou rótulo) (L: script de contraste sobre `base.tokens.json`; M no canvas).
- [ ] `base.tokens.json` e exemplos validam contra o schema; o schema do tema só aceita `color.brand.primary`, `color.brand.accent`, `font.display`, `font.body`, `logo`, `radius.scale` e rejeita qualquer outro campo (L: ajv com exemplos válido e inválido).
- [ ] Tema ruim aciona o fallback e o resultado bate com os números publicados (L).
- [ ] Requisitos de UX não negociáveis (contexto, seção 3) visíveis no protótipo: navegação guiada, preço sem clique, 2D padrão no mobile, "Ver em lista", estado compartilhável (M).
- [ ] Chaves de i18n completas em pt-BR, es, en (L: script compara conjuntos de chaves).

### 5.3 Frontend
- [ ] E2E da fatia verde em todos os projetos da matriz, **inclusive `sem-webgl`** (L: build estático + MSW; CI: compose).
- [ ] Sincronia: para cada cenário DS, o conjunto de quartos `available` é idêntico no 3D (`SceneController.setRoomStates` observado via `NullSceneController` espião ou atributo no canvas), na planta 2D (formas SVG) e na lista (L/CI).
- [ ] Estado na URL: recarregar, voltar do checkout e abrir link compartilhado restauram filtros e seleção (L/CI).
- [ ] Preço por noite e total visíveis sem clique; formato `R$ 1.234,56` (`Intl` pt-BR, BRL); nenhuma chave i18n crua (`foo.bar`) na tela em pt-BR, es, en (L/CI).
- [ ] Metas de performance (seção 6.1) medidas no perfil `android-mid-4g`; regressão > 10% contra a baseline reprova (CI oficial; L indicativo).
- [ ] axe sem violações `serious` ou `critical`; teclado completo na lista e na planta 2D; NVDA no desktop; `prefers-reduced-motion` respeitado (L/CI + M).
- [ ] GPU: entrar e sair da cena 5 vezes sem crescimento de `renderer.info.memory` (geometrias e texturas voltam ao valor inicial) e sem aviso de contexto perdido (CI e M no aparelho).
- [ ] Nenhum import de `three` fora de `packages/scene`; tipos de API gerados, nenhum escrito à mão (L).
- [ ] Fidelidade ao C2: diferenças listadas e aprovadas pelo Design (M, comparação lado a lado 390 e 1440).

### 5.4 Backend
- [ ] Todas as respostas dos endpoints implementados validam contra o OpenAPI (C3/C4); erros em Problem Details RFC 9457 com `type`, `title`, `status` (L para modo em memória; CI com Postgres).
- [ ] OpenAPI passa no lint sem erro (L).
- [ ] Isolamento entre tenants: para **cada** operação do `admin.openapi.yaml`, teste que usa credencial/host do `resort-teste` contra recurso do `resort-demo` e recebe 404 (não 403, para não revelar existência). Teste gerado a partir da lista de operações: operação nova sem caso de isolamento faz o teste falhar (CI, precisa de Postgres com RLS).
- [ ] Invariantes do domínio: datas inválidas, idade fora de 0–17, quarto sem nó 3D, quarto exato sem política, ocupação acima da capacidade (L).
- [ ] `FakeBookingEngine` lento, fora do ar e com dados inválidos: resposta de erro ou estado degradado, **nunca preço inventado ou de cache vencido sem indicação** (L).
- [ ] Domínio sem import de framework (dependency-cruiser) e cobertura do domínio ≥ 80% (L).
- [ ] p95 da busca dentro da meta (seção 6.2) (CI).
- [ ] Logs sem dados pessoais (seção 6.5) (CI).

### 5.5 DevOps
- [ ] `docker compose up` do zero, seguindo só o README, sobe tudo com seed dos dois tenants (CI em runner limpo; M quando houver Docker local).
- [ ] Health checks `/health/live` e `/health/ready` respondem; cada serviço do compose tem `healthcheck` e `restart` (L: leitura do `compose.yaml`; CI: execução).
- [ ] Recuperação: teste de reinício (seção 6.2) verde (CI).
- [ ] Pipeline roda lint, unidade, contratos, build de imagens, compose, e2e, varreduras, GHCR e Pages sem passo manual (CI; L: `actionlint`/validação de schema do workflow, se disponível).
- [ ] Nenhum segredo no repositório, nas imagens ou nos logs: gitleaks no histórico, Trivy nas imagens, varredura dos logs do e2e (CI).
- [ ] Imagens multi-stage, usuário não root (L: leitura do Dockerfile; CI: `docker inspect` do `User`).
- [ ] Backup e restauração do banco testados com dados do seed (CI ou M com Docker).
- [ ] `.env.example` contém toda variável lida pelo código e nenhuma credencial real (L: script compara `process.env.*` usados × chaves do arquivo).

## 6. Metas transversais: método de medição

Legenda de "Onde": **L** = PC de desenvolvimento (Node + compose no Docker do WSL2); **CI** = GitHub Actions (runner `ubuntu-latest`, compose completo); **P** = deploy de preview na Vercel com Postgres gerenciado (quando as contas existirem, ADR-0006); **M** = manual em aparelho físico. Quando há mais de um lugar, o marcado como **oficial** decide o parecer; os demais são indicativos.

### 6.1 Performance (mobile 4G, Android intermediário)

| Meta | Ferramenta | Perfil | Como mede | Limiar | Onde |
|---|---|---|---|---|---|
| Planta 2D interativa < 2,5 s (LCP) | Lighthouse CI (`lhci autorun`) + Playwright com CDP | `android-mid-4g` (3.2), cache frio, 5 execuções | (a) LCP do Lighthouse na rota `/resort-demo`; (b) marca `r3d:plan2d-interactive` emitida pelo app quando a planta está desenhada e aceita toque, lida via `performance.getEntriesByName` | Mediana LCP ≤ 2 500 ms **e** mediana da marca ≤ 2 500 ms; regressão > 10% contra baseline reprova | **CI oficial** (contra o build servido pelo compose); L indicativo contra `vite preview` + MSW |
| 3D utilizável < 6 s | Playwright com CDP | `android-mid-4g`, cache frio, 5 execuções | Do toque em "Ver em 3D" (marca `r3d:scene-requested`) até `r3d:scene-ready` (primeiro quadro renderizado, câmera em `home`, seleção de quarto respondendo). Mesmo instante do evento C9 `scene_loaded` | Mediana ≤ 6 000 ms; regressão > 10% reprova | **CI oficial** (WebGL por SwiftShader: mede rede + parse + carga, não GPU); M no aparelho físico em S1 e F4 |
| JS inicial < 200 KB gzip sem o motor 3D | Script do QA sobre o `dist/` do Vite (`.vite/manifest.json`) + `size-limit` como conferência | Build de produção | Soma gzip (nível 9) do chunk de entrada e de todos os imports **estáticos** transitivos (os `modulepreload`). Chunks dinâmicos com `three`/R3F ficam fora. Falha também se algum chunk inicial contiver `three` | ≤ 204 800 bytes gzip | **L oficial** e CI (mesmo script) |
| Modelo nível 0 < 15 MB | Script do QA + `@gltf-transform/cli inspect` | Arquivo do LOD 0 do manifesto | Bytes do `.glb` do `lods[level=0]` **mais** texturas externas referenciadas (KTX2), conferidos com o `bytes` declarado no manifesto C5 (diferença > 1% reprova) | < 15 728 640 bytes | **L oficial** e CI |
| 30 fps estáveis em "low" | Amostrador de quadros do app (pedido ao Frontend) + Playwright | Aparelho físico Android intermediário via depuração remota; qualidade `low` | Roteiro fixo de 30 s: home → 3 POIs → 2 blocos → home, com `focus({animate:true})`. Coleta `frameTime` de cada `requestAnimationFrame` | Mediana ≥ 30 fps **e** no máximo 5% dos quadros > 50 ms **e** nenhum quadro > 200 ms fora da carga inicial | **M oficial** (aparelho físico). CI só para regressão relativa (> 20% de queda na mesma máquina reprova); valor absoluto do CI não vale para a meta |

Baseline de performance: `tests/e2e/perf/baseline.json`, atualizada pelo QA somente em parecer APROVADO da `main`. Cada execução de CI publica o JSON das medições como artefato.

Pedidos ao Frontend (via Orquestrador): emitir `performance.mark` com os nomes `r3d:plan2d-interactive`, `r3d:scene-requested`, `r3d:scene-ready`; com `?perf=1` na URL, o `ThreeSceneController` grava os tempos de quadro em `performance.measure('r3d:frame', …)` ou num buffer lido por `window.__r3dPerf` (inofensivo em produção, desligado por padrão).

### 6.2 Disponibilidade

| Meta | Ferramenta | Perfil | Como mede | Limiar | Onde |
|---|---|---|---|---|---|
| Serviços se recuperam sozinhos após reinício | Script de CI com `docker compose` | Compose completo, perfil `e2e` | Para cada serviço (`api`, `guest-web`, `proxy`, `db`, `cache`, `storage`): `docker compose kill -s SIGKILL <serviço>`, depois sondar `/health/ready` da API e a rota `/resort-demo` a cada 2 s. Repetir com `docker compose restart`. Por fim, a fumaça e2e de S1 | Ready de novo em ≤ 60 s; durante a queda do `db`, `/health/ready` responde 503 (não 200) e `/health/live` continua 200; fumaça verde depois | **CI oficial**; L com o compose no WSL2. Em produção (Vercel) não há processo para reiniciar: o equivalente é a 6.6 (banco indisponível → 503 Problem Details, nunca preço inventado) |
| Busca de disponibilidade p95 < 800 ms com cache | k6 (`tests/e2e/load/availability.js`) | Compose completo com Redis; `FakeBookingEngine` em modo `normal` com latência simulada de 300 ms (motor real típico); runner `ubuntu-latest` | Aquecimento de 1 min; depois 5 min a taxa constante de 20 req/s (`constant-arrival-rate`) em `POST /v1/resorts/resort-demo/availability-search`, alternando 30 buscas distintas (variações de DS-01 a DS-08), o que dá cache majoritariamente quente e algumas faltas | `http_req_duration{name:availability}` p(95) < 800 ms; `http_req_failed` < 1%; nenhuma resposta com preço sem origem no fake | **CI oficial**; resultado do runner registrado com a ressalva de ruído (rodar 2 vezes, vale a pior). Em P, a mesma meta é medida de novo com o cache de produção escolhido (Redis HTTP ou tabela no Postgres) e com cold start contado à parte (6.6) |

### 6.3 Acessibilidade

| Meta | Ferramenta | Perfil | Como mede | Limiar | Onde |
|---|---|---|---|---|---|
| WCAG 2.2 AA na UI (parte automatizável) | `@axe-core/playwright` com tags `wcag2a`, `wcag2aa`, `wcag21a`, `wcag21aa`, `wcag22aa` | `desktop-chrome`, `android-mid`, `sem-webgl`; temas `resort-demo` e `resort-teste` | Varredura em cada estado de cada tela da fatia (incluindo erro, vazio, sem disponibilidade e modais abertos) | 0 violação `serious` ou `critical`; `moderate` vira defeito S3 | L + **CI oficial** |
| WCAG 2.2 AA (parte manual) | Teclado; NVDA + Firefox/Chrome (Windows); TalkBack (Android); VoiceOver (iOS, se houver aparelho) | Aparelhos da 3.3 | Roteiro por fatia: ordem de foco, foco visível (≥ 3:1), alvos ≥ 24 px (2.5.8) e ≥ 44 px pelo nosso padrão, nomes acessíveis da planta 2D e da lista, anúncio de mudança de resultados (`aria-live`), sem armadilha de foco no canvas | Nenhum bloqueio de tarefa; achado vira defeito S2 | **M oficial**, por fatia; auditoria completa em F4 |
| Contraste dos temas de tenant | Teste de contrato C1 (cálculo WCAG de luminância) | Todos os exemplos de tema + temas do seed | Calcula pares texto/fundo após aplicar o tema e o fallback | ≥ 4,5:1 texto; ≥ 3:1 componentes | L + CI |
| Todo fluxo possível sem WebGL | Playwright | `sem-webgl` e `sem-webgl-desktop` | Suíte S1–S4 inteira (não só fumaça) com 3D indisponível: planta 2D + lista, mensagem de 3D indisponível, evento C9 `webgl_unavailable` emitido | 100% dos testes da suíte verdes | L + **CI oficial** |
| `prefers-reduced-motion` | Playwright | `movimento-reduzido` | `focus()` sem animação (câmera chega em 1 quadro), sem transições CSS > 0 s em elementos animados | Verde | L + CI |

### 6.4 Qualidade

| Meta | Ferramenta | Como mede | Limiar | Onde |
|---|---|---|---|---|
| Domínio com cobertura ≥ 80% | Cobertura do runner de testes (v8/istanbul) | Escopo: `apps/api/src/modules/*/domain/**`, `apps/api/src/modules/*/application/**` e `packages/domain/**`. Limiar configurado no próprio runner (o teste falha abaixo dele) | Linhas ≥ 80% **e** ramos ≥ 80% | L + **CI oficial** |
| E2E dos fluxos S1–S4 no CI | Playwright | Suíte roda em todo PR e na `main` contra o compose; relatório HTML e traces como artefato | 100% verde, 0 `only`, 0 `skip` sem ID | **CI oficial**; L contra build estático + MSW |
| Zero erro crítico de lint | ESLint (+ regras de arquitetura) | `npm run lint` na raiz | 0 erros (avisos permitidos só se o agente justificar) | L + CI |
| Zero erro crítico de segurança | `npm audit --audit-level=high`, CodeQL, Trivy (imagens, severidade `CRITICAL,HIGH`), gitleaks | Jobs do pipeline | 0 crítico; `high` só com exceção registrada e prazo | `npm audit`: L + CI; demais: **só CI** |

### 6.5 Segurança e LGPD

| Meta | Ferramenta | Como mede | Limiar | Onde |
|---|---|---|---|---|
| Isolamento por tenant testado | Testes de integração do Backend + e2e do QA | (a) Backend: caso de isolamento por operação do C4 (5.4), com RLS de PostgreSQL padrão (ADR-0003/0006): políticas por `current_setting('app.tenant_id')`, valor definido com `SET LOCAL` dentro de cada transação; usuário da aplicação sem `BYPASSRLS`, sem ser dono das tabelas (ou com `FORCE ROW LEVEL SECURITY`); consulta sem `app.tenant_id` devolve 0 linhas, não erro silencioso nem tudo. (a2) Pooler em modo transação (como em produção): duas transações seguidas de tenants diferentes na mesma conexão do pooler não herdam o `app.tenant_id` uma da outra (PgBouncer no compose de teste). (b) QA: e2e que abre `resort-teste.localhost` e tenta, por URL, `roomId` e nome de categoria do `resort-demo` (API do hóspede e painel): espera 404 e nenhum dado do outro tenant na resposta. (c) Teste que confirma que `tenantId` enviado no corpo ou em query é ignorado | 100% das operações cobertas; 0 vazamento | **CI oficial** e L (Postgres no compose); a parte em memória da API do hóspede também roda L sem banco |
| Nenhum dado pessoal do hóspede armazenado | Revisão de schema + varreduras automatizadas | (a) Script lista colunas das migrações e falha com nomes suspeitos (`name`, `email`, `phone`, `cpf`, `document`, `birth`) em tabelas de hóspede. (b) Schema C9 com `additionalProperties: false`; teste envia evento com e-mail e espera 400. (c) Logs do compose durante o e2e varridos por regex de e-mail, CPF e telefone BR: 0 ocorrência | 0 ocorrência | (a), (b): L + CI; (c): **só CI** |
| Nenhum segredo exposto | gitleaks (histórico completo), Trivy `--scanners secret` nas imagens | Job do pipeline; em P, conferir que `DATABASE_URL`, `STORAGE_*` e `CACHE_URL` só existem como variáveis de ambiente da Vercel | 0 achado | **Só CI** (gitleaks pode rodar L se o binário for instalado; não instalado nesta fase) |
| Sem SDK nem recurso proprietário de provedor (ADR-0006) | dependency-cruiser + script do QA sobre `package.json` e migrações | (a) Nenhuma dependência de SDK de banco/storage de fornecedor (ex.: `@supabase/*`, `@vercel/postgres`, `@neondatabase/*`, `@planetscale/*`) em nenhum workspace; driver Postgres e cliente S3 genéricos só em `adapters/out/`. (b) Migrações só com SQL padrão do PostgreSQL 17, aplicadas do zero no Postgres oficial do compose (sem extensão que o provedor gerenciado possa não ter, salvo lista aprovada em ADR). (c) Adaptador de storage testado contra MinIO pela API S3 | 0 ocorrência | L + **CI oficial** |

### 6.6 Alvo de produção (Vercel + PostgreSQL gerenciado + S3)

| Meta | Ferramenta | Como mede | Limiar | Onde |
|---|---|---|---|---|
| API sem estado em memória entre requisições | Teste de arquitetura do Backend + e2e do QA | (a) Na composition root com `NODE_ENV=production`, nenhum adaptador `memory/` ligado (cache, sessão, fila). (b) Compose de teste com **2 réplicas** da API atrás do proxy: a fumaça de S1 e o handoff passam com requisições alternando entre réplicas | 0 adaptador em memória em produção; fumaça verde | L + **CI oficial** |
| Fumaça de S1 no preview da Vercel | Playwright (`E2E_BASE_URL=<url do preview>`), projetos `android-mid` e `sem-webgl` | Mesma suíte de `tests/e2e`, sem MSW, contra o front estático e a API em Vercel Functions com Postgres gerenciado e storage S3 | 100% verde | **P oficial** quando houver contas; até lá "não verificado" |
| Cold start e limite de execução | Script k6/Playwright contra P | Primeira requisição após 15 min ociosa, e p95 da busca com função quente; nenhuma requisição perto do limite de tempo do plano | Busca com função quente na meta da 6.2; cold start registrado como risco R7 (sem limiar até o Alan definir) | P |
| Banco gerenciado indisponível ou suspenso (plano gratuito) | Cenário manual em P ou `DATABASE_URL` inválida no CI | API responde 503 Problem Details em `/health/ready` e nas rotas que dependem do banco; o front mostra o estado de erro | Nunca 500 sem corpo nem preço inventado | CI + P |

## 7. O que se verifica em cada ambiente

Situação atual (2026-12-08): o PC de desenvolvimento tem **Docker Engine no WSL2** (`wsl -d Ubuntu-24.04 -- docker compose ...`), mas o `compose.yaml` ainda está em construção (F1-OPS); não há GitHub CLI e o repositório é **Git local** (push depende de OK do Alan). Contas da Vercel e do provedor de Postgres ainda não existem (ADR-0006).

| Local, sem container (Node 22+) | Local com compose (WSL2), indicativo | CI do GitHub (oficial) | Preview Vercel (P, quando houver contas) |
|---|---|---|---|
| Unidade, cobertura e arquitetura (back e front); regra "sem SDK de provedor" | Integração com Postgres 17/Redis/MinIO, RLS, migrações do zero, pooler em modo transação | Tudo da coluna ao lado, oficial | Fumaça e2e de S1 sem mock |
| Lint de OpenAPI, JSON Schema (C1, C5, C9) e exemplos | Isolamento entre tenants com banco real | `docker compose up` do zero em runner limpo, health checks | Cold start, limite de tempo das funções |
| Testes de contrato do provedor no modo em memória da API | Teste de reinício e recuperação dos serviços | Carga com k6 e p95 da busca | p95 da busca com o cache de produção |
| Build estático do `apps/guest`, JS inicial | E2E contra o stack completo (`E2E_BASE_URL` no proxy) | E2E contra o compose; regressão visual (baseline Linux) | Banco gerenciado suspenso/indisponível → 503 |
| Tamanho do modelo nível 0 | API com 2 réplicas (sem estado em memória) | Lighthouse e marcas de performance oficiais | Variáveis só no painel da Vercel, nenhum segredo no build |
| E2E Playwright contra `vite preview` + MSW (`npm test -w tests/e2e`) | | gitleaks, Trivy, CodeQL, varredura de logs | |
| axe dentro do e2e; `npm audit`; busca por `.only`/`.skip` | | Publicação no GHCR e no Pages (demo) | |
| Manual: NVDA, teclado, aparelho Android via USB | | | |

Regra de parecer:
- **F1:** entregas cujos critérios aceitam validação estática podem sair APROVADO COM RESSALVAS; itens de CI listados como **não verificados** e escalados ao Orquestrador. Execução local com compose conta como evidência indicativa, não oficial.
- **A partir de F2:** nenhum parecer APROVADO sem execução verde do CI no commit informado. Sem CI, a fatia fica bloqueada (escalar ao Orquestrador para pedir ao Alan o repositório no GitHub).
- **Antes de produção (F4/F5):** coluna P verde no preview da Vercel; sem contas, o item fica "não verificado" e bloqueia só o go-live, não as fatias.

## 8. Exploratório

Uma sessão de 45 min por fatia, com charter registrado no relatório da fatia. Personas: (1) mãe com duas crianças, celular Android intermediário, 4G, com pressa; (2) avó usando leitor de tela, só lista; (3) gestor cadastrando tema com cores da marca que reprovam contraste. Achados viram defeitos normais.

## 9. Template do parecer (C11)

Arquivo: `docs/qa/<ID-da-tarefa>.md` (seção 10). Cada ciclo é uma seção nova acrescentada **no topo** do arquivo; ciclos anteriores não são editados.

```markdown
### Parecer QA <ID da tarefa> · ciclo <n>
- Resultado: APROVADO | APROVADO COM RESSALVAS | REPROVADO
- Data: AAAA-MM-DD · Relatório analisado: <link/seção do relatório do agente>
- Escopo verificado: <critérios de aceite, contratos (ID + versão), fluxos>
- Ambiente: local (sem Docker: vite preview + MSW / API em memória) e/ou CI GitHub (run <link>) · commit <sha>
- Evidências: <relatório Playwright, traces, Lighthouse, k6, prints; links de artefato do CI ou caminhos>
- Quebra proposital (suítes novas): <o que foi quebrado · teste que falhou · revertido>
- Checklist: <tipo de entrega (5.2–5.5)> · itens ok <n> · não verificados <n> (motivo)

#### Critérios de aceite
| # | Critério | Resultado (ok / falha / não verificado) | Evidência |
|---|---|---|---|

#### Defeitos
| ID | Severidade | Título | Status (aberto / corrigido / reteste ok / backlog) |
|---|---|---|---|

#### Métricas
| Meta | Perfil | Medido | Limiar | Baseline | Situação |
|---|---|---|---|---|---|

- Ressalvas e itens para o backlog: ...
- Riscos de qualidade observados: ...
- Próximo passo: <reteste dos itens X, Y | encaminhado ao Orquestrador>
```

Detalhe de cada defeito (no mesmo arquivo, abaixo do parecer do ciclo em que foi aberto):

```markdown
#### <ID-da-tarefa>-D<nn> · <título> · S<1-4>
- Ambiente/projeto: <ex.: CI, android-mid-4g, commit abc1234>
- Passos: 1. ... 2. ...
- Esperado: ...
- Obtido: ...
- Evidência: <trace, print, log>
- Contrato ou critério violado: <ID>
```

Regras: S1/S2 aberto ⇒ REPROVADO. S3 ⇒ APROVADO COM RESSALVAS e item no backlog. S4 ⇒ registrado. Três ciclos REPROVADOS na mesma tarefa ⇒ escalar ao Orquestrador.

## 10. Convenção de nomes em `docs/qa/`

| Caminho | Conteúdo |
|---|---|
| `docs/qa/estrategia.md` | Este documento (versão no cabeçalho; mudança relevante anotada no changelog abaixo) |
| `docs/qa/<ID-da-tarefa>.md` | Parecer C11 de uma tarefa, todos os ciclos. `<ID>` exatamente como no envelope: `F1-DES.md`, `F1-BE.md`, `F1-FE.md`, `F1-OPS.md`, `S1-FE.md`… |
| `docs/qa/fatias/<S#>-relatorio.md` | Relatório de qualidade da fatia (pareceres das tarefas, métricas consolidadas, exploratório, riscos). Ex.: `fatias/S1-relatorio.md` |
| `docs/qa/exploratorio/<S#>-<AAAA-MM-DD>.md` | Charter e notas de sessão exploratória |
| `docs/qa/f4/<tema>.md` | Auditorias de endurecimento: `f4/performance.md`, `f4/wcag.md`, `f4/asvs.md`, `f4/carga.md` |
| `docs/qa/evidencias/<ID-da-tarefa>/c<n>-<descricao>.<ext>` | Só evidências pequenas (prints PNG/WebP ≤ 500 KB). Vídeos, traces e relatórios HTML ficam como **artefato do CI** (ou em `tests/e2e/test-results/`, ignorado pelo Git) e são citados por link |

IDs: defeito `<ID-da-tarefa>-D<nn>` (ex.: `F1-BE-D03`); cenário de dados `DS-<nn>`; ciclo `c<n>`. Nomes de arquivo em minúsculas, exceto IDs de tarefa, sem espaços nem acentos.

## 11. Pedidos a outros agentes (via Orquestrador)

| Para | Pedido | Motivo |
|---|---|---|
| Backend | IDs estáveis, números de quarto repetidos no `resort-teste`, atributos para todos os filtros, preço determinístico, cenários do `FakeBookingEngine` controláveis em teste (4.1) | Dados de teste e isolamento |
| Frontend | Marcas `r3d:plan2d-interactive`, `r3d:scene-requested`, `r3d:scene-ready`; amostrador de quadros com `?perf=1`; `data-testid` em formas SVG e POIs no padrão da seção 2 | Medir metas de performance e testar a planta 2D |
| DevOps | No CI: imagem oficial do Playwright, jobs de Lighthouse CI, k6, teste de reinício, gitleaks, Trivy; upload de relatório Playwright, traces e JSON de métricas como artefatos; perfil `e2e` do compose com `FAKE_ENGINE_SCENARIOS=enabled` | Métricas oficiais e evidências |
| Alan (via Orquestrador) | Modelo do aparelho Android de referência e se há iPhone disponível; criação do repositório no GitHub; contas da Vercel e do provedor de Postgres/S3 quando chegar a hora (ADR-0006) | Metas de 30 fps, tudo que é CI oficial e a coluna P |

## Changelog

- v0 · 2026-12-07 · Primeira versão (F1-QA, parte 1).
- v0.1 · 2026-12-08 · F1-QA, parte 2: workspace `tests/e2e` (Playwright 1.65, `@axe-core/playwright`) com os projetos `android-mid`, `desktop-chrome` e `sem-webgl`; fumaça de S1 em `specs/s1-smoke.spec.ts`. Desvio da 4.2: contra o mock do build estático as datas são fixas (2027-01-10 a 14), porque o mock só responde às buscas gravadas; datas relativas voltam quando a suíte rodar contra uma API em pé (`E2E_BASE_URL`). Hospedagem final registrada no ADR-0006 (Vercel + PostgreSQL gerenciado padrão + S3); revisão das seções 6 e 7 feita na v0.2.
- v0.2 · 2026-12-08 · ADR-0006 (Supabase descartado; produção = Vercel + PostgreSQL gerenciado padrão + storage S3, provedores a definir): princípio 6 com os três ambientes; Docker local no WSL2 tira os itens de banco do "só CI" (L indicativo, CI oficial); 6.5 detalha RLS em Postgres padrão (`SET LOCAL app.tenant_id` por transação, pooler em modo transação, usuário sem `BYPASSRLS`) e a regra "sem SDK de provedor"; nova 6.6 (API sem estado, fumaça no preview da Vercel, cold start, banco gerenciado suspenso); seção 7 com quatro colunas (local, compose, CI, preview Vercel).
