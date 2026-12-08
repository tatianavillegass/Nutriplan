import { describe, it, expect } from 'vitest';
import { dondeVaLoDelPlato } from '../../types/plan';
import type { Plan } from '../../types/plan';

/**
 * LOS GRAMOS SON DE ESTE DÍA; EL PLATO, DE TODOS
 *
 * «Las recetas siguen sin aparecer los acompañamientos.» Aparecían — pero sólo
 * los días del tipo en el que estaba al ponerlos: los retoques de una receta se
 * guardaban **únicamente en el tipo de día que se está mirando**. Con un plan de
 * día base y día de entreno, eso es la mitad de los días sin el arroz que le
 * puso al pavo, y —peor— con el pimiento que no puede comer de vuelta.
 */

const comida = (id: string, nombre: string) => ({ id, nombre, slot: 'comida', orden: 3 });

const dia = (id: string, nombre: string, meals: ReturnType<typeof comida>[]) =>
  ({ id, nombre, meals, grid: {}, notas: {} }) as unknown as Plan['dayTypes'][number];

describe('Dónde se guarda lo que se le pone al plato', () => {
  /* Lo normal en quien entrena: dos días con la misma comida. */
  const dosDias = {
    dayTypes: [
      dia('base', 'Día base', [comida('comida', 'Comida')]),
      dia('entreno', 'Día de entreno', [comida('comida', 'Comida')]),
    ],
  } as unknown as Plan;

  it('en los dos tipos de día, no sólo en el que estás mirando', () => {
    expect(dondeVaLoDelPlato(dosDias, 'comida').map((x) => x.dayTypeId)).toEqual([
      'base',
      'entreno',
    ]);
  });

  /*
   * Y también cuando la comida del otro día tiene **otra id**: una comida
   * añadida a mano nace con la suya, y lo que las une es el nombre — la misma
   * regla con la que ya se comparten los platos.
   */
  it('aunque la comida del otro día tenga otra id', () => {
    const conOtraId = {
      dayTypes: [
        dia('base', 'Día base', [comida('comida', 'Comida')]),
        dia('entreno', 'Día de entreno', [comida('m_otra', 'Comida')]),
      ],
    } as unknown as Plan;
    const donde = dondeVaLoDelPlato(conOtraId, 'comida');
    expect(donde.find((x) => x.dayTypeId === 'entreno')?.mealIds).toEqual(['m_otra']);
  });

  /* El pre-entreno se llama distinto: lo suyo no se lleva a la comida. */
  it('y no a una comida que se llama de otra manera', () => {
    const conPre = {
      dayTypes: [
        dia('base', 'Día base', [comida('comida', 'Comida')]),
        dia('largo', 'Tirada larga', [comida('m_pre', 'Pre-entreno')]),
      ],
    } as unknown as Plan;
    expect(dondeVaLoDelPlato(conPre, 'comida').map((x) => x.dayTypeId)).toEqual(['base']);
  });

  it('con un solo tipo de día, ése y ya', () => {
    const uno = {
      dayTypes: [dia('base', 'Día base', [comida('comida', 'Comida')])],
    } as unknown as Plan;
    expect(dondeVaLoDelPlato(uno, 'comida')).toEqual([
      { dayTypeId: 'base', mealIds: ['comida'] },
    ]);
  });
});
