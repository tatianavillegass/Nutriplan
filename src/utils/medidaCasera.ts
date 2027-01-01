import { escalarMedida } from './measures';

/**
 * «18 g · 1/4 TAZA»
 * =================
 * Los gramos se pesan y la medida casera se entiende. Cuál de las dos sirve
 * depende de si esa mañana tienes la báscula a mano, así que donde hay sitio
 * van las dos.
 *
 * **Esto sólo escribe**: no redondea cantidades ni decide nada. Se intentó una
 * vez que el escalado ajustara los gramos a medidas servibles y fue una mala
 * idea —3 ml de aceite sí se sirve, y la app se habría puesto a cambiar
 * cantidades que estaban bien—. Aquí la cantidad viene dada; lo único que se
 * decide es cómo se lee.
 *
 * Y se calla cuando no añade nada: si la medida casera de ese alimento ya son
 * gramos («80 g»), repetirlos dos veces es ruido.
 */

/** Una medida casera que son gramos o mililitros y nada más: «80 g», «100 ml». */
const SOLO_PESO = /^[\d.,/\s]+(g|gr|ml|l|kg)$/i;

export function comoSeSirve(
  gramos: number,
  unidad: string,
  alimento?: { medida_casera?: string; gramos?: number },
): string {
  const cifra = Number.isInteger(gramos) ? String(gramos) : String(gramos).replace('.', ',');
  const enPeso = `${cifra} ${unidad}`;

  const medida = (alimento?.medida_casera ?? '').trim();
  const porPorcion = alimento?.gramos;
  if (!medida || !porPorcion || porPorcion <= 0 || SOLO_PESO.test(medida)) return enPeso;

  const casera = escalarMedida(medida, gramos / porPorcion);
  return casera ? `${enPeso} · ${casera}` : enPeso;
}
