// @vitest-environment jsdom
import { describe, it, expect, afterEach, beforeEach, vi } from 'vitest';
import { render, screen, cleanup, fireEvent } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { ClientView } from '../../pages/ClientView';
import { EntrenosDelDia } from '../client/EntrenosDelDia';
import { useAppStore } from '../../store/useAppStore';
import { useAuthStore } from '../../store/useAuthStore';
import { DEMO_CLIENT, DEMO_PLAN } from '../../data/demoSeed';
import { FOOD_CATALOG } from '../../data/foodCatalog';

afterEach(cleanup);

/**
 * IR A OTRO DÍA, Y SABER QUE SE ESTÁ EN ÉL
 *
 * «Se olvidan de marcar algo y no pueden ir atrás a marcarlo.» Ir atrás se
 * podía —la tira de la semana lleva a cualquier día— pero nada decía dónde
 * estabas una vez allí: la pantalla de un martes es idéntica a la de hoy. Así
 * que o no se encontraba el camino, o encontrado no se sabía si lo que se
 * marcaba iba a parar al día bueno.
 */

/* Miércoles 2 de diciembre: el lunes 30 ya pasó y está en la misma semana. */
const HOY = new Date('2026-12-02T10:00:00');

beforeEach(() => {
  vi.setSystemTime(HOY);
  Element.prototype.scrollIntoView = vi.fn();
  useAppStore.setState({
    clients: [{ ...DEMO_CLIENT, entrenos: true }],
    plans: [DEMO_PLAN],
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

afterEach(() => vi.useRealTimers());

const abrir = () =>
  render(
    <MemoryRouter initialEntries={[`/clientes/${DEMO_CLIENT.id}/vista`]}>
      <Routes>
        <Route path="/clientes/:id/vista" element={<ClientView />} />
      </Routes>
    </MemoryRouter>,
  );

describe('Cuando se va a un día que no es hoy', () => {
  /* En hoy no estorba: el aviso es para cuando te has movido. */
  it('en hoy no hay ningún aviso', () => {
    abrir();
    expect(screen.queryByText(/Estás viendo el/)).toBeNull();
  });

  it('se dice en qué día estás y que lo que marques va ahí', () => {
    abrir();
    fireEvent.click(screen.getByLabelText(/30 de noviembre/i));
    expect(screen.getByText(/Estás viendo el/)).toBeTruthy();
    expect(screen.getByText(/se apunta en ese día/)).toBeTruthy();
  });

  /* Y la vuelta, que es lo que hace que uno se atreva a salir de hoy. */
  it('y se puede volver a hoy', () => {
    abrir();
    fireEvent.click(screen.getByLabelText(/30 de noviembre/i));
    fireEvent.click(screen.getByText('Volver a hoy'));
    expect(screen.queryByText(/Estás viendo el/)).toBeNull();
  });
});

/**
 * La tira de los entrenos enseñaba la semana y **no se podía tocar**: se veía
 * el hueco del martes y no había por dónde llegar.
 */
describe('La semana de los entrenos', () => {
  /* Hoy es viernes 4: el lunes 30 ya pasó y se puede ir a apuntarlo. */
  const pintarSemana = (onFecha = vi.fn()) => {
    vi.setSystemTime(new Date('2026-12-04T10:00:00'));
    render(
      <EntrenosDelDia
        fecha="2026-12-04"
        registros={[]}
        entrenos={[]}
        onGuardar={vi.fn()}
        onFecha={onFecha}
      />,
    );
    return onFecha;
  };

  it('lleva a su día', () => {
    const onFecha = pintarSemana();
    fireEvent.click(screen.getByLabelText(/Ir al L/i));
    expect(onFecha).toHaveBeenCalledWith('2026-11-30');
  });

  /* Un día que no ha llegado no tiene nada que apuntar. */
  it('pero no a los que no han llegado', () => {
    pintarSemana();
    expect(screen.getByLabelText(/Ir al D/i).hasAttribute('disabled')).toBe(true);
  });
});
