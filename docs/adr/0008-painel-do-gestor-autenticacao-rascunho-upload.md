# ADR-0008 · Painel do gestor: autenticação, rascunho/publicação e upload do modelo 3D

- Status: **proposto** (S5-BE, 2026-12-12; o emissor OIDC de produção continua decisão do Alan)

## Contexto
O painel (C4 1.0.0) precisa de login, papéis, isolamento por tenant, edição do catálogo sem afetar o hóspede até a publicação e envio do modelo 3D sem que a API (Vercel Functions) receba arquivos grandes.

## Decisão
1. **Autenticação por porta.** `AdminAuthenticator` (`shared/auth`) recebe o Bearer e devolve `{ subject, tenantId, role }`. Produção: `OidcJwksAuthenticator` valida JWT RS256/ES256 por JWKS (emissor, audiência, validade; nunca `none` nem HMAC; chave que não casa com o algoritmo é recusada) e lê `tenant_id` e `role` do token. Dev e testes: `DevTokenIssuer` assina tokens com uma chave gerada no boot e passa pelo **mesmo** verificador; só existe com `ADMIN_AUTH_DEV=enabled`, que não pode coexistir com `ADMIN_OIDC_ISSUER`. Sem nenhum dos dois, `/admin/v1` responde 401 a tudo. O tenant vem sempre do token (o corpo, a query e o caminho nunca o definem).
2. **Isolamento.** Mesmo mecanismo do ADR-0003: toda operação roda em transação com `app.tenant_id` e RLS; recurso de outro tenant é 404. O teste de isolamento é gerado da lista de operações do C4 (operação sem caso falha a suíte).
3. **Rascunho e publicação.** `PUT /catalog`, o mapeamento e a escolha do modelo gravam em `resort_drafts` (JSON). O app do hóspede só lê as tabelas publicadas. `POST /scene-manifest/publication` valida (quartos sem nó, nós que faltam no modelo) e, numa transação, troca o catálogo e a cena publicados, apaga o rascunho e registra a publicação (`scene_publications`). O `etag` é o do manifesto que o C3 serve. Dados do resort e tema valem na hora. O papel da aplicação ganha só `INSERT/DELETE` nas tabelas do catálogo (nunca `UPDATE` de linhas do catálogo) e `UPDATE` de colunas específicas de `resorts` e `tenants.theme`.
4. **Upload.** Porta `ObjectStorage` (S3 por SigV4 próprio, sem SDK; RustFS local). A API emite URL pré-assinada de PUT; o navegador envia direto; `POST /assets/{id}/completion` confere o tamanho, lê só o JSON do glTF (nomes de nós, extensões de compressão) e descarta o que não confere. O tamanho enviado não é imposto na assinatura (limitação de URL pré-assinada simples): é conferido na conclusão.
5. **Segredos** de integração: AES-256-GCM com `SECRETS_ENCRYPTION_KEY`; nunca devolvidos nem logados.

## Consequências
- O motor de reservas ainda é único (fake): a configuração por tenant fica salva e o status `adapter-unavailable` avisa que o provedor real não tem adaptador. Quartos criados no painel não existem no fake, então aparecem sem disponibilidade até haver motor real.
- O seed (`migrate`) repõe o catálogo e o tema dos tenants fictícios a cada execução: edições do painel nesses dois tenants não sobrevivem a um novo `migrate`.
- Pendências de infraestrutura (S5-OPS): endpoint S3 acessível ao navegador com CORS (`STORAGE_UPLOAD_ENDPOINT`), proxy `/admin`, escolha do emissor OIDC.
