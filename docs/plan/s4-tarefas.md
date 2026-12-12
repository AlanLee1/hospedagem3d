# S4 · Fechar · envelopes

Handoff ao checkout via `BookingEngineGateway` (só `FakeBookingEngine` agora; adaptador real fica para quando houver resort piloto e relatório de viabilidade), estado preservado na volta, link compartilhável (WhatsApp) com Open Graph. Sonnet; commit sem push.

## S4-DES
C2 v1.3.0: resumo antes do handoff (o que vai ao checkout, aviso de pagamento no site do resort), estados (gerando link, expirado, erro do motor, sucesso/redirecionando), volta do checkout, compartilhar (WhatsApp, copiar link), prévia Open Graph; chaves i18n. Incluir S3-QA-D19/D20 se simples.

## S4-BE
`POST /v1/resorts/{slug}/handoff` (C3): valida seleção e busca, aplica política de quarto exato (só se ativa e suportada), chama `buildCheckoutLink`, devolve `{checkoutUrl, expiresAt}`; cenários do fake (ok/down/invalid/slow); evento `handoff_started` aceito em C9. Compartilhar: `GET /v1/resorts/{slug}/share` (HTML mínimo com tags Open Graph do resort/quarto e redirecionamento ao app; sem PII); C3 1.3.0 compatível. Isolamento entre tenants testado. ADR-0007 curto sobre o Open Graph com build estático.

## S4-FE (após DES e BE)
Resumo, handoff (abre `checkoutUrl`), volta restaurando o estado pela URL, compartilhar (WhatsApp, copiar), eventos C9 (`handoff_started`, `share_link_created`); sem dados pessoais.

## S4-OPS
Proxy para `/share` se necessário. ## S4-QA: parecer e e2e (handoff com cenários do fake; volta do checkout; link compartilhado).

## Ciclo 2 (QA reprovou: `docs/qa/S4.md`)
Decisão do Orquestrador sobre D05: `og:url` e `canonical` apontam para o resort (ou o quarto), **sem datas nem idades**; só o redirecionamento (`meta refresh` e o link) leva os parâmetros da busca. `og:image` fica fora (ADR-0007) até haver fotos.
Atribuição: S4-FE (D01, D02, D03, D04; remover os `test.fail`) e S4-BE (D05) em paralelo.
