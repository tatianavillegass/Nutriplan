import { useState } from 'react';
import { Button, Card } from '../common/ui';
import {
  cuantosPlatos,
  porTipoDeDia,
  type AvisoDeIngrediente,
  type PlatoQueMirar as Plato,
} from '../../utils/platosQueMirar';

/**
 * LOS PLATOS QUE HAY QUE MIRAR, Y SE CORRIGEN AQUÍ MISMO
 * =====================================================
 * «Me estoy tomando mucho tiempo corrigiendo las recetas en la entrega… me
 * toca repasar todas las recetas de cada tipo de día.»
 *
 * Lo que le cuesta el tiempo no es corregir —eso es escribir un número— sino
 * **buscar**: abrir plato por plato y tipo de día por tipo de día hasta dar
 * con los tres que fallan. Así que esto no cambia ni una cantidad por su
 * cuenta: busca, enseña el motivo y pone el campo delante.
 *
 * SE CORRIGE SIN SALIR
 * ====================
 * Cada línea trae los gramos editables y una X para sacar el ingrediente del
 * plato. Mandarla a cada receta serían cinco idas y vueltas para cinco
 * números, y volver a buscar el sitio cada vez.
 *
 * SI NO HAY NADA, NO HAY TARJETA
 * ==============================
 * Una tarjeta que dice «todo bien» cada vez que entregas enseña a no leerla, y
 * el día que diga algo tampoco se leerá.
 */

interface Props {
  platos: Plato[];
  /** Fija los gramos de ese ingrediente en ese tipo de día. */
  onFijar: (
    dayTypeId: string,
    mealId: string,
    recetaId: string,
    ingredienteId: string,
    gramos: number,
  ) => void;
  /** Lo saca del plato. Eso sí vale para todos los días: dice qué es el plato. */
  onQuitar: (
    dayTypeId: string,
    mealId: string,
    recetaId: string,
    ingredienteId: string,
  ) => void;
}

const clave = (p: Plato, a: AvisoDeIngrediente) =>
  `${p.dayTypeId}|${p.mealId}|${p.recetaId}|${a.ingredienteId}`;

/**
 * Lo que se propone al abrir el campo: **una porción entera**, que es lo que
 * ella acaba escribiendo en la mayoría de los casos. Con 2 g de aguacate
 * delante, dejar el campo con esos 2 g obliga a borrarlos primero.
 */
function propuesta(a: AvisoDeIngrediente): string {
  if (a.tipo === 'desproporcionada') return String(a.gramos ?? '');
  const porcion = a.porPorcion ? Math.round(a.porPorcion) : undefined;
  return String(porcion ?? a.gramos ?? '');
}

const COLOR: Record<AvisoDeIngrediente['tipo'], string> = {
  ridicula: 'text-amber-700',
  desproporcionada: 'text-amber-700',
  cero: 'text-rose-700',
};

export function PlatosQueMirar({ platos, onFijar, onQuitar }: Props) {
  const [valores, setValores] = useState<Record<string, string>>({});

  if (!platos.length) return null;

  const dias = porTipoDeDia(platos);

  return (
    <Card
      title={cuantosQueda(platos)}
      subtitle="Cantidades que no se pueden servir, o que no caben en un plato. No se ha cambiado nada: decides tú."
    >
      <div className="space-y-5">
        {dias.map((dia) => (
          <section key={dia.dayTypeId}>
            <h3 className="mb-2 text-[11px] font-bold tracking-[0.15em] text-brand-700 uppercase">
              {dia.dayTypeNombre}
            </h3>

            <div className="space-y-3">
              {dia.platos.map((p) => (
                <div
                  key={`${p.mealId}-${p.recetaId}`}
                  className="rounded-lg border border-slate-200 p-3"
                >
                  <p className="text-sm font-medium text-slate-800">
                    {p.recetaNombre}{' '}
                    <span className="text-xs font-normal text-slate-500">· {p.mealNombre}</span>
                  </p>

                  <ul className="mt-2 space-y-2">
                    {p.avisos.map((a) => {
                      const k = clave(p, a);
                      const valor = valores[k] ?? propuesta(a);
                      const n = Number(valor.replace(',', '.'));
                      return (
                        <li
                          key={a.ingredienteId}
                          className="flex flex-wrap items-center gap-2 border-t border-slate-100 pt-2"
                        >
                          <span className="min-w-28 flex-1 text-xs text-slate-700">
                            {a.nombre}
                            <span className={`block ${COLOR[a.tipo]}`}>{a.texto}</span>
                          </span>

                          <label className="flex items-center gap-1 text-xs text-slate-500">
                            <input
                              type="number"
                              min={0}
                              inputMode="decimal"
                              aria-label={`Gramos de ${a.nombre}`}
                              value={valor}
                              onChange={(e) =>
                                setValores((v) => ({ ...v, [k]: e.target.value }))
                              }
                              className="tnum w-20 rounded-md border border-slate-300 px-2 py-1 text-right text-sm text-slate-900"
                            />
                            {a.unidad}
                          </label>

                          <Button
                            variant="outline"
                            disabled={!Number.isFinite(n) || n <= 0}
                            onClick={() =>
                              onFijar(p.dayTypeId, p.mealId, p.recetaId, a.ingredienteId, n)
                            }
                          >
                            Fijar
                          </Button>

                          {/*
                            Quitar no es poner a cero: un ingrediente con «0 g»
                            sigue en la hoja de la nevera y en la cabeza de
                            quien cocina.
                          */}
                          <button
                            type="button"
                            title={`Quitar ${a.nombre} del plato`}
                            aria-label={`Quitar ${a.nombre} del plato`}
                            onClick={() =>
                              onQuitar(p.dayTypeId, p.mealId, p.recetaId, a.ingredienteId)
                            }
                            className="rounded-md px-2 py-1 text-sm text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                          >
                            ×
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                </div>
              ))}
            </div>
          </section>
        ))}
      </div>
    </Card>
  );
}

/** «3 platos que mirar», que es lo que se busca al entrar. */
function cuantosQueda(platos: Plato[]): string {
  return cuantosPlatos(platos);
}
