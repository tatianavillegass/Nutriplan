import type { Acompanamiento } from '../../types/plan';
import { esUnidadMedible } from '../../types/food';
import { fmt } from '../common/ui';

/**
 * LO QUE SU NUTRICIONISTA LE PUSO AL LADO
 * =======================================
 * «No le aparece el extra de arroz que le puse en el plato de pavo salteado.»
 * Aparecía, pero **dentro de «Ver ingredientes y preparación»**, que va
 * cerrado: en la pantalla se leía «Pavo salteado» y nada más.
 *
 * Y un acompañamiento no es un ingrediente del plato: es lo que ella le añadió
 * a esta persona, la diferencia entre la receta escrita y lo que tiene que
 * comer hoy. Es justo lo que no puede estar detrás de un pliegue — el arroz se
 * lo come quien abra la receta, y lo demás se queda sin él.
 *
 * Va en una línea, debajo del nombre del plato y antes de la foto. No repite
 * la receta: dice lo que se le suma.
 */
export function LoQueVaConElPlato({ acompanamientos }: { acompanamientos: Acompanamiento[] }) {
  if (!acompanamientos.length) return null;

  return (
    <div className="mt-2 rounded-lg border border-brand-200 bg-brand-50/60 px-3 py-2">
      <p className="text-[10px] font-medium tracking-wide text-brand-700 uppercase">
        Con este plato
      </p>
      <p className="mt-0.5 flex flex-wrap items-baseline gap-x-2 gap-y-0.5 text-sm text-slate-800">
        {acompanamientos.map((a, i) => {
          const unidad = esUnidadMedible(a.unidad) ? a.unidad : 'g';
          return (
            <span key={a.id} className="inline-flex items-baseline gap-1">
              {i > 0 && <span className="text-slate-300">·</span>}
              <span className="font-medium">{a.nombre}</span>
              {a.gramos > 0 && (
                <span className="tnum text-slate-500">
                  {fmt(a.gramos)} {unidad}
                </span>
              )}
            </span>
          );
        })}
      </p>
    </div>
  );
}
