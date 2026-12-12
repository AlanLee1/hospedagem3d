# S5 · Painel do gestor (mínimo) · envelopes

Login, dados do resort, tema (alerta de contraste e correção), upload do modelo 3D e do manifesto, mapeamento quarto ↔ nó 3D ↔ forma 2D com validação e publicação, isolamento entre tenants em todo endpoint. Sonnet; commit sem push; medir foco por teclado desde a primeira rodada e rodar testes de banco contra Postgres real antes do commit.

**Decisão de autenticação (pendente do Alan, com recomendação):** o backend fala com uma porta `AdminAuthenticator`. Adaptador de produção: validar JWT de um emissor OIDC por JWKS (emissor escolhido depois: provedor gerenciado ou Keycloak). Adaptador de desenvolvimento/teste: emissor local assinando tokens de teste (somente com `ADMIN_AUTH_DEV=enabled`, nunca em produção). O tenant sai do token, nunca do corpo.

## S5-DES
C2 v1.4.0 do painel (login, dados do resort, tema com pré-visualização ao vivo e alerta de contraste, upload com progresso e validação, mapeamento com lista de pendências e clique no 3D/2D, publicar); estados; i18n do painel. Partir de `../design` (telas Gestor-*) e `docs/design/`.

## S5-BE
C4 1.0.0 (OpenAPI do painel) e implementação: autenticação/papéis, `UpsertResortCatalog`, `UpdateTheme` (valida C1 e devolve o fallback), `MapRoomToSceneNode`, `ValidateAndPublishManifest` (C5), upload via URL pré-assinada S3 (RustFS local), `ConfigureBookingEngine` e `SetExactRoomPolicy` (status e regra), sem PII. Teste de isolamento do tenant em TODA operação do C4 (a estratégia exige; operação sem caso de isolamento falha o teste).

## S5-FE (após DES e BE)
`apps/admin` (Vite + React), reaproveitando `packages/ui`, `i18n`, `scene`; mapeamento clicando no 3D/2D.

## S5-OPS
Serviço `admin-web` no compose e no CI, proxy `/admin`, bucket de upload com CORS. ## S5-QA: parecer e2e do painel.
