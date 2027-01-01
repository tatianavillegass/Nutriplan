import { describe, it, expect } from 'vitest';
import { loQueToca, loQueFalta, loQueSobra } from '../miPlato';
import { FOOD_CATALOG } from '../../data/foodCatalog';
import type { DayType, Meal } from '../../types/plan';

/**
 * CREA TU PLATO
 *
 * «Que ellos se puedan crear su plato con una guía de cuánto pueden incluir de
 * cada ingrediente, pero que puedan poner la cantidad que quieran. Cuando
 * pongan la cantidad, que aparezca cuánto les falta para llegar a su
 * requerimiento y cómo podrían completarlo.»
 *
 * El orden importa: primero lo que le tocaría, después lo suyo, y sólo al
 * final la consecuencia. Nunca un «no puedes».
 */

const F = (n: string) => FOOD_CATALOG.find((f) => f.nombre === n)!;
const POLLO = F('Pechuga de pollo cruda');
const ARROZ = F('Arroz blanco crudo');
const ACEITE = F('Aceite de oliva virgen extra');

const COMIDA: Meal = { id: 'comida', nombre: 'Comida', slot: 'comida', orden: 3 };
const MERIENDA: Meal = { id: 'merienda', nombre: 'Merienda', slot: 'merienda', orden: 4 };
const CENA: Meal = { id: 'cena', nombre: 'Cena', slot: 'cena', orden: 5 };

const DIA = {
  id: 'dt',
  nombre: 'Día base',
  meals: [COMIDA, MERIENDA, CENA],
  grid: {
    comida: { proteicos_magros: 4, almidones: 3, grasas: 1 },
    merienda: { proteicos_magros: 1 },
    cena: { proteicos_magros: 4, almidones: 2 },
  },
  despensa: {
    comida: { seleccion: [POLLO.id, ARROZ.id, ACEITE.id, F('Pan blanco molde').id] },
  },
  notas: {},
} as unknown as DayType;

/**
 * Lo marcado, ya agregado por subgrupo: comida → subgrupo → porciones. Es lo
 * que devuelve `seleccionPorGrupo` y lo que consume el presupuesto del día.
 */
const nada = {};
const marcado = (mealId: string, grupo: string, n: number) => ({ [mealId]: { [grupo]: n } });

describe('Lo que le tocaría antes de decidir', () => {
  it('lo dice en gramos de ese alimento y en porciones', () => {
    const t = loQueToca(DIA, COMIDA, nada, POLLO)!;
    /* 9 porciones en el día: 4 de la comida, 1 de la merienda y 4 de la cena. */
    expect(t.porciones).toBe(9);
    expect(t.gramos).toBe(270);
    expect(t.texto).toBe('270 g · 9 porciones');
  });

  /* Para que la cuenta se entienda, no sólo se obedezca. */
  it('y explica cuánto es una porción', () => {
    expect(loQueToca(DIA, COMIDA, nada, ARROZ)!.laPorcion).toBe('1 porción = 18 g · 1/4 taza');
  });

  /*
   * El día es la unidad en fase 3. Quien desayuna poco tiene más cena, y
   * contárselo por comida le haría creer que ha perdido lo que no usó.
   */
  it('cuenta lo que queda del día entero, no sólo de esa comida', () => {
    const conPollo = marcado('comida', 'proteicos_magros', 4);
    expect(loQueToca(DIA, COMIDA, conPollo, POLLO)!.porciones).toBe(5);
  });

  it('y si ya no queda nada, cero y no un número negativo', () => {
    const pasada = marcado('comida', 'proteicos_magros', 12);
    expect(loQueToca(DIA, COMIDA, pasada, POLLO)!.porciones).toBe(0);
  });
});

describe('Lo que falta y con qué se completa', () => {
  it('dice el grupo, cuánto falta y de qué manera taparlo', () => {
    const falta = loQueFalta(DIA, COMIDA, nada, FOOD_CATALOG);
    const almidon = falta.find((f) => f.grupo === 'almidones')!;

    expect(almidon.porciones).toBe(5);
    expect(almidon.opciones.map((o) => o.nombre)).toContain('Arroz blanco crudo');
  });

  /* En gramos y en medida casera: cuál sirve depende de si tiene báscula. */
  it('con la cantidad escrita como se sirve', () => {
    const falta = loQueFalta(DIA, COMIDA, nada, FOOD_CATALOG);
    const arroz = falta
      .find((f) => f.grupo === 'almidones')!
      .opciones.find((o) => o.foodId === ARROZ.id)!;

    expect(arroz.gramos).toBe(90);
    expect(arroz.texto).toMatch(/90 g · 1 1\/4 tazas/);
  });

  /*
   * De su despensa y no del catálogo entero: lo que sale es el criterio de su
   * nutricionista, que es lo que convierte esto en enseñar.
   */
  it('sólo con lo que su nutricionista le dejó puesto', () => {
    const falta = loQueFalta(DIA, COMIDA, nada, FOOD_CATALOG);
    const nombres = falta.flatMap((f) => f.opciones.map((o) => o.nombre));
    expect(nombres).not.toContain('Quinoa cruda');
  });

  it('y lo que ya está cubierto no se menciona', () => {
    const lleno = marcado('comida', 'grasas', 1);
    const falta = loQueFalta(DIA, COMIDA, lleno, FOOD_CATALOG);
    expect(falta.map((f) => f.grupo)).not.toContain('grasas');
  });
});

/**
 * PASARSE NO ES UN ERROR QUE HAYA QUE IMPEDIR
 *
 * Es lo que pasa cuando alguien come de verdad. Lo que la app puede hacer es
 * enseñar la salida, que es justo la cuenta que se quiere que aprendan.
 */
describe('Lo que sobra y de dónde sacarlo', () => {
  /* 12 proteicos marcados donde el día pauta 9: dos de más… y algo más. */
  const pasada = marcado('comida', 'proteicos_magros', 11);

  it('dice cuánto se ha pasado', () => {
    const sobra = loQueSobra(DIA, COMIDA, pasada)[0];
    expect(sobra.grupo).toBe('proteicos_magros');
    expect(sobra.porciones).toBe(2);
  });

  it('y de qué comidas se puede sacar, con lo que les quedaría', () => {
    const sobra = loQueSobra(DIA, COMIDA, pasada)[0];
    expect(sobra.deDonde.map((d) => d.nombre)).toEqual(['Merienda', 'Cena']);
    expect(sobra.deDonde.find((d) => d.mealId === 'cena')!.quedaria).toBe(2);
  });

  /* Recortar una comida que ya se comió no es compensar: es reescribir el día. */
  it('nunca de una comida ya hecha', () => {
    const sobra = loQueSobra(DIA, COMIDA, pasada, ['merienda'])[0];
    expect(sobra.deDonde.map((d) => d.mealId)).toEqual(['cena']);
  });

  /* Ni hacia atrás: el desayuno ya pasó. */
  it('ni de una comida anterior', () => {
    const enLaCena = marcado('cena', 'proteicos_magros', 11);
    const sobra = loQueSobra(DIA, CENA, enLaCena)[0];
    expect(sobra.deDonde).toEqual([]);
  });

  /*
   * Y si no hay de dónde, no se inventa nada: el día se pasó y ya está. Un día
   * así existe y la app no tiene por qué arreglarlo.
   */
  it('sin nada por delante, lo dice igual pero sin salidas', () => {
    const enLaCena = marcado('cena', 'proteicos_magros', 11);
    const sobra = loQueSobra(DIA, CENA, enLaCena)[0];
    expect(sobra.porciones).toBeGreaterThan(0);
    expect(sobra.deDonde).toHaveLength(0);
  });

  it('y cuando no se ha pasado, no dice nada', () => {
    expect(loQueSobra(DIA, COMIDA, nada)).toEqual([]);
  });
});
