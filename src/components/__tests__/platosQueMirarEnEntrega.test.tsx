// @vitest-environment jsdom
import { describe, it, expect, afterEach, beforeEach, vi } from 'vitest';
import { render, screen, cleanup, fireEvent } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { ClientDetail } from '../../pages/ClientDetail';
import { useAppStore } from '../../store/useAppStore';
import { useAuthStore } from '../../store/useAuthStore';
import { DEMO_CLIENT, DEMO_PLAN } from '../../data/demoSeed';
import { FOOD_CATALOG } from '../../data/foodCatalog';
import type { Plan } from '../../types/plan';
import type { Receta } from '../../types/recipe';

afterEach(cleanup);

/**
 * «ME TOCA REPASAR TODAS LAS RECETAS DE CADA TIPO DE DÍA»
 *
 * La lista va en «Entrega», que es cuando se repasa, y se corrige desde ella
 * misma: mandarla a cada plato serían cinco idas y vueltas para cinco números.
 *
 * Se prueba por la pantalla entera y no por la tarjeta suelta porque el fallo
 * caro no está en la tarjeta: está en que lo que se escribe acabe en el tipo
 * de día correcto. La lista recorre todos los tipos de día a la vez, y el
 * resto de la ficha escribe siempre en el que estás mirando.
 */

const AGUACATE = FOOD_CATALOG.find((f) => f.nombre === 'Aguacate')!;
const PAN = FOOD_CATALOG.find((f) => f.nombre === 'Pan blanco molde')!;

const TOSTADA = {
  id: 'rc_tostada',
  nombre: 'Tostada con aguacate',
  categorias: ['desayuno'],
  tags: [],
  base: {},
  ingredientes: [
    {
      id: 'i-pan',
      nombre: 'Pan blanco molde',
      foodId: PAN.id,
      cantidad_base: 30,
      unidad: 'g',
      grupo: PAN.grupo,
      escalable: true,
      opcional: false,
    },
    {
      id: 'i-aguacate',
      nombre: 'Aguacate',
      foodId: AGUACATE.id,
      cantidad_base: 35,
      unidad: 'g',
      grupo: AGUACATE.grupo,
      escalable: true,
      opcional: false,
    },
  ],
  preparacion: '',
  notas: '',
  createdAt: '',
  updatedAt: '',
} as unknown as Receta;

/** Dos tipos de día, los dos con una pizca de grasa: 3 g de aguacate. */
const PLAN_ROTO = {
  ...DEMO_PLAN,
  recetasAsignadas: { desayuno: [TOSTADA.id] },
  dayTypes: [
    {
      id: 'dt_entreno',
      nombre: 'Día entreno',
      proteinaGkg: 2,
      hcGkg: 4,
      meals: [{ id: 'desayuno', nombre: 'Desayuno', slot: 'desayuno', orden: 1 }],
      grid: { desayuno: { almidones: 1, grasas: 0.1 } },
      notas: {},
    },
    {
      id: 'dt_descanso',
      nombre: 'Día descanso',
      proteinaGkg: 2,
      hcGkg: 3,
      meals: [{ id: 'desayuno', nombre: 'Desayuno', slot: 'desayuno', orden: 1 }],
      grid: { desayuno: { almidones: 1, grasas: 0.1 } },
      notas: {},
    },
  ],
} as unknown as Plan;

beforeEach(() => {
  Element.prototype.scrollIntoView = vi.fn();
  useAuthStore.setState({ perfil: { rol: 'nutricionista' } as never });
  useAppStore.setState({
    clients: [DEMO_CLIENT],
    plans: [PLAN_ROTO],
    foods: FOOD_CATALOG,
    recipes: [TOSTADA],
    registros: [],
    mediciones: [],
    recursos: [],
    retos: [],
  });
});

const abrirEntrega = () => {
  render(
    <MemoryRouter initialEntries={[`/clientes/${DEMO_CLIENT.id}`]}>
      <Routes>
        <Route path="/clientes/:id" element={<ClientDetail />} />
      </Routes>
    </MemoryRouter>,
  );
  const entrega = [...document.querySelectorAll('button')].find((b) =>
    b.textContent?.trim().startsWith('Entrega'),
  );
  fireEvent.click(entrega!);
};

const planDelStore = () => useAppStore.getState().plans[0];
const ajusteEn = (dayTypeId: string) =>
  planDelStore().dayTypes.find((d) => d.id === dayTypeId)?.ajustesReceta?.desayuno?.[TOSTADA.id];

describe('La lista de platos que mirar', () => {
  it('sale en Entrega, con el plato roto y el motivo', () => {
    abrirEntrega();
    expect(screen.getByText(/platos que mirar/i)).toBeTruthy();
    expect(screen.getAllByText('Tostada con aguacate').length).toBeGreaterThan(0);
    expect(screen.getAllByText(/menos de media porción/)[0]).toBeTruthy();
  });

  /*
   * Dos tipos de día son dos correcciones, y se leen por separado. Se busca
   * dentro de la tarjeta: el nombre del tipo de día también es un botón en
   * otra parte de la ficha, y `getByText` a secas encuentra los dos.
   */
  it('agrupada por tipo de día', () => {
    abrirEntrega();
    const tarjeta = screen.getByText(/platos que mirar/i).closest('section')!;
    const titulos = [...tarjeta.querySelectorAll('h3')].map((h) => h.textContent);
    expect(titulos).toEqual(['Día entreno', 'Día descanso']);
  });

  /* Una tarjeta que dice «todo bien» enseña a no leer la tarjeta. */
  it('y si no hay nada que mirar, no hay tarjeta', () => {
    useAppStore.setState({ plans: [{ ...PLAN_ROTO, recetasAsignadas: {} } as Plan] });
    abrirEntrega();
    expect(screen.queryByText(/platos que mirar/i)).toBeNull();
  });
});

describe('Corregir desde la propia lista', () => {
  it('escribe los gramos en el tipo de día de esa línea, y sólo en ese', () => {
    abrirEntrega();

    const campos = screen.getAllByLabelText('Gramos de Aguacate');
    fireEvent.change(campos[0], { target: { value: '35' } });
    fireEvent.click(screen.getAllByRole('button', { name: 'Fijar' })[0]);

    expect(ajusteEn('dt_entreno')).toEqual({ 'i-aguacate': 35 });
    expect(ajusteEn('dt_descanso')).toBeUndefined();
  });

  /*
   * Quitar es distinto de poner a cero y distinto de fijar gramos: dice qué es
   * ese plato para ella, así que vale para todos los días.
   */
  it('y quitar el ingrediente lo saca de todos los tipos de día', () => {
    abrirEntrega();

    fireEvent.click(screen.getAllByRole('button', { name: /Quitar Aguacate/ })[0]);

    for (const id of ['dt_entreno', 'dt_descanso']) {
      const quitados = planDelStore().dayTypes.find((d) => d.id === id)
        ?.ingredientesQuitados?.desayuno?.[TOSTADA.id];
      expect(quitados).toContain('i-aguacate');
    }
  });

  /* Corregido deja de salir: si no, la lista deja de decir qué queda. */
  it('lo corregido desaparece de la lista', () => {
    abrirEntrega();
    expect(screen.getAllByLabelText('Gramos de Aguacate')).toHaveLength(2);

    fireEvent.click(screen.getAllByRole('button', { name: 'Fijar' })[0]);

    expect(screen.getAllByLabelText('Gramos de Aguacate')).toHaveLength(1);
  });
});
