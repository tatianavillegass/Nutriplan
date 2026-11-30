// @vitest-environment jsdom
import { describe, it, expect, afterEach, vi } from 'vitest';
import { render, screen, cleanup, fireEvent } from '@testing-library/react';
import { FoodPortionPicker } from '../phase3/FoodPortionPicker';
import type { Alimento } from '../../types/food';
import type { DayType, Meal } from '../../types/plan';

afterEach(cleanup);

/**
 * BUSCAR MÁS, DENTRO DE SU GRUPO — FASE 3
 *
 * «Si no quiero ninguna de las opciones de grasa o de proteína que tengo en el
 * desayuno y quiero incluir otra cosa, quiero poder buscar más opciones.»
 *
 * Lo que su nutricionista le puso sigue yendo arriba; esto va al final y
 * cerrado, para el día que no apetece nada de la lista.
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
const GAMBAS = food('a-gambas', 'Gambas', 'proteicos_magros', 40);
const AVENA = food('a-avena', 'Avena', 'almidones', 20);
const FOODS = [POLLO, PAVO, GAMBAS, AVENA];

const DESAYUNO: Meal = { id: 'desayuno', nombre: 'Desayuno', slot: 'desayuno', orden: 1 };

/** En su despensa sólo hay pollo. */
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

const pintar = (permitido?: (f: Alimento) => boolean) => {
  const onMarcar = vi.fn();
  render(
    <FoodPortionPicker
      dayType={DIA}
      meal={DESAYUNO}
      foods={FOODS}
      porciones={{}}
      onMarcar={onMarcar}
      permitido={permitido}
    />,
  );
  return onMarcar;
};

describe('El buscador de cada grupo', () => {
  it('está, con el nombre de su grupo', () => {
    pintar();
    expect(screen.getByText(/Buscar más proteicos magros/i)).toBeTruthy();
  });

  /* Lo que ella le puso sigue siendo lo primero que se ve. */
  it('y lo suyo sigue arriba', () => {
    pintar();
    expect(screen.getByText('Pollo')).toBeTruthy();
  });

  /* Va cerrado: no compite con lo que compuso su nutricionista. */
  it('va cerrado y se abre al tocarlo', () => {
    pintar();
    expect(screen.queryByText('Pavo')).toBeNull();
    fireEvent.click(screen.getByText(/Buscar más proteicos magros/i));
    expect(screen.getByText('Pavo')).toBeTruthy();
  });

  it('y al elegir uno se marca su porción', () => {
    const onMarcar = pintar();
    fireEvent.click(screen.getByText(/Buscar más proteicos magros/i));
    fireEvent.click(screen.getByText('Pavo'));
    expect(onMarcar).toHaveBeenCalledWith('desayuno', PAVO.id, 1);
  });

  /* El catálogo que lee su app no viene filtrado por sus alergias. */
  it('lo que tiene vetado no aparece', () => {
    pintar((f) => f.id !== GAMBAS.id);
    fireEvent.click(screen.getByText(/Buscar más proteicos magros/i));
    expect(screen.getByText('Pavo')).toBeTruthy();
    expect(screen.queryByText('Gambas')).toBeNull();
  });

  /* Y sólo de los grupos que ese día tiene pautados. */
  it('no ofrece grupos que ese día no lleva', () => {
    pintar();
    expect(screen.queryByText(/Buscar más almidones/i)).toBeNull();
  });
});
