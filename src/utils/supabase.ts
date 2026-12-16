import { createClient, type SupabaseClient } from '@supabase/supabase-js';

/**
 * LA NUBE
 *
 * NutriPlan funciona de dos maneras según haya o no un servidor detrás:
 *
 *  - Sin configurar (que es como arranca): todo vive en el navegador.
 *    Sirve para probar, pero cada dispositivo tiene sus propios datos.
 *
 *  - Con Supabase: las cuentas y los planes viven en un servidor. La
 *    nutricionista entra desde donde quiera y el cliente ve su plan
 *    desde su móvil.
 *
 * Se activa poniendo dos variables de entorno. En local, en un archivo
 * `.env.local`; en Vercel, en Settings → Environment Variables:
 *
 *    VITE_SUPABASE_URL=https://xxxxxxxx.supabase.co
 *    VITE_SUPABASE_ANON_KEY=eyJhbGci...
 *
 * La clave "anon" es pública a propósito: quien la tenga sólo puede
 * pedir lo que las reglas de la base de datos le dejen (ver
 * `supabase/esquema.sql`). La que nunca sale de Supabase es la
 * `service_role`.
 */

const url = import.meta.env?.VITE_SUPABASE_URL as string | undefined;
const anon = import.meta.env?.VITE_SUPABASE_ANON_KEY as string | undefined;

/** ¿Hay servidor detrás? Decide el modo de toda la app. */
export const hayNube = Boolean(url && anon);

export const supabase: SupabaseClient | null = hayNube
  ? createClient(url!, anon!, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        // El enlace de "recuperar contraseña" vuelve con el token en la
        // URL; hay que dejar que lo recoja al abrirse.
        detectSessionInUrl: true,
        // Con PKCE el token vuelve como `?code=...` en lugar de detrás de
        // la almohadilla. Importa porque la app usa rutas con almohadilla
        // (`#/clientes/...`) y si no se pisarían.
        flowType: 'pkce',
      },
    })
  : null;

/**
 * QUIÉN PUEDE SER NUTRICIONISTA
 *
 * Sin esto, cualquiera que abriera la app podría crearse una cuenta de
 * nutricionista y montar su propia consulta dentro. Con una tercera variable
 * de entorno se dice qué correos son los de casa:
 *
 *    VITE_NUTRI_EMAIL=tatianavillegas.se@gmail.com
 *
 * Admite varios separados por comas, por si algún día sois más de una.
 * Quien entre con otro email sólo puede ser cliente, y sólo si ya está dado
 * de alta en una ficha.
 *
 * Si la variable no se pone, se deja pasar a cualquiera: hace falta para
 * poder crear la primera cuenta antes de configurar nada.
 */
const nutricionistas = ((import.meta.env?.VITE_NUTRI_EMAIL as string | undefined) ?? '')
  .split(',')
  .map((e) => e.trim().toLowerCase())
  .filter(Boolean);

/** ¿Se le permite a este correo abrir consulta? */
export function puedeSerNutricionista(email: string): boolean {
  if (!nutricionistas.length) return true;
  return nutricionistas.includes(email.trim().toLowerCase());
}

/**
 * A quién le escribe la clienta. Es la misma lista de arriba: en una consulta
 * de una sola nutricionista, el correo con el que ella entra es el correo al
 * que hay que escribirle. Sin la variable puesta no se inventa ninguno — un
 * «escríbele aquí» a una dirección equivocada es peor que no poner botón.
 */
export function emailDeLaConsulta(): string | undefined {
  return nutricionistas[0];
}

/** Igual que `supabase` pero sin comprobar el nulo en cada llamada. */
export function nube(): SupabaseClient {
  if (!supabase) throw new Error('Supabase no está configurado.');
  return supabase;
}

/**
 * Los mensajes de Supabase vienen en inglés y a veces son crípticos.
 * Aquí se traducen los que puede ver una persona normal.
 */
export function mensajeDeError(e: unknown): string {
  const bruto = e instanceof Error ? e.message : String(e ?? '');
  const t = bruto.toLowerCase();

  if (t.includes('sin_alta')) {
    /*
     * Con qué correo ha entrado, si se sabe. «No estás dada de alta» a secas
     * no se puede resolver: casi siempre la ficha tiene otra dirección —otra
     * cuenta, una errata, el correo del trabajo— y verlas juntas lo arregla.
     */
    const cual = bruto.split(':')[1]?.trim();
    return cual
      ? `Has entrado con ${cual} y ese email todavía no está dado de alta. Pásaselo a tu nutricionista tal cual: puede que en tu ficha tenga otra dirección.`
      : 'Este email todavía no está dado de alta. Pídele a tu nutricionista que te añada y vuelve a intentarlo.';
  }
  if (t.includes('invalid login credentials')) return 'Email o contraseña incorrectos.';
  if (t.includes('user already registered') || t.includes('already been registered'))
    return 'Ya hay una cuenta con ese email. Prueba a entrar.';
  if (t.includes('email not confirmed'))
    return 'Tienes que confirmar el email. Mira tu bandeja de entrada.';
  if (t.includes('password should be at least')) return 'La contraseña necesita al menos 8 caracteres.';
  if (t.includes('unable to validate email') || t.includes('invalid email'))
    return 'Ese email no parece válido.';
  /*
   * EL ENLACE DE LA CONTRASEÑA, CUANDO YA NO VALE
   *
   * Son tres casos distintos y los tres acaban igual: hay que pedir otro
   * enlace. Sin traducir salía el inglés de Supabase —«both auth code and code
   * verifier should be non-empty»— que no le dice nada a nadie.
   */
  if (
    t.includes('code verifier') ||
    t.includes('auth session missing') ||
    t.includes('session_not_found')
  )
    return 'Este enlace hay que abrirlo en el mismo móvil u ordenador donde pediste el cambio, y sin que pase por otra aplicación. Pide otro enlace y ábrelo desde el navegador.';
  if (
    t.includes('otp_expired') ||
    t.includes('token has expired') ||
    t.includes('invalid or has expired') ||
    t.includes('expired or is invalid')
  )
    return 'Este enlace ya ha caducado o se ha usado. Vuelve a pedir uno nuevo desde «se me olvidó la contraseña».';
  if (t.includes('new password should be different'))
    return 'La contraseña nueva tiene que ser distinta de la anterior.';
  if (t.includes('for security purposes') || t.includes('rate limit'))
    return 'Demasiados intentos seguidos. Espera un minuto y vuelve a probar.';
  if (t.includes('failed to fetch') || t.includes('networkerror'))
    return 'No hay conexión con el servidor. Comprueba tu internet.';

  return bruto || 'Algo ha fallado. Vuelve a intentarlo.';
}
