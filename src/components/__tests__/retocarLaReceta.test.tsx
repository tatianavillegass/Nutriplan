// @vitest-environment jsdom
import { describe, it, expect, afterEach, vi } from 'vitest';
import { render, screen, cleanup, fireEvent } from '@testing-library/react';
import { AjustarCantidades } from '../phase1/AjustarCantidades';
import { FOOD_CATALOG } from '../../data/foodCatalog';
import type { Receta } from '../../types/recipe';

afterEach(cleanup);

/**
 * «QUIERO PODER CORREGIR EL NOMBRE DE LA RECETA Y EL PROCEDIMIENTO»
 *
 * «En el arroz al wok no come pimiento: le quito el pimiento de los
 * ingredientes y del procedimiento, y si en el título tiene algo alusivo al
 * pimiento se lo quito también.»
 *
 * Quitar el ingrediente ya se podía. Lo que seguía igual era el texto, y una
 * receta que nombra lo que no te vas a comer hace dudar de si el plan es el
 * tuyo.
 */

const POLLO = FOOD_CATALOG.find((f) => f.nombre === 'Pechuga de pollo cruda')!;
const ARROZ = FOOD_CATALOG.find((f) => f.nombre === 'Arroz blanco crudo')!;

const WOK = {
  id: 'rc_wok',
  nombre: 'Arroz al wok con pollo y pimiento',
  categorias: ['comida'],
  tags: [],
  base: {},
  ingredientes: [
    {
      id: 'i-pollo',
      nombre: 'Pechuga de pollo cruda',
      foodId: POLLO.id,
      cantidad_base: 30,
      unidad: 'g',
      grupo: POLLO.grupo,
      escalable: true,
      opcional: false,
    },
    {
      id: 'i-arroz',
      nombre: 'Arroz blanco crudo',
      foodId: ARROZ.id,
      cantidad_base: 18,
      unidad: 'g',
      grupo: ARROZ.grupo,
      escalable: true,
      opcional: false,
    },
    {
      id: 'i-pimiento',
      nombre: 'Pimiento rojo',
      cantidad_base: null,
      unidad: 'al gusto',
      grupo: 'verduras',
      escalable: false,
      opcional: true,
    },
  ],
  preparacion:
    'Corta el pimiento en tiras.\nSaltea el pollo con el pimiento dos minutos.\nAñade el arroz.',
  notas: '',
  createdAt: '',
  updatedAt: '',
} as unknown as Receta;

const pintar = (props: Record<string, unknown> = {}) => {
  const onGuardar = vi.fn();
  render(
    <AjustarCantidades
      receta={WOK}
      requeridos={{ proteicos_magros: 4, almidones: 3 }}
      foods={FOOD_CATALOG}
      ajustes={{}}
      onGuardar={onGuardar}
      onCerrar={() => {}}
      {...props}
    />,
  );
  return onGuardar;
};

const abrirElTexto = () =>
  fireEvent.click(screen.getByText(/Reescribir el nombre y la elaboración/));

describe('Al quitarle un ingrediente a una clienta', () => {
  it('avisa de que sigue saliendo en el nombre y en los pasos', () => {
    pintar({ quitados: ['i-pimiento'] });
    expect(screen.getByText(/sigue en/)).toBeTruthy();
    expect(document.body.textContent).toMatch(/el nombre y 2 pasos/);
  });

  /*
   * No reescribe sola: «saltea el pollo con el pimiento» borrado entero se
   * lleva el pollo por delante.
   */
  it('pero no toca el texto por su cuenta', () => {
    const onGuardar = pintar({ quitados: ['i-pimiento'] });
    fireEvent.click(screen.getByText('Guardar cantidades'));
    const retoque = onGuardar.mock.calls[0][4];
    expect(retoque).toEqual({ nombre: undefined, preparacion: undefined });
  });

  it('y sin nada quitado no molesta', () => {
    pintar();
    expect(screen.queryByText(/sigue en/)).toBeNull();
  });
});

describe('Reescribir la receta para ella', () => {
  it('guarda el nombre y la elaboración nuevos', () => {
    const onGuardar = pintar({ quitados: ['i-pimiento'] });
    abrirElTexto();

    fireEvent.change(screen.getByLabelText('Nombre de la receta para esta clienta'), {
      target: { value: 'Arroz al wok con pollo' },
    });
    fireEvent.change(screen.getByLabelText('Elaboración para esta clienta'), {
      target: { value: 'Saltea el pollo.\nAñade el arroz.' },
    });
    fireEvent.click(screen.getByText('Guardar cantidades'));

    expect(onGuardar.mock.calls[0][4]).toEqual({
      nombre: 'Arroz al wok con pollo',
      preparacion: 'Saltea el pollo.\nAñade el arroz.',
    });
  });

  /* Lo normal es quitar una frase de tres, no inventarse los pasos de cero. */
  it('se puede partir de la del banco', () => {
    pintar({ quitados: ['i-pimiento'] });
    abrirElTexto();

    fireEvent.click(screen.getByText('Partir de la del banco'));

    expect(screen.getByLabelText('Elaboración para esta clienta')).toHaveProperty(
      'value',
      WOK.preparacion,
    );
  });

  /* En blanco = la del banco, para que su receta siga recibiendo cambios. */
  it('en blanco no se guarda nada', () => {
    const onGuardar = pintar();
    fireEvent.click(screen.getByText('Guardar cantidades'));
    expect(onGuardar.mock.calls[0][4]).toEqual({ nombre: undefined, preparacion: undefined });
  });

  it('y lo ya escrito aparece al volver a abrir', () => {
    pintar({ retoque: { nombre: 'Arroz al wok con pollo' } });
    expect(screen.getByLabelText('Nombre de la receta para esta clienta')).toHaveProperty(
      'value',
      'Arroz al wok con pollo',
    );
  });

  /*
   * El aviso se calla cuando ya lo has arreglado: si siguiera ahí después de
   * reescribirlo, dejaría de querer decir nada.
   */
  it('el aviso desaparece al quitarlo del texto', () => {
    pintar({
      quitados: ['i-pimiento'],
      retoque: {
        nombre: 'Arroz al wok con pollo',
        preparacion: 'Saltea el pollo.\nAñade el arroz.',
      },
    });
    expect(screen.queryByText(/sigue en/)).toBeNull();
  });
});
