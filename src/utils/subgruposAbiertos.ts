import type { ExchangeGroupId } from '../data/exchangeGroups';

/**
 * SUBGRUPOS QUE NO SE LISTAN UNO A UNO
 *
 * Una porción de fruta es cualquier fruta: los mismos 15 g de hidrato, se
 * coma manzana o arándanos. Así que la fruta no se ofrece como cuarenta
 * alimentos sino como uno —«Fruta»— que se despliega y se busca cuál.
 *
 * Y por eso lo que la nutricionista pone en la despensa son **sugerencias, no
 * una jaula**: si ese día tiene peras en casa, la porción sigue siendo la
 * misma. Lo decidió ya la fase 3 y aquí vive la regla, para que la fase 2 haga
 * lo mismo y no haya dos criterios sobre lo mismo: pedirle a la clienta que
 * coma arándanos porque es la única fruta que le cabía en la despensa es la
 * app mandando donde no le toca.
 *
 * Los demás subgrupos no entran **por defecto**, y el motivo sigue en pie: la
 * nutricionista compone la comida entera, y soltarle de entrada los veintiséis
 * proteicos magros del catálogo es deshacerla.
 *
 * PERO SE PUEDEN ABRIR CUANDO SE PIDE
 * ===================================
 * Esto decía antes que los demás subgrupos no se abrían nunca. Lo cambian sus
 * clientas, con un motivo que no estaba sobre la mesa: «si no quiero ninguna de
 * las opciones de grasa o de proteína que tengo en el desayuno y quiero incluir
 * otra cosa, quiero poder buscar más opciones». No es querer rehacer la comida
 * —eso era lo que la regla protegía, y se sigue protegiendo poniendo lo suyo
 * primero— sino poder salir del paso el día que no apetece nada de la lista. Y
 * **en fase 1 eso ya se podía**: lo que había era una libertad que se perdía al
 * avanzar de fase.
 *
 * Quien lo pide lo dice: `alternativasDe(..., abrirTodo)` en fase 2 y el
 * «Buscar más» de cada subgrupo en fase 3. Lo que esta lista decide es qué se
 * abre **sin pedirlo**.
 */
export const SUBGRUPOS_ABIERTOS: Partial<Record<ExchangeGroupId, string>> = {
  fruta: 'Fruta',
  verduras: 'Verdura',
};

/** Si ese subgrupo se ofrece abierto al catálogo entero. */
export function esAbierto(grupo?: ExchangeGroupId): boolean {
  return !!grupo && !!SUBGRUPOS_ABIERTOS[grupo];
}
