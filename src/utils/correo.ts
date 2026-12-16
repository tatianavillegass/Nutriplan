/**
 * EL CORREO CON EL QUE SE ENTRA
 * =============================
 * Quien entra en la app es cliente si su correo está en una ficha, y punto.
 * La comparación era exacta —en minúsculas y sin espacios— y eso deja fuera
 * un caso que pasa de verdad: **Gmail ignora los puntos**.
 * `gloria.mayol.kafati@gmail.com` y `gloriamayolkafati@gmail.com` son el
 * mismo buzón, la misma persona y la misma cuenta; para Google son la misma
 * dirección, pero para un `===` no. Lo mismo con el `+etiqueta`, que mucha
 * gente usa para filtrar el correo.
 *
 * Así que la dirección se guarda y se busca en su **forma canónica**: la de
 * Google para las direcciones de Google, y la de siempre —minúsculas y sin
 * espacios— para el resto. Fuera de Gmail los puntos y el `+` no se tocan,
 * porque ahí sí pueden ser buzones distintos y dejar entrar a quien no es
 * sería mucho peor que pedirle que escriba su correo tal cual.
 *
 * Ojo: esto es sólo para **dar acceso**. La dirección que se enseña y a la
 * que se escribe es la que ella tecleó en la ficha, con sus puntos.
 */

const DE_GOOGLE = new Set(['gmail.com', 'googlemail.com']);

export function emailDeAcceso(email: string | null | undefined): string | null {
  const limpio = (email ?? '').trim().toLowerCase();
  if (!limpio.includes('@')) return limpio || null;

  const corte = limpio.lastIndexOf('@');
  let usuario = limpio.slice(0, corte);
  const dominio = limpio.slice(corte + 1);

  if (DE_GOOGLE.has(dominio)) {
    /* El `+etiqueta` y los puntos no llegan al buzón: no distinguen a nadie. */
    usuario = usuario.split('+')[0].replace(/\./g, '');
  }

  return usuario ? `${usuario}@${dominio}` : null;
}
