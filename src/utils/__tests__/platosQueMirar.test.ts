import { describe, it, expect } from 'vitest';
import { platosQueMirar, porTipoDeDia, cuantosPlatos } from '../platosQueMirar';
import { FOOD_CATALOG } from '../../data/foodCatalog';
import type { Plan, DayType, Meal } from '../../types/plan';
import type { Receta } from '../../types/recipe';

/**
 * LOS PLATOS QUE HAY QUE MIRAR
 *
 * «Me estoy tomando mucho tiempo corrigiendo las recetas en la entrega… y me
 * toca repasar todas las recetas de cada tipo de día.» Lo que le cuesta el
 * tiempo no es corregir: es **buscar**. Esto busca por ella, y no toca nada.
 */

const F = (nombre: string) => FOOD_CATALOG.find((f) => f.nombre === nombre)!;

const COMIDA: Meal = { id: 'comida', nombre: 'Comida', slot: 'comida', orden: 3 };

const ing = (nombre: string, cantidad: number) => {
  const f = F(nombre);
  return {
    id: `i-${f.id}`,
    nombre,
    foodId: f.id,
    cantidad_base: cantidad,
    unidad: f.unidad ?? 'g',
    grupo: f.grupo,
    escalable: true,
    opcional: false,
  };
};

const receta = (nombre: string, ingredientes: ReturnType<typeof ing>[]): Receta =>
  ({
    id: `rc-${nombre}`,
    nombre,
    categorias: ['comida'],
    tags: [],
    base: {},
    ingredientes,
    preparacion: '',
    notas: '',
    createdAt: '',
    updatedAt: '',
  }) as unknown as Receta;

const dia = (id: string, nombre: string, grid: Record<string, number>): DayType =>
  ({
    id,
    nombre,
    proteinaGkg: 2,
    hcGkg: 3,
    meals: [COMIDA],
    grid: { comida: grid },
    notas: {},
  }) as unknown as DayType;

const plan = (dayTypes: DayType[], recetas: Receta[]): Plan =>
  ({
    id: 'p1',
    clientId: 'c1',
    fase: 1,
    dayTypes,
    recetasAsignadas: { comida: recetas.map((r) => r.id) },
  }) as unknown as Plan;

describe('Una cantidad que no se puede ni pesar', () => {
  /* Aguacate: una porción son 35 g. Con 0,1 grasas pautadas salen 3 g. */
  const tostada = receta('Tostada con aguacate', [
    ing('Pan blanco molde', 30),
    ing('Aguacate', 35),
  ]);

  it('sale en la lista', () => {
    const p = plan([dia('dt', 'Día base', { almidones: 1, grasas: 0.1 })], [tostada]);
    const lista = platosQueMirar(p, [tostada], FOOD_CATALOG);
    expect(lista).toHaveLength(1);
    expect(lista[0].avisos.map((a) => a.nombre)).toContain('Aguacate');
  });

  it('con el motivo escrito para leerlo de un vistazo', () => {
    const p = plan([dia('dt', 'Día base', { almidones: 1, grasas: 0.1 })], [tostada]);
    const aviso = platosQueMirar(p, [tostada], FOOD_CATALOG)[0].avisos[0];
    expect(aviso.tipo).toBe('ridicula');
    expect(aviso.texto).toMatch(/menos de media porción/);
    expect(aviso.texto).toMatch(/una son 35 g/);
  });

  /* Con la grasa entera el aguacate sale a 35 g y no hay nada que mirar. */
  it('y cuando la cantidad es normal, no molesta', () => {
    const p = plan([dia('dt', 'Día base', { almidones: 1, grasas: 1 })], [tostada]);
    expect(platosQueMirar(p, [tostada], FOOD_CATALOG)).toHaveLength(0);
  });
});

/**
 * EL PRIMER CRITERIO ERA FALSO, Y ESTE TEST ESTÁ PARA QUE NO VUELVA
 *
 * Avisar por «cuatro porciones o más del mismo ingrediente» llenaba la lista
 * de platos sanos: una porción de proteína son 30 g, así que 150 g de pollo
 * —una comida normal— salían como problema. Lo que cuenta son los gramos que
 * caben en un plato, y eso depende del grupo.
 */
describe('Cuántos gramos son demasiados', () => {
  const pollo = receta('Pollo al horno', [ing('Pechuga de pollo cruda', 30)]);

  it('150 g de pollo son una comida, no un aviso', () => {
    const p = plan([dia('dt', 'Día base', { proteicos_magros: 5 })], [pollo]);
    expect(platosQueMirar(p, [pollo], FOOD_CATALOG)).toHaveLength(0);
  });

  it('medio kilo sí', () => {
    const p = plan([dia('dt', 'Día base', { proteicos_magros: 17 })], [pollo]);
    const lista = platosQueMirar(p, [pollo], FOOD_CATALOG);
    expect(lista).toHaveLength(1);
    expect(lista[0].avisos[0].tipo).toBe('desproporcionada');
  });

  /* El techo es por grupo: lo que en pollo es normal, en aceite no. */
  it('y el techo del aceite no es el del pollo', () => {
    const aliño = receta('Aliño', [ing('Aceite de oliva virgen extra', 5)]);
    const p = plan([dia('dt', 'Día base', { grasas: 15 })], [aliño]);
    expect(platosQueMirar(p, [aliño], FOOD_CATALOG)[0].avisos[0].tipo).toBe('desproporcionada');
  });
});

describe('Lo que va al gusto', () => {
  it('no se juzga: la verdura no tiene cantidad que mirar', () => {
    const ensalada = receta('Ensalada', [
      ing('Pechuga de pollo cruda', 30),
      { ...ing('Pechuga de pollo cruda', 1), id: 'i-lechuga', nombre: 'Lechuga', foodId: undefined, grupo: 'verduras', cantidad_base: null } as never,
    ]);
    const p = plan([dia('dt', 'Día base', { proteicos_magros: 3 })], [ensalada]);
    expect(platosQueMirar(p, [ensalada], FOOD_CATALOG)).toHaveLength(0);
  });
});

describe('La lista, agrupada como se monta el plan', () => {
  const tostada = receta('Tostada con aguacate', [
    ing('Pan blanco molde', 30),
    ing('Aguacate', 35),
  ]);
  const dos = plan(
    [
      dia('dt1', 'Día entreno', { almidones: 1, grasas: 0.1 }),
      dia('dt2', 'Día descanso', { almidones: 1, grasas: 0.1 }),
    ],
    [tostada],
  );

  it('un plato roto en dos tipos de día son dos correcciones', () => {
    expect(platosQueMirar(dos, [tostada], FOOD_CATALOG)).toHaveLength(2);
  });

  it('pero se leen agrupadas por tipo de día', () => {
    const dias = porTipoDeDia(platosQueMirar(dos, [tostada], FOOD_CATALOG));
    expect(dias.map((d) => d.dayTypeNombre)).toEqual(['Día entreno', 'Día descanso']);
    expect(dias[0].platos).toHaveLength(1);
  });

  it('y el rótulo cuenta en castellano', () => {
    expect(cuantosPlatos([])).toBe('0 platos que mirar');
    expect(cuantosPlatos(platosQueMirar(dos, [tostada], FOOD_CATALOG))).toBe('2 platos que mirar');
  });
});

/**
 * LO QUE ELLA YA HA CORREGIDO NO ES UN FALLO
 *
 * Si vuelve a salir en la lista después de arreglarlo, la lista deja de
 * servir: ya no se sabe qué queda por mirar.
 */
describe('Un gramaje escrito a mano', () => {
  it('no vuelve a aparecer', () => {
    const tostada = receta('Tostada con aguacate', [
      ing('Pan blanco molde', 30),
      ing('Aguacate', 35),
    ]);
    const base = dia('dt', 'Día base', { almidones: 1, grasas: 0.1 });
    const conAjuste = {
      ...base,
      ajustesReceta: { comida: { [tostada.id]: { [`i-${F('Aguacate').id}`]: 35 } } },
    } as unknown as DayType;

    const p = plan([conAjuste], [tostada]);
    expect(platosQueMirar(p, [tostada], FOOD_CATALOG)).toHaveLength(0);
  });
});
