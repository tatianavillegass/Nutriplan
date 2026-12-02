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

afterEach(cleanup);

/**
 * LA HOJA, EN PANTALLA
 *
 * «La hoja de la nevera en fase 2 no funciona para el cliente»: la pulsan en
 * el móvil y no pasa nada. La hoja se genera bien —con sus columnas y sus
 * cantidades—; lo que no funciona es imprimir: `window.print()` se **ignora**
 * en las webs que se abren dentro de otra app y en los accesos directos a la
 * pantalla de inicio. Sin error y sin aviso.
 *
 * Así que la hoja se puede ver en la propia app: desde ahí se lee, se le hace
 * una foto o se comparte, que es lo que se iba a hacer con el papel.
 */

const F2 = {
  ...DEMO_PLAN,
  fase: 2,
  envio: { fecha: '2026-10-01T09:00:00.000Z' },
  publicado: {
    fase: 2,
    dayTypes: DEMO_PLAN.dayTypes,
    recetasAsignadas: {},
    fecha: '2026-10-01T09:00:00.000Z',
  },
} as unknown as Plan;

beforeEach(() => {
  Element.prototype.scrollIntoView = vi.fn();
  useAppStore.setState({
    clients: [DEMO_CLIENT],
    plans: [F2],
    foods: FOOD_CATALOG,
    recipes: [],
    registros: [],
    mediciones: [],
    recursos: [],
    retos: [],
  });
  useAuthStore.setState({
    perfil: { rol: 'cliente', clientId: DEMO_CLIENT.id } as never,
  });
});

const abrirResumen = () => {
  render(
    <MemoryRouter initialEntries={[`/clientes/${DEMO_CLIENT.id}/vista`]}>
      <Routes>
        <Route path="/clientes/:id/vista" element={<ClientView />} />
      </Routes>
    </MemoryRouter>,
  );
  const resumen = [...document.querySelectorAll('button')].find(
    (b) => b.textContent?.trim() === 'Resumen',
  );
  fireEvent.click(resumen!);
};

describe('La clienta de fase 2', () => {
  it('puede ver la hoja sin imprimir nada', () => {
    abrirResumen();
    expect(screen.getByRole('button', { name: 'Ver la hoja' })).toBeTruthy();
  });

  /*
   * Y lo que ve es su hoja de verdad, con sus columnas y sus cantidades. Se
   * mira **dentro del bloque visible**: el documento de imprimir también está
   * en la página, escondido, y encontrarlo ahí no demostraría nada.
   */
  it('y sale con sus comidas y sus opciones', () => {
    abrirResumen();
    fireEvent.click(screen.getByRole('button', { name: 'Ver la hoja' }));
    const enPantalla = screen.getByText(/Ésta es tu hoja/).closest('div')!;
    expect(enPantalla.textContent).toContain('una opción de cada columna');
    expect(enPantalla.textContent).toContain('pechuga de pollo');
  });

  /* Va cerrada: la hoja es un folio y no puede ocupar la pantalla siempre. */
  it('va cerrada y se cierra otra vez', () => {
    abrirResumen();
    expect(screen.queryByRole('button', { name: 'Cerrar' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Ver la hoja' }));
    fireEvent.click(screen.getByRole('button', { name: 'Cerrar' }));
    expect(screen.getByRole('button', { name: 'Ver la hoja' })).toBeTruthy();
  });

  /* Imprimir sigue estando, para quien esté en un ordenador. */
  it('y el PDF sigue a su lado', () => {
    abrirResumen();
    expect(screen.getByRole('button', { name: 'Hoja para la nevera' })).toBeTruthy();
  });
});
