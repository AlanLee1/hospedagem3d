# Revisão de viabilidade do C2 (S1) pelo Frontend · F2-FE

**Parecer: o C2 v1.0.0 de S1 é viável** com a stack atual e a porta C6, sem pedir mudança de contrato.

Cuidado registrado: componente que desenha a borda com `box-shadow` precisa recompor o anel em `:focus-visible` (corrigido em Button `icon`, PlaceChips, FloorSelector e SceneControls).

Especificado e **ainda não implementado** (dívida do Frontend, não impedimento; o Design decide se bloqueia S1):

- SceneViewport/RoomMarker: camada DOM com marcadores `label` e rótulos de POI sobre o canvas. Hoje teclado e leitor de tela usam planta e lista.
- PlaceChips: variante `onScene`.
- FloorPlan2D: título "{andar} · {vista}" (hoje só o andar) e lista curta de erro (`state.planError`).
- CategoryListItem: linha "vista · andar · POI mais próximo" (hoje área e descrição).
- Skeleton e `progress-ring`: hoje há texto de carregamento e barra de progresso.

Custo a considerar: a camada de rótulos 3D é o item mais caro (projeção por quadro e colisão entre rótulos); sugere-se limitar aos quartos do bloco focado.
