import type { Alimento } from '../types/food';
import type { DayType, Meal } from '../types/plan';
import type { ExchangeGroupId } from '../data/exchangeGroups';
import { EXCHANGE_GROUPS } from '../data/exchangeGroups';
import { balanceSubgrupo, type SeleccionGrupos } from './dailyBudget';
import { alimentosDeComida } from './pantry';
import { gramosPorIntercambio } from './recipeComposition';
import { comoSeSirve } from './medidaCasera';

/**
 * CREA TU PLATO
 * =============
 * «Las personas que tengo en fase 3 no entienden muy bien el formato… quiero
 * un formato en el que ellos se puedan crear su plato con una guía de cuánto
 * pueden incluir de cada ingrediente, pero que ellos puedan poner la cantidad
 * que quieran. Cuando pongan la cantidad, que aparezca cuánto les falta para
 * llegar a su requerimiento y cómo podrían completarlo.»
 *
 * La idea de la fase 3 es que tengan flexibilidad **y aprendan cantidades**.
 * Las dos cosas a la vez se consiguen con un orden muy concreto:
 *
 *   1. Antes de decidir, ve **lo que le tocaría** (`loQueTeToca`).
 *   2. Pone **lo suyo**, que puede no ser eso.
 *   3. Después ve **la consecuencia** y la salida: lo que falta y con qué se
 *      completa (`comoCompletar`), o de dónde sale lo que se ha pasado
 *      (`deDondeQuitarlo`).
 *
 * Nunca al revés, y nunca un «no puedes». Una app que prohíbe no enseña: la
 * persona aprende a esquivarla, no a comer.
 *
 * Las cuentas no se rehacen aquí: `balanceSubgrupo` ya sabe lo que queda del
 * día en cada subgrupo, y la despensa ya sabe qué le dejó puesto su
 * nutricionista. Esto es el hilo que las une.
 */

/** Lo que le tocaría de ese alimento con lo que le queda del día. */
export interface LoQueToca {
  /** Porciones que le quedan de ese subgrupo. Nunca negativo. */
  porciones: number;
  /** Esas porciones en gramos de ese alimento. */
  gramos: number;
  /** «120 g · 4 porciones». */
  texto: string;
  /** «1 porción = 1/4 taza · 18 g», para que la cuenta se entienda. */
  laPorcion: string;
}

const redondo = (n: number) => Math.round(n * 10) / 10;

/** Los gramos se escriben enteros: media báscula no existe. */
const enGramos = (n: number) => (n >= 10 ? Math.round(n) : Math.round(n * 2) / 2);

function porciones(n: number): string {
  const r = redondo(n);
  return `${r} ${r === 1 ? 'porción' : 'porciones'}`;
}

export function loQueToca(
  dayType: DayType,
  meal: Meal,
  seleccion: SeleccionGrupos,
  food: Alimento,
): LoQueToca | undefined {
  const grupo = food.grupo as ExchangeGroupId;
  if (!grupo || !EXCHANGE_GROUPS[grupo]) return undefined;

  const porPorcion = gramosPorIntercambio(food);
  if (!porPorcion || porPorcion <= 0) return undefined;

  /*
   * Lo que queda **del día** y no de la comida: en fase 3 el día es la unidad.
   * Quien desayuna poco tiene más cena, y decírselo por comida le haría creer
   * que ha perdido lo que no usó por la mañana.
   */
  const b = balanceSubgrupo(dayType, meal, grupo, seleccion);
  const quedan = Math.max(0, redondo(b.restanteDia));
  const gramos = enGramos(quedan * porPorcion);
  const unidad = food.unidad ?? 'g';

  return {
    porciones: quedan,
    gramos,
    texto: `${gramos} ${unidad} · ${porciones(quedan)}`,
    laPorcion: `1 porción = ${comoSeSirve(porPorcion, unidad, food)}`,
  };
}

/** Una manera de tapar lo que falta. */
export interface ConQueCompletar {
  foodId: string;
  nombre: string;
  gramos: number;
  unidad: string;
  /** «18 g · 1/4 taza de arroz blanco crudo». */
  texto: string;
}

export interface LoQueFalta {
  grupo: ExchangeGroupId;
  nombre: string;
  /** Porciones que faltan del día, ya redondeadas. */
  porciones: number;
  /** Con qué taparlo, de lo que su nutricionista le dejó puesto. */
  opciones: ConQueCompletar[];
}

/** Por debajo de esto no se avisa: media porción es el escalón de la app. */
const MIGAJA = 0.4;

/** Cuántas maneras se ofrecen. Tres caben en el móvil y no son una lista. */
const CUANTAS = 3;

/**
 * LO QUE FALTA, Y CON QUÉ SE COMPLETA
 * ===================================
 * «Agrega algún proteico magro, por ejemplo 100 g de claras de huevo.»
 *
 * Las opciones salen de **su despensa** —lo que su nutricionista le dejó
 * marcado para esa comida— y no del catálogo entero. Es lo que convierte esto
 * en enseñar y no en un buscador: lo que sale es el criterio de ella, no
 * trescientos alimentos ordenados alfabéticamente.
 */
export function loQueFalta(
  dayType: DayType,
  meal: Meal,
  seleccion: SeleccionGrupos,
  foods: Alimento[],
): LoQueFalta[] {
  const despensa = alimentosDeComida(dayType, meal, foods);
  const salida: LoQueFalta[] = [];

  for (const grupo of Object.keys(dayType.grid[meal.id] ?? {}) as ExchangeGroupId[]) {
    const info = EXCHANGE_GROUPS[grupo];
    if (!info || info.ilimitado) continue;

    const b = balanceSubgrupo(dayType, meal, grupo, seleccion);
    const falta = redondo(b.restanteDia);
    if (falta < MIGAJA) continue;

    const opciones = despensa
      .filter((f) => f.grupo === grupo)
      .map((f): ConQueCompletar | undefined => {
        const porPorcion = gramosPorIntercambio(f);
        if (!porPorcion || porPorcion <= 0) return undefined;
        const gramos = enGramos(falta * porPorcion);
        const unidad = f.unidad ?? 'g';
        return {
          foodId: f.id,
          nombre: f.nombre,
          gramos,
          unidad,
          texto: `${comoSeSirve(gramos, unidad, f)} de ${f.nombre.toLowerCase()}`,
        };
      })
      .filter(Boolean)
      .slice(0, CUANTAS) as ConQueCompletar[];

    salida.push({ grupo, nombre: info.nombre, porciones: falta, opciones });
  }

  return salida;
}

/** Una comida de la que se puede sacar lo que sobra. */
export interface DeDonde {
  mealId: string;
  nombre: string;
  /** Lo que tiene pautado de ese grupo hoy. */
  pautado: number;
  /** Lo que le quedaría después de quitarle lo que sobra. */
  quedaria: number;
}

export interface LoQueSobra {
  grupo: ExchangeGroupId;
  nombre: string;
  /** Porciones de más, en positivo. */
  porciones: number;
  /** De qué comidas se puede sacar. Vacío = no hay de dónde. */
  deDonde: DeDonde[];
}

/**
 * DE DÓNDE SALE LO QUE SE HA PASADO
 * =================================
 * Pasarse no es un error que haya que impedir: es lo que pasa cuando alguien
 * come de verdad. Lo que la app puede hacer es enseñar la salida — «te has
 * pasado 2 proteínas, ¿las quitamos de la cena?»— que es exactamente la cuenta
 * que se quiere que aprendan a hacer solos.
 *
 * **Sólo hacia adelante y sólo lo que no está hecho.** Recortarle una comida
 * que ya se ha comido no es compensar: es reescribirle el día. Y si no queda
 * ninguna por delante —se ha pasado en la cena— no se inventa nada: el día se
 * pasó y ya está. Un día así existe.
 */
export function loQueSobra(
  dayType: DayType,
  meal: Meal,
  seleccion: SeleccionGrupos,
  /** Comidas ya marcadas como hechas: de ésas no se saca nada. */
  hechas: string[] = [],
): LoQueSobra[] {
  const orden = [...dayType.meals].sort((a, b) => a.orden - b.orden);
  const aqui = orden.findIndex((m) => m.id === meal.id);
  const porDelante = aqui < 0 ? [] : orden.slice(aqui + 1).filter((m) => !hechas.includes(m.id));

  const salida: LoQueSobra[] = [];

  for (const grupo of Object.keys(dayType.grid[meal.id] ?? {}) as ExchangeGroupId[]) {
    const info = EXCHANGE_GROUPS[grupo];
    if (!info || info.ilimitado) continue;

    const b = balanceSubgrupo(dayType, meal, grupo, seleccion);
    const sobra = redondo(-b.restanteDia);
    if (sobra < MIGAJA) continue;

    const deDonde = porDelante
      .map((m) => ({
        mealId: m.id,
        nombre: m.nombre,
        pautado: dayType.grid[m.id]?.[grupo] ?? 0,
      }))
      .filter((x) => x.pautado > 0)
      .map((x) => ({ ...x, quedaria: Math.max(0, redondo(x.pautado - sobra)) }));

    salida.push({ grupo, nombre: info.nombre, porciones: sobra, deDonde });
  }

  return salida;
}
