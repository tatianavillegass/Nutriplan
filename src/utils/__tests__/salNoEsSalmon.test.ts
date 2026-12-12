import { describe, it, expect } from 'vitest';
import { evaluarReceta } from '../restrictions';
import type { Alimento } from '../../types/food';
import type { Receta } from '../../types/recipe';
import type { Client } from '../../types/client';

/**
 * «¿POR QUÉ ME DICE QUE LA HAMBURGUESA DE POLLO TIENE PESCADO?»
 *
 * Planificando a Valeria Guevara le salían platos bloqueados con motivos
 * imposibles: una hamburguesa de pollo «tiene pescado». El plato no lleva
 * pescado; lleva **sal**.
 *
 * Los ingredientes que no están enlazados al catálogo se buscan por nombre,
 * y esa búsqueda estaba pensada para *elegir* un alimento parecido: con que
 * el nombre empiece igual, valía. «Salmón crudo» empieza por «sal», así que
 * cualquier receta con sal heredaba el alérgeno del salmón.
 *
 * Avisar de más no es lo prudente aquí: un bloqueo que no se cree hace que
 * dejen de mirarse todos los demás.
 */

const SALMON: Alimento = {
  id: 'a-salmon',
  nombre: 'Salmón crudo',
  grupo: 'proteicos_grasos',
  medida_casera: '100 g',
  gramos: 100,
  intercambios: 1,
  nutrientes: { kcal: 208, hc: 0, proteina: 20, grasa: 13 },
  comidas_sugeridas: ['cena'],
  alergenos: ['pescado'],
  apto: [],
};

const POLLO: Alimento = {
  ...SALMON,
  id: 'a-pollo',
  nombre: 'Pollo picado',
  grupo: 'proteicos_magros',
  gramos: 30,
  nutrientes: { kcal: 165, hc: 0, proteina: 23, grasa: 2 },
  alergenos: [],
};

const PIMIENTO: Alimento = {
  ...POLLO,
  id: 'a-pimiento',
  nombre: 'Pimiento rojo',
  grupo: 'verduras',
  alergenos: [],
};

const FOODS = [SALMON, POLLO, PIMIENTO];

const ing = (nombre: string, grupo: string, foodId?: string) => ({
  id: `i-${nombre}`,
  nombre,
  foodId,
  cantidad_base: 100,
  unidad: 'g',
  grupo,
  escalable: true,
  opcional: false,
});

const receta = (ingredientes: ReturnType<typeof ing>[]): Receta =>
  ({
    id: 'rc',
    nombre: 'Hamburguesa de pollo',
    categorias: ['comida'],
    tags: [],
    base: { proteicos_magros: 2 },
    ingredientes,
    preparacion: '',
    notas: '',
    createdAt: '',
    updatedAt: '',
  }) as unknown as Receta;

/** No come pescado. */
const VALERIA = {
  patologias: [],
  alergias: ['pescado'],
  aversiones: [],
} as unknown as Pick<Client, 'patologias' | 'alergias' | 'aversiones'>;

describe('Una hamburguesa de pollo con sal', () => {
  const plato = receta([ing('Pollo picado', 'proteicos_magros', POLLO.id), ing('Sal', 'condimento')]);

  it('no se bloquea por pescado', () => {
    const ev = evaluarReceta(plato, VALERIA, FOODS);
    expect(ev.bloqueado).toBe(false);
  });

  it('y no inventa el motivo', () => {
    const ev = evaluarReceta(plato, VALERIA, FOODS);
    expect(ev.motivos.join(' ').toLowerCase()).not.toContain('pescado');
  });
});

/**
 * LO QUE SÍ TIENE QUE SEGUIR CAZANDO
 *
 * Buscar por nombre existe porque hay muchísimos ingredientes escritos a mano.
 * «Pimiento rojo» escrito tal cual, o «Salmón crudo», tienen que seguir
 * encontrándose: lo que se ha quitado es el parecido a medias.
 */
describe('Lo que sigue encontrando por nombre', () => {
  it('el salmón escrito a mano, sin enlazar, sigue bloqueando', () => {
    const plato = receta([ing('Salmón crudo', 'proteicos_grasos')]);
    const ev = evaluarReceta(plato, VALERIA, FOODS);
    expect(ev.bloqueado).toBe(true);
  });

  it('una palabra entera basta: «salmón» encuentra «Salmón crudo»', () => {
    const plato = receta([ing('Salmón', 'proteicos_grasos')]);
    expect(evaluarReceta(plato, VALERIA, FOODS).bloqueado).toBe(true);
  });

  it('pero «sal» no es ninguna palabra de «Salmón crudo»', () => {
    const plato = receta([ing('Sal', 'proteicos_grasos')]);
    expect(evaluarReceta(plato, VALERIA, FOODS).bloqueado).toBe(false);
  });

  it('y tampoco al revés: «pescado» en la aversión no pilla cualquier cosa', () => {
    const sinPimiento = {
      patologias: [],
      alergias: [],
      aversiones: [PIMIENTO.id],
    } as unknown as Pick<Client, 'patologias' | 'alergias' | 'aversiones'>;
    const plato = receta([ing('Pimiento rojo', 'verduras')]);
    expect(evaluarReceta(plato, sinPimiento, FOODS).bloqueado).toBe(true);
  });
});
