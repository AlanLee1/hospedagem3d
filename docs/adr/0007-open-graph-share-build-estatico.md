# ADR-0007 · Open Graph do link compartilhado com o app em build estático

- Status: **aceito** · 2026-12-12 (proposto pelo Backend em S4-BE)

## Contexto
O guest é uma SPA estática (Vite; nginx no compose, CDN na Vercel). O rastreador de prévia do WhatsApp, Slack e afins lê só o HTML inicial e não roda JavaScript, então `index.html` não pode dizer o nome do resort nem do quarto: as tags `og:*` precisariam ser as mesmas para todos os tenants. Pré-renderizar uma página por resort e quarto no build não serve: o catálogo muda sem novo deploy do app e cada resort é um tenant.

## Decisão
- `GET /v1/resorts/{slug}/share` (C3 1.3.0), na API, devolve HTML mínimo: tags Open Graph e Twitter do resort (ou do quarto, quando `room` existe naquele resort), `<meta http-equiv="refresh">` e um link para o app com a mesma busca. Sem script nem recurso externo; CSP `default-src 'none'`.
- O link que o hóspede compartilha aponta para esse endpoint (o app monta a URL; o evento C9 é `share_link_created`). Pessoas caem no app em instantes; o rastreador lê as tags e para.
- Só passam `checkIn`, `checkOut`, `adults`, `childrenAges`, `room` e `lang`, cada um validado; o resto é descartado. Todo texto dinâmico é escapado. Sem dados pessoais: nem na URL, nem no HTML, nem em log (o log guarda a rota, não a query).
- Número de quarto inexistente **naquele** resort vira prévia do resort: não vaza dado de outro tenant.
- Origem do app: `APP_PUBLIC_URL`; sem ela, a origem da própria requisição (API e app dividem a origem atrás do proxy do compose). Resposta `public, max-age=300`.
- Sem `og:image` por ora: o resort ainda não tem fotos e o logo é SVG, formato que o WhatsApp ignora. Quando houver foto de capa por resort ou quarto, entra como campo opcional compatível.

## Alternativas descartadas
- Pré-render por resort no build do guest: obriga novo deploy a cada mudança de catálogo e não cobre o quarto.
- SSR do app inteiro: custo e complexidade desproporcionais para uma única página de prévia.
- Edge middleware da Vercel reescrevendo o `index.html`: depende de provedor (ADR-0006 pede evitar) e duplica a lógica de tenant.

## Consequências
- No compose o proxy deve encaminhar `/v1/*` à API (já faz); em produção `/v1/resorts/*/share` precisa chegar às Vercel Functions (S4-OPS confirma).
- Domínio próprio por resort fica para quando houver: o link compartilhado usará o host do tenant e `APP_PUBLIC_URL` deixa de ser único.
