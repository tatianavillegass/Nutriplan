import type { Plan, RetoqueDeReceta } from '../types/plan';
import type { Receta } from '../types/recipe';

/**
 * LA RECETA, CONTADA PARA ELLA
 * ============================
 * «En el arroz al wok no come pimiento: le quito el pimiento de los
 * ingredientes y del procedimiento, y si en el título tiene algo alusivo al
 * pimiento se lo quito también.»
 *
 * Quitar el ingrediente ya se podía. Lo que seguía igual era el texto: la
 * receta se llamaba «wok de pollo y pimiento» y el paso 2 decía «saltea el
 * pimiento dos minutos». Para quien lo lee, eso no es un detalle — es dudar de
 * si el plan es el suyo.
 *
 * Esto es **lo único que hace falta saber para pintar la receta de alguien**:
 * se pasa el banco por aquí una vez, al principio de cada pantalla, y de ahí
 * para abajo nadie tiene que acordarse de que existen los retoques. La hoja de
 * la nevera, el PDF, su app y la ficha ven lo mismo sin ponerse de acuerdo.
 */

/** La receta con un retoque suelto aplicado. Lo de abajo son dos atajos. */
export function conRetoque(receta: Receta, retoque?: RetoqueDeReceta): Receta {
  const nombre = retoque?.nombre?.trim();
  const preparacion = retoque?.preparacion?.trim();
  if (!nombre && !preparacion) return receta;

  return {
    ...receta,
    nombre: nombre || receta.nombre,
    preparacion: preparacion || receta.preparacion,
  };
}

/** La receta tal y como la tiene que ver esta clienta. */
export function recetaParaElla(plan: Plan | undefined, receta: Receta): Receta {
  return conRetoque(receta, plan?.recetasRetocadas?.[receta.id]);
}

/** El banco entero, ya contado para ella. */
export function recetarioParaElla(plan: Plan | undefined, recetas: Receta[]): Receta[] {
  if (!plan?.recetasRetocadas || !Object.keys(plan.recetasRetocadas).length) return recetas;
  return recetas.map((r) => recetaParaElla(plan, r));
}

/** ¿Esta receta está retocada para ella? Para poder decirlo en la ficha. */
export function estaRetocada(plan: Plan | undefined, recetaId: string): boolean {
  const r = plan?.recetasRetocadas?.[recetaId];
  return !!(r?.nombre?.trim() || r?.preparacion?.trim());
}

/**
 * DÓNDE SE NOMBRA UN INGREDIENTE
 * ==============================
 * Al quitar el pimiento, la app no reescribe el texto sola: un paso puede
 * decir «saltea el pollo con el pimiento» y borrarlo entero se lleva por
 * delante el pollo. Lo que sí puede hacer es **no dejar que se te pase**:
 * decir que el nombre y dos pasos lo mencionan, y abrirte el texto ahí mismo.
 *
 * Se busca por palabra entera y sin tildes, y se prueba también en singular:
 * «pimientos» en los pasos y «Pimiento rojo» en la lista de ingredientes son
 * la misma cosa. Nada de buscar por trozos — ya se vio adónde lleva eso con
 * «sal» y «salmón».
 */
export interface DondeSeNombra {
  /** true si aparece en el nombre de la receta. */
  enElNombre: boolean;
  /** Los pasos (empezando en 1) que lo mencionan. */
  pasos: number[];
}

const sinTildes = (s: string) =>
  s
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();

/** Palabras que no distinguen nada: buscarlas encuentra cualquier frase. */
const VACIAS = new Set([
  'de', 'del', 'la', 'el', 'los', 'las', 'con', 'sin', 'y', 'o', 'al', 'en',
  'a', 'para', 'por', 'un', 'una', 'crudo', 'cruda', 'cocido', 'cocida',
  'fresco', 'fresca', 'natural', 'light', 'molde', 'rojo', 'verde',
]);

/** «Pimientos» → «pimiento». Lo justo para que el plural no se escape. */
function raiz(palabra: string): string {
  const p = sinTildes(palabra);
  if (p.length > 4 && p.endsWith('es')) return p.slice(0, -2);
  if (p.length > 3 && p.endsWith('s')) return p.slice(0, -1);
  return p;
}

function mencionan(texto: string, claves: string[]): boolean {
  const palabras = sinTildes(texto).split(/[^a-z0-9ñ]+/i).filter(Boolean).map(raiz);
  return claves.some((c) => palabras.includes(c));
}

export function dondeSeNombra(receta: Receta, nombreIngrediente: string): DondeSeNombra {
  const claves = sinTildes(nombreIngrediente)
    .split(/[^a-z0-9ñ]+/i)
    .filter((p) => p.length > 2 && !VACIAS.has(p))
    .map(raiz);

  if (!claves.length) return { enElNombre: false, pasos: [] };

  const pasos = (receta.preparacion ?? '')
    .split(/\n+|(?<=\.)\s+(?=[A-ZÁÉÍÓÚÑ])/)
    .map((p) => p.trim())
    .filter(Boolean);

  return {
    enElNombre: mencionan(receta.nombre, claves),
    pasos: pasos.flatMap((p, i) => (mencionan(p, claves) ? [i + 1] : [])),
  };
}

/** «el nombre y 2 pasos», para decirlo en una línea. */
export function comoSeDice(d: DondeSeNombra): string {
  const trozos: string[] = [];
  if (d.enElNombre) trozos.push('el nombre');
  if (d.pasos.length === 1) trozos.push(`el paso ${d.pasos[0]}`);
  else if (d.pasos.length > 1) trozos.push(`${d.pasos.length} pasos`);
  if (!trozos.length) return '';
  return trozos.join(' y ');
}
