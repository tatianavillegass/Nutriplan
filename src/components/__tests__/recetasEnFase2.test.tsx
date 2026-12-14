// @vitest-environment jsdom
import { describe, it, expect, afterEach, beforeEach, vi } from 'vitest';
import { render, screen, cleanup, fireEvent } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { ClientView } from '../../pages/ClientView';
import { useAppStore } from '../../store/useAppStore';
import { useAuthStore } from '../../store/useAuthStore';
import { DEMO_CLIENT, DEMO_PLAN } from '../../data/demoSeed';
import { FOOD_CATALOG } from '../../data/foodCatalog';
import { SEED_RECIPES } from '../../data/seedRecipes';

afterEach(cleanup);

/**
 * «EN LA FASE 2 NO TIENEN ACCESO A LAS RECETAS, COMO EN FASE 3»
 *
 * La pestaña «Recetas» sólo existía de la fase 3 para arriba. El razonamiento
 * era que en fase 2 las recetas ya salen dentro de cada comida, así que una
 * pestaña sería el mismo material dos veces — pero en la pantalla del día cada
 * comida va plegada, y entre una y otra hay porciones, extras y lo marcado.
 * Para buscar una receta, que es lo que se hace al ir a cocinar, había que
 * abrir comida por comida.
 *
 * El plan de demostración es justo un plan de fase 2 con recetas asignadas.
 */

beforeEach(() => {
  // jsdom no trae ni scrollIntoView ni matchMedia, que usa el impreso.
  Element.prototype.scrollIntoView = vi.fn();
  useAuthStore.setState({ perfil: null });
  useAppStore.setState({
    clients: [DEMO_CLIENT],
    plans: [DEMO_PLAN],
    foods: FOOD_CATALOG,
    recipes: SEED_RECIPES,
    registros: [],
    mediciones: [],
    recursos: [],
  });
});

const pestana = (nombre: string) => screen.getAllByRole('button', { name: nombre })[0];
const hayPestana = (nombre: string) =>
  screen.queryAllByRole('button', { name: nombre }).length > 0;

const abrir = () =>
  render(
    <MemoryRouter initialEntries={[`/clientes/${DEMO_CLIENT.id}/vista`]}>
      <Routes>
        <Route path="/clientes/:id/vista" element={<ClientView />} />
      </Routes>
    </MemoryRouter>,
  );

describe('Una clienta de fase 2 con recetas asignadas', () => {
  it('tiene pestaña «Recetas»', () => {
    expect(DEMO_PLAN.fase).toBe(2);
    abrir();
    expect(hayPestana('Recetas')).toBe(true);
  });

  it('y dentro están las recetas que le pusieron, por comida', () => {
    abrir();
    fireEvent.click(pestana('Recetas'));
    expect(screen.getAllByText('Arroz wok con pollo').length).toBeGreaterThan(0);
  });

  /*
   * En fase 3 la frase es «no tienes que comer esto»: ahí mandan sus porciones
   * y las recetas son ideas. En fase 2 come de entre estas recetas, así que
   * decirle que no hace falta comerlas sería contradecir su plan.
   */
  it('presentadas como lo que son: su plan, no ideas sueltas', () => {
    abrir();
    fireEvent.click(pestana('Recetas'));
    expect(screen.queryByText(/No tienes que comer esto/i)).toBeNull();
    expect(screen.getByText(/Todas tus recetas juntas/i)).toBeTruthy();
  });
});

/**
 * UNA PESTAÑA VACÍA ENSEÑA A NO PULSARLA
 *
 * Asignada no es lo mismo que existente: una receta borrada del banco deja su
 * id en el plan. Contando ids, la pestaña se abría para decir «aún no tienes
 * recetas aquí».
 */
describe('Si las recetas asignadas ya no están en el banco', () => {
  it('la pestaña no aparece', () => {
    useAppStore.setState({ recipes: [] });
    abrir();
    expect(hayPestana('Recetas')).toBe(false);
  });
});

/**
 * EN FASE 1 NO HACE FALTA
 *
 * Ahí la comida de hoy es una y está abierta delante: no hay nada que buscar.
 */
describe('En fase 1', () => {
  it('no se abre una pestaña para lo que ya está delante', () => {
    useAppStore.setState({ plans: [{ ...DEMO_PLAN, fase: 1 }] });
    abrir();
    expect(hayPestana('Recetas')).toBe(false);
  });
});
