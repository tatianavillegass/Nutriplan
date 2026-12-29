import type { Alimento } from '../types/food';
import type { Plan } from '../types/plan';
import type { Receta } from '../types/recipe';
import {
  acompanamientosDeReceta,
  ajustesDeReceta,
  anadidosDeReceta,
  comidasConPauta,
  quitadosDeReceta,
  recetasDeLaComida,
} from '../types/plan';
import { pautaDeComida } from './fijos';
import { scaleRecipe } from './recipeScaling';
import { gramosPorIntercambio } from './recipeComposition';
import { EXCHANGE_GROUPS } from '../data/exchangeGroups';

/**
 * LOS PLATOS QUE HAY QUE MIRAR
 * ============================
 * «Me estoy tomando mucho tiempo corrigiendo las recetas en la parte de
 * entrega: muchas aparecen con 60 g de pollo o 2 g de aguacate, que a modo
 * práctico no se traduce muy bien. Y me toca repasar todas las recetas de cada
 * tipo de día por estos errores.»
 *
 * Lo primero que se pensó fue redondear las cantidades solo, a medidas que se
 * puedan servir. Era la solución equivocada por dos motivos, y los dos los dijo
 * ella: 3 ml de aceite **sí** se sirve, así que la app se habría puesto a
 * cambiar cantidades que estaban bien; y la corrección buena depende de la
 * clienta, no de la receta, así que no hay nada que acertar automáticamente.
 *
 * **Lo que le cuesta el tiempo no es corregir: es buscar.** Abrir receta por
 * receta y tipo de día por tipo de día para encontrar las tres que fallan. Eso
 * sí lo puede hacer la app, y sin tocar un solo número.
 *
 * Esto no decide nada ni arregla nada. Mira y señala.
 */

export type TipoDeAviso = 'ridicula' | 'desproporcionada' | 'cero';

export interface AvisoDeIngrediente {
  ingredienteId: string;
  nombre: string;
  /** Lo que sale hoy. `undefined` cuando el escalado lo ha dejado sin cantidad. */
  gramos?: number;
  unidad: string;
  tipo: TipoDeAviso;
  /** Para leerlo de un vistazo: «2 g · menos de media porción». */
  texto: string;
  /** Lo que pesa una porción de ese alimento, para proponer al corregir. */
  porPorcion?: number;
}

export interface PlatoQueMirar {
  dayTypeId: string;
  dayTypeNombre: string;
  mealId: string;
  mealNombre: string;
  recetaId: string;
  recetaNombre: string;
  avisos: AvisoDeIngrediente[];
}

/**
 * CUÁNDO UNA CANTIDAD ES RIDÍCULA
 * ===============================
 * Por debajo de **media porción** de ese alimento. No es un número inventado:
 * media porción es el escalón con el que ya se mueve todo lo demás en la app,
 * y por debajo de eso el ingrediente no cambia el plato — sólo ensucia la
 * hoja y obliga a pesar algo que no se nota.
 *
 * Se mide contra la porción de **ese** alimento y no contra un mínimo fijo en
 * gramos: 10 g de aceite es una barbaridad y 10 g de arroz no es nada.
 */
const MITAD = 0.5;

/**
 * Y CUÁNDO ES DESPROPORCIONADA
 * ============================
 * Medio kilo de frutos rojos cuadra en la hoja de cálculo y no es un desayuno.
 * Pero el aviso hay que afinarlo o estorba más de lo que ayuda.
 *
 * El primer intento fue contar porciones: cuatro o más del mismo ingrediente.
 * Falso. Una porción de proteína son 30 g, así que **150 g de pollo son cinco
 * porciones y son una comida perfectamente normal** — la lista salía llena de
 * platos que no tenían nada. Lo que hace sospechoso un ingrediente no es el
 * número de porciones sino **los gramos que caben en un plato**, y eso depende
 * del tipo de alimento: 300 g de pollo es una comida grande y 300 g de aceite
 * es un accidente.
 *
 * Así que un techo por grupo. Los números son de Tats, no deducidos: son el
 * punto donde ella misma miraría el plato dos veces. Se quedan aquí, a la
 * vista, para poder moverlos cuando los vea sobre sus planes de verdad.
 */
const TECHOS: Partial<Record<keyof typeof EXCHANGE_GROUPS, number>> = {
  proteicos_magros: 300,
  proteicos_semigrasos: 300,
  proteicos_grasos: 300,
  fruta: 300,
  almidones: 150,
  legumbres: 150,
  lacteos_desnatados: 500,
  lacteos_semi: 500,
  lacteos_enteros: 500,
  lacteos_proteicos: 500,
  grasas: 60,
  frutos_secos: 60,
};

/** Lo que va «al gusto» no tiene cantidad que juzgar. */
function seMide(grupo: string | undefined, food?: Alimento): boolean {
  const g = (food?.grupo ?? grupo) as keyof typeof EXCHANGE_GROUPS | undefined;
  if (!g) return false;
  if (g === ('condimento' as typeof g) || g === ('verduras' as typeof g)) return false;
  return !EXCHANGE_GROUPS[g]?.ilimitado;
}

const comoNumero = (n: number) => (Number.isInteger(n) ? String(n) : n.toFixed(1).replace('.', ','));

/**
 * Repasa el plan entero: cada receta, en cada comida, en cada tipo de día.
 *
 * Se mira **la receta ya escalada con lo que la clienta tiene puesto** —sus
 * gramos a mano, lo que se le quitó, lo que se le añadió—, porque es lo que va
 * a leer ella. Una receta que en el banco está perfecta puede salir rota en una
 * comida concreta, y al revés: un plato que ya corregiste no tiene por qué
 * volver a aparecer en la lista.
 */
export function platosQueMirar(
  plan: Plan,
  recipes: Receta[],
  foods: Alimento[],
): PlatoQueMirar[] {
  const porId = new Map(foods.map((f) => [f.id, f]));
  const salida: PlatoQueMirar[] = [];

  for (const dayType of plan.dayTypes ?? []) {
    for (const meal of comidasConPauta(dayType)) {
      for (const recetaId of recetasDeLaComida(plan, meal.id)) {
        const receta = recipes.find((r) => r.id === recetaId);
        if (!receta) continue;

        const escalada = scaleRecipe(
          receta,
          pautaDeComida(dayType, meal.id, foods).pauta,
          foods,
          ajustesDeReceta(dayType, meal.id, recetaId),
          acompanamientosDeReceta(dayType, meal.id, recetaId),
          quitadosDeReceta(dayType, meal.id, recetaId),
          anadidosDeReceta(dayType, meal.id, recetaId),
        );

        const avisos: AvisoDeIngrediente[] = [];

        for (const ing of escalada.ingredientes) {
          const food = ing.foodId ? porId.get(ing.foodId) : undefined;
          if (!seMide(ing.grupo, food)) continue;
          /* Lo que ella ya ha escrito a mano es su decisión, no un fallo. */
          if (ing.ajustado) continue;

          const gramos = ing.cantidad_final ?? undefined;
          const unidad = ing.unidad || 'g';

          if (!gramos || gramos <= 0) {
            avisos.push({
              ingredienteId: ing.id,
              nombre: ing.nombre,
              unidad,
              tipo: 'cero',
              texto: 'se queda sin cantidad: no entra en lo pautado',
            });
            continue;
          }

          const porPorcion = food ? gramosPorIntercambio(food) : undefined;
          if (!porPorcion || porPorcion <= 0) continue;

          const porciones = gramos / porPorcion;
          const techo = TECHOS[(food?.grupo ?? ing.grupo) as keyof typeof EXCHANGE_GROUPS];

          if (porciones < MITAD) {
            avisos.push({
              ingredienteId: ing.id,
              nombre: ing.nombre,
              gramos,
              unidad,
              porPorcion,
              tipo: 'ridicula',
              texto: `${comoNumero(gramos)} ${unidad} · menos de media porción (una son ${comoNumero(porPorcion)} ${unidad})`,
            });
          } else if (techo && gramos > techo) {
            avisos.push({
              ingredienteId: ing.id,
              nombre: ing.nombre,
              gramos,
              unidad,
              porPorcion,
              tipo: 'desproporcionada',
              texto: `${comoNumero(gramos)} ${unidad} en un solo plato · ${comoNumero(Math.round(porciones * 10) / 10)} porciones`,
            });
          }
        }

        if (avisos.length) {
          salida.push({
            dayTypeId: dayType.id,
            dayTypeNombre: dayType.nombre,
            mealId: meal.id,
            mealNombre: meal.nombre,
            recetaId,
            recetaNombre: receta.nombre,
            avisos,
          });
        }
      }
    }
  }

  return salida;
}

/**
 * AGRUPADOS COMO SE MONTA EL PLAN
 *
 * Por tipo de día: primero el día de entreno con sus platos, luego el de
 * descanso. Es el orden en el que ella tiene la cabeza al repasar, y además
 * los gramos que va a corregir son de ese tipo de día — corregir saltando de
 * un día a otro y volviendo es justo lo que cansa.
 */
export interface DiaQueMirar {
  dayTypeId: string;
  dayTypeNombre: string;
  platos: PlatoQueMirar[];
}

export function porTipoDeDia(lista: PlatoQueMirar[]): DiaQueMirar[] {
  const out: DiaQueMirar[] = [];
  for (const p of lista) {
    let dia = out.find((d) => d.dayTypeId === p.dayTypeId);
    if (!dia) {
      dia = { dayTypeId: p.dayTypeId, dayTypeNombre: p.dayTypeNombre, platos: [] };
      out.push(dia);
    }
    dia.platos.push(p);
  }
  return out;
}

/** Cuántos platos hay que mirar, para el rótulo de la tarjeta. */
export function cuantosPlatos(lista: PlatoQueMirar[]): string {
  return lista.length === 1 ? '1 plato que mirar' : `${lista.length} platos que mirar`;
}
