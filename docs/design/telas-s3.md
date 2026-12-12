# Telas da S3

> Wireframes de baixa fidelidade (o canvas não foi atualizado). Comportamento em `components.md`, textos em `i18n-s1.md`. md = composição do celular, folhas com no máximo 600 px.

## T9 · Card do quarto (390: folha · 1440: painel de 360 px à direita)

```
[ Quarto [n] · [categoria]          (x) ]
[ foto [A_PREENCHER]      ( Ver o tour )]
  [preço]/noite     [total] no total
  Regime  (o) Café da manhã  ( ) Meia pensão
  Acomoda | Tamanho | Vista | Andar
  Distâncias a pé: [POI] a [min] min ...
  [descrição]
  (Comparar)  (Ver na planta)
[        Reservar este quarto          ]
```

## T10 · Tour (tela cheia)

```
[ Tour do quarto [n]            Fechar ]
(<)            [ foto ]             (>)
            [legenda] · 1 de [k]
        (Abrir tour 360° (nova aba))
```

## T11 · Comparar (390: 2 colunas visíveis, rolagem · 1440: dialog 960 px)

```
[ Comparar quartos                 (x) ]
  Regime [v]            [ ] Só as diferenças
            | 1 [n]        | 2 [n]            | 3 [n]
  Por noite | [preço]      | [preço]          | [preço]
            | Menor preço  | +[dif] por noite | +[dif] por noite
  Total     | [total]      | [total] +[dif]   | ...
  Vista *   | ...  (* = Diferente)
            | (Reservar)   | (Reservar)       | (Reservar)
```

## T12 · Lista com quartos e bandeja

```
[ categoria · atributos · preço   (Ver 4 quartos) ]
   [n] · 2º andar · [vista]   (Detalhes) (Comparar)
---
[ (1 [n] x) (2 [n] x)  2 de 3   Comparar agora ]
```

## T13 · Resumo (390: folha · 1440: dialog 480 px)

```
[ Resumo da reserva                (x) ]
  Datas | Hóspedes | Quarto | Regime | Total
  O pagamento é feito no site do resort.
  (Voltar)   [ Continuar no site do resort ]
```

## T13 · Resumo: estados da S4

```
gerando:       [ ( ... ) Gerando o link…  ] (Voltar ativo)
redirecionando: Abrindo o site do resort… / Se nada abrir, use o botão abaixo.  [ Abrir o site do resort ]
expirado:      (!) O link expirou  ......  [ Gerar novo link ]
indisponível:  Esta opção não está mais disponível  [ Ver outros quartos ]
erro do motor: Não conseguimos abrir o site do resort agora  [ Tentar de novo ] [ Reservar pelo WhatsApp do resort* ]
               (* só com número cadastrado) · código: [code]
```

## T14 · Compartilhar (390: folha · 1440: popover)

```
[ Compartilhar                      (x) ]
  Link do quarto [n]
  [ https://[resort]/share?... ]
  [ Enviar pelo WhatsApp ] [ Copiar link ]
  Os preços podem mudar; confirme no site do resort.
```

## T15 · Volta do checkout

```
(i) Bem-vindo de volta. Mantivemos sua busca e o quarto que você escolheu.  [Atualizar preços] [Fechar aviso]
[ ... card do quarto reaberto pela URL ... ]
```

## T16 · Prévia Open Graph (1200 × 630)

```
[ imagem do quarto/categoria [A_PREENCHER] ]
[ Quarto [n] · [resort]  |  [categoria], a partir de [preço] por noite ]
```
