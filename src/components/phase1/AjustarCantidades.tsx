import { useMemo, useState } from 'react';
import { comoSeDice, dondeSeNombra } from '../../utils/recetaParaElla';
import type { Receta } from '../../types/recipe';
import type { Alimento } from '../../types/food';
import type { ExchangeCounts } from '../../utils/exchanges';
import { exchangesToMacros } from '../../utils/exchanges';
import { EXCHANGE_GROUPS, type MacroBucket } from '../../data/exchangeGroups';
import { scaleRecipe } from '../../utils/recipeScaling';
import { composicionDesdeIngredientes } from '../../utils/recipeComposition';
import { estadoComida, avisoDeGrasa } from '../../utils/completitud';
import { BUCKET_LABEL } from '../../utils/mealOptions';
import {
  TIPOS_ACOMPANAMIENTO,
  LABEL_ACOMPANAMIENTO,
  type Acompanamiento,
  type IngredienteAnadido,
  type TipoAcompanamiento,
} from '../../types/plan';
import { gramosPorIntercambio } from '../../utils/recipeComposition';
import { FoodPicker } from '../food/FoodPicker';
import { uid } from '../../utils/storage';
import { esUnidadMedible } from '../../types/food';
import { Button, Input, fmt } from '../common/ui';

interface Props {
  receta: Receta;
  /** Intercambios pautados de esta comida, para esta clienta. */
  requeridos: ExchangeCounts;
  foods: Alimento[];
  /**
   * Por qué un alimento está vetado para esta persona. El catálogo que llega
   * es el **completo** —hace falta para escalar y para detectar lo prohibido—,
   * así que lo vetado no se esconde: sale en ámbar con el motivo.
   */
  motivoBloqueo?: (food: Alimento) => string | undefined;
  /** Gramos ya ajustados a mano: ingredienteId → gramos. */
  ajustes: Record<string, number>;
  /** Lo que ya se le ha puesto al lado. */
  acompanamientos?: Acompanamiento[];
  /** Ingredientes ya quitados para esta clienta (ingredienteId). */
  quitados?: string[];
  /** Ingredientes que ya le metió a la receta a esta clienta. */
  anadidos?: IngredienteAnadido[];
  /**
   * El banco entero, para poder poner al lado un acompañamiento ya escrito
   * —la ensalada de tomate, el puré— en vez de sus alimentos uno a uno.
   */
  recetas?: Receta[];
  /**
   * Cómo se le cuenta a ella esta receta: el nombre y los pasos que ya se le
   * hayan reescrito. Vacío = los del banco.
   */
  retoque?: { nombre?: string; preparacion?: string };
  onGuardar: (
    ajustes: Record<string, number>,
    acompanamientos: Acompanamiento[],
    quitados: string[],
    anadidos: IngredienteAnadido[],
    retoque?: { nombre?: string; preparacion?: string },
  ) => void;
  onCerrar: () => void;
}

/** «3», «3½»: las medias porciones son parte del sistema. */
const porciones = (n: number): string => {
  const entero = Math.floor(n + 0.001);
  const media = n - entero >= 0.4;
  if (!media) return String(entero);
  return entero === 0 ? '½' : `${entero}½`;
};

const TONO: Record<MacroBucket, string> = {
  proteina: 'text-brand-800',
  carbohidrato: 'text-amber-800',
  grasa: 'text-rose-800',
};

/**
 * AJUSTAR LAS CANTIDADES A MANO
 *
 * La app escala la receta a lo pautado y propone unos gramos. Pero la última
 * palabra es de quien pauta: a veces conviene subir el pan y bajar el aceite
 * aunque los macros salgan parecidos, o cuadrar a un número redondo que la
 * clienta pueda medir sin báscula.
 *
 * Arriba va lo pautado de esa comida, que es la referencia contra la que se
 * decide. Debajo, cada ingrediente con sus gramos editables. Y al final, cómo
 * quedan los macros con lo que hay escrito ahora mismo.
 *
 * Lo que se guarda vive en el plan de esa clienta, no en la receta del banco:
 * la misma receta se cuadra distinto según a quién se le pauta.
 */
export function AjustarCantidades({
  receta,
  requeridos,
  foods,
  motivoBloqueo,
  ajustes,
  acompanamientos: inicial = [],
  quitados: quitadosIniciales = [],
  anadidos: anadidosIniciales = [],
  retoque,
  recetas = [],
  onGuardar,
  onCerrar,
}: Props) {
  const [valores, setValores] = useState<Record<string, number>>(ajustes);
  const [acompanamientos, setAcompanamientos] = useState<Acompanamiento[]>(inicial);
  const [quitados, setQuitados] = useState<string[]>(quitadosIniciales);
  const [anadidos, setAnadidos] = useState<IngredienteAnadido[]>(anadidosIniciales);
  const [tipo, setTipo] = useState<TipoAcompanamiento>('acompanamiento');

  /**
   * CÓMO SE LE CUENTA A ELLA
   * ========================
   * «En el arroz al wok no come pimiento: le quito el pimiento de los
   * ingredientes y del procedimiento, y si en el título tiene algo alusivo al
   * pimiento se lo quito también.»
   *
   * Se edita aquí y no en «Editar receta» porque es el mismo gesto: se quita
   * el pimiento y, acto seguido, hay que quitarlo del texto. En «Editar
   * receta» se cambiaría el banco, y eso se lo quita a las otras treinta.
   *
   * El campo empieza **vacío** y enseña el texto del banco como marca de agua:
   * así se distingue «no he tocado nada» de «le he escrito esto», y la receta
   * del banco puede seguir cambiando mientras ella no la haya reescrito.
   */
  const [nombre, setNombre] = useState(retoque?.nombre ?? '');
  const [preparacion, setPreparacion] = useState(retoque?.preparacion ?? '');
  const [retocando, setRetocando] = useState(!!(retoque?.nombre || retoque?.preparacion));

  /*
   * Lo que se ha quitado y sigue nombrado en el texto. No se reescribe solo:
   * «saltea el pollo con el pimiento» borrado entero se lleva el pollo. Lo
   * que no puede pasar es que se te pase.
   */
  const seSiguenNombrando = quitados
    .map((id) => {
      const ing = receta.ingredientes.find((i) => i.id === id);
      if (!ing) return undefined;
      const donde = dondeSeNombra(
        { ...receta, nombre: nombre || receta.nombre, preparacion: preparacion || receta.preparacion },
        ing.nombre,
      );
      const dicho = comoSeDice(donde);
      return dicho ? { nombre: ing.nombre, dicho } : undefined;
    })
    .filter(Boolean) as { nombre: string; dicho: string }[];

  /**
   * QUITARLE UN INGREDIENTE A ESTA CLIENTA
   *
   * «Le cuadra todo menos el pimentón.» Se quita aquí y no en el banco, que
   * allí se lo quitaría a las otras treinta. Se puede quitar **cualquiera**,
   * también el salmón: quien pauta sabe lo que hace, y si el plato se queda
   * sin proteína el resumen de abajo lo dice y se le pone algo al lado.
   *
   * Al quitarlo se le quita también el gramaje escrito a mano: si vuelve,
   * vuelve con lo que calcula la app, que es lo que se espera de algo que se
   * acaba de reponer.
   */
  const quitar = (id: string) => {
    setQuitados((q) => [...q, id]);
    setValores(({ [id]: _fuera, ...resto }) => resto);
  };

  const devolver = (id: string) => setQuitados((q) => q.filter((x) => x !== id));

  /**
   * METERLE UN INGREDIENTE A LA RECETA
   *
   * La otra mitad de lo de arriba: se le quita el pimentón y se le pone
   * zanahoria. Y la zanahoria va **en la receta**, no bajo «Además»: se pica y
   * se cocina con lo demás, así que aparece en la lista de ingredientes como
   * cualquier otro. Un acompañamiento es el yogur que se come después.
   *
   * Entra con una porción, que es la medida con la que se piensa; desde ahí se
   * le cambian los gramos como a los demás.
   */
  const meter = (f: Alimento) => {
    const gpi = gramosPorIntercambio(f);
    setAnadidos((prev) => [
      ...prev,
      {
        id: uid('ing_'),
        foodId: f.id,
        nombre: f.nombre,
        gramos: gpi ? Math.round(gpi) : f.gramos || 100,
        unidad: f.unidad ?? 'g',
      },
    ]);
  };

  const sacar = (id: string) => setAnadidos((prev) => prev.filter((a) => a.id !== id));

  const gramosDelAnadido = (id: string, v: string) =>
    setAnadidos((prev) =>
      prev.map((a) => (a.id === id ? { ...a, gramos: Math.max(0, Number(v) || 0) } : a)),
    );

  /** Lo que propone la app, sin ajustes: es el punto de partida. */
  const propuesta = useMemo(
    () => scaleRecipe(receta, requeridos, foods),
    [receta, requeridos, foods],
  );

  /** Lo que hay ahora mismo, con lo escrito a mano y los acompañamientos. */
  const actual = useMemo(
    () =>
      scaleRecipe(receta, requeridos, foods, valores, acompanamientos, quitados, anadidos),
    [receta, requeridos, foods, valores, acompanamientos, quitados, anadidos],
  );

  /**
   * Los macros de verdad de lo que hay escrito. No se pueden sacar del
   * escalado —que razona en intercambios— porque al cambiar los gramos a mano
   * la relación se rompe: hay que volver a leer el catálogo.
   */
  const enPlato = useMemo(() => {
    const ingredientes = actual.ingredientes.map((i) => ({
      ...i,
      cantidad_base: i.cantidad_final,
    }));
    /*
     * Exacto, no redondeado: aquí se decide si la comida cuadra, y media
     * porción perdida por ingrediente es justo lo que hacía dudar del número.
     */
    return composicionDesdeIngredientes({ ingredientes }, foods).exacto as ExchangeCounts;
  }, [actual.ingredientes, foods]);

  const resumen = useMemo(() => estadoComida(requeridos, enPlato), [requeridos, enPlato]);
  const grasa = useMemo(() => avisoDeGrasa(requeridos, enPlato), [requeridos, enPlato]);

  /** Lo pautado, en el idioma con el que se decide: porciones por subgrupo. */
  const pauta = (Object.entries(requeridos) as [keyof typeof EXCHANGE_GROUPS, number][])
    .filter(([g, n]) => n > 0 && !EXCHANGE_GROUPS[g].ilimitado)
    .sort(([a], [b]) => EXCHANGE_GROUPS[a].orden - EXCHANGE_GROUPS[b].orden);

  const hayAjustes = Object.keys(valores).length > 0;

  /**
   * PONER UN ACOMPAÑAMIENTO DEL BANCO
   *
   * Al lado del salmón va la ensalada de tomate entera, no sus cuatro
   * alimentos buscados de uno en uno. Entra con los gramos con los que está
   * escrita —un acompañamiento no se escala: es la guarnición de siempre— y
   * desde ahí se retoca como cualquier otro.
   *
   * Sólo cuentan los ingredientes enlazados al catálogo, que son los únicos de
   * los que se sabe cuánto aportan. La verdura y lo que no gasta intercambios
   * —gelatinas, bebida de almendras— entran igual y suman cero: es justo lo
   * que se espera de ellos.
   */
  const guarniciones = useMemo(() => recetas.filter((r) => r.acompanamiento), [recetas]);

  const ponerGuarnicion = (r: Receta) => {
    /*
     * Entran TODOS sus ingredientes, también la sal y el eneldo. No hay que
     * meterlos en la base de datos para que se vean: sin alimento enlazado
     * salen «al gusto» y suman cero, que es exactamente lo que aportan.
     */
    const nuevos = r.ingredientes.map((i) => ({
      id: uid('ac_'),
      foodId: i.foodId,
      nombre: i.nombre,
      gramos: i.cantidad_base ?? 0,
      unidad: i.unidad || 'g',
      // El tipo elegido arriba: así un café con leche entra como «Café».
      tipo,
      deReceta: r.id,
      deRecetaNombre: r.nombre,
    }));
    setAcompanamientos((prev) => [...prev, ...nuevos]);
  };

  /**
   * Lo puesto, agrupado por el acompañamiento del que salió. Los sueltos —un
   * yogur, un café— son un grupo de uno y se ven igual que antes.
   */
  const grupos = useMemo(() => {
    const out: { clave: string; receta?: Receta; suyos: Acompanamiento[] }[] = [];
    for (const a of acompanamientos) {
      const clave = a.deReceta ?? a.id;
      const ya = out.find((g) => g.clave === clave);
      if (ya) ya.suyos.push(a);
      else
        out.push({
          clave,
          receta: a.deReceta ? recetas.find((r) => r.id === a.deReceta) : undefined,
          suyos: [a],
        });
    }
    return out;
  }, [acompanamientos, recetas]);

  /** Lo que no está enlazado no cuenta, y callárselo sería mentir. */
  const sueltos = (r: Receta) => r.ingredientes.filter((i) => !i.foodId).length;

  const poner = (id: string, v: string) => {
    setValores((prev) => {
      if (v === '') {
        const { [id]: _fuera, ...resto } = prev;
        return resto;
      }
      return { ...prev, [id]: Number(v) };
    });
  };

  return (
    <div className="rounded-xl border border-brand-300 bg-white p-4">
      <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
        <h4 className="text-sm font-semibold text-brand-900">
          Cantidades de «{receta.nombre}»
        </h4>
        <span className="text-[11px] text-slate-400">
          Los cambios son sólo para esta clienta
        </span>
      </div>

      {/* ── Lo pautado, que es la referencia ──────────────── */}
      <div className="mb-3 rounded-lg bg-slate-50 px-3 py-2">
        <p className="text-[10px] font-medium tracking-wide text-slate-500 uppercase">
          Esta comida tiene pautado
        </p>
        <p className="mt-1 flex flex-wrap gap-x-3 gap-y-0.5 text-xs text-slate-700">
          {pauta.map(([g, n]) => (
            <span key={g}>
              <strong className="tnum font-semibold">{porciones(n)}</strong>{' '}
              {EXCHANGE_GROUPS[g].nombre.toLowerCase()}
            </span>
          ))}
        </p>
      </div>

      {/* ── Los ingredientes, con sus gramos ──────────────── */}
      <ul className="space-y-1.5">
        {actual.ingredientes
          .filter((ing) => !ing.acompanamiento)
          .map((ing) => {
          const sugerido = propuesta.ingredientes.find((p) => p.id === ing.id);
          /*
           * LA VERDURA TAMBIÉN LLEVA CANTIDAD, SI SE LE QUIERE PONER
           * ========================================================
           * Iba como texto fijo —«al gusto»— y no había dónde escribir. Pero
           * hay clientas que quieren saber exactamente cuánto brócoli echar, y
           * «al gusto» a quien cocina por primera vez no le dice nada.
           *
           * Ahora es un campo como los demás, vacío de entrada: **escribir una
           * cantidad la fija y borrarla la devuelve a «al gusto»**, que sigue
           * siendo lo normal y lo que se enseña si no se toca.
           *
           * El que NO lleva campo es el condimento sin gramaje —la sal, el
           * eneldo—: eso no se pesa, y un hueco en blanco al lado invita a
           * rellenarlo.
           */
          const aOjo = ing.cantidad_base == null || !ing.escalable;
          const sePuedePesar = aOjo && ing.grupo !== 'condimento';
          const libre = aOjo && !sePuedePesar;
          /* «150 al gusto» no se puede leer: ahí son gramos. */
          const unidadVisible = esUnidadMedible(ing.unidad) ? ing.unidad : 'g';

          return (
            <li key={ing.id} className="flex flex-wrap items-center gap-2">
              <span className="min-w-0 flex-1 truncate text-xs text-slate-700">
                {ing.nombre}
                <span className="ml-1.5 text-[10px] text-slate-400">
                  {EXCHANGE_GROUPS[ing.grupo as keyof typeof EXCHANGE_GROUPS]?.nombre.toLowerCase() ??
                    'condimento'}
                </span>
              </span>

              {ing.anadido ? (
                /* Los suyos llevan sus gramos escritos, no un factor. */
                <>
                  <Input
                    type="number"
                    min="0"
                    step="1"
                    value={ing.cantidad_final ?? ''}
                    onChange={(e) => gramosDelAnadido(ing.id, e.target.value)}
                    className="w-20 text-sm"
                  />
                  <span className="w-8 text-[11px] text-slate-400">{ing.unidad}</span>
                </>
              ) : libre ? (
                <span className="text-xs text-emerald-700">{ing.display}</span>
              ) : sePuedePesar ? (
                <>
                  <Input
                    type="number"
                    min="0"
                    step="1"
                    value={valores[ing.id] ?? ''}
                    placeholder="al gusto"
                    onChange={(e) => poner(ing.id, e.target.value)}
                    className="w-20 text-sm"
                    aria-label={`Cantidad de ${ing.nombre}`}
                  />
                  <span className="w-8 text-[11px] text-slate-400">
                    {valores[ing.id] == null ? '' : unidadVisible}
                  </span>
                </>
              ) : (
                <>
                  <Input
                    type="number"
                    min="0"
                    step="1"
                    value={valores[ing.id] ?? ing.cantidad_final ?? ''}
                    onChange={(e) => poner(ing.id, e.target.value)}
                    className="w-20 text-sm"
                  />
                  <span className="w-8 text-[11px] text-slate-400">{ing.unidad}</span>
                  {/* Lo que proponía la app, para poder volver de un vistazo. */}
                  {sugerido?.cantidad_final != null &&
                    valores[ing.id] != null &&
                    valores[ing.id] !== sugerido.cantidad_final && (
                      <button
                        onClick={() => poner(ing.id, '')}
                        className="text-[10px] text-brand-600 underline"
                        title="Volver a lo que calcula la app"
                      >
                        {sugerido.cantidad_final} {ing.unidad}
                      </button>
                    )}
                </>
              )}

              {/*
                QUITARLO PARA ESTA CLIENTA
                No se pone a cero: un ingrediente con «0 g» sigue saliendo en
                la receta, en el PDF y en la nevera, y leer «pimentón: 0 g» es
                peor que no leer nada.
              */}
              <button
                onClick={() => (ing.anadido ? sacar(ing.id) : quitar(ing.id))}
                aria-label={`Quitar ${ing.nombre}`}
                title="Quitárselo a esta clienta"
                className="rounded px-1 text-sm leading-none text-slate-300 transition hover:bg-rose-50 hover:text-rose-600"
              >
                ×
              </button>
            </li>
          );
        })}
      </ul>

      {/*
        METERLE UN INGREDIENTE A LA RECETA
        Va aquí, pegado a la lista, y no en «Acompañamientos»: la zanahoria
        que pones donde estaba el pimentón es parte del plato —se pica y se
        cocina con lo demás—, no algo que se come al lado.
      */}
      <div className="mt-2">
        <FoodPicker
          foods={foods}
          motivoBloqueo={motivoBloqueo}
          placeholder="Añadir un ingrediente a la receta…"
          limpiarTrasElegir
          onSelect={meter}
        />
        <p className="mt-1 text-[10px] leading-snug text-slate-400">
          Entra en la receta con una porción y luego le cambias los gramos. Sólo para esta
          clienta: el banco no se toca. La preparación sí la tendrás que retocar tú.
        </p>
      </div>

      {/*
        LO QUITADO SIGUE A LA VISTA
        Un cambio que no se puede deshacer da miedo de hacer, y además al
        repasar el plan hay que poder acordarse de qué le quitaste y por qué la
        receta cubre menos de lo que dice el banco.
      */}
      {quitados.length > 0 && (
        <div className="mt-2 flex flex-wrap items-center gap-1.5 rounded-lg bg-slate-50 px-2.5 py-2">
          <span className="text-[10px] tracking-wide text-slate-500 uppercase">
            No se lo pones:
          </span>
          {quitados.map((id) => {
            const ing = receta.ingredientes.find((i) => i.id === id);
            return (
              <button
                key={id}
                onClick={() => devolver(id)}
                title="Devolvérselo"
                className="rounded-full border border-slate-200 bg-white px-2 py-0.5 text-[11px] text-slate-600 transition hover:border-brand-300 hover:text-brand-700"
              >
                {ing?.nombre ?? id} <span aria-hidden>↩</span>
              </button>
            );
          })}
        </div>
      )}

      {/* ── Cómo se le cuenta a ella ──────────────────────── */}
      <div className="mt-2 rounded-lg border border-slate-200 p-2.5">
        {/*
          EL AVISO, NO LA TIJERA
          ======================
          La app no reescribe el texto sola: un paso puede decir «saltea el
          pollo con el pimiento», y borrarlo entero se lleva el pollo. Lo que
          sí hace es no dejar que se te pase — que es lo que pasaba: se quitaba
          el ingrediente y la receta seguía llamándose igual.
        */}
        {seSiguenNombrando.length > 0 && (
          <div className="mb-2 rounded-md bg-amber-50 px-2.5 py-2 text-[11px] leading-snug text-amber-800">
            {seSiguenNombrando.map((x) => (
              <p key={x.nombre}>
                <strong>{x.nombre}</strong> lo has quitado, pero sigue en {x.dicho}.
              </p>
            ))}
          </div>
        )}

        {!retocando ? (
          <button
            type="button"
            onClick={() => setRetocando(true)}
            className="text-[11px] font-medium text-brand-700 underline underline-offset-2"
          >
            Reescribir el nombre y la elaboración para ella
          </button>
        ) : (
          <>
            <p className="text-[10px] font-medium tracking-wide text-slate-500 uppercase">
              Cómo se lo cuentas a ella
            </p>
            <p className="mt-0.5 mb-2 text-[11px] leading-snug text-slate-600">
              Sólo para esta clienta. La receta del banco no se toca: en blanco
              se queda la de siempre.
            </p>

            <label className="block text-[11px] text-slate-600">
              Nombre
              <input
                value={nombre}
                onChange={(e) => setNombre(e.target.value)}
                placeholder={receta.nombre}
                aria-label="Nombre de la receta para esta clienta"
                className="mt-0.5 w-full rounded-md border border-slate-300 px-2 py-1 text-sm text-slate-900"
              />
            </label>

            <label className="mt-2 block text-[11px] text-slate-600">
              Elaboración
              <textarea
                value={preparacion}
                onChange={(e) => setPreparacion(e.target.value)}
                placeholder={receta.preparacion}
                aria-label="Elaboración para esta clienta"
                rows={5}
                className="mt-0.5 w-full rounded-md border border-slate-300 px-2 py-1 text-xs leading-relaxed text-slate-900"
              />
            </label>

            <div className="mt-1.5 flex flex-wrap gap-2">
              {/*
                Copiar la del banco para no reescribirla entera: lo normal es
                quitar una frase de tres, no inventar los pasos de cero.
              */}
              {!preparacion && receta.preparacion && (
                <button
                  type="button"
                  onClick={() => setPreparacion(receta.preparacion ?? '')}
                  className="text-[11px] text-brand-700 underline underline-offset-2"
                >
                  Partir de la del banco
                </button>
              )}
              {(nombre || preparacion) && (
                <button
                  type="button"
                  onClick={() => {
                    setNombre('');
                    setPreparacion('');
                  }}
                  className="text-[11px] text-slate-500 underline underline-offset-2"
                >
                  Volver a la del banco
                </button>
              )}
            </div>
          </>
        )}
      </div>

      {/* ── Lo que se le pone al lado ─────────────────────── */}
      <div className="mt-3 rounded-lg border border-brand-200 bg-brand-50/40 p-2.5">
        <p className="text-[10px] font-medium tracking-wide text-brand-800 uppercase">
          Acompañamientos
        </p>
        <p className="mt-0.5 mb-2 text-[11px] leading-snug text-slate-600">
          Para tapar un hueco sin tocar la receta: a una arepa con huevo no se le echa más
          huevo, se le pone un yogur al lado.
        </p>

        {acompanamientos.length > 0 && (
          <div className="mb-2 space-y-2">
            {/*
              LO PUESTO, AGRUPADO POR DE DÓNDE VIENE
              ======================================
              Un acompañamiento del banco entra con varios ingredientes. En una
              lista corrida se veían cuatro filas de gramos sin saber que eran
              «la salsa de yogur»: se sabía que había añadido algo, no qué.
            */}
            {grupos.map((g) => (
              <div key={g.clave} className="rounded-lg bg-white p-1.5">
                {g.receta && (
                  <div className="mb-1 flex items-center gap-2 px-0.5">
                    {g.receta.foto_url ? (
                      <img
                        src={g.receta.foto_url}
                        alt=""
                        className="h-6 w-6 rounded-full object-cover"
                      />
                    ) : (
                      <span className="h-6 w-6 rounded-full bg-brand-100" />
                    )}
                    <span className="min-w-0 flex-1 truncate text-xs font-semibold text-brand-900">
                      {g.receta.nombre}
                    </span>
                    <button
                      onClick={() =>
                        setAcompanamientos((prev) =>
                          prev.filter((x) => (x.deReceta ?? x.id) !== g.clave),
                        )
                      }
                      className="text-[11px] text-slate-400 transition hover:text-red-600"
                    >
                      Quitar
                    </button>
                  </div>
                )}
                <ul className="space-y-1">
                  {g.suyos.map((a) => (
              <li key={a.id} className="rounded bg-white px-2 py-1.5">
                {/*
                  El nombre arriba y entero. En una sola fila, con tres o cuatro
                  puestos, se quedaba en «Yogur grie…» y no se sabía cuál se
                  estaba editando.
                */}
                <p className="mb-1 flex flex-wrap items-baseline gap-1.5 text-xs text-slate-700">
                  <span className="font-medium">{a.nombre}</span>
                  {a.deRecetaNombre && (
                    <span className="text-[10px] text-slate-400">de {a.deRecetaNombre}</span>
                  )}
                  {!a.foodId && (
                    <span className="rounded-full bg-slate-100 px-1.5 py-0.5 text-[9px] text-slate-500">
                      al gusto · no cuenta
                    </span>
                  )}
                </p>
                <div className="flex items-center gap-2">
                <span className="w-20 shrink-0 text-[10px] text-brand-700">
                  {LABEL_ACOMPANAMIENTO[a.tipo]}
                </span>
                <Input
                  type="number"
                  min="0"
                  value={a.gramos}
                  onChange={(e) =>
                    setAcompanamientos((prev) =>
                      prev.map((x) =>
                        x.id === a.id ? { ...x, gramos: Number(e.target.value) || 0 } : x,
                      ),
                    )
                  }
                  className="w-20 text-sm"
                />
                <span className="w-6 text-[11px] text-slate-400">{a.unidad ?? 'g'}</span>
                <button
                  onClick={() =>
                    setAcompanamientos((prev) => prev.filter((x) => x.id !== a.id))
                  }
                  className="ml-auto text-slate-300 transition hover:text-red-600"
                  aria-label={`Quitar ${a.nombre}`}
                >
                  ×
                </button>
                </div>
              </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        )}

        <div className="flex flex-wrap items-end gap-2">
          <label className="text-[11px] text-slate-500">
            <span className="mb-0.5 block">Tipo</span>
            <select
              value={tipo}
              onChange={(e) => setTipo(e.target.value as TipoAcompanamiento)}
              className="rounded border border-slate-200 bg-white px-1.5 py-1 text-[11px] text-slate-700 outline-none focus:border-brand-400"
            >
              {TIPOS_ACOMPANAMIENTO.map((t) => (
                <option key={t} value={t}>
                  {LABEL_ACOMPANAMIENTO[t]}
                </option>
              ))}
            </select>
          </label>
          <div className="min-w-[12rem] flex-1">
            <FoodPicker
              foods={foods}
              motivoBloqueo={motivoBloqueo}
              placeholder="Buscar un alimento…"
              limpiarTrasElegir
              onSelect={(f) => {
                const gpi = gramosPorIntercambio(f);
                setAcompanamientos((prev) => [
                  ...prev,
                  {
                    id: uid('ac_'),
                    foodId: f.id,
                    nombre: f.nombre,
                    // Una porción de entrada: es lo que suele faltar.
                    gramos: gpi ? Math.round(gpi) : f.gramos || 100,
                    unidad: f.unidad ?? 'g',
                    tipo,
                  },
                ]);
              }}
            />
          </div>
        </div>

        {/*
          Los acompañamientos del banco, con foto pequeña: se eligen mirando
          varios a la vez, no leyendo una lista de nombres.
        */}
        {guarniciones.length > 0 && (
          <div className="mt-2.5">
            <p className="mb-1.5 text-[10px] font-medium tracking-wide text-slate-500 uppercase">
              O uno del banco
            </p>
            <div className="flex flex-wrap gap-1.5">
              {guarniciones.map((r) => (
                <button
                  key={r.id}
                  onClick={() => ponerGuarnicion(r)}
                  title={
                    sueltos(r)
                      ? `Ojo: ${sueltos(r)} de sus ingredientes no están enlazados al catálogo y no contarán`
                      : 'Entra con los gramos con los que está escrita'
                  }
                  className="flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white py-1 pr-2 pl-1 text-xs text-slate-700 transition hover:border-brand-400"
                >
                  {r.foto_url ? (
                    <img src={r.foto_url} alt="" className="h-7 w-7 rounded object-cover" />
                  ) : (
                    <span className="h-7 w-7 rounded bg-brand-50" />
                  )}
                  <span className="max-w-[9rem] truncate">{r.nombre}</span>
                  {sueltos(r) > 0 && <span className="text-amber-600">!</span>}
                </button>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* ── Cómo quedan los macros con lo escrito ─────────── */}
      <div className="mt-3 rounded-lg border border-slate-200 p-2.5">
        <p className="mb-1.5 text-[10px] font-medium tracking-wide text-slate-500 uppercase">
          Con estas cantidades
        </p>
        <ul className="space-y-1">
          {resumen.filas.map((f) => (
            <li key={f.bucket} className="flex items-baseline justify-between gap-2 text-xs">
              <span className={TONO[f.bucket]}>{BUCKET_LABEL[f.bucket]}</span>
              <span className="tnum text-slate-600">
                {porciones(f.cubierto)} de {porciones(f.pautado)}
                <span
                  className={`ml-2 ${
                    f.estado === 'ok'
                      ? 'text-emerald-700'
                      : f.estado === 'falta'
                        ? 'text-amber-700'
                        : 'text-rose-700'
                  }`}
                >
                  {f.estado === 'ok'
                    ? '✓'
                    : f.estado === 'falta'
                      ? `faltan ${porciones(Math.abs(f.falta))}`
                      : `sobran ${porciones(Math.abs(f.falta))}`}
                </span>
              </span>
            </li>
          ))}
        </ul>

        <p className="tnum mt-1.5 border-t border-slate-100 pt-1.5 text-[11px] text-slate-500">
          {fmt(kcal(enPlato))} kcal · pautadas {fmt(kcal(requeridos))}
        </p>

        {grasa && <p className="mt-1 text-[11px] text-amber-700">{grasa.texto}</p>}
      </div>

      <div className="mt-3 flex flex-wrap justify-end gap-2">
        {hayAjustes && (
          <Button variant="outline" onClick={() => setValores({})}>
            Volver a lo calculado
          </Button>
        )}
        <Button variant="outline" onClick={onCerrar}>
          Cancelar
        </Button>
        <Button
          onClick={() =>
            onGuardar(valores, acompanamientos, quitados, anadidos, {
              nombre: nombre.trim() || undefined,
              preparacion: preparacion.trim() || undefined,
            })
          }
        >
          Guardar cantidades
        </Button>
      </div>
    </div>
  );
}

function kcal(counts: ExchangeCounts): number {
  const m = exchangesToMacros(counts);
  return m.hc * 4 + m.proteina * 4 + m.grasa * 9;
}
