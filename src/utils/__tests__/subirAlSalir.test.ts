// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

/**
 * LO MARCADO SE SUBE AL SALIR, NO AL VOLVER
 *
 * «Me aparece que la persona no ha marcado las comidas, pero ella me dice que
 * sí — y en cuanto marcan otra cosa de ese día se me pone todo verde.»
 *
 * Cada cambio espera un segundo y medio antes de subir, para no mandar una
 * petición por cada toque. En un móvil ese segundo y medio casi nunca llega:
 * se marca el desayuno y se bloquea la pantalla, y el navegador congela los
 * temporizadores de la pestaña que se va al fondo. `beforeunload` —lo único
 * que había para ese caso— no suena en móvil al cambiar de app.
 *
 * Así que el día se quedaba en el teléfono hasta que volvían a tocar algo, y
 * entonces subía todo de golpe. No era que no lo hubieran marcado: es que no
 * había llegado.
 */

const subirRegistros = vi.fn(async (_registros: { id: string }[]) => {});
/* Lo que la sincronización engancha al store: tocarlo es «ha cambiado algo». */
const avisarDeUnCambio: { fn?: () => void } = {};

vi.mock('../nube', () => ({
  bajar: vi.fn(async () => ({})),
  bajarPlanDelCliente: vi.fn(async () => undefined),
  bajarRegistros: vi.fn(async () => []),
  subirTodo: vi.fn(async () => {}),
  olvidarLoEnviado: vi.fn(),
  subirRegistros: (rs: { id: string }[]) => subirRegistros(rs),
}));

vi.mock('../supabase', () => ({
  hayNube: true,
  nube: () => ({
    auth: { getSession: async () => ({ data: { session: undefined } }) },
    realtime: { setAuth: vi.fn() },
    channel: () => ({ on: () => ({ subscribe: () => {} }) }),
  }),
}));

vi.mock('../almacen', () => ({
  esDataUrl: () => false,
  guardarFoto: vi.fn(),
  guardarFotoPersonal: vi.fn(),
  olvidarEnlaces: vi.fn(),
}));

/*
 * `vi.mock` se iza por encima de todo el fichero, así que el registro se
 * construye dentro del propio mock: fuera, todavía no existe cuando se evalúa.
 */
vi.mock('../../store/useAppStore', () => {
  const registro = {
    id: 'r1',
    clientId: 'c1',
    fecha: '2026-12-02',
    recetaElegida: {},
    cumplidas: ['desayuno'],
    porciones: {},
    sustituciones: {},
    extras: [],
  };
  const estado = { registros: [registro], clients: [], plans: [], mediciones: [] };
  return {
    useAppStore: Object.assign(
      () => estado,
      {
        getState: () => estado,
        setState: vi.fn(),
        subscribe: (fn: () => void) => {
          avisarDeUnCambio.fn = fn;
          return () => {};
        },
      },
    ),
  };
});

import {
  arrancarSincronizacion,
  pararSincronizacion,
} from '../sincronizacion';

const esconder = () => {
  Object.defineProperty(document, 'visibilityState', {
    configurable: true,
    get: () => 'hidden',
  });
  document.dispatchEvent(new Event('visibilitychange'));
};

beforeEach(() => {
  subirRegistros.mockClear();
  vi.useFakeTimers();
  arrancarSincronizacion({ rol: 'cliente', clientId: 'c1' } as never);
});

afterEach(() => {
  pararSincronizacion();
  vi.useRealTimers();
});

describe('Al irse de la app', () => {
  /*
   * Lo que pasaba: se marca, se bloquea el móvil, y el temporizador nunca
   * llega a dispararse porque el navegador congela la pestaña del fondo.
   */
  it('sube lo pendiente sin esperar al temporizador', async () => {
    /* Marca el desayuno: queda algo por subir, con su espera de 1,5 s. */
    avisarDeUnCambio.fn?.();
    expect(subirRegistros).not.toHaveBeenCalled();

    /* Y bloquea el móvil antes de que el temporizador llegue a saltar. */
    esconder();
    /* Sólo un pelo: el repaso del plan es un intervalo y no acaba nunca. */
    await vi.advanceTimersByTimeAsync(10);
    expect(subirRegistros).toHaveBeenCalled();
  });

  it('y lo que sube es su registro', async () => {
    avisarDeUnCambio.fn?.();
    esconder();
    await vi.advanceTimersByTimeAsync(10);
    expect(subirRegistros.mock.calls[0][0].map((r) => r.id)).toEqual(['r1']);
  });
});
