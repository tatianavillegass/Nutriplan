import { describe, it, expect } from 'vitest';
import { emailDeAcceso } from '../correo';
import { aFilas } from '../nube';
import { mensajeDeError } from '../supabase';
import type { Foto } from '../nube';

/**
 * «PONE SU EMAIL Y DICE QUE NO ESTÁ DADA DE ALTA»
 *
 * Quien entra es cliente si su correo está en una ficha. La comparación era
 * exacta, y eso deja fuera un caso que pasa de verdad: **Gmail ignora los
 * puntos**. `gloria.mayol.kafati@gmail.com` y `gloriamayolkafati@gmail.com`
 * son el mismo buzón y la misma persona; para Google son la misma dirección,
 * para un `===` no.
 */

describe('La forma canónica de un correo', () => {
  it('en Gmail, los puntos no distinguen a nadie', () => {
    expect(emailDeAcceso('gloria.mayol.kafati@gmail.com')).toBe('gloriamayolkafati@gmail.com');
    expect(emailDeAcceso('gloriamayolkafati@gmail.com')).toBe('gloriamayolkafati@gmail.com');
  });

  it('ni el +etiqueta, que se usa para filtrar el correo', () => {
    expect(emailDeAcceso('ana+nutricion@gmail.com')).toBe('ana@gmail.com');
  });

  it('y googlemail.com es lo mismo que gmail para los puntos', () => {
    expect(emailDeAcceso('a.b@googlemail.com')).toBe('ab@googlemail.com');
  });

  /*
   * Fuera de Gmail los puntos sí pueden ser buzones distintos. Dejar entrar a
   * quien no es sería mucho peor que pedirle que escriba su correo tal cual.
   */
  it('pero en otros dominios no se toca nada', () => {
    expect(emailDeAcceso('gloria.mayol@hotmail.com')).toBe('gloria.mayol@hotmail.com');
    expect(emailDeAcceso('ana+x@empresa.es')).toBe('ana+x@empresa.es');
  });

  it('mayúsculas y espacios, como siempre', () => {
    expect(emailDeAcceso('  Gloria.Mayol@Gmail.com ')).toBe('gloriamayol@gmail.com');
  });

  it('y sin correo, nada', () => {
    expect(emailDeAcceso(undefined)).toBeNull();
    expect(emailDeAcceso('')).toBeNull();
    expect(emailDeAcceso('   ')).toBeNull();
  });
});

/**
 * LAS DOS PUNTAS TIENEN QUE COMPARAR LO MISMO
 *
 * De nada sirve buscar en canónico si la fila se guardó con los puntos: la
 * columna `email` de la fila es la que da acceso, y se escribe en cada
 * sincronización, así que las fichas viejas se arreglan solas.
 */
describe('Lo que se guarda en la fila', () => {
  const foto = (email?: string) =>
    ({
      clients: [{ id: 'c1', nombre: 'Gloria', email }],
      plans: [],
      mediciones: [],
    }) as unknown as Foto;

  it('es la forma canónica, no la tecleada', () => {
    expect(aFilas('n1', foto('Gloria.Mayol.Kafati@gmail.com'))[0].email).toBe(
      'gloriamayolkafati@gmail.com',
    );
  });

  /* La ficha conserva la dirección como ella la escribió: es a la que escribe. */
  it('y la ficha se queda como estaba', () => {
    const fila = aFilas('n1', foto('Gloria.Mayol.Kafati@gmail.com'))[0];
    expect(fila.ficha.email).toBe('Gloria.Mayol.Kafati@gmail.com');
  });

  it('sin email, la fila no da acceso a nadie', () => {
    expect(aFilas('n1', foto(undefined))[0].email).toBeNull();
  });
});

/**
 * Y SI AUN ASÍ NO ESTÁ DADA DE ALTA, QUE SE SEPA CON CUÁL HA ENTRADO
 *
 * «No estás dada de alta» a secas no se puede resolver por WhatsApp: casi
 * siempre la ficha tiene otra dirección, y verlas las dos al lado lo arregla.
 */
describe('El aviso de que no está dada de alta', () => {
  it('dice con qué correo ha entrado', () => {
    const texto = mensajeDeError(new Error('SIN_ALTA:gloriamayolkafati@gmail.com'));
    expect(texto).toContain('gloriamayolkafati@gmail.com');
    expect(texto).toMatch(/otra dirección/);
  });

  it('y si no se sabe, el mensaje de siempre', () => {
    expect(mensajeDeError(new Error('SIN_ALTA'))).toMatch(/no está dado de alta/);
  });
});
