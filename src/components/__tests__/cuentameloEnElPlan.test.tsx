// @vitest-environment jsdom
import { describe, it, expect, afterEach, beforeEach, vi } from 'vitest';
import { render, screen, cleanup, fireEvent } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { ClientView } from '../../pages/ClientView';
import { useAppStore } from '../../store/useAppStore';
import { useAuthStore } from '../../store/useAuthStore';
import { DEMO_CLIENT, DEMO_PLAN } from '../../data/demoSeed';
import { FOOD_CATALOG } from '../../data/foodCatalog';
import type { Alimento } from '../../types/food';
import type { Plan } from '../../types/plan';

afterEach(cleanup);

/**
 * «CUÉNTAMELO EN EL PLAN» ES MARCARLO EN SU COMIDA
 *
 * «Cuando una persona agrega su alimento —pan de arroz— y pone en qué comida
 * lo comió, se le agrega bien. Pero si lo agrega desde añadir alimento y
 * "cuéntalo en el plan", no lo agrega.»
 *
 * Sí lo contaba, pero **sólo en el total del día**: la comida donde lo
 * apuntaban no se movía ni una raya, y desde fuera eso es que no se agregó.
 * Eran dos puertas al mismo sitio haciendo cosas distintas, y la que se usara
 * decidía si el desayuno se enteraba.
 */

/** Su pan de arroz, creado desde la etiqueta: 30 g son una porción y media. */
const PAN: Alimento = {
  id: 'mio_pan',
  nombre: 'Pan de arroz',
  grupo: 'almidones',
  medida_casera: '30 g',
  gramos: 30,
  intercambios: 1,
  equivale: { almidones: 1.5 },
  nutrientes: { kcal: 110, hc: 24, proteina: 2, grasa: 0.5 },
  comidas_sugeridas: [],
  alergenos: [],
  apto: [],
  custom: true,
} as unknown as Alimento;

const F3 = {
  ...DEMO_PLAN,
  fase: 3,
  envio: { fecha: '2026-10-01T09:00:00.000Z' },
  publicado: {
    fase: 3,
    dayTypes: DEMO_PLAN.dayTypes,
    recetasAsignadas: {},
    fecha: '2026-10-01T09:00:00.000Z',
  },
} as unknown as Plan;

const HOY = '2026-12-03';

beforeEach(() => {
  vi.setSystemTime(new Date(`${HOY}T10:00:00`));
  Element.prototype.scrollIntoView = vi.fn();
  useAppStore.setState({
    clients: [DEMO_CLIENT],
    plans: [F3],
    foods: FOOD_CATALOG,
    recipes: [],
    /* Ya tiene su pan de arroz creado de otras veces. */
    registros: [
      {
        id: 'r-hoy',
        clientId: DEMO_CLIENT.id,
        fecha: HOY,
        recetaElegida: {},
        cumplidas: [],
        porciones: {},
        sustituciones: {},
        extras: [],
        alimentosPropios: [PAN],
      } as never,
    ],
    mediciones: [],
    recursos: [],
    retos: [],
  });
  useAuthStore.setState({
    perfil: { rol: 'cliente', clientId: DEMO_CLIENT.id } as never,
  });
});

afterEach(() => vi.useRealTimers());

const registroDeHoy = () =>
  useAppStore.getState().registros.find((r) => r.fecha === HOY)!;

/** Abre el «+ Extra» de la primera comida y apunta el pan de arroz. */
const apuntarPanDeArroz = (comoDice: string) => {
  render(
    <MemoryRouter initialEntries={[`/clientes/${DEMO_CLIENT.id}/vista`]}>
      <Routes>
        <Route path="/clientes/:id/vista" element={<ClientView />} />
      </Routes>
    </MemoryRouter>,
  );

  const añadir = [...document.querySelectorAll('button')].find((b) =>
    /\+ Extra|Añadir extra/i.test(b.textContent ?? ''),
  );
  if (!añadir) throw new Error('No hay botón de añadir extra');
  fireEvent.click(añadir);

  const buscador = document.querySelector('input[placeholder]') as HTMLInputElement;
  fireEvent.change(buscador, { target: { value: 'Pan de arroz' } });
  fireEvent.click(screen.getAllByText('Pan de arroz')[0]);

  fireEvent.click(screen.getByText(comoDice));
};

describe('Al apuntarlo como su comida', () => {
  it('se marca en la comida, no sólo en el total del día', () => {
    apuntarPanDeArroz('Cuéntamelo en el plan');
    const porciones = registroDeHoy().porciones ?? {};
    const marcado = Object.values(porciones).some((c) => (c as Record<string, number>)[PAN.id]);
    expect(marcado).toBe(true);
  });

  /* Y no se queda además como extra: estaría contado dos veces. */
  it('y no se cuenta dos veces', () => {
    apuntarPanDeArroz('Cuéntamelo en el plan');
    expect(registroDeHoy().extras ?? []).toHaveLength(0);
  });

  /* Las porciones son las suyas: 30 g de su pan son una y media. */
  it('con las porciones de su alimento', () => {
    apuntarPanDeArroz('Cuéntamelo en el plan');
    const porciones = registroDeHoy().porciones ?? {};
    const cuantas = Object.values(porciones)
      .map((c) => (c as Record<string, number>)[PAN.id])
      .find((n) => n);
    expect(cuantas).toBeCloseTo(1, 1);
  });
});

describe('Y si dice que fue de más', () => {
  /* Eso sigue siendo un extra: suma encima sin quitarle nada al plan. */
  it('se queda como extra y no toca sus porciones', () => {
    apuntarPanDeArroz('Fue de más');
    expect(registroDeHoy().extras ?? []).toHaveLength(1);
    expect(registroDeHoy().porciones ?? {}).toEqual({});
  });
});
