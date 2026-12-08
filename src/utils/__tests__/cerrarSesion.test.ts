// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach } from 'vitest';

/**
 * SALIR NO PUEDE DEPENDER DE QUE CONTESTE EL SERVIDOR
 *
 * «Aparece el botón pero cuando le hace clic no hace nada.»
 *
 * `salir()` esperaba a `signOut()` —una petición de red— **antes** de limpiar
 * nada. Si esa petición tarda o se queda colgada —un móvil con mala cobertura,
 * una sesión que el servidor ya había caducado— no se ejecutaba ninguna de las
 * líneas siguientes: ni se vaciaban los datos, ni se quitaba la sesión, ni
 * cambiaba la pantalla. Desde fuera, el botón no hace nada.
 */

/** Un `signOut` que no contesta nunca, que es el caso que lo rompía. */
let colgado: () => void = () => {};
const signOut = vi.fn(
  () =>
    new Promise<void>((resolve) => {
      colgado = resolve;
    }),
);

vi.mock('../supabase', () => ({
  hayNube: true,
  nube: () => ({
    auth: {
      signOut,
      getSession: async () => ({ data: { session: undefined } }),
      onAuthStateChange: vi.fn(),
    },
  }),
}));

vi.mock('../sincronizacion', () => ({
  olvidarLocal: vi.fn(),
  arrancarSincronizacion: vi.fn(),
  pararSincronizacion: vi.fn(),
}));

import { useAuthStore } from '../../store/useAuthStore';

beforeEach(() => {
  signOut.mockClear();
  window.localStorage.clear();
  window.localStorage.setItem('sb-abc-auth-token', 'el-testigo');
  useAuthStore.setState({
    perfil: { rol: 'cliente', clientId: 'c1' } as never,
    sesion: { cuentaId: 'c1', rol: 'cliente', desde: '2026-12-08' } as never,
    cuentas: [{ id: 'c1' } as never],
  });
});

describe('Cuando el servidor no contesta', () => {
  it('se sale igual', async () => {
    await useAuthStore.getState().salir();
    expect(useAuthStore.getState().sesion).toBeNull();
    expect(useAuthStore.getState().perfil).toBeNull();
  });

  /* Y el testigo guardado se va: si no, al recargar volvería a entrar sola. */
  it('y el testigo guardado se borra', async () => {
    await useAuthStore.getState().salir();
    expect(window.localStorage.getItem('sb-abc-auth-token')).toBeNull();
  });

  /* Se avisa al servidor igualmente, pero sin esperarlo. */
  it('pero al servidor se le avisa', async () => {
    await useAuthStore.getState().salir();
    expect(signOut).toHaveBeenCalled();
    /* Y que conteste tarde no rompe nada. */
    colgado();
  });
});
