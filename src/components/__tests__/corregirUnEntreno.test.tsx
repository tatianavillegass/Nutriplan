// @vitest-environment jsdom
import { describe, it, expect, afterEach, vi } from 'vitest';
import { render, screen, cleanup, fireEvent } from '@testing-library/react';
import { EntrenosDelDia } from '../client/EntrenosDelDia';
import type { Actividad } from '../../types/diary';

afterEach(cleanup);

/**
 * CORREGIR UN ENTRENO, NO BORRARLO Y VOLVER A ESCRIBIRLO
 *
 * «Se equivocan marcando un entreno y no lo pueden editar.» Lo único que había
 * era una × pequeña a la derecha: para arreglar un dedazo —fuerza en vez de
 * cardio, 50 minutos en vez de 15— había que borrarlo y apuntarlo entero otra
 * vez, y eso sólo lo hace quien ya sabe que se puede.
 */

const ENTRENO: Actividad = {
  id: 'en_1',
  tipo: 'fuerza',
  minutos: 50,
  comoFue: 'fuerte',
  nota: 'Piernas',
  createdAt: '2026-11-30T18:00:00.000Z',
};

const pintar = (entrenos: Actividad[] = [ENTRENO], soloLectura = false) => {
  const onGuardar = vi.fn();
  render(
    <EntrenosDelDia
      fecha="2026-11-30"
      registros={[]}
      entrenos={entrenos}
      onGuardar={onGuardar}
      soloLectura={soloLectura}
    />,
  );
  return onGuardar;
};

describe('Un entreso ya apuntado', () => {
  it('se puede tocar para corregirlo', () => {
    pintar();
    expect(screen.getByLabelText(/Corregir/)).toBeTruthy();
  });

  /* Se abre con lo que tenía: corregir no es volver a escribirlo todo. */
  it('se abre con sus datos', () => {
    pintar();
    fireEvent.click(screen.getByLabelText(/Corregir/));
    expect(screen.getByDisplayValue('50')).toBeTruthy();
    expect(screen.getByDisplayValue('Piernas')).toBeTruthy();
    expect(screen.getByText('Corrige lo que no cuadre')).toBeTruthy();
  });

  /* Y guarda encima: un entreno corregido no es un entreno nuevo. */
  it('se guarda encima, sin duplicar', () => {
    const onGuardar = pintar();
    fireEvent.click(screen.getByLabelText(/Corregir/));
    fireEvent.change(screen.getByDisplayValue('50'), { target: { value: '15' } });
    fireEvent.click(screen.getByText('Guardar el cambio'));

    const guardado = onGuardar.mock.calls[0][0] as Actividad[];
    expect(guardado).toHaveLength(1);
    expect(guardado[0].id).toBe('en_1');
    expect(guardado[0].minutos).toBe(15);
    /* Lo que no se tocó se queda: la nota y la hora en que se apuntó. */
    expect(guardado[0].nota).toBe('Piernas');
    expect(guardado[0].createdAt).toBe(ENTRENO.createdAt);
  });

  /* Apuntar uno nuevo sigue añadiendo, no pisando. */
  it('y apuntar otro sigue siendo añadir', () => {
    const onGuardar = pintar();
    fireEvent.click(screen.getByText('+ Apuntar otro entreno'));
    fireEvent.click(screen.getByText('Apuntar'));
    expect((onGuardar.mock.calls[0][0] as Actividad[])).toHaveLength(2);
  });

  /* Quien sólo mira —la nutricionista— no corrige nada. */
  it('a quien sólo mira no le sale', () => {
    pintar([ENTRENO], true);
    expect(screen.queryByLabelText(/Corregir/)).toBeNull();
  });
});
