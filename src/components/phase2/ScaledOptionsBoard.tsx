import { useMemo, useState } from 'react';
import type { Alimento } from '../../types/food';
import type { DayType, Meal } from '../../types/plan';
import type { MacroBucket } from '../../data/exchangeGroups';
import { EXCHANGE_GROUPS } from '../../data/exchangeGroups';
import type { PorcionesMarcadas } from '../../types/diary';
import { MIN_VERDURA_G } from '../../data/exchangeGroups';
import {
  BUCKET_LABEL,
  describirReparto,
  textoItem,
  type ItemOpcion,
  type OpcionEscalada,
} from '../../utils/mealOptions';
import { coincide } from '../../utils/similitud';
import { SUBGRUPOS_ABIERTOS } from '../../utils/subgruposAbiertos';
import { columnasDeComida } from '../../utils/combosGuardados';
import {
  alimentosDeComida,
  libresDeComida,
  notaAceite,
  repartoElegible,
} from '../../utils/pantry';
import { marcadoDeBucket, opcionElegida } from '../../utils/marcado';
import {
  alternativasDe,
  conAlimentoCambiado,
  opcionDeLoMarcado,
} from '../../utils/cambiarAlimento';
import { fmt } from '../common/ui';

interface Props {
  dayType: DayType;
  meal: Meal;
  foods: Alimento[];
  /** 'documento' para imprimir · 'editor' para la nutricionista. */
  modo?: 'documento' | 'editor';
  /** Si se pasa, las opciones son pulsables y se marcan. */
  porciones?: PorcionesMarcadas;
  onElegir?: (opcion: OpcionEscalada) => void;
  onNota?: (texto: string) => void;
  onPostre?: (texto: string) => void;
  /** Marcar como hecha y comida libre, junto al nombre de la comida. */
  acciones?: React.ReactNode;
  /**
   * Si un alimento del catálogo se le puede ofrecer a esta persona. Al cambiar
   * un alimento se abre el catálogo de su subgrupo, y en la proteína están el
   * marisco, el huevo y el pescado: sin esto se le ofrecerían gambas a una
   * alérgica al crustáceo. Sin pasarlo no se filtra nada, que es lo que quiere
   * la vista previa de la nutricionista y el PDF.
   */
  permitido?: (f: Alimento) => boolean;
}

/**
 * LA LISTA QUE SALE AL PULSAR UN ALIMENTO
 *
 * En la fruta y la verdura salen todas las del catálogo, no sólo las de su
 * despensa (ver `utils/cambiarAlimento.ts`), así que pueden ser cuarenta: con
 * cuarenta en pantalla la lista es ilegible y hay que poder escribir «pera».
 * Es el mismo buscador que la fase 3 pone en «Fruta».
 *
 * Con pocas —un cambio de almidón entre los tres que ella dejó— no sale nada:
 * una caja de búsqueda sobre cuatro líneas es un paso inventado.
 */
const CON_BUSCADOR = 8;

function ListaDeCambio({
  item,
  alternativas,
  suyos,
  onElegir,
}: {
  item: ItemOpcion;
  alternativas: ItemOpcion[];
  /** Ids de lo que su nutricionista le puso en esta comida. Van primero. */
  suyos: Set<string>;
  onElegir: (alt: ItemOpcion) => void;
}) {
  const [q, setQ] = useState('');
  const buscar = alternativas.length > CON_BUSCADOR;
  const visibles = q.trim() ? alternativas.filter((a) => coincide(a.nombre, q)) : alternativas;
  /* «Buscar fruta…», «Buscar proteicos magros…»: el nombre de su subgrupo. */
  const comoSeLlama =
    SUBGRUPOS_ABIERTOS[item.grupo]?.toLowerCase() ??
    EXCHANGE_GROUPS[item.grupo]?.nombre.toLowerCase() ??
    'alimento';

  return (
    <div className="rounded-lg border border-brand-200 bg-brand-50/40 p-1.5">
      {buscar && (
        <input
          autoFocus
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder={`Buscar ${comoSeLlama}…`}
          className="mb-1 w-full rounded-md border border-brand-200 bg-white px-2 py-1.5 text-[12px] outline-none focus:border-brand-400"
        />
      )}
      <ul className="max-h-44 space-y-0.5 overflow-auto">
        {visibles.map((alt, i) => (
          <li key={alt.foodId}>
            {/*
              LO SUYO PRIMERO, Y LO DEMÁS DETRÁS DE UNA LÍNEA
              ==========================================================
              El subgrupo entero se abre porque se pidió —«quiero poder buscar
              más opciones»— pero lo que compuso su nutricionista no se diluye
              entre veintiséis: va arriba, y lo demás debajo de un rótulo que
              dice lo que es.
            */}
            {!suyos.has(alt.foodId) && (i === 0 || suyos.has(visibles[i - 1].foodId)) && (
              <p className="mt-1.5 mb-0.5 px-1.5 text-[9px] font-medium tracking-wide text-slate-400 uppercase">
                Otros {comoSeLlama}
              </p>
            )}
            <button
              onClick={() => onElegir(alt)}
              className="w-full rounded px-1.5 py-1 text-left text-[12px] text-slate-700 transition hover:bg-white"
            >
              {textoItem(alt)}
            </button>
          </li>
        ))}
        {!visibles.length && (
          <li className="px-1.5 py-1 text-[11px] text-slate-500">
            Nada con «{q.trim()}» en {comoSeLlama}.
          </li>
        )}
      </ul>
    </div>
  );
}

/**
 * FASE 2 — cada opción trae los gramos ya multiplicados por lo que le toca
 * al cliente en esa comida. Si es interactiva, pulsar una la deja marcada
 * y sustituye a la que hubiera de ese mismo macro.
 */
export function ScaledOptionsBoard({
  dayType,
  meal,
  foods,
  modo = 'documento',
  porciones,
  onElegir,
  onNota,
  onPostre,
  acciones,
  permitido,
}: Props) {
  const interactivo = !!porciones && !!onElegir;
  /**
   * El alimento cuya lista de alternativas está abierta. Sólo uno a la vez: son
   * listas cortas, pero abrir dos a la vez convierte la comida en un formulario.
   */
  const [cambiando, setCambiando] = useState<string | null>(null);

  /** El aceite de cocción sale del reparto antes de generar opciones. */
  const { reserva } = useMemo(() => repartoElegible(dayType, meal), [dayType, meal]);
  const aceite = notaAceite(foods, reserva);

  /**
   * Lo que su nutricionista le puso en esta comida. Al abrir el subgrupo
   * entero hace falta saber dónde acaba lo suyo y empieza el resto: sin esa
   * línea, lo que ella compuso se diluye entre veintiséis alimentos.
   */
  const deSuDespensa = useMemo(
    () => new Set<string>(alimentosDeComida(dayType, meal, foods).map((f) => f.id)),
    [dayType, meal, foods],
  );

  /**
   * LA QUE ESTÁ MARCADA SIEMPRE SALE, AUNQUE NO ESTÉ EN LA LISTA
   *
   * Al cambiar la fruta nace una combinación que no estaba: «avena con
   * manzana» no es ninguna de las que ella guardó. Sin esto, la clienta la
   * pulsaba y la comida se quedaba en blanco — parecía que el cambio no había
   * hecho nada. Se añade al final de su columna y se enseña elegida.
   *
   * Se mira si alguna de las que ya están sale marcada, **no si el id coincide**:
   * una combinación guardada por la nutricionista conserva su propio id
   * (`materializar`), así que «avena con arándanos» compuesta por ella y la
   * misma rehecha desde lo marcado no se llaman igual — y comparando ids se
   * pintaba dos veces.
   */
  const conLaElegida = (opciones: OpcionEscalada[], bucket: MacroBucket) => {
    if (!porciones) return opciones;
    if (opciones.some((o) => opcionElegida(porciones, meal.id, o))) return opciones;
    const marcada = opcionDeLoMarcado(porciones, meal.id, bucket, foods);
    return marcada ? [...opciones, marcada] : opciones;
  };

  /** Si la nutricionista ha guardado combinaciones, mandan las suyas. */
  const columnas = useMemo(
    () =>
      /*
       * Se le pasa lo que lleva marcado: si ya ha elegido lentejas en el
       * carbohidrato, la columna de proteína pide sólo lo que falta. Ver
       * `columnasDeComida`.
       */
      columnasDeComida(dayType, meal, foods, { porciones }).map((c) => ({
        bucket: c.bucket,
        total: c.objetivo.porciones,
        porSubgrupo: c.objetivo.porSubgrupo,
        kcalMaximas: c.objetivo.kcalMaximas,
        opciones: conLaElegida(c.opciones, c.bucket),
        propias: c.propias,
        cubiertoPorOtro: c.cubiertoPorOtro ?? 0,
        cubiertoDelTodo: !!c.cubiertoDelTodo,
      })),
    [dayType, meal, foods, porciones],
  );

  const esPrincipal = meal.slot === 'comida' || meal.slot === 'cena';

  /** Los que ella le puso y no gastan intercambios: van en el pie. */
  const libres = useMemo(() => libresDeComida(dayType, meal, foods), [dayType, meal, foods]);

  if (!columnas.length) return null;

  return (
    <section className="print-sheet break-inside-avoid rounded-xl border border-slate-200 bg-white">
      <header className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 px-5 py-2.5">
        {/* Mismo criterio que en la tarjeta de fase 1: el nombre de la comida
            orienta, así que se lee — ni mayúsculas ni gris de adorno. */}
        <h3 className="text-lg font-semibold text-slate-500">{meal.nombre}</h3>
        {acciones && <div className="flex flex-wrap items-center gap-1.5 no-print">{acciones}</div>}
      </header>

      <div className="grid gap-5 p-5 md:grid-cols-3">
        {columnas.map((col) => {
          /*
           * Lo que ya trae otro macro no cuenta aquí: el objetivo ya lo
           * descontó, así que contarlo también en lo marcado dejaría la
           * columna en «a medias» con todo elegido.
           */
          const marcado = porciones
            ? marcadoDeBucket(porciones, meal.id, col.bucket, foods) - col.cubiertoPorOtro
            : 0;
          const completo =
            interactivo && (col.cubiertoDelTodo || Math.abs(marcado - col.total) < 0.01);

          return (
            <div key={col.bucket}>
              <div className="flex items-baseline justify-between gap-2">
                <p className="text-xs font-semibold text-slate-800">{BUCKET_LABEL[col.bucket]}</p>
                {interactivo && (
                  <span
                    className={`tnum rounded px-1.5 py-0.5 text-[10px] ${
                      completo
                        ? 'bg-emerald-50 text-emerald-700'
                        : marcado > 0
                          ? 'bg-amber-50 text-amber-800'
                          : 'bg-slate-100 text-slate-500'
                    }`}
                  >
                    {completo ? 'elegido ✓' : marcado > 0 ? 'a medias' : 'sin elegir'}
                  </span>
                )}
              </div>
              <p className="tnum mb-2 text-[10px] text-slate-400">
                {fmt(col.total, col.total % 1 ? 1 : 0)}{' '}
                {col.total === 1 ? 'porción' : 'porciones'} · {describirReparto(col.porSubgrupo)}
                {modo === 'editor' && (
                  <>
                    {' '}
                    · hasta {fmt(col.kcalMaximas)} kcal
                    {col.propias && <span className="text-brand-600"> · tus combinaciones</span>}
                  </>
                )}
              </p>

              {/*
                POR QUÉ PIDE MENOS DE LO PAUTADO
                Las lentejas traen proteína, así que al elegirlas la columna de
                proteína baja. Sin decirlo, parece que la app se ha equivocado.
              */}
              {col.cubiertoPorOtro > 0 && (
                <p className="mb-2 rounded-lg bg-brand-50 px-2 py-1 text-[10px] leading-snug text-brand-800">
                  {fmt(col.cubiertoPorOtro, col.cubiertoPorOtro % 1 ? 1 : 0)}{' '}
                  {col.cubiertoPorOtro === 1 ? 'porción ya te la trae' : 'porciones ya te las trae'}{' '}
                  lo que has elegido antes.
                </p>
              )}

              {col.cubiertoDelTodo ? (
                <p className="text-[11px] text-brand-700">
                  Ya lo cubre lo que has elegido: aquí no tienes que poner nada.
                </p>
              ) : col.opciones.length === 0 ? (
                <p className="text-[11px] text-amber-700">
                  Sin combinaciones posibles para {meal.nombre.toLowerCase()}. Revisa la despensa de
                  esta comida.
                </p>
              ) : (
                <ul className="space-y-1">
                  {col.opciones.map((o) => {
                    const elegida = porciones ? opcionElegida(porciones, meal.id, o) : false;

                    const contenido = (
                      <>
                        {o.items.map((it, i) => (
                          <span key={it.foodId}>
                            {i > 0 && <span className="text-slate-400">, </span>}
                            {textoItem(it)}
                          </span>
                        ))}
                        {o.unificada && modo === 'editor' && (
                          <span className="ml-1 text-[10px] text-amber-600">
                            (todo de un alimento)
                          </span>
                        )}
                      </>
                    );

                    if (!interactivo) {
                      /*
                        LO QUE PODRÁ CAMBIAR, EN LA VISTA PREVIA
                        Aquí no hay nada pulsable —esta pantalla es para mirar—
                        así que ninguna opción llega a estar elegida y el botón
                        de cambiar no aparecía nunca: desde la ficha parecía que
                        la función no existía. Se dice en gris, sin poder
                        tocarlo, que es lo que hace falta para comprobar que le
                        has dejado bastantes frutas donde elegir.
                      */
                      const cambiables =
                        modo === 'editor'
                          ? o.items
                              .map((it) => ({
                                it,
                                otras: alternativasDe(it, dayType, meal, foods, permitido),
                              }))
                              .filter((x) => x.otras.length > 0)
                          : [];

                      return (
                        <li key={o.id} className="text-[13px] leading-snug">
                          <span className="flex items-baseline gap-1.5">
                            <span className="mt-1.5 h-1 w-1 shrink-0 rounded-full bg-slate-400" />
                            <span className="text-slate-700">{contenido}</span>
                          </span>
                          {cambiables.map(({ it }) => (
                            <span
                              key={it.foodId}
                              className="mt-0.5 ml-3.5 block text-[10px] leading-snug text-slate-400 no-print"
                            >
                              {/*
                                La lista es el catálogo entero de su subgrupo,
                                así que enumerar cuatro y «y 36 más» haría
                                pensar que hay una lista corta que revisar. Lo
                                que hay que saber es que puede elegir el que
                                quiera, y de qué.
                              */}
                              puede cambiar {it.nombre.toLowerCase()} por cualquier{' '}
                              {(
                                SUBGRUPOS_ABIERTOS[it.grupo] ??
                                EXCHANGE_GROUPS[it.grupo]?.nombre ??
                                'alimento'
                              ).toLowerCase()}
                            </span>
                          ))}
                        </li>
                      );
                    }

                    return (
                      <li key={o.id}>
                        {/*
                          El segundo toque la quita y la comida se queda en
                          blanco. Antes, una vez marcada algo tenía que quedar
                          marcado sí o sí: sólo se podía cambiar por otra
                          opción. Y arrepentirse es normal —te equivocaste de
                          comida, o al final no lo comiste—, así que la única
                          salida era dejar puesto algo que no era verdad.
                        */}
                        <button
                          onClick={() => onElegir?.(o)}
                          aria-pressed={elegida}
                          title={elegida ? 'Vuelve a pulsar para quitarla' : undefined}
                          className={`flex w-full items-baseline gap-1.5 rounded-lg px-2 py-1.5 text-left text-[13px] leading-snug transition ${
                            elegida
                              ? 'bg-brand-50 text-brand-900 ring-1 ring-brand-300'
                              : 'text-slate-700 hover:bg-slate-50'
                          }`}
                        >
                          <span
                            className={`mt-1 flex h-3.5 w-3.5 shrink-0 items-center justify-center rounded-full text-[9px] ${
                              elegida
                                ? 'bg-brand-600 text-white'
                                : 'border border-slate-300 text-transparent'
                            }`}
                            aria-hidden
                          >
                            ✓
                          </span>
                          <span>{contenido}</span>
                        </button>

                        {/*
                          CAMBIAR UN ALIMENTO SIN CAMBIAR DE OPCIÓN
                          Si ella compuso «avena con arándanos», ésa es la única
                          que sale: el día que no le apetezcan arándanos no hay
                          nada que hacer. Aquí se pulsa el alimento y salen sus
                          alternativas con los gramos ya hechos; la avena se
                          queda. Ver `utils/cambiarAlimento.ts`.

                          Sólo bajo la opción elegida: con cinco opciones de dos
                          alimentos cada una, diez botones de cambiar convierten
                          la comida en un formulario.
                        */}
                        {elegida && (
                          <div className="mt-1 ml-5 space-y-1">
                            <div className="flex flex-wrap items-center gap-1">
                              <span className="text-[10px] text-slate-400">Cambiar:</span>
                              {o.items.map((it) => {
                                const otras = alternativasDe(
                                  it,
                                  dayType,
                                  meal,
                                  foods,
                                  permitido,
                                  true,
                                );
                                if (!otras.length) return null;
                                const abierto = cambiando === `${o.id}:${it.foodId}`;
                                return (
                                  <button
                                    key={it.foodId}
                                    onClick={() =>
                                      setCambiando(abierto ? null : `${o.id}:${it.foodId}`)
                                    }
                                    aria-expanded={abierto}
                                    className={`rounded-full border px-2 py-0.5 text-[10px] transition ${
                                      abierto
                                        ? 'border-brand-500 bg-brand-600 text-white'
                                        : 'border-slate-200 bg-white text-slate-600 hover:border-brand-300'
                                    }`}
                                  >
                                    {it.nombre} ⇄
                                  </button>
                                );
                              })}
                            </div>

                            {o.items.map((it) => {
                              if (cambiando !== `${o.id}:${it.foodId}`) return null;
                              return (
                                <ListaDeCambio
                                  key={it.foodId}
                                  item={it}
                                  alternativas={alternativasDe(
                                    it,
                                    dayType,
                                    meal,
                                    foods,
                                    permitido,
                                    true,
                                  )}
                                  suyos={deSuDespensa}
                                  onElegir={(alt) => {
                                    /* Elegir la nueva sustituye a la de este
                                       macro: no hay que quitar la vieja a
                                       mano. */
                                    onElegir?.(conAlimentoCambiado(o, it.foodId, alt));
                                    setCambiando(null);
                                  }}
                                />
                              );
                            })}
                          </div>
                        )}
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
          );
        })}
      </div>

      <footer className="space-y-1 border-t border-slate-100 px-5 py-3 text-[11px] text-slate-600">
        {aceite && (
          <p className="text-amber-800">
            <strong className="font-medium">{aceite}</strong> — ya reservado, no hace falta elegirlo.
          </p>
        )}

        {/* Lo que no gasta nada: si no se dice, no se sabe que se puede. */}
        {libres.length > 0 && (
          <p>
            <strong className="font-medium">Libres, al gusto:</strong>{' '}
            {libres.map((f) => f.nombre.toLowerCase()).join(', ')}
          </p>
        )}

        {esPrincipal && (
          <p>
            <strong className="font-medium">Nota:</strong> verdura ilimitada (mínimo ½ plato:{' '}
            {MIN_VERDURA_G} g)
          </p>
        )}

        {modo === 'editor' ? (
          <>
            <label className="block">
              <span className="text-slate-500">Nota para esta comida</span>
              <input
                value={dayType.notas?.[meal.id] ?? ''}
                onChange={(e) => onNota?.(e.target.value)}
                placeholder="Complemento, bebida, indicaciones…"
                className="mt-0.5 w-full rounded border border-slate-200 px-2 py-1 text-[11px] outline-none focus:border-brand-400"
              />
            </label>
            {meal.slot === 'cena' && (
              <label className="block">
                <span className="text-slate-500">Postre</span>
                <input
                  value={dayType.postre ?? ''}
                  onChange={(e) => onPostre?.(e.target.value)}
                  className="mt-0.5 w-full rounded border border-slate-200 px-2 py-1 text-[11px] outline-none focus:border-brand-400"
                />
              </label>
            )}
          </>
        ) : (
          <>
            {dayType.notas?.[meal.id] && <p>{dayType.notas[meal.id]}</p>}
            {meal.slot === 'cena' && dayType.postre && (
              <p>
                <strong className="font-medium">Postre:</strong> {dayType.postre}
              </p>
            )}
          </>
        )}
      </footer>
    </section>
  );
}
