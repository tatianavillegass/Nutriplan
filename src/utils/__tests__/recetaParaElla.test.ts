import { describe, it, expect } from 'vitest';
import {
  recetaParaElla,
  recetarioParaElla,
  estaRetocada,
  dondeSeNombra,
  comoSeDice,
} from '../recetaParaElla';
import type { Plan } from '../../types/plan';
import type { Receta } from '../../types/recipe';

/**
 * LA RECETA, CONTADA PARA ELLA
 *
 * «En el arroz al wok no come pimiento: le quito el pimiento de los
 * ingredientes y del procedimiento, y si en el título tiene algo alusivo al
 * pimiento se lo quito también.»
 */

const WOK = {
  id: 'rc_wok',
  nombre: 'Arroz al wok con pollo y pimiento',
  categorias: ['comida'],
  tags: [],
  base: {},
  ingredientes: [],
  preparacion:
    'Corta el pimiento en tiras.\nSaltea el pollo con el pimiento dos minutos.\nAñade el arroz y remueve.',
  notas: '',
  createdAt: '',
  updatedAt: '',
} as unknown as Receta;

const plan = (retocadas?: Plan['recetasRetocadas']): Plan =>
  ({ id: 'p1', clientId: 'c1', fase: 1, dayTypes: [], recetasRetocadas: retocadas }) as unknown as Plan;

describe('El retoque de una receta', () => {
  it('cambia el nombre y los pasos sin tocar el banco', () => {
    const p = plan({
      rc_wok: { nombre: 'Arroz al wok con pollo', preparacion: 'Saltea el pollo.\nAñade el arroz.' },
    });
    const suya = recetaParaElla(p, WOK);

    expect(suya.nombre).toBe('Arroz al wok con pollo');
    expect(suya.preparacion).not.toMatch(/pimiento/);
    /* El del banco sigue con su pimiento para todas las demás. */
    expect(WOK.nombre).toMatch(/pimiento/);
  });

  it('se puede retocar sólo el nombre y dejar los pasos', () => {
    const suya = recetaParaElla(plan({ rc_wok: { nombre: 'Arroz al wok' } }), WOK);
    expect(suya.nombre).toBe('Arroz al wok');
    expect(suya.preparacion).toBe(WOK.preparacion);
  });

  it('y sin retoque, la receta es la misma de siempre', () => {
    expect(recetaParaElla(plan(), WOK)).toBe(WOK);
    expect(recetaParaElla(plan({ rc_wok: { nombre: '  ' } }), WOK)).toBe(WOK);
  });

  /* Se pasa el banco entero una vez y de ahí para abajo nadie se acuerda. */
  it('el banco entero se cuenta de una pasada', () => {
    const otra = { ...WOK, id: 'rc_otra', nombre: 'Otra' } as Receta;
    const p = plan({ rc_wok: { nombre: 'Arroz al wok con pollo' } });
    const banco = recetarioParaElla(p, [WOK, otra]);

    expect(banco[0].nombre).toBe('Arroz al wok con pollo');
    expect(banco[1].nombre).toBe('Otra');
  });

  /* Para poder decirlo en la ficha: perder el retoque en silencio sería
     devolverle el pimiento sin que nadie se entere. */
  it('se sabe cuál está retocada', () => {
    expect(estaRetocada(plan({ rc_wok: { nombre: 'X' } }), 'rc_wok')).toBe(true);
    expect(estaRetocada(plan({ rc_wok: { nombre: '' } }), 'rc_wok')).toBe(false);
    expect(estaRetocada(plan(), 'rc_wok')).toBe(false);
  });
});

/**
 * DÓNDE SE NOMBRA LO QUE SE HA QUITADO
 *
 * La app no reescribe sola: «saltea el pollo con el pimiento» borrado entero
 * se lleva el pollo. Lo que hace es no dejar que se te pase.
 */
describe('Al quitar un ingrediente', () => {
  it('dice si sale en el nombre y en qué pasos', () => {
    const d = dondeSeNombra(WOK, 'Pimiento rojo');
    expect(d.enElNombre).toBe(true);
    expect(d.pasos).toEqual([1, 2]);
    expect(comoSeDice(d)).toBe('el nombre y 2 pasos');
  });

  it('reconoce el plural y las tildes', () => {
    const r = {
      ...WOK,
      nombre: 'Salteado de pimientos',
      preparacion: 'Añade los pimientos al final.',
    } as Receta;
    const d = dondeSeNombra(r, 'Pimiento');
    expect(d.enElNombre).toBe(true);
    expect(d.pasos).toEqual([1]);
  });

  it('y si no se nombra, no dice nada', () => {
    const d = dondeSeNombra(WOK, 'Calabacín');
    expect(d.enElNombre).toBe(false);
    expect(d.pasos).toEqual([]);
    expect(comoSeDice(d)).toBe('');
  });

  /*
   * Por palabra entera, nunca por trozos. Es la misma lección que «sal» y
   * «salmón»: un aviso absurdo hace que se dejen de mirar todos.
   */
  it('no confunde una palabra con otra que la contiene', () => {
    const r = {
      ...WOK,
      nombre: 'Ensalada de salmón',
      preparacion: 'Añade sal al gusto.',
    } as Receta;
    expect(dondeSeNombra(r, 'Sal').enElNombre).toBe(false);
    expect(dondeSeNombra(r, 'Salmón crudo').enElNombre).toBe(true);
  });

  /* «De», «con», «rojo»: buscarlas encuentra cualquier frase. */
  it('no se dispara con las palabras de relleno del nombre', () => {
    expect(dondeSeNombra(WOK, 'de la casa').enElNombre).toBe(false);
  });

  it('un solo paso se dice en singular', () => {
    expect(comoSeDice({ enElNombre: false, pasos: [2] })).toBe('el paso 2');
  });
});
