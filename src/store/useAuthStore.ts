import { create } from 'zustand';
import type { User } from '@supabase/supabase-js';
import type { Cuenta, Sesion } from '../types/auth';
import { comprobarContrasena, emailValido, normEmail } from '../types/auth';
import {
  activarInvitacion,
  cambiarContrasena,
  entrar,
  invitarCliente,
  leerCuentas,
  leerSesion,
  quitarCuentaDeCliente,
  recuperarContrasena,
  registrar,
  reiniciarContrasena,
  salir,
  type Resultado,
} from '../utils/auth';
import { hayNube, nube, mensajeDeError } from '../utils/supabase';
import { resolverPerfil, type Perfil } from '../utils/nube';
import { nowIso } from '../utils/storage';
import { destinoDelEnlace, urlLimpia, vieneDeUnEnlace } from '../utils/recuperacion';

/**
 * CUENTAS
 *
 * Dos modos según haya servidor detrás (ver `utils/supabase.ts`):
 *
 *  · en la nube — Supabase Auth. Contraseñas cifradas de verdad, la misma
 *    cuenta desde cualquier dispositivo y recuperación por email.
 *  · en el navegador — lo de siempre, para poder probar sin configurar nada.
 *
 * Las pantallas no distinguen: llaman a los mismos métodos y reciben el
 * mismo `Resultado`. Lo único que cambia es que ahora son asíncronos,
 * porque hablar con un servidor lleva su tiempo.
 */

/** Qué ha pasado al pedir una contraseña nueva. */
export type Recuperacion = 'cambiada' | 'email-enviado';

interface AuthState {
  cuentas: Cuenta[];
  sesion: Sesion | null;
  /** Sólo en la nube: quién eres y de dónde cuelgan tus datos. */
  perfil: Perfil | null;
  /** Mientras se comprueba si había una sesión abierta. */
  cargando: boolean;
  /** Ha llegado por el enlace de "se me olvidó": toca elegir contraseña. */
  recuperando: boolean;
  /** Cierra la pantalla de contraseña nueva. */
  finRecuperacion: () => void;

  actual: () => Cuenta | undefined;

  /** Se llama una vez al arrancar la app. */
  arrancar: () => Promise<void>;

  registrar: (datos: { nombre: string; email: string; pass: string }) => Promise<Resultado<Cuenta>>;
  entrar: (email: string, pass: string) => Promise<Resultado<Sesion>>;
  salir: () => Promise<void>;

  invitarCliente: (datos: {
    nombre: string;
    email: string;
    clientId: string;
  }) => Promise<Resultado<Cuenta>>;
  activarInvitacion: (email: string, pass: string) => Promise<Resultado<Sesion>>;
  cambiarContrasena: (actual: string, nueva: string) => Promise<Resultado<true>>;
  recuperarContrasena: (datos: {
    email: string;
    fechaNacimiento: string;
    nueva: string;
    enFicha?: string;
  }) => Promise<Resultado<Recuperacion>>;
  reiniciarContrasena: (cuentaId: string) => Promise<Resultado<true>>;
  quitarCuentaDeCliente: (clientId: string) => void;
}

/** Traduce el perfil del servidor a la cuenta que esperan las pantallas. */
function cuentaDePerfil(id: string, perfil: Perfil): Cuenta {
  return {
    id,
    email: perfil.email,
    nombre: perfil.nombre,
    rol: perfil.rol,
    clientId: perfil.clientId,
    hash: 'nube',
    createdAt: nowIso(),
  };
}

/**
 * Algo ha ido mal después de que Supabase ya nos dejara pasar — típicamente,
 * un email que no está dado de alta en ninguna ficha. Hay que cerrar la
 * sesión: si no, quedaría dentro pero sin nada que ver.
 */
async function abortar(e: unknown): Promise<{ ok: false; error: string }> {
  try {
    await nube().auth.signOut();
  } catch {
    // Da igual: lo que importa es el mensaje.
  }
  return { ok: false, error: mensajeDeError(e) };
}

/** Lo que se hace tras un acceso correcto en la nube. */
async function tras(user: User) {
  const perfil = await resolverPerfil(user);
  const cuenta = cuentaDePerfil(user.id, perfil);
  const sesion: Sesion = { cuentaId: cuenta.id, rol: cuenta.rol, desde: nowIso() };
  return { perfil, cuenta, sesion };
}

/**
 * EL TESTIGO QUE GUARDA SUPABASE, FUERA
 * =====================================
 * Normalmente lo borra `signOut()`, pero ahora no lo esperamos: si esa
 * petición no llega, el testigo seguiría en el navegador y al recargar la
 * sesión volvería sola. Quien ha pedido salir tiene que quedarse fuera aunque
 * el servidor no conteste, así que se borra aquí mismo. Supabase los guarda
 * con el prefijo `sb-`.
 */
function olvidarLaSesionGuardada(): void {
  if (typeof window === 'undefined') return;
  try {
    for (const clave of Object.keys(window.localStorage))
      if (clave.startsWith('sb-')) window.localStorage.removeItem(clave);
  } catch {
    /* Si el navegador no deja tocar el almacenamiento, se sale igual. */
  }
}

/** El oyente de Supabase se registra una vez, no en cada arranque. */
let oyendo = false;

export const useAuthStore = create<AuthState>((set, get) => ({
  cuentas: typeof window === 'undefined' || hayNube ? [] : leerCuentas(),
  sesion: typeof window === 'undefined' || hayNube ? null : leerSesion(),
  perfil: null,
  cargando: hayNube,
  /*
   * Se lee de la URL y no se espera a ningún evento: con el flujo nuevo de
   * Supabase el enlace de contraseña llega como un `SIGNED_IN` normal, así que
   * el aviso de que esto era una recuperación se perdía por el camino. La marca
   * viaja en el propio enlace. Ver `utils/recuperacion.ts`.
   */
  recuperando:
    typeof window !== 'undefined' && hayNube && vieneDeUnEnlace(window.location.href),

  finRecuperacion: () => {
    /*
     * Un código de recuperación se canjea una vez. Dejándolo escrito en la
     * barra de direcciones, recargar la página falla con un error en inglés
     * que no dice nada.
     */
    if (typeof window !== 'undefined') {
      window.history.replaceState(null, '', urlLimpia(window.location.href));
    }
    set({ recuperando: false });
  },

  actual: () => {
    const { cuentas, sesion } = get();
    return sesion ? cuentas.find((c) => c.id === sesion.cuentaId) : undefined;
  },

  arrancar: async () => {
    if (!hayNube) return;
    set({ cargando: true });
    try {
      /*
       * El formato viejo del enlace sí avisaba con este evento. Se deja por si
       * queda algún correo enviado de antes: `recuperando` ya viene puesto de
       * la URL en el formato nuevo, así que esto sólo puede sumar. Se registra
       * una sola vez, que `arrancar` se llama también al cambiar la contraseña.
       */
      if (!oyendo) {
        oyendo = true;
        nube().auth.onAuthStateChange((evento) => {
          if (evento === 'PASSWORD_RECOVERY') set({ recuperando: true });
        });
      }

      const { data } = await nube().auth.getSession();
      const user = data.session?.user;
      if (!user) {
        set({ cargando: false });
        return;
      }
      /*
       * VINIENDO DEL ENLACE, LO PRIMERO ES LA CONTRASEÑA
       *
       * Resolver el perfil aquí no aporta nada —lo único que puede hacer es
       * fallar— y si falla se cierra la sesión, que es justo la ventana que
       * ella necesita para escribir la contraseña nueva. Se resuelve después,
       * al terminar de cambiarla.
       */
      if (get().recuperando) {
        set({ cargando: false });
        return;
      }
      const { perfil, cuenta, sesion } = await tras(user);
      set({ perfil, cuentas: [cuenta], sesion, cargando: false });
    } catch (e) {
      console.error('[auth] no se pudo recuperar la sesión', e);
      // Una sesión que no lleva a ningún sitio es peor que ninguna.
      await abortar(e);
      set({ cargando: false, sesion: null, perfil: null, cuentas: [] });
    }
  },

  registrar: async (datos) => {
    if (!hayNube) {
      const r = registrar(get().cuentas, datos);
      if (!r.ok) return r;
      const e = entrar(r.valor.cuentas, datos.email, datos.pass);
      if (e.ok) set({ cuentas: e.valor.cuentas, sesion: e.valor.sesion });
      else set({ cuentas: r.valor.cuentas });
      return { ok: true, valor: r.valor.cuenta };
    }

    if (!datos.nombre.trim()) return { ok: false, error: 'Escribe tu nombre.' };
    if (!emailValido(datos.email)) return { ok: false, error: 'Ese email no parece válido.' };
    const fuerza = comprobarContrasena(datos.pass);
    if (!fuerza.valida) return { ok: false, error: fuerza.motivo! };

    try {
      const { data, error } = await nube().auth.signUp({
        email: normEmail(datos.email),
        password: datos.pass,
        options: { data: { nombre: datos.nombre.trim() } },
      });
      if (error) return { ok: false, error: mensajeDeError(error) };
      if (!data.user) return { ok: false, error: 'No se pudo crear la cuenta.' };
      if (!data.session) {
        return {
          ok: false,
          error: 'Cuenta creada. Confirma el email desde tu bandeja de entrada y vuelve a entrar.',
        };
      }
      const { perfil, cuenta, sesion } = await tras(data.user);
      set({ perfil, cuentas: [cuenta], sesion });
      return { ok: true, valor: cuenta };
    } catch (e) {
      return abortar(e);
    }
  },

  entrar: async (email, pass) => {
    if (!hayNube) {
      const r = entrar(get().cuentas, email, pass);
      if (!r.ok) return r;
      set({ cuentas: r.valor.cuentas, sesion: r.valor.sesion });
      return { ok: true, valor: r.valor.sesion };
    }

    try {
      const { data, error } = await nube().auth.signInWithPassword({
        email: normEmail(email),
        password: pass,
      });
      if (error || !data.user) return { ok: false, error: mensajeDeError(error) };
      const { perfil, cuenta, sesion } = await tras(data.user);
      set({ perfil, cuentas: [cuenta], sesion });
      return { ok: true, valor: sesion };
    } catch (e) {
      return abortar(e);
    }
  },

  /**
   * SALIR NO PUEDE DEPENDER DE QUE CONTESTE EL SERVIDOR
   * ===================================================
   * «Aparece el botón pero cuando le hace clic no hace nada.»
   *
   * Esto esperaba a `signOut()` —una petición de red— **antes** de limpiar
   * nada. Si esa petición tarda o se queda colgada —en un móvil con mala
   * cobertura, o con una sesión que el servidor ya había caducado— no se
   * ejecutaba ninguna de las líneas siguientes: ni se vaciaban los datos, ni
   * se quitaba la sesión, ni cambiaba la pantalla. Desde fuera, el botón no
   * hace nada.
   *
   * Cerrar sesión es, antes que nada, **un gesto local**: lo que no puede
   * pasar es que alguien que ha pedido salir siga dentro porque el servidor
   * no contestó. Así que primero se sale aquí y después se avisa al servidor,
   * sin esperarlo.
   */
  salir: async () => {
    if (hayNube) {
      /*
       * Primero lo de este navegador: los datos de quien estaba dentro —si
       * detrás entra otra persona no puede encontrarse sus clientes— y la
       * sesión, que es lo que hace que la pantalla cambie.
       */
      const { olvidarLocal } = await import('../utils/sincronizacion');
      olvidarLocal();
      olvidarLaSesionGuardada();
      set({ sesion: null, perfil: null, cuentas: [] });

      /*
       * Y ahora el servidor, sin esperarlo. Si no llega, aquí ya se ha
       * salido y el testigo guardado ya no está: no hay forma de volver a
       * entrar sin la contraseña.
       */
      void nube()
        .auth.signOut()
        .catch((e) => console.error('[auth] no se pudo avisar al servidor', e));
      return;
    }
    salir();
    set({ sesion: null });
  },

  /**
   * En la nube "invitar" es simplemente apuntar el email en la ficha: las
   * reglas de la base de datos hacen el resto. El cliente se crea su cuenta
   * con ese correo y ya ve su plan, sin que nadie le mande una contraseña.
   */
  invitarCliente: async (datos) => {
    if (!emailValido(datos.email)) return { ok: false, error: 'Ese email no parece válido.' };

    if (hayNube) {
      const cuenta: Cuenta = {
        id: `cl_${datos.clientId}`,
        email: normEmail(datos.email),
        nombre: datos.nombre,
        rol: 'cliente',
        clientId: datos.clientId,
        createdAt: nowIso(),
      };
      return { ok: true, valor: cuenta };
    }

    const yo = get().actual();
    if (!yo) return { ok: false, error: 'No hay ninguna sesión abierta.' };
    const r = invitarCliente(get().cuentas, { ...datos, invitadoPor: yo.id });
    if (!r.ok) return r;
    set({ cuentas: r.valor.cuentas });
    return { ok: true, valor: r.valor.cuenta };
  },

  /**
   * El cliente entra por primera vez. En la nube es un alta normal: si su
   * email ya está en una ficha, al resolver el perfil sale como cliente.
   */
  activarInvitacion: async (email, pass) => {
    if (hayNube) {
      const fuerza = comprobarContrasena(pass);
      if (!fuerza.valida) return { ok: false, error: fuerza.motivo! };
      try {
        const { data, error } = await nube().auth.signUp({
          email: normEmail(email),
          password: pass,
        });
        if (error) return { ok: false, error: mensajeDeError(error) };
        if (!data.session || !data.user) {
          return {
            ok: false,
            error: 'Cuenta creada. Confirma el email desde tu bandeja de entrada y vuelve a entrar.',
          };
        }
        const { perfil, cuenta, sesion } = await tras(data.user);
        set({ perfil, cuentas: [cuenta], sesion });
        return { ok: true, valor: sesion };
      } catch (e) {
        return abortar(e);
      }
    }

    const r = activarInvitacion(get().cuentas, email, pass);
    if (!r.ok) return r;
    set({ cuentas: r.valor.cuentas, sesion: r.valor.sesion });
    return { ok: true, valor: r.valor.sesion };
  },

  cambiarContrasena: async (actual, nueva) => {
    if (hayNube) {
      const fuerza = comprobarContrasena(nueva);
      if (!fuerza.valida) return { ok: false, error: fuerza.motivo! };
      try {
        const { error } = await nube().auth.updateUser({ password: nueva });
        if (error) return { ok: false, error: mensajeDeError(error) };
        return { ok: true, valor: true };
      } catch (e) {
        return { ok: false, error: mensajeDeError(e) };
      }
    }

    const yo = get().actual();
    if (!yo) return { ok: false, error: 'No hay ninguna sesión abierta.' };
    const r = cambiarContrasena(get().cuentas, yo.id, actual, nueva);
    if (!r.ok) return r;
    set({ cuentas: r.valor });
    return { ok: true, valor: true };
  },

  /**
   * "Se me olvidó la contraseña". En la nube se manda un enlace al email,
   * que es como se hace en cualquier sitio serio. Sin servidor se comprueba
   * la fecha de nacimiento contra la ficha, que es lo único que hay.
   */
  recuperarContrasena: async (datos) => {
    if (hayNube) {
      if (!emailValido(datos.email)) return { ok: false, error: 'Ese email no parece válido.' };
      try {
        const { error } = await nube().auth.resetPasswordForEmail(normEmail(datos.email), {
          /*
           * SIN ALMOHADILLA, Y ESE ES EL ARREGLO
           *
           * Acababa en `#/`, así que Supabase colgaba su `?code=` detrás de la
           * almohadilla y para el navegador eso no es un parámetro: es texto
           * dentro del ancla. La librería no encontraba nada que canjear, no
           * había sesión, y sin sesión no hay contraseña que cambiar.
           */
          redirectTo: destinoDelEnlace(window.location),
        });
        if (error) return { ok: false, error: mensajeDeError(error) };
        return { ok: true, valor: 'email-enviado' };
      } catch (e) {
        return { ok: false, error: mensajeDeError(e) };
      }
    }

    const r = recuperarContrasena(get().cuentas, datos);
    if (!r.ok) return r;
    set({ cuentas: r.valor.cuentas, sesion: r.valor.sesion });
    return { ok: true, valor: 'cambiada' };
  },

  reiniciarContrasena: async (cuentaId) => {
    if (hayNube) {
      return {
        ok: false,
        error:
          'Las contraseñas las lleva el servidor: nadie puede verlas ni cambiarlas por otro. Dile que use "Se me olvidó la contraseña" y le llegará un enlace a su email.',
      };
    }
    const r = reiniciarContrasena(get().cuentas, cuentaId);
    if (!r.ok) return r;
    set({ cuentas: r.valor });
    if (get().sesion?.cuentaId === cuentaId) void get().salir();
    return { ok: true, valor: true };
  },

  quitarCuentaDeCliente: (clientId) => {
    if (hayNube) return;
    set({ cuentas: quitarCuentaDeCliente(get().cuentas, clientId) });
  },
}));
