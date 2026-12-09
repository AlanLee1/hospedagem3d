# ADR-0004 · Hospedagem local em Docker e GitHub como teste

- Status: **aceito** (decisão do Alan, dez/2026) · 2026-12-07
- Atualizado em 2026-12-08: vale para desenvolvimento (compose) e teste (GitHub). A hospedagem definitiva foi definida no ADR-0006 (Vercel + PostgreSQL); o "Caminho de migração" abaixo passa a ter esse alvo.

## Contexto
O Alan decidiu: serviços Docker com `docker compose` em hospedagem local; GitHub (Actions, GHCR, Pages) como ambiente de teste. Hospedagem definitiva fica para depois.

## Decisão
- Monorepo com `compose.yaml` (proxy Caddy, guest-web, admin-web, api, migrate, db, cache, storage S3 local (RustFS, imagem trocável por `STORAGE_IMAGE`); perfis `observability` e `e2e`).
- CI no GitHub Actions sobe o mesmo compose no runner; imagens no GHCR com tag do commit; demo estática do app do hóspede no Pages com mock (MSW) do resort fictício.
- Configuração só por variáveis de ambiente; interfaces padrão (Postgres, Redis, S3, OTLP).
- O repositório começa como Git local; criação no GitHub e push só com OK do Alan.

## Caminho de migração
Trocar o alvo do compose por qualquer hospedagem que rode imagens OCI (VPS com compose, ECS, Cloud Run, Kubernetes). Banco e storage viram serviços gerenciados trocando URLs no `.env`. Documento detalhado em F4 (`docs/migracao.md`).

## Consequências
Sem custo de nuvem. Até o Docker estar instalado no PC do Alan, a verificação do compose acontece no CI do GitHub (quando o repositório existir).
