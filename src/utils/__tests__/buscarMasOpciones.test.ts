import { describe, it, expect } from 'vitest';
import { alternativasDe } from '../cambiarAlimento';
import type { Alimento } from '../../types/food';
import type { DayType, Meal } from '../../types/plan';
import type { ItemOpcion } from '../mealOptions';

/**
 * «QUIERO PODER BUSCAR MÁS OPCIONES»
 *
 * «Si no quiero ninguna de las opciones de grasa o de proteína que tengo en el
 * desayuno y quiero incluir otra cosa, quiero poder buscar más opciones.»
 *
 * Estaba decidido al revés: sólo la fruta y la verdura se abrían al catálogo,
 * porque en fase 2 lo que compone la nutricionista es la comida entera y
 * soltarle los veintiséis proteicos magros del catálogo es deshacerla. El
 * motivo seguía siendo bueno; lo que faltaba en la mesa era que **en fase 1
 * eso ya se podía**, así que al avanzar de fase se perdía una libertad que ya
 * tenían. Ahora se abre cuando se pide, y lo suyo sigue yendo primero.
 */

const food = (id: string, nombre: string, grupo: string, gramos: number): Alimento =>
  ({
    id,
    nombre,
    grupo,
    medida_casera: `${gramos} g`,
    gramos,
    intercambios: 1,
    nutrientes: { kcal: 100, hc: 0, proteina: 20, grasa: 2 },
    comidas_sugeridas: [],
    alergenos: [],
    apto: [],
  }) as Alimento;

const POLLO = food('a-pollo', 'Pollo', 'proteicos_magros', 30);
const PAVO = food('a-pavo', 'Pavo', 'proteicos_magros', 30);
const MERLUZA = food('a-merluza', 'Merluza', 'proteicos_magros', 35);
const GAMBAS = food('a-gambas', 'Gambas', 'proteicos_magros', 40);
const AVENA = food('a-avena', 'Avena', 'almidones', 20);
const FOODS = [POLLO, PAVO, MERLUZA, GAMBAS, AVENA];

const DESAYUNO: Meal = { id: 'desayuno', nombre: 'Desayuno', slot: 'desayuno', orden: 1 };

/** Su nutricionista sólo le puso pollo en el desayuno. */
const DIA: DayType = {
  id: 'dt',
  nombre: 'base',
  proteinaGkg: 2,
  hcGkg: 3,
  meals: [DESAYUNO],
  grid: { desayuno: { proteicos_magros: 2 } },
  notas: {},
  despensa: { desayuno: { seleccion: [POLLO.id] } },
} as unknown as DayType;

const ITEM: ItemOpcion = {
  foodId: POLLO.id,
  nombre: 'Pollo',
  grupo: 'proteicos_magros',
  intercambios: 2,
  gramos: 60,
} as ItemOpcion;

describe('Sin pedirlo, como estaba', () => {
  it('sólo se ofrece lo de su despensa', () => {
    const otras = alternativasDe(ITEM, DIA, DESAYUNO, FOODS);
    expect(otras.map((o) => o.foodId)).toEqual([]);
  });
});

describe('Al pedir buscar más', () => {
  const otras = alternativasDe(ITEM, DIA, DESAYUNO, FOODS, undefined, true);

  it('aparece el resto del subgrupo', () => {
    expect(otras.map((o) => o.nombre).sort()).toEqual(['Gambas', 'Merluza', 'Pavo']);
  });

  /* Equivalentes de verdad: las mismas porciones, los gramos rehechos. */
  it('con sus gramos, no con los del pollo', () => {
    const merluza = otras.find((o) => o.foodId === MERLUZA.id)!;
    expect(merluza.intercambios).toBe(2);
    expect(merluza.gramos).toBe(70);
  });

  /* Y sólo de su grupo: un almidón no sustituye a una proteína. */
  it('y nada de otro grupo', () => {
    expect(otras.some((o) => o.foodId === AVENA.id)).toBe(false);
  });

  /*
   * El catálogo que lee su app no viene filtrado por sus alergias, así que
   * sin esto se le ofrecerían gambas a una alérgica al crustáceo.
   */
  it('lo que tiene vetado no se le ofrece', () => {
    const sinGambas = alternativasDe(
      ITEM,
      DIA,
      DESAYUNO,
      FOODS,
      (f) => f.id !== GAMBAS.id,
      true,
    );
    expect(sinGambas.some((o) => o.foodId === GAMBAS.id)).toBe(false);
  });

  /* Lo que ella tachó a mano es una decisión, no un hueco por rellenar. */
  it('ni lo que ella tachó', () => {
    const conTachado = {
      ...DIA,
      despensa: { desayuno: { seleccion: [POLLO.id], excluidos: [PAVO.id] } },
    } as unknown as DayType;
    const r = alternativasDe(ITEM, conTachado, DESAYUNO, FOODS, undefined, true);
    expect(r.some((o) => o.foodId === PAVO.id)).toBe(false);
  });
});
