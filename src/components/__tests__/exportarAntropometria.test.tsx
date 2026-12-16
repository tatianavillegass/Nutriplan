// @vitest-environment jsdom
import { describe, it, expect, afterEach, beforeEach, vi } from 'vitest';
import { render, screen, cleanup, fireEvent } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { ClientDetail } from '../../pages/ClientDetail';
import { useAppStore } from '../../store/useAppStore';
import { useAuthStore } from '../../store/useAuthStore';
import { DEMO_CLIENT, DEMO_PLAN } from '../../data/demoSeed';
import { FOOD_CATALOG } from '../../data/foodCatalog';
import type { Medicion } from '../../types/anthropometry';

afterEach(cleanup);

/**
 * «EL BOTÓN DE EXPORTAR PDF EN ANTROPOMETRÍA ME EXPORTA EL PLAN»
 *
 * Dos motivos, uno encima del otro:
 *
 *  1. La regla de impresión esconde el bloque `screen-only` entero, y el
 *     informe estaba dentro: fuera del `screen-only` de su pestaña, sí, pero la
 *     ficha del cliente vive dentro de otro. `display: block` dentro de un
 *     `display: none` no se pinta.
 *  2. El documento del plan está montado siempre, para que el Ctrl+P del
 *     navegador saque el plan desde cualquier sitio. Así que lo único que salía
 *     por la impresora era el plan.
 */

const TOMA: Medicion = {
  id: 'me1',
  clientId: DEMO_CLIENT.id,
  fecha: '2026-11-03',
  peso: 64,
  talla: 165,
  pliegues: { triceps: 14, subescapular: 12, supraespinal: 9, abdominal: 18 },
  perimetros: { cintura: 72, cadera: 96 },
  diametros: {},
} as unknown as Medicion;

beforeEach(() => {
  Element.prototype.scrollIntoView = vi.fn();
  useAuthStore.setState({ perfil: { rol: 'nutricionista' } as never });
  useAppStore.setState({
    clients: [DEMO_CLIENT],
    plans: [DEMO_PLAN],
    foods: FOOD_CATALOG,
    recipes: [],
    registros: [],
    mediciones: [TOMA],
    recursos: [],
    retos: [],
  });
});

const abrirAntropometria = () => {
  render(
    <MemoryRouter initialEntries={[`/clientes/${DEMO_CLIENT.id}`]}>
      <Routes>
        <Route path="/clientes/:id" element={<ClientDetail />} />
      </Routes>
    </MemoryRouter>,
  );
  const pestana = [...document.querySelectorAll('button')].find((b) =>
    b.textContent?.trim().startsWith('Antropometr'),
  );
  fireEvent.click(pestana!);
};

/** El plan de demostración es de fase 2: su hoja es la de las columnas. */
const DEL_PLAN = /Elige una opción de cada columna/;

/** Lo que de verdad se imprime: los `print-only` que no cuelgan de un `screen-only`. */
const loQueSeImprime = () =>
  [...document.querySelectorAll('.print-only')]
    .filter((n) => !n.closest('.screen-only'))
    .map((n) => n.textContent ?? '')
    .join(' ');

describe('Exportar desde antropometría', () => {
  it('saca el informe de composición corporal', () => {
    abrirAntropometria();
    expect(loQueSeImprime()).toContain('Informe de antropometría');
  });

  it('y no el plan', () => {
    abrirAntropometria();
    expect(loQueSeImprime()).not.toMatch(DEL_PLAN);
  });

  /* El botón está donde se mira el historial de visitas. */
  it('con su botón a mano', () => {
    abrirAntropometria();
    expect(screen.getByRole('button', { name: 'Exportar PDF' })).toBeTruthy();
  });
});

/**
 * Y EN LAS DEMÁS PESTAÑAS, EL PLAN COMO SIEMPRE
 *
 * El documento del plan sigue montado en cuanto se sale de antropometría: el
 * Ctrl+P del navegador tiene que seguir sacando el plan desde cualquier sitio.
 */
describe('Fuera de antropometría', () => {
  it('lo que se imprime vuelve a ser el plan', () => {
    abrirAntropometria();
    const entrega = [...document.querySelectorAll('button')].find((b) =>
      b.textContent?.trim().startsWith('Entrega'),
    );
    fireEvent.click(entrega!);
    expect(loQueSeImprime()).toMatch(DEL_PLAN);
    expect(loQueSeImprime()).not.toContain('Informe de antropometría');
  });
});
