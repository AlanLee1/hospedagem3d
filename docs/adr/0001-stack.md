# ADR-0001 · Stack de frontend, backend e dados

- Status: **proposto** (premissa até decisão do Alan) · 2026-12-07
- Atualizado em 2026-12-08: em produção, o PostgreSQL passa a ser um serviço gerenciado padrão (provedor a definir), o storage um serviço S3 e o Redis vira opcional (ver ADR-0006). No dev local continuam Postgres 17 e Redis 7 no compose. O front usa Three.js puro dentro de `packages/scene`, não R3F (a porta C6 isola essa escolha).

## Contexto
Precisamos de saída estática para o GitHub Pages, 3D em WebGL com UI desacoplada, e tipos compartilhados entre contratos e código. O PC de desenvolvimento tem Node 26 e não tem .NET.

## Opções
1. Front React + TS + Vite + R3F; back NestJS (TS). Uma linguagem, tipos gerados do OpenAPI dos dois lados.
2. Front Next.js (`output: export`); back NestJS. Melhor caminho para SSR/SEO depois, build mais pesado agora.
3. Front React + Vite; back .NET 8. Tipagem forte e performance, duas linguagens e SDK ausente.

## Decisão
Opção 1. Node 22 LTS nos containers. PostgreSQL 17 (JSONB para manifestos) + Redis 7. npm workspaces (sem ferramenta extra). Testes: Vitest (front e domínio), Jest/Vitest no Nest, Playwright para e2e.

## Consequências
- Open Graph por quarto gerado no build estático ou por um serviço leve no container (sem SSR no MVP).
- R3F acopla o motor 3D ao React; mitigado pela porta `SceneController` (C6): a UI nunca importa Three.
- Troca de stack do backend depois custa reescrever adaptadores e casos de uso, não os contratos.
