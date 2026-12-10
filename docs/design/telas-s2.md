# Telas da S2 e pendências F1-DES-D04

> Wireframes de baixa fidelidade (o canvas não foi atualizado). Comportamento em `components.md`, textos em `i18n-s1.md`. Intermediário (md, 768–1023): composição do celular em coluna única, folhas com no máximo 600 px centralizadas, lista em 1 coluna.

## T7 · Busca (390: folha de altura total · 1440: popover de 480 px)

```
[ Quando e quem vem?            (x) ]
[ Entrada [dd/mm] ] [ Saída [dd/mm] ]
  3 noites
  Adultos                 (-)  2  (+)
  Crianças · 0 a 17 anos  (-)  1  (+)
  Idade da criança 1  [Escolha a idade v]
[            Ver preços             ]
```

## T8 · Filtros no celular (folha)

```
[ Filtros                       (x) ]
  Preço por noite  [Mínimo] [Máximo]
  Perto de         (Parque aquático) (Kids club) (Piscina) ...
  Necessidades     (Quarto acessível) (Aceita pet)
  Andar            (T) (1º) (2º) (3º)
  Vista | Regime | Categoria   (chips)
 [Limpar filtros]  [ Mostrar 6 quartos ]
```

## T1 e T3 · Celular com filtros (planta; no 3D a cena ocupa a área da planta)

```
[logo]                    (PT) (share)
[ 12–15 mar · 3 noites      Alterar ]
[ Planta | 3D | Lista ]
[ chips ativos (x) ... Limpar filtros ]
[ planta ou cena 3D                  ]
   3D: "Próximo livre" no topo esquerdo; zoom e casa à direita
[ Filtros (2) ] [ Ver A-202 · R$/noite ]
```

## T2 e T4 · Desktop 1440 (3D ou planta 2D)

```
[logo]      [ Datas ] [ Hóspedes ] [Atualizar]        Ver em lista (PT)(share)
+-- Filtros 320 --+------------- área central --------------+-- quarto 360 --+
| 6 quartos       | [3D | Planta 2D]   chips de destino     | resumo do      |
| Preço           | chips ativos · banner (stale, vazio)    | quarto         |
| Perto de        | cena 3D  OU  FloorSelector + planta     | selecionado    |
| ...             | legenda            próximo disponível   |                |
| Limpar filtros  |                                         |                |
+-----------------+-----------------------------------------+----------------+
```
Em lg (1024–1439) o painel do quarto sobrepõe a área central só quando há seleção. Na planta 2D (T4) o SVG é centralizado, no máximo 960 px, e os POIs de borda ficam ao redor.

## T5 · Lista no desktop

Mesma casca de T2: filtros à esquerda; centro com `list.count`, "Menor preço", chips ativos e cards em 2 colunas (lg) ou 3 (xl); sem painel do quarto.

## T6 · Estados no desktop

StateView (sem disponibilidade, grupo grande, erro do motor, serviço fora): coluna central de até 480 px, sem as colunas laterais, com o AppHeader e os campos de busca ativos. Faixas (rede lenta, sem WebGL, offline, `stale`, vazio por filtros): topo da área central.
