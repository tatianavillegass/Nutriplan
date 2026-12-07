// @vitest-environment jsdom
import { describe, it, expect, afterEach, beforeEach, vi } from 'vitest';
import { render, screen, cleanup, fireEvent } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { ClientView } from '../../pages/ClientView';
import { useAppStore } from '../../store/useAppStore';
import { useAuthStore } from '../../store/useAuthStore';
import { DEMO_CLIENT, DEMO_PLAN } from '../../data/demoSeed';
import { FOOD_CATALOG } from '../../data/foodCatalog';
import type { Plan } from '../../types/plan';
import type { Receta } from '../../types/recipe';

afterEach(cleanup);

/**
 * EL ARROZ QUE LE PUSO AL PAVO
 *
 * «Ana Calle me dice que no le aparece el extra de arroz que le puse en el
 * plato de pavo salteado de comida.»
 *
 * Aparecía — **dentro de «Ver ingredientes y preparación»**, que va cerrado.
 * En su pantalla se leía «Pavo salteado» y nada más. Y un acompañamiento no es
 * un ingrediente de la receta: es lo que su nutricionista le añadió **a ella**,
 * la diferencia entre el plato escrito y lo que tiene que comer hoy. Detrás de
 * un pliegue, el arroz se lo come quien lo abra.
 */

const PAVO: Receta = {
  id: 'rc_pavo',
  nombre: 'Pavo salteado',
  categorias: ['comida'],
  tags: [],
  base: { proteicos_magros: 2 },
  ingredientes: [
    {
      id: 'i1',
      nombre: 'Pavo',
      foodId: 'a-pechuga-de-pavo',
      cantidad_base: 100,
      unidad: 'g',
      grupo: 'proteicos_magros',
      escalable: true,
      opcional: false,
    },
  ],
  preparacion: '',
  notas: '',
  createdAt: '',
  updatedAt: '',
} as unknown as Receta;

const ARROZ = {
  id: 'ac1',
  foodId: 'a-arroz-blanco-crudo',
  nombre: 'Arroz blanco',
  gramos: 60,
  unidad: 'g',
  tipo: 'guarnicion',
};

const conAcompanamiento = (acompanamientos: unknown) => {
  const dt = {
    ...DEMO_PLAN.dayTypes[0],
    meals: [{ id: 'comida', nombre: 'Comida', slot: 'comida', orden: 3 }],
    grid: { comida: { proteicos_magros: 4, almidones: 3 } },
    acompanamientos,
  };
  return {
    ...DEMO_PLAN,
    fase: 1,
    dayTypes: [dt],
    recetasAsignadas: { comida: [PAVO.id] },
    envio: { fecha: '2026-10-01T09:00:00.000Z' },
    publicado: {
      fase: 1,
      dayTypes: [dt],
      recetasAsignadas: { comida: [PAVO.id] },
      fecha: '2026-10-01T09:00:00.000Z',
    },
  } as unknown as Plan;
};

beforeEach(() => {
  Element.prototype.scrollIntoView = vi.fn();
  useAppStore.setState({
    clients: [DEMO_CLIENT],
    plans: [conAcompanamiento({ comida: { rc_pavo: [ARROZ] } })],
    foods: FOOD_CATALOG,
    recipes: [PAVO],
    registros: [],
    mediciones: [],
    recursos: [],
    retos: [],
  });
  useAuthStore.setState({
    perfil: { rol: 'cliente', clientId: DEMO_CLIENT.id } as never,
  });
});

const abrirSuDia = () =>
  render(
    <MemoryRouter initialEntries={[`/clientes/${DEMO_CLIENT.id}/vista`]}>
      <Routes>
        <Route path="/clientes/:id/vista" element={<ClientView />} />
      </Routes>
    </MemoryRouter>,
  );

/** Lo que de verdad ve: el documento de imprimir también está, escondido. */
const enPantalla = () => document.querySelector('.screen-only')?.textContent ?? '';

describe('Un acompañamiento del plato', () => {
  it('se ve sin abrir la receta', () => {
    abrirSuDia();
    expect(enPantalla()).toContain('Arroz blanco');
  });

  it('con sus gramos y dicho de quién es', () => {
    abrirSuDia();
    expect(screen.getByText('Con este plato')).toBeTruthy();
    expect(enPantalla()).toContain('60 g');
  });

  /* Y sigue estando dentro, con el resto de la receta. */
  it('y también al abrirla', () => {
    abrirSuDia();
    fireEvent.click(screen.getByText(/Ver ingredientes y preparación/));
    expect(enPantalla()).toContain('Arroz blanco');
  });

  /* Sin acompañamiento no se pinta un cartel vacío. */
  it('sin nada al lado, no sale nada', () => {
    useAppStore.setState({ plans: [conAcompanamiento({})] });
    abrirSuDia();
    expect(screen.queryByText('Con este plato')).toBeNull();
  });
});
