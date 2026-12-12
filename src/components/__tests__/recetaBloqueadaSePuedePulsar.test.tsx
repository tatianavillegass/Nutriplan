// @vitest-environment jsdom
import { describe, it, expect, afterEach, vi } from 'vitest';
import { render, screen, cleanup, fireEvent } from '@testing-library/react';
import { RecipeCard } from '../recipes/RecipeCard';
import type { Receta } from '../../types/recipe';

afterEach(cleanup);

/**
 * UNA RECETA BLOQUEADA SE PUEDE QUITAR Y SE PUEDE PONER
 *
 * «Tampoco me deja de-seleccionar los tacos de carne.»
 *
 * Los tacos estaban ya elegidos en el plan de Valeria y, al pasar a estar
 * bloqueados, el botón dejó de responder: la tarjeta entera estaba
 * `disabled`. Un plato atrapado dentro del plan, sin manera de sacarlo.
 *
 * Pasa igual cuando cambian las restricciones del cliente después de haber
 * montado el plan, y pasaba también con los bloqueos falsos.
 *
 * Y tampoco se podía poner, que es lo segundo que pidió: «si está bloqueada
 * sólo por un ingrediente, por ejemplo pimiento, yo puedo editar y quitar sólo
 * ese ingrediente». El bloqueo está para que ella **vea** qué ingrediente no
 * sirve, no para decidir en su lugar.
 *
 * La regla: bloqueada avisa, pero no cierra la puerta.
 */

const TACOS = {
  id: 'rc_tacos',
  nombre: 'Tacos de carne',
  categorias: ['comida'],
  tags: [],
  base: {},
  ingredientes: [],
  preparacion: '',
  notas: '',
  createdAt: '',
  updatedAt: '',
} as unknown as Receta;

describe('Una receta bloqueada que ya estaba elegida', () => {
  it('se puede quitar con un clic', () => {
    const onClick = vi.fn();
    render(<RecipeCard receta={TACOS} bloqueada seleccionada onClick={onClick} />);

    fireEvent.click(screen.getByText('Tacos de carne'));

    expect(onClick).toHaveBeenCalledTimes(1);
  });

  /* Pero se sigue viendo que está bloqueada: ella decide, no la app. */
  it('y sigue ahí para verla', () => {
    render(<RecipeCard receta={TACOS} bloqueada seleccionada nota="Tiene pescado" />);
    expect(screen.getByText('Tiene pescado')).toBeTruthy();
  });
});

describe('Una receta bloqueada que no estaba elegida', () => {
  /*
   * Se puede poner: ella mira el motivo y decide si cambia el ingrediente,
   * lo quita o descarta la receta.
   */
  it('también se puede poner', () => {
    const onClick = vi.fn();
    render(<RecipeCard receta={TACOS} bloqueada onClick={onClick} />);

    fireEvent.click(screen.getByText('Tacos de carne'));

    expect(onClick).toHaveBeenCalledTimes(1);
  });

  it('pero se ve que está bloqueada y por qué', () => {
    render(<RecipeCard receta={TACOS} bloqueada nota="Tiene pimiento" />);
    expect(screen.getByText('Tiene pimiento')).toBeTruthy();
  });
});
