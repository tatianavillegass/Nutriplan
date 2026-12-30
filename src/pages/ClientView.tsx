import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link, Navigate, useParams } from "react-router-dom";
import { useAppStore } from "../store/useAppStore";
import { evaluarAlimento } from "../utils/restrictions";
import {
  esperaSuPlan,
  observarFallo,
  repasarPlanAhora,
  ultimoFallo,
} from "../utils/sincronizacion";
import { porcionesDeGolpe } from "../utils/rellenoRapido";
import { alimentosDeSusRecetas, recetasPropiasDe } from "../utils/recetasPropias";
import { recetarioParaElla } from "../utils/recetaParaElla";
import { postresDelBanco, costeDelPostre } from "../utils/postres";
import {
  lunesDe,
  menuDeLaSemana,
  menuDelRango,
  menuEfectivo,
  menuDelDia,
  menuVacio,
  tipoDeDiaPlaneado,
} from "../utils/menuSemana";
import { OrganizaTuSemana } from "../components/client/OrganizaTuSemana";
import { AccesoTerminado } from "../components/client/AccesoTerminado";
import { fijosDeComida, fijosElegidos, pautaDeComida } from "../utils/fijos";
import { LoFijoDeLaComida } from "../components/client/LoFijoDeLaComida";
import { LoQueVaConElPlato } from "../components/client/LoQueVaConElPlato";
import { PlanEnPreparacion } from "../components/client/PlanEnPreparacion";
import { emailDeLaConsulta } from "../utils/supabase";
import { columnasDeComida } from "../utils/combosGuardados";
import { alimentosDeComida } from "../utils/pantry";
import { AvituallamientoDelDia } from "../components/client/AvituallamientoDelDia";
import type { Receta } from "../types/recipe";
import type { ExchangeGroupId } from "../data/exchangeGroups";
import { exchangesToMacros } from "../utils/exchanges";
import { kcalFromMacros } from "../utils/macros";
import { uid } from "../utils/storage";
import { AlgoDulce } from "../components/client/AlgoDulce";
import { MisRecetas } from "../components/phase4/MisRecetas";
import { useAuthStore } from "../store/useAuthStore";
import { MealOptionsBoard } from "../components/phase2/MealOptionsBoard";
import { ScaledOptionsBoard } from "../components/phase2/ScaledOptionsBoard";
import { FoodPortionPicker } from "../components/phase3/FoodPortionPicker";
import { PresupuestoDia } from "../components/phase3/PresupuestoDia";
import { ContadorDia } from "../components/phase4/ContadorDia";
import { MisComidas } from "../components/client/MisComidas";
import { CalculadoraPorciones } from "../components/phase3/CalculadoraPorciones";
import { ScaledRecipeView } from "../components/phase1/ScaledRecipeView";
import { MealCard } from "../components/client/MealCard";
import { WeekStrip } from "../components/client/WeekStrip";
import { SinNumerosProvider, ConNumeros } from "../components/client/SinNumeros";
import { DayProgressBar } from "../components/client/DayProgressBar";
import { RecipeShortcuts } from "../components/client/RecipeShortcuts";
import { ExtrasPanel } from "../components/client/ExtrasPanel";
import { MealExtras } from "../components/client/MealExtras";
import { ComidaLibre } from "../components/client/ComidaLibre";
import { ComiOtraCosa } from "../components/client/ComiOtraCosa";
import { ResumenTab } from "../components/client/ResumenTab";
import { MisMedidas } from "../components/client/MisMedidas";
import {
  BibliotecaDeRecetas,
  aportesDeLaReceta,
} from "../components/client/BibliotecaDeRecetas";
import { MetasDiarias } from "../components/client/MetasDiarias";
import { EntrenosDelDia } from "../components/client/EntrenosDelDia";
import { BotonPausa } from "../components/client/BotonPausa";
import { MisPausas } from "../components/client/MisPausas";
import { RecursosTab } from "../components/client/RecursosTab";
import { PlanDocument } from "../components/export/PlanDocument";
import { usePrintDocument } from "../components/export/printing";
import { Button, EmptyState, fmt } from "../components/common/ui";
import {
  recetasDeLaComida,
  comidasConPauta,
  comidasDeLaSemana,
  ajustesDeReceta,
  acompanamientosDeReceta,
  quitadosDeReceta,
  anadidosDeReceta,
  planVisibleParaCliente,
  recetasDelPlan,
} from "../types/plan";
import { claveFecha, fechaLegible } from "../types/diary";
import {
  LABEL_MODO_CITA,
  estadoAcceso,
  metasActivas,
  seMide,
} from "../types/client";
import { citaLegible, citaPasada } from "../utils/agenda";
import {
  diaDelReto,
  diasEntre,
  estadoDelReto,
  recetasAbiertasDe,
  retoDe,
  textoDelDia,
} from "../utils/retos";
import { calcularRacha, diaCerrado } from "../utils/racha";
import { comoVaElMes, dondeVa } from "../utils/programa";
import { checkInPendiente } from "../utils/checkin";
import { CheckInSemanal } from "../components/client/CheckInSemanal";
import type { RegistroDia } from "../types/diary";
import { TuPrograma } from "../components/client/TuPrograma";
import { preparacionDe } from "../utils/preparacion";
import { Preparacion } from "../components/client/Preparacion";
import { RetoDelDia } from "../components/client/RetoDelDia";
import { MuroDelReto } from "../components/client/MuroDelReto";
import {
  balanceDelDia,
  extrasDeComida,
  hayAlgoMarcado,
  porcionesDeSuAlimento,
  porcionesSueltas,
  vaciarLoMarcado,
} from "../utils/diary";
import {
  elegirOpcion,
  fijarAlimento,
  marcarAlimento,
  seleccionPorBucket,
  seleccionPorGrupo,
} from "../utils/marcado";
import { comidaCubierta } from "../utils/dailyBudget";
import { matchRecipes } from "../utils/recipeMatcher";
import {
  alimentosQueFaltan,
  comidaGuardadaDe,
  copiarBocados,
  deCuandoEs,
  misComidas,
  ultimaVezQueComio,
} from "../utils/misComidas";
import type { Bocado } from "../types/diary";
import type { Alimento } from "../types/food";
import type { Meal } from "../types/plan";

/**
 * ICONOS DE LÍNEA, NO EMOJIS
 *
 * El emoji lo dibuja el sistema, así que cada móvil lo pinta a su manera y con
 * sus colores: al lado de un texto sobrio cantan como un adorno pegado. Un
 * trazo fino del mismo color que la letra se lee como parte de la interfaz.
 */
function Icono({ d }: { d: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.6"
      strokeLinecap="round"
      strokeLinejoin="round"
      className="h-5 w-5"
      aria-hidden
    >
      <path d={d} />
    </svg>
  );
}

/** Cubiertos, barras y un libro abierto. */
const ICONOS = {
  hoy: "M7 3v8a2 2 0 0 0 4 0V3M9 11v10M17 3c-1.5 1.5-2 3.5-2 5.5 0 1.5.5 2.5 2 2.5V3zm0 8v10",
  resumen: "M5 20V10M12 20V4M19 20v-6",
  recursos:
    "M12 7c-1.5-1.3-3.5-2-6-2H4v13h2c2.5 0 4.5.7 6 2m0-13c1.5-1.3 3.5-2 6-2h2v13h-2c-2.5 0-4.5.7-6 2m0-13v13",
  /** Un cazo: son ideas para cocinar, no otro sitio donde contar. */
  recetas: "M4 11h16a8 8 0 0 1-8 8 8 8 0 0 1-8-8zM12 3v4M8.5 4.5l7 5",
  /** Un calendario: la semana que se deja puesta antes de que empiece. */
  reajustes:
    "M4 6a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2zM4 9h16M9 3v3M15 3v3",
  /** El carrito de la compra. */
  compra:
    "M3 4h2l2.4 10.4A2 2 0 0 0 9.3 16h8.1a2 2 0 0 0 2-1.6L21 7H6M9 20h.01M17 20h.01",
} as const;

/**
 * LAS CINCO PESTAÑAS DE LA CLIENTA
 * ================================
 * Antes eran tres y se usaba una. Todo lo que se hace una vez a la semana
 * —organizar el menú, la compra, los postres, la encuesta— estaba apilado
 * dentro de «Hoy», que es la que se abre para comer; y las otras dos se
 * miraban poco o estaban vacías. Así que lo de la semana sale del día:
 *
 *   Reajustes · dejar puesta la semana: qué come y qué días entrena
 *   Compra    · el carrito y el cocinado de una vez
 *   Plan      · el día, que es lo que se abre todos los días → va en el centro
 *   Resumen   · composición corporal, encuesta semanal y racha
 *   Recetas   · lo que puede cocinar, los postres y sus recursos
 *
 * «Plan» en el centro no es estética: en el móvil es donde cae el pulgar, y es
 * la que se pulsa diez veces por cada una de las otras.
 *
 * El icono sólo se usa en la barra del móvil, donde el texto solo se lee peor
 * de reojo.
 */
const PESTANAS = [
  ["reajustes", "Reajustes", ICONOS.reajustes],
  ["compra", "Compra", ICONOS.compra],
  ["hoy", "Plan", ICONOS.hoy],
  ["resumen", "Resumen", ICONOS.resumen],
  ["recetas", "Recetas", ICONOS.recetas],
] as const;

/** Lo que ve el cliente: su día, lo pautado y lo que va cumpliendo. */
export function ClientView() {
  const { id = "" } = useParams();
  const client = useAppStore((s) => s.clients.find((c) => c.id === id));
  // El cliente sólo ve la planificación en uso, nunca las archivadas.
  /**
   * Lo que la nutricionista está tocando es un borrador. Aquí se enseña lo
   * ÚLTIMO ENVIADO: así no le cambia el plan mientras cena, ni llega a ver un
   * plan a medio montar.
   */
  const susPlanes = useAppStore((s) => s.plans);
  /*
   * Si la planificación en uso todavía no tiene nada que enseñar —se está
   * montando— se cae al último plan que sí se le mandó, en vez de dejarla sin
   * nada. Ver `planVisibleParaCliente`.
   */
  const { plan, preparando } = useMemo(
    () => planVisibleParaCliente(susPlanes.filter((p) => p.clientId === id)),
    [susPlanes, id],
  );
  const catalogo = useAppStore((s) => s.foods);
  const banco = useAppStore((s) => s.recipes);
  const registros = useAppStore((s) => s.registros);
  const todasMediciones = useAppStore((s) => s.mediciones);
  const recursos = useAppStore((s) => s.recursos);
  const retos = useAppStore((s) => s.retos);
  const upsertRegistro = useAppStore((s) => s.upsertRegistro);
  /**
   * QUIÉN ESTÁ MIRANDO ESTA PANTALLA
   *
   * La misma pantalla la abre la clienta desde su móvil y la nutricionista
   * desde la ficha, para ver qué le llega. El muro del grupo sólo funciona
   * para quien es del grupo: el servidor comprueba el correo, así que en la
   * vista previa no se puede ni escribir ni leer.
   */
  const soyElCliente = useAuthStore(
    (s) => s.perfil?.rol === "cliente" && s.perfil?.clientId === id,
  );
  const perfil = useAuthStore((s) => s.perfil);

  /** Si la carga tropezó, hay que poder decirlo en vez de callar. */
  const [fallo, setFallo] = useState<string | null>(ultimoFallo());
  useEffect(() => {
    observarFallo(setFallo);
    return () => observarFallo(null);
  }, []);

  const [fecha, setFecha] = useState(claveFecha(new Date()));
  const [interactivo, setInteractivo] = useState(true);
  /** Tipo de día al que se quiere cambiar cuando ya hay cosas marcadas. */
  const [cambioPendiente, setCambioPendiente] = useState<string | null>(null);
  /** Comida cuyo formulario de «comida libre» está abierto, si hay alguno. */
  const [pidiendoLibre, setPidiendoLibre] = useState<string | null>(null);
  /**
   * En qué pestaña está. «Hoy» es lo primero y lo que se abre siempre: lo
   * demás se consulta de vez en cuando, la comida es todos los días.
   */
  const [tab, setTab] = useState<(typeof PESTANAS)[number][0]>("hoy");

  /** Las costumbres de hoy y los recursos que su nutricionista le ha abierto. */
  const metas = useMemo(() => (client ? metasActivas(client) : []), [client]);
  /**
   * EL RETO EN EL QUE ESTÁ, SI ESTÁ EN ALGUNO
   *
   * Una participante es una clienta más: sigue teniendo su plan y sus
   * porciones. Lo que le añade el reto es un calendario compartido y unos
   * recursos comunes.
   */
  const reto = useMemo(
    () => (client ? retoDe(retos, client.id, fecha) : undefined),
    [retos, client, fecha],
  );

  /** Los suyos más los del reto, sin repetir. */
  const susRecursos = useMemo(() => {
    const dados = new Set([
      ...(client?.recursos ?? []),
      ...(reto?.recursos ?? []),
    ]);
    return recursos.filter((r) => dados.has(r.id));
  }, [recursos, client, reto]);

  /*
   * El nombre del archivo es lo que ve al guardarlo, así que no lleva «Fase 2»:
   * a la clienta no se le habla de fases (es vocabulario de la consulta).
   */
  const imprimir = usePrintDocument(
    plan?.fase === 2
      ? `Tus comidas — ${client?.nombre ?? ""}`.trim()
      : `Plan ${client?.nombre ?? ""} — Fase ${plan?.fase ?? ""}`.trim(),
  );

  const mios = useMemo(
    () => registros.filter((r) => r.clientId === id),
    [registros, id],
  );
  /**
   * Filtrar DENTRO del selector devolvía una lista nueva en cada pintada y la
   * pantalla del cliente se quedaba en blanco: el store cree que ha cambiado
   * algo, vuelve a pintar, vuelve a filtrar, y así hasta que React corta. Se
   * selecciona la lista entera y se filtra aquí, como con los registros.
   */
  const mediciones = useMemo(
    () => todasMediciones.filter((m) => m.clientId === id),
    [todasMediciones, id],
  );
  const registro = mios.find((r) => r.fecha === fecha);

  /** Su preparación del reto: cada paso pudo marcarlo un día distinto. */
  const preparacion = useMemo(() => preparacionDe(mios), [mios]);

  /**
   * EL MENÚ DE LA SEMANA
   *
   * Vive en el registro del lunes, así que se lee y se escribe ahí y no en el
   * día que esté mirando. Ver `utils/menuSemana.ts`.
   */
  const menuSuyo = useMemo(
    () => menuDeLaSemana(mios, fecha) ?? menuVacio(fecha),
    [mios, fecha],
  );

  /**
   * LO QUE SE VE DE VERDAD
   *
   * Si su nutricionista le repartió la semana, sale ya puesta; y encima manda
   * todo lo que ella haya cambiado. Es una propuesta, no una imposición: aquí
   * es donde eso se hace verdad. De este menú salen también la lista de la
   * compra y el batch cooking, así que las tres cosas dicen lo mismo.
   */
  const menu = useMemo(
    () => menuEfectivo(plan?.menuPropuesto, menuSuyo, fecha) ?? menuSuyo,
    [plan?.menuPropuesto, menuSuyo, fecha],
  );

  /** Lo que tenía pensado comer hoy cuando organizó la semana. */
  const delMenu = useMemo(() => menuDelDia(menu, fecha), [menu, fecha]);

  /**
   * EL MENÚ DE LOS DÍAS QUE QUIERA COMPRAR
   *
   * La lista salía de lunes a domingo, y la semana del calendario no es la del
   * supermercado: quien compra los jueves compra de jueves a jueves y quien
   * quiere dejarlo hecho compra para dos semanas. Un rango así cruza semanas,
   * y los menús de las otras semanas están en sus registros —más lo que ella
   * le haya repartido, que con una propuesta en ciclo ya sabe qué toca la
   * semana que viene—. Se resuelve aquí porque es aquí donde están; la tarjeta
   * de la compra sólo pide un rango y pinta.
   */
  const rangoDeCompra = useCallback(
    (desde: string, hasta: string, repetir: boolean) =>
      menuDelRango(plan?.menuPropuesto, mios, desde, hasta, repetir),
    [plan?.menuPropuesto, mios],
  );

  /** Su programa: RESET 90 y los que vengan. */
  const programa = client?.programa;
  const donde = useMemo(() => dondeVa(programa, fecha), [programa, fecha]);

  const tipoDelDia = useMemo(
    () => (r: RegistroDia) =>
      plan?.dayTypes.find((d) => d.id === r.dayTypeId) ?? plan?.dayTypes[0],
    [plan],
  );

  /**
   * Mientras no tenga plan que ver, su app pregunta cada medio minuto en vez
   * de cada cinco: es justo el rato en que la nutricionista está al otro lado
   * dándole a enviar.
   */
  const sinPlanQueVer = !plan?.envio;
  useEffect(() => {
    esperaSuPlan(soyElCliente && sinPlanQueVer);
    return () => esperaSuPlan(false);
  }, [soyElCliente, sinPlanQueVer]);

  /**
   * La encuesta de esta semana, si está sin contestar. Ya no depende de tener
   * un programa: le sale a cualquiera con plan enviado, desde la primera
   * semana entera que haya vivido con él.
   */
  const pendiente = useMemo(
    () => checkInPendiente(fecha, mios, plan?.envio?.fecha),
    [fecha, mios, plan],
  );

  const delMes = useMemo(
    () => comoVaElMes(donde, mios, fecha, tipoDelDia),
    [donde, mios, fecha, tipoDelDia],
  );

  /** Qué días de este mes cerró, para pintar la tira. */
  const cerradosDelMes = useMemo(() => {
    const out = new Set<string>();
    if (!donde) return out;
    const porFecha = new Map(mios.map((r) => [r.fecha, r]));
    for (const f of donde.diasDelMes) {
      const r = porFecha.get(f);
      if (r && diaCerrado(r, tipoDelDia(r))) out.add(f);
    }
    return out;
  }, [donde, mios, tipoDelDia]);

  /** 0 = lunes … 6 = domingo, que es como se marcan los días de un fijo. */
  const diaDeLaSemana = useMemo(() => {
    const d = new Date(`${fecha}T12:00:00`);
    return Number.isNaN(d.getTime()) ? undefined : (d.getDay() + 6) % 7;
  }, [fecha]);

  const dayType = useMemo(() => {
    if (!plan) return undefined;
    /*
     * Manda lo que haya elegido hoy; si no ha tocado nada, el tipo de día que
     * puso en su semana. Decir «entreno los lunes» una vez y que la app lo
     * recuerde cada lunes es la mitad de la gracia de organizarla.
     *
     * Y si hoy lo cambia, sólo cambian las cantidades: la receta que tenía
     * puesta ese día se queda, escalada a lo que toque.
     */
    const suyo =
      plan.dayTypes.find((d) => d.id === registro?.dayTypeId) ??
      plan.dayTypes.find((d) => d.id === tipoDeDiaPlaneado(menu, fecha)) ??
      plan.dayTypes[0];

    /*
     * LO QUE VA SIEMPRE YA ESTÁ DESCONTADO
     * ====================================
     * El café con leche del desayuno se lleva su medio lácteo antes de que
     * nadie reparta nada, así que a las opciones les queda el otro medio y se
     * escalan con eso. Se descuenta **aquí y una sola vez**, en el tipo de día
     * que ve la clienta: de ahí para abajo —recetas, combinaciones, porciones,
     * presupuesto del día, barra de progreso— todos leen la misma pauta y
     * ninguno tiene que acordarse de restar. Ver `utils/fijos.ts`.
     *
     * Los fijos siguen colgando del tipo de día para poder enseñarlos; lo que
     * cambia es la casilla, no la lista.
     */
    if (!suyo?.fijos || !Object.keys(suyo.fijos).length) return suyo;

    const grid = { ...suyo.grid };
    for (const m of suyo.meals) {
      grid[m.id] = pautaDeComida(suyo, m.id, catalogo, diaDeLaSemana).pauta;
    }
    return { ...suyo, grid };
  }, [plan, registro?.dayTypeId, menu, fecha, catalogo, diaDeLaSemana]);

  const balance = useMemo(
    () =>
      balanceDelDia(
        dayType,
        registro,
        [...catalogo, ...(registro?.alimentosPropios ?? [])],
        {
          asumirPlanCumplido: true,
        },
      ),
    [dayType, registro, catalogo],
  );

  /**
   * CUANDO NO HAY NADA QUE ENSEÑAR, DECIR POR QUÉ
   *
   * «Plan no disponible» servía para tres cosas distintas: que no se hayan
   * podido leer los datos, que la ficha no aparezca y que el plan no esté
   * enviado. Cada una se arregla de una manera y quien mira la pantalla no
   * tenía forma de saber cuál era — ni de reintentar.
   */
  /**
   * EL CLIENTE SIEMPRE A SU FICHA
   *
   * La pantalla lleva la ficha en la dirección, así que un enlace guardado en
   * la pantalla de inicio del móvil —o el que le pasaron por WhatsApp cuando
   * su ficha era otra— le llevaba a una ficha que no es la suya. La app le
   * decía «no encontramos tu ficha» teniéndola delante. Se le lleva a la suya
   * en vez de dejarle en una pantalla vacía.
   */
  if (perfil?.rol === "cliente" && perfil.clientId && perfil.clientId !== id)
    return <Navigate to={`/clientes/${perfil.clientId}/vista`} replace />;

  /**
   * SU ACCESO SE TERMINÓ
   * ====================
   * Esto no existía, y ése era el problema: «Acceso hasta» era una nota en la
   * tabla de la nutricionista y nada más —nadie comprobaba la fecha— así que
   * una clienta dada de baja en marzo seguía entrando en octubre y marcando
   * comidas. Aquí se para, antes de pintar nada del plan.
   *
   * **Sólo a ella.** La nutricionista entra en esta misma pantalla para
   * repasar cómo le va y para preparar la vuelta: si le saltara el cartel no
   * podría ver a quien tiene de baja, que es justo a quien va a llamar.
   */
  if (client && soyElCliente && estadoAcceso(client).estado === "caducado")
    return (
      <AccesoTerminado
        nombre={client.nombre}
        termino={client.accesoHasta}
        emailNutri={emailDeLaConsulta()}
      />
    );

  if (!client || !plan || !dayType) {
    if (fallo)
      return (
        <EmptyState title="No hemos podido cargar tu plan">
          <span className="block">
            Puede ser la conexión. Vuelve a intentarlo; si sigue igual, avisa a tu nutricionista y
            enséñale esto: <span className="text-slate-400">{fallo}</span>
          </span>
          <span className="mt-3 block">
            <Button onClick={() => window.location.reload()}>Reintentar</Button>
          </span>
        </EmptyState>
      );

    if (!client)
      return (
        <EmptyState title="No encontramos tu ficha">
          Entraste con {perfil?.email ?? 'este correo'}, y no hay ninguna ficha con él. Avisa a tu
          nutricionista para que lo revise.
        </EmptyState>
      );

    return (
      <EmptyState title="Tu plan todavía se está preparando">
        <span className="block">
          En cuanto tu nutricionista lo envíe, aparecerá aquí con las comidas del día.
        </span>
        {/*
          Su app relee el plan sola cada pocos minutos, pero si ella acaba de
          enviarlo esperar mirando esta pantalla desconcierta. Con el botón se
          comprueba al momento.
        */}
        <span className="mt-3 block">
          <Button onClick={() => void repasarPlanAhora()}>Volver a comprobar</Button>
        </span>
      </EmptyState>
    );
  }

  /*
   * AQUÍ HABÍA UNA SEGUNDA PUERTA, Y ERA LA QUE LA DEJABA SIN PLAN
   * ==============================================================
   * Cortaba con `if (!plan.envio)`, y eso anulaba todo lo demás. Una
   * planificación nueva nace **con la foto de la anterior y sin `envio`**
   * —a propósito: la foto es lo que la clienta está comiendo y el envío se
   * borra porque lo nuevo no se ha mandado—, así que esta línea la bloqueaba
   * justo en el caso para el que se hizo el arreglo: «cuando estoy creando
   * plan nuevo, el cliente sigue sin ver el plan actual».
   *
   * Quién decide si hay algo que enseñar es `planParaCliente`, y ya lo ha
   * decidido antes de llegar aquí: con foto se enseña la foto, y sin foto ni
   * envío no se llega a esta línea. Dos sitios decidiendo lo mismo es cómo se
   * cuela un «no» que nadie quería.
   */

  const guardar = (patch: Parameters<typeof upsertRegistro>[2]) =>
    upsertRegistro(client.id, fecha, { dayTypeId: dayType.id, ...patch });

  /**
   * El catálogo de la nutricionista más lo que la clienta se haya calculado
   * hoy. Al ir juntos, todo lo que cuenta porciones los trata igual.
   */
  /**
   * SUS ALIMENTOS SON SUYOS, NO DE UN DÍA
   *
   * Lo que se calcula con la etiqueta se guarda en el registro del día en que
   * se calculó —es lo único que sube su app—, pero se junta de todos sus días:
   * el yogur de su marca lo apuntó una vez y lo come todas las semanas.
   */
  const foods = useMemo(() => {
    const propios = new Map<string, Alimento>();
    for (const r of mios) for (const a of r.alimentosPropios ?? []) propios.set(a.id, a);
    /*
     * El catálogo va DELANTE de lo suyo a propósito: es el orden que después
     * mira el buscador para decidir cuál de dos con el mismo nombre enseña.
     * Ver `utils/sinRepetidos.ts`. Aquí no se quita ninguno: esta lista es
     * también con la que se leen los días viejos, y un alimento que
     * desaparece se lleva por delante lo que ella marcó con él.
     */
    const base = [...catalogo, ...propios.values()];
    /**
     * Y sus recetas, convertidas en alimentos con sus macros por 100 g: así se
     * apuntan desde el mismo buscador que todo lo demás, sin pantalla aparte
     * ni cuentas nuevas. Ver `utils/recetasPropias.ts`.
     */
    return [...base, ...alimentosDeSusRecetas(mios, base)];
  }, [catalogo, mios]);

  /**
   * QUÉ SE LE PUEDE OFRECER A ESTA PERSONA
   *
   * Al cambiar un alimento de una combinación se abre el catálogo de su
   * subgrupo, y en la proteína están el marisco, el huevo y el pescado. Este
   * catálogo **no viene filtrado** —es el de la nutricionista tal cual—, así
   * que sin esto se le ofrecerían gambas a una alérgica al crustáceo.
   *
   * Se filtra aquí y no en `foods`: esa lista es con la que se leen sus días
   * viejos, y si un alimento desapareciera de ella se perdería lo que marcó
   * con él antes de que se le apuntara la alergia.
   */
  const sePuedeOfrecer = useCallback(
    (f: Alimento) => (client ? !evaluarAlimento(f, client).bloqueado : true),
    [client],
  );

  /** Las que ha escrito ella, juntando todos sus días. */
  /**
   * LAS RECETAS, CONTADAS PARA ELLA
   * ===============================
   * Si su nutricionista le quitó el pimiento al wok, aquí no puede seguir
   * llamándose «wok con pimiento» ni decir «saltea el pimiento». Se pasa el
   * banco por el retoque una sola vez, aquí arriba, y de ahí para abajo nadie
   * tiene que acordarse: las comidas del día, la biblioteca, los postres y la
   * hoja de la nevera ven lo mismo sin ponerse de acuerdo.
   */
  const recipes = useMemo(() => recetarioParaElla(plan, banco), [plan, banco]);

  const misRecetas = useMemo(() => recetasPropiasDe(mios), [mios]);

  /**
   * FASE 2: LAS OPCIONES DE CADA COMIDA, PARA PODER CONTARLAS
   *
   * Ahí no hay platos que repartir por días: hay combinaciones calculadas
   * entre las que elige cada mañana. Se le pregunta cuántas veces come cada
   * una y de ahí sale la lista de la compra, que era lo único para lo que
   * hacían falta los días.
   */
  const porVeces = useMemo(() => {
    if (plan?.fase !== 2 || !dayType) return undefined;
    return comidasDeLaSemana(plan).map((m) => ({
      mealId: m.id,
      nombre: m.nombre,
      columnas: columnasDeComida(dayType, m, foods).map((c) => ({
        bucket: c.bucket,
        opciones: c.opciones,
      })),
    }));
  }, [plan, dayType, foods]);

  const porciones = registro?.porciones ?? {};
  /** Lo escogido por subgrupo: es la base del presupuesto del día. */
  const porGrupo = seleccionPorGrupo(porciones, foods);

  /**
   * El primer toque en un alimento mete lo que falta de su macro en esa
   * comida: el pollo se lleva casi toda la proteína y pulsar cuatro veces era
   * trabajo inventado. Los siguientes suman de una en una. Ver `rellenoRapido`.
   */
  const marcarPorcion = (mealId: string, foodId: string, delta: number) => {
    let cuantas = delta;
    const yaPuestas = porciones[mealId]?.[foodId] ?? 0;
    if (delta === 1 && yaPuestas === 0 && dayType) {
      const alimento = foods.find((f) => f.id === foodId);
      if (alimento)
        cuantas = porcionesDeGolpe(
          dayType.grid[mealId] ?? {},
          porciones[mealId],
          foods,
          alimento,
          dayType.meals.find((m) => m.id === mealId)?.slot,
        );
    }
    guardar({ porciones: marcarAlimento(porciones, mealId, foodId, cuantas) });
  };

  /** Fase 2: al pulsar una opción sustituye lo que hubiera de ese macro. */
  const elegirOpcionComida = (
    mealId: string,
    opcion: Parameters<typeof elegirOpcion>[2],
  ) => guardar({ porciones: elegirOpcion(porciones, mealId, opcion, foods) });

  /** Recetas sugeridas: marcan de golpe todos sus ingredientes. */
  const usarReceta = (
    mealId: string,
    aportes: { foodId: string; intercambios: number }[],
  ) => {
    let out = porciones;
    for (const a of aportes)
      out = fijarAlimento(out, mealId, a.foodId, a.intercambios);
    guardar({ porciones: out });
  };

  /**
   * ALGO DULCE
   *
   * Los postres del banco, con los que le cuadran hoy delante. Ver
   * `utils/postres.ts`: se enseñan todos, sólo cambia el orden.
   */
  const postres = useMemo(
    () => postresDelBanco(recipes, dayType, porGrupo),
    [recipes, dayType, porGrupo],
  );

  /**
   * Dónde cae un postre que se cuenta en el plan: en la comida de picoteo si
   * la tiene, y si no en la última del día. En fase 3 manda el total, así que
   * lo que importa es que gaste sus porciones, no en qué casilla cae.
   */
  const comidaParaElPostre = () =>
    dayType?.meals.find((m) => m.slot === "extra") ??
    dayType?.meals[dayType.meals.length - 1];

  /** Lo que cuesta el postre, repartido entre sus ingredientes enlazados. */
  const contarPostreEnElPlan = (postre: Receta) => {
    const meal = comidaParaElPostre();
    if (!meal) return;

    let out = porciones;
    for (const [grupo, n] of Object.entries(costeDelPostre(postre)) as [
      ExchangeGroupId,
      number,
    ][]) {
      const ing = postre.ingredientes.find((i) => i.grupo === grupo && i.foodId);
      if (!ing?.foodId || !n) continue;
      out = marcarAlimento(out, meal.id, ing.foodId, n);
    }
    guardar({ porciones: out });
  };

  /**
   * SU BIBLIOTECA: SÓLO SI LE HAN PUESTO RECETAS
   *
   * «En la fase 2 no tienen acceso a las recetas, como en fase 3.» Estaba
   * pensado al revés: como en fase 2 las recetas ya salen dentro de cada
   * comida, una pestaña parecía el mismo material dos veces. Pero en la
   * pantalla del día cada comida va plegada y entre ellas hay porciones,
   * extras y lo marcado: para buscar una receta —que es lo que se hace al ir a
   * cocinar— hay que abrir comida por comida. La pestaña es el recetario: las
   * mismas recetas, todas juntas y a mano.
   *
   * En fase 1 no: ahí la comida de hoy es **una** y está abierta delante, no
   * hay nada que buscar.
   *
   * Y si no le han elegido ninguna no aparece: una pestaña vacía es una
   * promesa que no se cumple.
   */
  const hayBiblioteca =
    plan.fase >= 2 &&
    /*
     * Asignada no es lo mismo que existente: una receta que se borró del banco
     * deja su id en el plan, y contar ids abría la pestaña para enseñar «aún
     * no tienes recetas aquí».
     */
    Object.values(recetasDelPlan(plan)).some((ids: string[]) =>
      ids.some((id) => recipes.some((r) => r.id === id)),
    );

  /**
   * UNA PESTAÑA VACÍA ENSEÑA A NO PULSARLA
   * ======================================
   * Es lo que pasó con «Recursos»: se entró dos veces, no había nada, y se
   * dejó de entrar — también cuando luego hubo algo. Así que cada pestaña
   * aparece sólo donde tiene algo que enseñar.
   *
   * El menú y la compra son de fase 1 y 2: son las fases con recetas fijas
   * entre las que elegir, y por tanto las únicas en las que se puede saber qué
   * va a comer el jueves. En 3 y 4 elige alimentos sueltos y la lista de la
   * compra sería un invento.
   */
  const laSemanaSePuedeDejarPuesta =
    (plan.fase === 1 || plan.fase === 2) && soyElCliente;
  const hayPestana = (id: (typeof PESTANAS)[number][0]) => {
    if (id === "reajustes" || id === "compra")
      return laSemanaSePuedeDejarPuesta;
    if (id === "recetas")
      return (
        hayBiblioteca ||
        postres.length > 0 ||
        susRecursos.length > 0 ||
        (plan.fase === 4 && soyElCliente)
      );
    return true;
  };
  /** Si la que tenía abierta ha dejado de existir, el día nunca falla. */
  const laPestana = hayPestana(tab) ? tab : "hoy";

  /**
   * EL PLAN EN PAPEL, NO EN LA CABECERA
   * ===================================
   * «Exportar PDF» estaba arriba, al lado de su nombre, compitiendo con lo
   * primero que se mira — y es algo que se hace una vez, el día que llega el
   * plan, para colgarlo en la nevera. Así que baja a «Recetas», que es la
   * pestaña de lo que se consulta y se imprime, con una frase que dice para
   * qué sirve. Si esa pestaña no existe en su fase, se queda al final del
   * plan: fuera del paso, pero nunca inalcanzable.
   */
  /**
   * VERLA EN PANTALLA, PORQUE EN EL MÓVIL IMPRIMIR NO SIEMPRE HACE NADA
   * ===================================================================
   * «La hoja de la nevera en fase 2 no funciona para el cliente»: la pulsan y
   * no pasa nada. No es la hoja —se genera bien, con sus columnas y sus
   * cantidades— es que **`window.print()` en un móvil se ignora** en las webs
   * que se abren dentro de otra app y en los accesos directos a la pantalla de
   * inicio. Sin error, sin aviso: no pasa nada.
   *
   * Así que la hoja se puede ver aquí mismo. Desde la pantalla se lee, se hace
   * una foto o se comparte, que es lo que se iba a hacer con el papel. El PDF
   * se queda al lado para quien esté en un ordenador.
   */
  const [viendoLaHoja, setViendoLaHoja] = useState(false);

  const planEnPapel = (
    <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 no-print">
      <div className="min-w-0">
        <p className="text-sm font-semibold text-slate-800">
          {plan.fase === 2 ? "Tus comidas en papel" : "Tu plan en papel"}
        </p>
        <p className="mt-0.5 text-[11px] leading-snug text-slate-500">
          {plan.fase === 2
            ? "Una hoja para colgar en la nevera, con tus combinaciones."
            : "Para imprimirlo o tenerlo guardado sin abrir la app."}
        </p>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        {/*
          Primero verla: es lo que funciona en cualquier teléfono, que es
          donde se abre esto. Imprimir queda al lado para el ordenador.
        */}
        <Button onClick={() => setViendoLaHoja((v) => !v)}>
          {viendoLaHoja ? "Cerrar" : "Ver la hoja"}
        </Button>
        {/* En fase 2 lo que sale es una hoja para colgar, y decirlo cambia
            lo que se espera del botón: no es «el plan en PDF». */}
        <Button variant="outline" onClick={imprimir}>
          {plan.fase === 2 ? "Hoja para la nevera" : "Exportar PDF"}
        </Button>
      </div>
    </div>
  );

  /** La hoja, pintada en la pantalla, debajo de su tarjeta. */
  const laHojaEnPantalla = viendoLaHoja ? (
    <div className="rounded-xl border border-slate-200 bg-white p-2 no-print">
      <p className="mb-2 px-1 text-[11px] leading-snug text-slate-500">
        Ésta es tu hoja. Puedes hacerle una foto o compartirla; si estás en un ordenador, con
        «{plan.fase === 2 ? "Hoja para la nevera" : "Exportar PDF"}» la guardas en PDF.
      </p>
      {/*
        A lo ancho se desplaza: la hoja está pensada para un folio y encogerla
        hasta que quepa en un móvil la dejaría ilegible, que es peor que
        moverla con el dedo.
      */}
      <div className="overflow-x-auto">
        <div className="min-w-[640px]">
          <PlanDocument
            client={client}
            plan={plan}
            recipes={recipes}
            foods={foods}
            enPantalla
          />
        </div>
      </div>
    </div>
  ) : null;

  /**
   * «ME LO HE COMIDO», DESDE LA BIBLIOTECA
   *
   * En fase 3 le fija las porciones de esa comida, que es el mismo gesto que
   * el atajo de receta que ya existe: la receta hace el trabajo que ella haría
   * a mano, alimento por alimento. En fase 4 no hay porciones que marcar, así
   * que entra como lo comido, en gramos.
   *
   * **No se le quita nada de lo que ya tuviera marcado en otros macros**: se
   * fijan los alimentos de la receta y lo demás se queda como estaba.
   */
  const usarDeLaBiblioteca = (
    meal: Meal,
    receta: Receta,
    /*
     * Los gramos de la ficha que ha leído, que son los que ha cocinado. No los
     * de la comida que elija: puede apuntar en la comida una receta que su
     * nutricionista le puso en la cena, y la receta es la misma.
     */
    deLaFicha?: Record<string, number>,
  ) => {
    const reparto = deLaFicha ?? dayType.grid[meal.id] ?? {};
    if (plan.fase === 4) {
      const macros = exchangesToMacros(costeDelPostre(receta));
      guardar({
        bocados: [
          ...(registro?.bocados ?? []),
          {
            id: uid("bo_"),
            nombre: receta.nombre,
            cantidad: 1,
            unidad: "ración",
            macros,
            kcal: kcalFromMacros(macros),
            momento: meal.id,
            hora: new Date().toISOString().slice(11, 16),
          },
        ],
      });
      return;
    }
    usarReceta(meal.id, aportesDeLaReceta(receta, reparto, foods));
  };

  /** Y en fase 4, donde no hay porciones, entra como lo que se ha comido. */
  const contarPostreEnGramos = (postre: Receta) => {
    const macros = exchangesToMacros(costeDelPostre(postre));
    const meal = comidaParaElPostre();
    guardar({
      bocados: [
        ...(registro?.bocados ?? []),
        {
          id: uid("bo_"),
          nombre: postre.nombre,
          cantidad: 1,
          unidad: "ración",
          macros,
          kcal: kcalFromMacros(macros),
          momento: meal?.id,
          hora: new Date().toISOString().slice(11, 16),
        },
      ],
    });
  };

  const apuntarPostreComoExtra = (postre: Receta) => {
    const macros = exchangesToMacros(costeDelPostre(postre));
    anadirExtra({
      id: uid("ex_"),
      nombre: postre.nombre,
      macros,
      kcal: kcalFromMacros(macros),
      momento: comidaParaElPostre()?.id,
    });
  };

  const alternarCumplida = (mealId: string) => {
    const actual = registro?.cumplidas ?? [];
    guardar({
      cumplidas: actual.includes(mealId)
        ? actual.filter((x) => x !== mealId)
        : [...actual, mealId],
    });
  };

  const cumplida = (mealId: string) =>
    (registro?.cumplidas ?? []).includes(mealId);

  /**
   * LAS RECETAS ENTRE LAS QUE PUEDE ELEGIR EN UNA COMIDA
   *
   * Las que le asignó su nutricionista más las del reto que ya estén abiertas
   * para esa comida. En un reto las recetas son del grupo: se eligen una vez
   * en la pantalla del reto y se abren solas en la comida que les toca, así
   * que asignárselas además a cada participante sería repetir veinte veces el
   * mismo trabajo. Los gramos sí son suyos: la receta se escala con lo que
   * tenga pautado ella.
   */
  const opcionesDeComida = (m: { id: string; slot: string }) => {
    const suyas = [
      ...new Set([
        ...recetasDeLaComida(plan, m.id),
        ...(reto
          ? recetasAbiertasDe(reto, fecha, m.slot as never).map(
              (r) => r.recetaId,
            )
          : []),
      ]),
    ]
      .map((rid) => recipes.find((r) => r.id === rid))
      .filter(Boolean) as typeof recipes;

    /**
     * PRIMERO LA QUE MEJOR ENCAJA
     *
     * Según crece el repertorio, el orden en que se añadieron deja de decir
     * nada: la receta que mejor cuadra con lo pautado hoy puede ser la última
     * que se puso. Se ordenan por cobertura de grupos, que es lo que decide
     * cuánto hay que completar aparte.
     */
    if (suyas.length < 2) return suyas;

    /**
     * Sin pasarle el cliente a propósito: las restricciones ya las miró la
     * nutricionista al asignarlas, y aquí lo único que se decide es el orden.
     * Con ellas de por medio, una receta marcada acababa la primera o la
     * última por motivos que no tienen que ver con lo pautado hoy.
     */
    const puntuadas = matchRecipes(suyas, dayType.grid[m.id] ?? {}, {
      slot: m.slot as never,
      limite: suyas.length,
      incluirBloqueadas: true,
    });

    /**
     * El recomendador puede dejarse alguna fuera —por una alergia, por su
     * categoría—; ésas no se pierden, van detrás. Lo que no puede pasar es que
     * una receta que la nutricionista le asignó desaparezca de su pantalla.
     */
    const ordenadas = puntuadas.map((p) => p.receta);
    const vistas = new Set(ordenadas.map((r) => r.id));
    const todas = [...ordenadas, ...suyas.filter((r) => !vistas.has(r.id))];

    /**
     * Y por delante de todo, la que puso en su semana. Si el martes decidió
     * tostada con aguacate, el martes lo primero que tiene que ver es la
     * tostada con aguacate: cambiarla sigue estando a un toque, pero la
     * decisión ya la tomó y la app no la hace tomarla otra vez.
     */
    const deHoy = delMenu[m.id];
    if (!deHoy) return todas;
    const puesta = todas.find((r) => r.id === deHoy);
    return puesta ? [puesta, ...todas.filter((r) => r.id !== deHoy)] : todas;
  };

  /**
   * LO DE SIEMPRE
   *
   * Quien desayuna lo mismo todos los días estaba volviendo a apuntar cinco
   * alimentos con sus gramos cada mañana. Aquí se le ofrece repetir lo de la
   * última vez y usar las comidas que ella misma haya guardado con nombre.
   *
   * Sus alimentos calculados con la etiqueta viven en el registro de un día
   * concreto, así que al traer una comida vieja hay que traérselos también: si
   * no, la comida repetida apunta a algo que hoy ya no existe.
   */
  const atajosDeComida = (m: { id: string; nombre: string }) => {
    const enFase4 = plan.fase === 4;
    const ultima = ultimaVezQueComio(mios, fecha, m.id);
    const guardadas = misComidas(mios, m.id);

    const traer = (
      contenido: { bocados?: Bocado[]; porciones?: Record<string, number> },
      alimentos: Alimento[] | undefined,
    ) => {
      const nuevos = alimentosQueFaltan(alimentos, registro?.alimentosPropios ?? []);
      const patch: Parameters<typeof guardar>[0] = nuevos.length
        ? { alimentosPropios: [...(registro?.alimentosPropios ?? []), ...nuevos] }
        : {};

      if (enFase4) {
        patch.bocados = [
          ...(registro?.bocados ?? []),
          ...copiarBocados(contenido.bocados ?? [], m.id),
        ];
      } else {
        let out = porciones;
        for (const [foodId, n] of Object.entries(contenido.porciones ?? {}))
          out = fijarAlimento(out, m.id, foodId, n);
        patch.porciones = out;
      }
      guardar(patch);
    };

    /** Sólo se ofrece lo que sirve en esta fase: gramos en la 4, porciones en la 3. */
    const hayQueRepetir =
      ultima && (enFase4 ? ultima.bocados.length > 0 : Object.keys(ultima.porciones).length > 0);

    const deHoy = enFase4
      ? { bocados: (registro?.bocados ?? []).filter((b) => b.momento === m.id) }
      : {
          porciones: Object.fromEntries(
            Object.entries(porciones[m.id] ?? {}).filter(([, n]) => (n ?? 0) > 0),
          ),
        };
    const hayAlgoHoy = enFase4
      ? !!deHoy.bocados?.length
      : Object.keys(deHoy.porciones ?? {}).length > 0;

    return (
      <MisComidas
        mealNombre={m.nombre}
        repetir={
          hayQueRepetir && ultima
            ? {
                deCuando: deCuandoEs(ultima.fecha, fecha),
                onUsar: () => traer(ultima, ultima.alimentos),
              }
            : undefined
        }
        guardadas={guardadas
          .filter((c) => (enFase4 ? !!c.bocados?.length : !!c.porciones))
          .map((c) => ({
            id: c.id,
            nombre: c.nombre,
            onUsar: () => traer(c, c.alimentos),
            onBorrar: () =>
              guardar({
                comidasBorradas: [...(registro?.comidasBorradas ?? []), c.id],
              }),
          }))}
        onGuardar={
          hayAlgoHoy
            ? (nombre) =>
                guardar({
                  comidasGuardadas: [
                    ...(registro?.comidasGuardadas ?? []),
                    comidaGuardadaDe(
                      nombre,
                      m.id,
                      deHoy,
                      registro?.alimentosPropios ?? [],
                    ),
                  ],
                })
            : undefined
        }
      />
    );
  };

  /**
   * LA COMIDA SE MARCA SOLA AL COMPLETARLA
   *
   * En fases 2 y 3, marcar las porciones YA es decir lo que se ha comido.
   * Pedir después un «marcar hecha» es hacer repetir lo mismo con otro botón,
   * y lo que pasaba de verdad es que se quedaba sin pulsar: el día salía a
   * medias con el plato entero registrado.
   *
   * Se marca sólo al pasar de incompleta a completa. Si después ella lo
   * deshace a mano, no se vuelve a marcar: no hay otro cruce que lo dispare,
   * así que la app no le lleva la contraria.
   *
   * En fase 1 no aplica: ahí no se elige nada, se sigue la receta, y lo único
   * que dice que se la ha comido es el botón.
   */
  const completasAntes = useRef<Record<string, boolean>>({});

  useEffect(() => {
    if (!plan || plan.fase === 1 || plan.fase === 4 || !dayType) return;

    const seleccion = seleccionPorBucket(porciones, foods);
    const yaHechas = registro?.cumplidas ?? [];
    const nuevas: string[] = [];

    for (const m of comidasConPauta(dayType)) {
      const clave = `${fecha}:${m.id}`;
      const completa = comidaCubierta(dayType, m, seleccion);
      const antes = completasAntes.current[clave] ?? false;
      completasAntes.current[clave] = completa;

      if (completa && !antes && !yaHechas.includes(m.id) && !libres[m.id]) {
        nuevas.push(m.id);
      }
    }

    if (nuevas.length) guardar({ cumplidas: [...yaHechas, ...nuevas] });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [porciones, dayType, fecha, plan?.fase, foods]);

  /** Cambiar de día en blanco es directo; con cosas marcadas hay que preguntar. */
  const pedirCambioDeDia = (dayTypeId: string) => {
    if (dayTypeId === dayType.id) return;
    if (hayAlgoMarcado(registro)) setCambioPendiente(dayTypeId);
    else guardar({ dayTypeId });
  };

  /**
   * Los extras se apuntan en la comida en la que se tomaron. Todos viven en la
   * misma lista del día: el `momento` es lo único que dice cuándo fue, y por
   * eso el resumen del pie sigue sumándolos todos sin enterarse del cambio.
   */
  const extras = registro?.extras ?? [];
  /**
   * «CUÉNTAMELO EN EL PLAN» ES MARCARLO EN SU COMIDA
   * ================================================
   * Antes se guardaba como un extra con una marca, y esa marca sólo movía el
   * **total del día**: la comida donde lo apuntaban seguía igual, y desde
   * fuera eso es «no lo agrega». Y había otro camino —la calculadora de la
   * etiqueta— que sí lo marcaba en su comida: dos puertas al mismo sitio
   * haciendo cosas distintas, y la que se usara decidía si el desayuno se
   * enteraba.
   *
   * Ahora las dos hacen lo mismo: marcarlo donde se comió. Y como ya es una
   * porción marcada, se ajusta con el −/+ de esa comida y se quita con su ×,
   * que es donde se va a buscar.
   *
   * **No se guarda además como extra**: estaría contado dos veces, una en la
   * comida y otra en el total del día.
   */
  const comoPorcionesDeLaComida = (extra: (typeof extras)[number]) => {
    if (!puedeContarEnElPlan || !extra.enElPlan || !extra.momento || !extra.foodId) return;
    const cuantas = porcionesDeSuAlimento(extra, foods);
    return cuantas && cuantas > 0 ? { mealId: extra.momento, cuantas } : undefined;
  };

  const anadirExtra = (extra: (typeof extras)[number]) => {
    const enLaComida = comoPorcionesDeLaComida(extra);
    if (enLaComida)
      return guardar({
        porciones: marcarAlimento(
          porciones,
          enLaComida.mealId,
          extra.foodId as string,
          enLaComida.cuantas,
        ),
      });
    guardar({ extras: [...extras, extra] });
  };
  const quitarExtra = (extraId: string) =>
    guardar({ extras: extras.filter((e) => e.id !== extraId) });

  /**
   * LO MISMO APUNTADO PUEDE SER SU COMIDA O ALGO DE MÁS
   *
   * Sólo en fase 3: es donde hay porciones que gastar. En fase 1 no se marca
   * nada, en fase 2 se elige la comida entera y en fase 4 todo son bocados.
   */
  const puedeContarEnElPlan = plan.fase === 3;
  const cambiarDestinoExtra = (extraId: string, enElPlan: boolean) => {
    const extra = extras.find((e) => e.id === extraId);
    /*
     * Pasarlo al plan es lo mismo que haberlo apuntado así desde el principio:
     * se marca en su comida y deja de ser un extra. La vuelta se hace con el
     * −/+ o la × de esa comida, que es donde está.
     */
    const enLaComida = extra && enElPlan ? comoPorcionesDeLaComida({ ...extra, enElPlan }) : undefined;
    if (extra && enLaComida)
      return guardar({
        extras: extras.filter((e) => e.id !== extraId),
        porciones: marcarAlimento(
          porciones,
          enLaComida.mealId,
          extra.foodId as string,
          enLaComida.cuantas,
        ),
      });
    guardar({
      extras: extras.map((e) =>
        e.id === extraId ? { ...e, enElPlan: enElPlan || undefined } : e,
      ),
    });
  };

  /** Lo apuntado suelto que ella mandó contar, ya en porciones. */
  const sueltas = porcionesSueltas(extras, foods);
  const cuantasSueltas = extras.filter((e) => e.enElPlan).length;

  /**
   * Marcar una comida como libre. No borra lo que hubiera marcado —puede haber
   * desayunado en casa y salido a comer— simplemente dice que esa comida no se
   * mide.
   */
  const libres = registro?.libres ?? {};
  const marcarLibre = (mealId: string, nota?: string) =>
    guardar({ libres: { ...libres, [mealId]: { nota } } });
  const quitarLibre = (mealId: string) => {
    const { [mealId]: _fuera, ...resto } = libres;
    guardar({ libres: resto });
  };

  /**
   * COMÍ OTRA COSA
   *
   * Lo que comió de verdad va en `bocados` con el `momento` de esa comida —el
   * mismo sitio donde apunta la fase 4, para que haya una sola forma de decir
   * «esto me he comido»— y `sustituidas` marca que esa comida ya no es la
   * pautada. `balanceDelDia` hace el resto: deja de contar lo pautado de ahí y
   * cuenta esto en su lugar, en vez de sumarlo encima.
   */
  const sustituidas = registro?.sustituidas ?? {};
  const abrirOtraCosa = (mealId: string) =>
    guardar({ sustituidas: { ...sustituidas, [mealId]: {} } });
  const cerrarOtraCosa = (mealId: string) => {
    const { [mealId]: _fuera, ...resto } = sustituidas;
    // Al deshacer se va también lo que hubiera apuntado ahí: si vuelve a la
    // receta pautada, lo de antes ya no es lo que comió.
    guardar({
      sustituidas: resto,
      bocados: (registro?.bocados ?? []).filter((b) => b.momento !== mealId),
    });
  };
  const notaOtraCosa = (mealId: string, nota: string) =>
    guardar({ sustituidas: { ...sustituidas, [mealId]: { nota: nota || undefined } } });

  const anadirBocado = (bocado: Bocado, alimentoNuevo?: Alimento) =>
    guardar({
      bocados: [...(registro?.bocados ?? []), bocado],
      ...(alimentoNuevo
        ? { alimentosPropios: [...(registro?.alimentosPropios ?? []), alimentoNuevo] }
        : {}),
    });

  const quitarBocado = (id: string) =>
    guardar({ bocados: (registro?.bocados ?? []).filter((b) => b.id !== id) });

  /**
   * Lo que su nutricionista le puso fijo en esa comida: va con cualquiera de
   * las opciones y sus intercambios ya están descontados de la pauta (ver el
   * `dayType` de arriba).
   *
   * Y lo que se puede elegir, se elige: «la manzana del postre es sólo un
   * reflejo de que de postre tiene una porción de fruta». El cambio se
   * guarda en el registro del día —hoy manzana, mañana pera— y no mueve la
   * pauta, porque es dentro del mismo grupo.
   */
  const fijosDeHoy = (mealId: string) =>
    fijosElegidos(
      fijosDeComida(dayType, mealId, diaDeLaSemana),
      registro?.fijosCambiados?.[mealId],
      foods,
    );

  const cambiarFijo = (mealId: string, fijoId: string, foodId: string | undefined) => {
    const suyos = { ...(registro?.fijosCambiados?.[mealId] ?? {}) };
    if (foodId) suyos[fijoId] = foodId;
    else delete suyos[fijoId];
    guardar({
      fijosCambiados: { ...(registro?.fijosCambiados ?? {}), [mealId]: suyos },
    });
  };

  const fijosDe = (mealId: string, nombre: string) => (
    <LoFijoDeLaComida
      fijos={fijosDeHoy(mealId)}
      mealNombre={nombre}
      foods={foods}
      cambios={registro?.fijosCambiados?.[mealId]}
      onCambiar={(fijoId, foodId) => cambiarFijo(mealId, fijoId, foodId)}
      permitido={sePuedeOfrecer}
    />
  );

  const otraCosaDe = (mealId: string, nombre: string) => (
    <ComiOtraCosa
      mealId={mealId}
      mealNombre={nombre}
      foods={foods}
      bocados={(registro?.bocados ?? []).filter((b) => b.momento === mealId)}
      activa={!!sustituidas[mealId]}
      nota={sustituidas[mealId]?.nota}
      onCerrar={() => cerrarOtraCosa(mealId)}
      onAnadir={anadirBocado}
      onQuitar={quitarBocado}
      onNota={(n) => notaOtraCosa(mealId, n)}
    />
  );

  /**
   * Marcar una meta del día. Va en el registro, como las comidas hechas: es de
   * hoy, no de la ficha.
   */
  const alternarMeta = (metaId: string) => {
    const hechas = registro?.metas ?? [];
    guardar({
      metas: hechas.includes(metaId)
        ? hechas.filter((x) => x !== metaId)
        : [...hechas, metaId],
    });
  };

  /**
   * La comida libre va en todas las fases: comer fuera pasa siempre.
   *
   * El botón está en la cabecera de la comida y lo que sale aquí es sólo el
   * formulario cuando se pulsa, o el aviso de que ya está marcada. Antes había
   * un botón suelto al final de cada bloque y no se sabía si era de la comida
   * de arriba o de la que empezaba justo debajo.
   */
  const libreDe = (mealId: string, nombre: string) => (
    <ComidaLibre
      mealNombre={nombre}
      libre={libres[mealId]}
      onMarcar={(nota) => marcarLibre(mealId, nota)}
      onQuitar={() => quitarLibre(mealId)}
      sinBoton
      abierto={pidiendoLibre === mealId}
      onCerrar={() => setPidiendoLibre(null)}
    />
  );

  /**
   * LOS DOS BOTONES DE CADA COMIDA, EN SU CABECERA
   *
   * Estaban al final del bloque y no se sabía si el «marcar como hecha» era de
   * la merienda o de la cena. Junto al nombre de la comida no hay duda posible.
   */
  const accionesDe = (mealId: string, nombre: string) => (
    <>
      <button
        onClick={() => alternarCumplida(mealId)}
        className={`rounded-lg border px-3 py-1.5 text-xs font-medium transition ${
          cumplida(mealId)
            ? "border-emerald-500 bg-emerald-600 text-white hover:bg-emerald-700"
            : "border-brand-300 bg-brand-50 text-brand-800 hover:bg-brand-100"
        }`}
      >
        {cumplida(mealId) ? "Hecha ✓" : "Marcar hecha"}
      </button>
      {!libres[mealId] && (
        <button
          onClick={() => setPidiendoLibre(mealId)}
          aria-pressed={pidiendoLibre === mealId}
          className={`rounded-lg border px-3 py-1.5 text-xs font-medium transition ${
            pidiendoLibre === mealId
              ? "border-violet-400 bg-violet-100 text-violet-900"
              : "border-violet-200 text-violet-700 hover:bg-violet-50"
          }`}
          title={`Marcar ${nombre.toLowerCase()} como comida libre`}
        >
          Libre
        </button>
      )}
      {/*
        «OTRA COSA», AL LADO DE «LIBRE» Y CON SU MISMA FORMA
        Empezó siendo un enlace pequeño, pensando que lo discreto evitaría que
        se usara de más. Pero no se usaba de más: no se encontraba. Son los dos
        la misma cosa —la excepción del día— así que son el mismo botón con dos
        colores. Se llama «Otra cosa»: en primera persona («comí») sonaba a
        confesión, y es un botón, no una declaración.
      */}
      {!libres[mealId] && !sustituidas[mealId] && (
        <button
          onClick={() => abrirOtraCosa(mealId)}
          className="rounded-lg border border-sky-200 px-3 py-1.5 text-xs font-medium text-sky-700 transition hover:bg-sky-50"
          title={`Apuntar lo que comiste de verdad en ${nombre.toLowerCase()}`}
        >
          Otra cosa
        </button>
      )}
    </>
  );

  /** El «+ Añadir extra» de una comida: el mismo en las tres fases. */
  const extrasDe = (mealId: string, nombre: string) => (
    <MealExtras
      mealId={mealId}
      mealNombre={nombre}
      extras={extrasDeComida(extras, mealId)}
      foods={foods}
      onAnadir={anadirExtra}
      onQuitar={quitarExtra}
      onCambiarDestino={cambiarDestinoExtra}
      puedeContarEnElPlan={puedeContarEnElPlan}
    />
  );

  const nombreMomento = (momento: string) =>
    dayType.meals.find((m) => m.id === momento)?.nombre;

  /**
   * Las comidas de hoy: las que llevan algo pautado. Si un día no tiene
   * merienda, no se enseña ni cuenta para el «3 de 3 hechas».
   */
  const comidas = comidasConPauta(dayType);

  /*
   * En fase 4 no se aplica: esa fase ES contar gramos, así que sin números no
   * quedaría nada que enseñar. Si una clienta lo necesita, la fase 4 no es
   * para ella — y eso lo decide la nutricionista, no un interruptor.
   */
  const sinNumeros = !!client.sinNumeros && plan.fase !== 4;

  /*
   * Cerrado una vez, cerrado para siempre con ESA planificación: se busca en
   * todos sus días, no sólo en el de hoy, o mañana volvería a salir.
   */
  const cerroElAviso =
    !!preparando && mios.some((r) => r.avisoPlanNuevo === preparando.id);

  return (
    <>
      {/*
        `vista-cliente` es lo que sube la letra de toda esta pantalla (está en
        `index.css`). Va aquí, en la raíz de lo que ve quien come, y no en el
        `<body>`: la pantalla de la nutricionista se usa en el ordenador y con
        tablas densas —la agenda por cuartos de hora— donde la letra grande
        quita filas. Y va dentro de `screen-only`, así que el PDF del plan que
        se imprime desde aquí no se entera.
      */}
      <SinNumerosProvider activo={sinNumeros}>
      <div className="vista-cliente screen-only space-y-5 pb-24 sm:pb-0">
        <div className="flex flex-wrap items-end justify-between gap-3 no-print">
          <div>
            <Link
              to={`/clientes/${client.id}`}
              className="text-xs text-slate-400 hover:text-slate-600"
            >
              ← Volver al plan
            </Link>
            <h1 className="mt-0.5 text-xl font-semibold tracking-tight text-brand-900">
              Hola, {client.nombre.split(" ")[0]}
            </h1>
            {/*
              «Fase 1» es vocabulario de la consulta, no de quien come: dice
              en qué punto del método está, que es cosa de la nutricionista, y
              a quien lo lee sólo le deja la duda de qué fases hay y por qué
              está en la primera. La fecha sí le sirve.
            */}
            <p className="text-sm text-slate-500">{fechaLegible(fecha)}</p>
          </div>
          <div className="flex gap-2">
            {plan.fase === 3 && (
              <Button
                variant="outline"
                onClick={() => setInteractivo((v) => !v)}
              >
                {interactivo ? "Ver como documento" : "Marcar lo que como"}
              </Button>
            )}
          </div>
        </div>

        {/*
          «TU SIGUIENTE PLAN ESTÁ SIENDO ELABORADO»
          ==========================================================
          Mientras se le monta el siguiente sigue viendo éste, que es el último
          que se le mandó, y esto le explica por qué le va a cambiar de un
          momento a otro. Se cierra, y cerrado se queda: se guarda el id de la
          planificación que se está montando, así que el aviso del plan que
          venga después sí volverá a salir.
        */}
        {preparando && !cerroElAviso && (
          <PlanEnPreparacion onCerrar={() => guardar({ avisoPlanNuevo: preparando.id })} />
        )}

        {/*
          EL MENSAJE SE LEE Y SE CIERRA
          ==========================================================
          Es lo primero que hay que leer el día que llega el plan, y a partir de
          ahí ocupa sitio en la única pantalla que se usa a diario. Se cierra y
          no vuelve: se recuerda por la fecha del envío, así que el siguiente
          mensaje que se mande sí aparecerá.
        */}
        {/*
          Puede no haberlo: lo que se está enseñando es la foto de lo último
          que se le mandó, y la planificación que la lleva puede estar todavía
          sin enviar —es el caso de siempre mientras se le monta la nueva—.
        */}
        {plan.envio?.mensaje && registro?.avisoLeido !== plan.envio.fecha && (
          <div className="flex items-start gap-3 rounded-xl border border-brand-200 bg-brand-50 px-4 py-3 no-print">
            <div className="min-w-0 flex-1">
              <p className="text-[10px] font-medium tracking-wide text-brand-700 uppercase">
                Mensaje de tu nutricionista
              </p>
              <p className="mt-1 text-sm leading-snug text-brand-900">
                {plan.envio.mensaje}
              </p>
            </div>
            <button
              onClick={() => guardar({ avisoLeido: plan.envio!.fecha })}
              aria-label="Cerrar el mensaje"
              className="shrink-0 rounded px-1.5 py-0.5 text-brand-400 transition hover:text-brand-700"
            >
              ×
            </button>
          </div>
        )}

        {/*
          CINCO PESTAÑAS
          ==========================================================
          «Plan» es la app: lo que se abre y lo que se usa. Las otras se miran
          de vez en cuando, así que van al lado y no encima.
        */}
        {/*
          En pantalla ancha van arriba, junto al título, que es donde el ojo
          las busca.
        */}
        <div className="hidden gap-1 border-b border-slate-200 no-print sm:flex">
          {PESTANAS.filter(([id]) => hayPestana(id)).map(([id, label]) => (
            <button
              key={id}
              onClick={() => setTab(id)}
              aria-current={laPestana === id}
              className={`-mb-px border-b-2 px-3.5 py-2 text-sm font-medium transition ${
                laPestana === id
                  ? "border-brand-600 text-brand-800"
                  : "border-transparent text-slate-400 hover:text-slate-600"
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        {/*
          REAJUSTES: LA SEMANA, ANTES DE QUE EMPIECE
          ==========================================================
          Dejar puesto qué come cada día y qué días entrena es trabajo de una
          vez a la semana, y estaba metido dentro del día — donde sólo se entra
          para comer, y donde era una tarjeta más que abrir. Aquí tiene su
          sitio, y la pestaña sólo existe en las fases en las que hay algo que
          dejar puesto.
        */}
        {laPestana === "reajustes" && (
          <div className="space-y-5">
            <OrganizaTuSemana
              solo="menu"
              menu={menu}
              menuSuyo={menuSuyo}
              /*
               * En fase 2 no come platos: come combinaciones que elige cada
               * mañana. Repartirlas por días le quitaría esa libertad, así
               * que dice cuántas veces come cada una y de ahí sale la compra.
               */
              porVeces={porVeces}
              plan={plan}
              /*
               * Todas las comidas de la semana, no sólo las de hoy: si la
               * merienda sólo la hace los días de entreno y hoy es domingo,
               * si no no había forma de dejar puesta la del martes.
               */
              comidas={comidasDeLaSemana(plan).map((m) => ({
                meal: { id: m.id, nombre: m.nombre },
                opciones: opcionesDeComida(m),
              }))}
              recetas={recipes}
              foods={foods}
              onCambiar={(nuevo) =>
                upsertRegistro(client.id, lunesDe(fecha), { menuSemana: nuevo })
              }
            />
          </div>
        )}

        {/*
          LA COMPRA, APARTE DEL MENÚ
          ==========================================================
          Es la misma tarjeta —la lista sale del menú, así que duplicarla sería
          duplicar el cálculo— pero son dos momentos distintos: el menú se deja
          puesto el domingo en el sofá y la lista se abre de pie en el
          supermercado. Juntos, en el supermercado había que pasar por encima
          del menú entero para llegar a la lista.
        */}
        {laPestana === "compra" && (
          <div className="space-y-5">
            <OrganizaTuSemana
              solo="compra"
              menu={menu}
              menuSuyo={menuSuyo}
              /*
               * En fase 2 no come platos: come combinaciones que elige cada
               * mañana. Repartirlas por días le quitaría esa libertad, así
               * que dice cuántas veces come cada una y de ahí sale la compra.
               */
              porVeces={porVeces}
              plan={plan}
              /*
               * Todas las comidas de la semana, no sólo las de hoy: si la
               * merienda sólo la hace los días de entreno y hoy es domingo,
               * si no no había forma de dejar puesta la del martes.
               */
              comidas={comidasDeLaSemana(plan).map((m) => ({
                meal: { id: m.id, nombre: m.nombre },
                opciones: opcionesDeComida(m),
              }))}
              recetas={recipes}
              foods={foods}
              onCambiar={(nuevo) =>
                upsertRegistro(client.id, lunesDe(fecha), { menuSemana: nuevo })
              }
              /*
               * De cuándo a cuándo compra. Sólo aquí: es ella la que va al
               * supermercado, y la tarjeta que ve la nutricionista al abrir el
               * plan sigue siendo la de la semana.
               *
               * Estaban puestas en la instancia de «Reajustes» —la del menú— y
               * por eso el selector no salía nunca: el cableado nunca se probó
               * entero, sólo el componente suelto.
               */
              rango={rangoDeCompra}
              hoy={fecha}
            />
          </div>
        )}

        {/*
          RECETAS: TODO LO QUE PUEDE COCINAR, EN UN SITIO
          ==========================================================
          Se entra aquí cuando no se te ocurre qué hacer de comer, y hasta
          ahora eso estaba repartido: la biblioteca en su pestaña, los postres
          a mitad del día y sus recetas debajo del contador. Y «Recursos»,
          sola, en una pestaña casi siempre vacía.
        */}
        {laPestana === "recetas" && (
          <div className="space-y-5">
            {hayBiblioteca && (
              <BibliotecaDeRecetas
                plan={plan}
                dayType={dayType}
                recipes={recipes}
                foods={foods}
                soyElCliente={soyElCliente}
                onUsar={usarDeLaBiblioteca}
                /* En fase 2 estas recetas SON su plan, no ideas sueltas. */
                sonSuPlan={plan.fase === 2}
              />
            )}

            {/*
              ALGO DULCE, EN CUALQUIER FASE
              =============================
              Fuera de las comidas a propósito: el antojo no tiene hora, y
              meterlo dentro de la merienda sería decirle cuándo le toca
              querer algo dulce. En fase 1 sólo cabe como extra: ahí las
              recetas son cerradas y no hay porciones que gastar.
            */}
            <AlgoDulce
              postres={postres}
              foods={foods}
              soloExtra={plan.fase === 1}
              comidas={dayType.meals.map((m) => ({ id: m.id, nombre: m.nombre }))}
              cambiadas={registro?.cambiadasPorPostre ?? {}}
              onEnPlan={(postre) =>
                plan.fase === 4
                  ? contarPostreEnGramos(postre)
                  : contarPostreEnElPlan(postre)
              }
              onComoExtra={apuntarPostreComoExtra}
              /**
               * Cambiar una comida por el postre: se apunta el postre y esa
               * comida deja de contar en el día. Ver `balanceDelDia`.
               */
              onEnLugarDe={(postre, mealId) => {
                const macros = exchangesToMacros(costeDelPostre(postre));
                guardar({
                  extras: [
                    ...(registro?.extras ?? []),
                    {
                      id: uid("ex_"),
                      nombre: postre.nombre,
                      macros,
                      kcal: kcalFromMacros(macros),
                      momento: mealId,
                    },
                  ],
                  cambiadasPorPostre: {
                    ...(registro?.cambiadasPorPostre ?? {}),
                    [mealId]: postre.id,
                  },
                });
              }}
              onDeshacerCambio={(mealId) => {
                const { [mealId]: quitado, ...resto } =
                  registro?.cambiadasPorPostre ?? {};
                const postre = recipes.find((r) => r.id === quitado);
                guardar({
                  cambiadasPorPostre: resto,
                  // Y se lleva por delante el postre que se apuntó con él.
                  extras: (registro?.extras ?? []).filter(
                    (e) => !(e.momento === mealId && e.nombre === postre?.nombre),
                  ),
                });
              }}
            />

            {plan.fase === 4 && soyElCliente && (
              <MisRecetas
                recetas={misRecetas}
                foods={foods}
                /**
                 * Guardar es volver a escribirla en el día de hoy: el registro
                 * es lo único que sube el cliente, y la lista se junta leyendo
                 * todos sus días quedándose con la versión más nueva.
                 */
                onGuardar={(receta) =>
                  guardar({
                    recetasPropias: [
                      ...(registro?.recetasPropias ?? []).filter(
                        (r) => r.id !== receta.id,
                      ),
                      receta,
                    ],
                  })
                }
                onBorrar={(id) =>
                  guardar({
                    recetasBorradas: [...(registro?.recetasBorradas ?? []), id],
                    recetasPropias: (registro?.recetasPropias ?? []).filter(
                      (r) => r.id !== id,
                    ),
                  })
                }
              />
            )}

            {/*
              Lo que se lee («cómo cocino las legumbres») es de la misma
              familia que lo que se cocina, así que va aquí dentro y no en una
              pestaña propia.
            */}
            {susRecursos.length > 0 && <RecursosTab recursos={susRecursos} />}

            {planEnPapel}
            {laHojaEnPantalla}
          </div>
        )}

        {laPestana === "resumen" && (
          <div className="space-y-5">
            {/*
              SIN PESTAÑA «RECETAS», AQUÍ Y NO AL FONDO DEL DÍA
              ==========================================================
              Estaba al final de la pantalla del día, debajo de todo. En fase 1
              casi siempre hay pestaña «Recetas» y el botón vive ahí, pero en
              fase 3 lo normal es no tener recetas asignadas: no hay pestaña, y
              el botón quedaba enterrado tras un día entero de scroll. De ahí
              «en fase 3 no me deja exportar en PDF» — estaba, pero no se
              encontraba.
              «Resumen» siempre existe y es donde se entra a mirar cosas del
              plan y no del día: es el sitio para algo que se hace una vez.
            */}
            {!hayPestana("recetas") && planEnPapel}
            {!hayPestana("recetas") && laHojaEnPantalla}

            {/*
              A las presenciales las mide la nutricionista con el plicómetro;
              a las online no hay forma de medirlas, así que la báscula y la
              cinta las lleva ella. Se enciende persona a persona (`seMide`):
              a quien la mides tú, pedirle que además se mida en casa es
              duplicar el trabajo con peor dato.
            */}
            {client && seMide(client, !!reto) && (
              <MisMedidas
                registros={mios}
                mediciones={mediciones}
                preparacion={preparacion}
                deHoy={registro?.medidas}
                /*
                 * Para que el formulario se vacíe al cambiar de día: si no,
                 * las fotos del día anterior se guardaban otra vez en la
                 * fecha nueva y la misma toma salía dos veces.
                 */
                fecha={fecha}
                clientId={client.id}
                onGuardar={(medidas) => guardar({ medidas })}
              />
            )}
            <ResumenTab
              client={client}
              dayTypes={plan.dayTypes}
              registros={mios}
              mediciones={mediciones}
              fecha={fecha}
            />
            {/* Releerlo es el ejercicio 5. Sin contarlas: ver `MisPausas`. */}
            {client.pausa && <MisPausas registros={mios} />}
          </div>
        )}

        {laPestana === "hoy" && (
          <div className="space-y-5">
            {/*
              EN QUÉ DÍA ESTÁS, CUANDO NO ES HOY
              ==========================================================
              «Se olvidan de marcar algo y no pueden ir atrás a marcarlo.» Ir
              atrás se podía —la tira de la semana lleva a cualquier día— pero
              nada decía **dónde estabas** una vez allí: la pantalla de un
              martes es idéntica a la de hoy, así que o no se encontraba el
              camino o, encontrado, no se sabía si lo que se marcaba iba a
              parar al día bueno.
              Esto dice las dos cosas: en qué día estás y que lo que marques se
              apunta ahí. Y la vuelta, que es lo que hace que uno se atreva a
              salir de hoy.
            */}
            {fecha !== claveFecha(new Date()) && (
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-200 bg-amber-50 px-4 py-2.5 no-print">
                <p className="text-xs leading-snug text-amber-900">
                  Estás viendo el{" "}
                  <strong className="font-semibold">{fechaLegible(fecha)}</strong>. Lo que
                  marques se apunta en ese día.
                </p>
                <button
                  onClick={() => setFecha(claveFecha(new Date()))}
                  className="rounded-lg border border-amber-300 bg-white px-2.5 py-1 text-[12px] font-medium text-amber-900 transition hover:bg-amber-100"
                >
                  Volver a hoy
                </button>
              </div>
            )}

            {/*
              LA ENCUESTA DE LA SEMANA, DONDE SE ENTRA
              ==========================================================
              Vivía en «Resumen» y **no la contestaba nadie**: a esa pestaña se
              entra a mirar la evolución, no a diario. La pantalla que se abre
              todos los días es ésta, así que es aquí donde tiene que aparecer
              — el domingo, que es cuando se abre, y los días siguientes
              mientras siga sin contestar.
              Va **plegada**, en dos líneas: una encuesta de cinco preguntas
              delante de la comida todos los días de la semana se lee una vez y
              se ignora para siempre. Se despliega al tocarla, no bloquea nada
              y se puede dejar para otro día, que es como estaba pensada.
              Está sólo aquí: tenerla en dos sitios es cómo acaban diciendo
              cosas distintas.
            */}
            {soyElCliente && pendiente && (
              <CheckInSemanal
                semana={pendiente}
                fecha={fecha}
                onGuardar={(checkin) =>
                  guardar({ checkins: [...(registro?.checkins ?? []), checkin] })
                }
              />
            )}

            {/*
              EL RETO, LO PRIMERO
              ==========================================================
              Quien está en un reto lo está viviendo como un reto: el día en el
              que va es la mitad de la motivación. Va arriba del todo y en una
              línea, sin robarle sitio a la comida.
            */}
            {reto && estadoDelReto(reto, fecha) !== "terminado" && (
              <>
                {/*
                  EL DÍA EN EL QUE VA ES LA MITAD DE LA MOTIVACIÓN
                  ======================================================
                  «Día 7 de 30» cuenta una historia que va a alguna parte, y en
                  letra pequeña no la contaba nadie: ahora es lo más grande de
                  la línea, con el nombre del reto encima.
                */}
                <div className="flex flex-wrap items-center gap-x-4 gap-y-1 rounded-xl border border-brand-300 bg-brand-600 px-4 py-3 no-print">
                  <div className="min-w-0 flex-1">
                    <span className="block text-[11px] font-medium tracking-wide text-white/80 uppercase">
                      {reto.nombre}
                    </span>
                    <span className="tnum block text-xl leading-tight font-bold text-white">
                      {textoDelDia(reto, fecha)}
                    </span>
                  </div>
                  {reto.descripcion && (
                    <span className="min-w-0 flex-1 text-xs leading-snug text-white/80">
                      {reto.descripcion}
                    </span>
                  )}
                </div>

                {/*
                  Antes de empezar, la preparación: entre apuntarse y arrancar
                  pasan días y ese hueco es donde se pierde la gente. Una vez
                  empezado, lo que se abre cada día.
                */}
                {estadoDelReto(reto, fecha) === "proximo" ? (
                  <Preparacion
                    nombreReto={reto.nombre}
                    faltan={diasEntre(fecha, reto.fechaInicio)}
                    datos={preparacion}
                    clientId={client?.id}
                    onGuardar={(patch) =>
                      guardar({
                        preparacion: {
                          hechos: patch.hechos ?? preparacion.hechos,
                          cintura: patch.cintura ?? preparacion.cintura,
                          cadera: patch.cadera ?? preparacion.cadera,
                          foto: patch.foto ?? preparacion.foto,
                        },
                      })
                    }
                  />
                ) : (
                  <RetoDelDia
                    reto={reto}
                    hoy={fecha}
                    registros={mios}
                    dayTypes={plan.dayTypes}
                    hechos={registro?.entrenos ?? []}
                    onEntreno={(entrenoId) => {
                      const ya = registro?.entrenos ?? [];
                      guardar({
                        entrenos: ya.includes(entrenoId)
                          ? ya.filter((x) => x !== entrenoId)
                          : [...ya, entrenoId],
                      });
                    }}
                  />
                )}

                {/*
                  Y con quién lo está haciendo. Va después de lo suyo: primero
                  su día, y luego el grupo.
                */}
                {estadoDelReto(reto, fecha) === "en-marcha" &&
                  (soyElCliente ? (
                  <MuroDelReto
                    reto={reto}
                    hoy={fecha}
                    dia={Math.max(1, diaDelReto(reto, fecha))}
                    clienteId={client.id}
                    nombre={client.nombre}
                    cerradoHoy={diaCerrado(registro, dayType)}
                  />
                  ) : (
                    <p className="rounded-xl border border-slate-200 bg-white px-4 py-3 text-xs leading-snug text-slate-500 no-print">
                      El muro del grupo sólo se ve desde la cuenta de la
                      participante: el servidor comprueba el correo para que
                      nadie vea el grupo de otro. Entra con su correo si quieres
                      comprobarlo.
                    </p>
                  ))}
              </>
            )}

            {/*
              La cita va arriba y en una línea: es lo único de la app que pasa
              fuera de la app, y enterarse el día después no sirve de nada.
            */}
            {client.cita && !citaPasada(client.cita) && (
              <p className="rounded-xl border border-brand-200 bg-white px-4 py-2.5 text-sm text-brand-900 no-print">
                <span className="font-medium">Próxima cita:</span>{" "}
                {citaLegible(client.cita)}
                <span className="text-slate-500">
                  {" · "}
                  {LABEL_MODO_CITA[client.cita.modo]}
                  {client.cita.donde ? ` · ${client.cita.donde}` : ""}
                </span>
              </p>
            )}

            {/*
              SU PROGRAMA, SI TIENE UNO
              =========================
              RESET 90 y los que vengan: consulta de siempre con principio y
              final. Va arriba porque es el marco de todo lo demás, y por meses
              para que el horizonte sea corto. Ver `utils/programa.ts`.
            */}
            {programa && donde && (
              <TuPrograma
                programa={programa}
                donde={donde}
                mes={delMes}
                mejorRacha={calcularRacha(mios, plan.dayTypes, fecha).mejor}
                cerrados={cerradosDelMes}
                hoy={fecha}
              />
            )}

            <MetasDiarias
              metas={metas}
              hechas={registro?.metas ?? []}
              onAlternar={alternarMeta}
            />

            {/*
              LOS ENTRENOS VAN CON LAS METAS, NO DENTRO DE ELLAS
              Es la otra mitad del trabajo y se apunta durante el día, igual que
              el agua. Pero no se cumple: aquí no hay «2 de 3». Ver
              `utils/entrenos.ts`.
            */}
            {client.entrenos && (
              <EntrenosDelDia
                registros={mios}
                fecha={fecha}
                entrenos={registro?.actividad ?? []}
                onGuardar={(actividad) => guardar({ actividad })}
                soloLectura={!soyElCliente}
                /* La tira de la semana lleva a su día: ver `EntrenosDelDia`. */
                onFecha={setFecha}
              />
            )}

            {/*
              ARRIBA Y FUERA DE LAS COMIDAS, COMO EL ANTOJO
              El impulso no tiene hora ni pertenece a la merienda. Y tiene que
              estar a mano: si hay que bajar media pantalla y entrar en una
              comida, cuando se encuentre ya se ha comido.
            */}
            {soyElCliente && client.pausa && (
              <BotonPausa
                actividades={client.actividades}
                onGuardar={(pausa) =>
                  guardar({ pausas: [...(registro?.pausas ?? []), pausa] })
                }
              />
            )}

            <WeekStrip
              fecha={fecha}
              onFecha={setFecha}
              dayTypes={plan.dayTypes}
              registros={mios}
              inicioPlan={plan.createdAt?.slice(0, 10)}
            />

            {/* Tipo de día */}
            {plan.dayTypes.length > 1 && (
              <div className="no-print">
                <p className="mb-1.5 text-[11px] font-medium tracking-wide text-slate-400 uppercase">
                  ¿Qué día tienes hoy?
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {plan.dayTypes.map((d) => (
                    <button
                      key={d.id}
                      onClick={() => pedirCambioDeDia(d.id)}
                      className={`rounded-lg border px-3 py-1.5 text-sm transition ${
                        d.id === dayType.id
                          ? "border-brand-500 bg-brand-600 text-white"
                          : "border-slate-200 bg-white text-slate-600 hover:border-brand-300"
                      }`}
                    >
                      {d.nombre}
                    </button>
                  ))}
                </div>

                {/*
              Cambiar de día con cosas ya marcadas se llevaba lo marcado al día
              nuevo, y al volver a marcar las porciones se sumaban a las de
              antes. Ahora se pregunta, porque las dos respuestas son legítimas:
              me equivoqué de día al empezar, o he cambiado de plan a media
              mañana y lo de esta mañana cuenta igual.
            */}
                {cambioPendiente && (
                  <div className="mt-2 rounded-xl border border-amber-300 bg-amber-50 px-3.5 py-3">
                    <p className="text-sm font-medium text-amber-900">
                      Ya tienes cosas marcadas hoy en {dayType.nombre}
                    </p>
                    <p className="mt-0.5 text-xs leading-snug text-amber-800">
                      Si lo de esta mañana ya te lo has comido, consérvalo. Si
                      te habías equivocado de día, empieza de cero para que las
                      cuentas salgan bien.
                    </p>
                    <div className="mt-2.5 flex flex-wrap gap-2">
                      <Button
                        onClick={() => {
                          guardar({
                            dayTypeId: cambioPendiente,
                            ...vaciarLoMarcado(),
                          });
                          setCambioPendiente(null);
                        }}
                      >
                        Empezar de cero
                      </Button>
                      <Button
                        variant="outline"
                        onClick={() => {
                          guardar({ dayTypeId: cambioPendiente });
                          setCambioPendiente(null);
                        }}
                      >
                        Conservar lo marcado
                      </Button>
                      <Button
                        variant="outline"
                        onClick={() => setCambioPendiente(null)}
                      >
                        Dejarlo como está
                      </Button>
                    </div>
                  </div>
                )}
              </div>
            )}

            {/*
          En fase 3 lo que manda es el total del día, así que va lo primero.
          El desglose por comidas baja al final: sigue estando —el reparto está
          pensado— pero deja de parecer la regla.
        */}
            {plan.fase === 3 && (
              <PresupuestoDia
                dayType={dayType}
                seleccion={porGrupo}
                sueltas={sueltas}
                cuantasSueltas={cuantasSueltas}
              />
            )}

            {/*
          FASE 4: el día entero es esta pantalla. No hay comidas que marcar ni
          porciones que elegir, así que todo lo de abajo sobra: se apunta lo
          que se come y se ve cómo va.
        */}
            {plan.fase === 4 && (
              <ContadorDia
                dayType={dayType}
                bocados={registro?.bocados ?? []}
                foods={foods}
                onAnadir={(bocado, alimentoNuevo) =>
                  guardar({
                    bocados: [...(registro?.bocados ?? []), bocado],
                    ...(alimentoNuevo
                      ? {
                          alimentosPropios: [
                            ...(registro?.alimentosPropios ?? []),
                            alimentoNuevo,
                          ],
                        }
                      : {}),
                  })
                }
                onQuitar={(id) =>
                  guardar({
                    bocados: (registro?.bocados ?? []).filter(
                      (b) => b.id !== id,
                    ),
                  })
                }
                /**
                 * Al cambiar los gramos, los macros se recalculan en la misma
                 * proporción: es lo que tienen los macros, que van con el peso.
                 */
                onCantidad={(id, cantidad) =>
                  guardar({
                    bocados: (registro?.bocados ?? []).map((b) => {
                      if (b.id !== id || !(b.cantidad > 0)) return b;
                      const f = cantidad / b.cantidad;
                      return {
                        ...b,
                        cantidad,
                        macros: {
                          proteina: b.macros.proteina * f,
                          hc: b.macros.hc * f,
                          grasa: b.macros.grasa * f,
                        },
                        kcal: b.kcal * f,
                      };
                    }),
                  })
                }
                atajosDe={(mealId) => {
                  const m = dayType.meals.find((x) => x.id === mealId);
                  return m ? atajosDeComida(m) : null;
                }}
                /*
                 * Comer fuera también aquí. El botón y el formulario son los
                 * mismos de las otras fases —no hay dos maneras de decir que
                 * has comido fuera— y `libres` sólo lo usa el contador para
                 * no pedir gramos de esa comida y explicar el hueco del día.
                 */
                libres={libres}
                botonLibre={(mealId, nombre) =>
                  libres[mealId] ? null : (
                    <button
                      onClick={() => setPidiendoLibre(mealId)}
                      aria-pressed={pidiendoLibre === mealId}
                      className={`rounded-lg border px-3 py-1.5 text-sm font-medium transition ${
                        pidiendoLibre === mealId
                          ? "border-violet-400 bg-violet-100 text-violet-900"
                          : "border-violet-200 text-violet-700 hover:bg-violet-50"
                      }`}
                      title={`Marcar ${nombre.toLowerCase()} como comida libre`}
                    >
                      Libre
                    </button>
                  )
                }
                libreDe={libreDe}
              />
            )}

            {/*
              Ni sus recetas ni los postres van aquí: viven en la pestaña
              «Recetas», que es donde se entra cuando no se te ocurre qué
              cocinar. Dentro del día eran una tarjeta más que saltar para
              llegar a la comida, que es a lo que se entra.
            */}

            {/* Las comidas del día, que se van llenando */}
            {plan.fase !== 3 && plan.fase !== 4 && (
              <DayProgressBar
                dayType={dayType}
                porciones={porciones}
                cumplidas={registro?.cumplidas ?? []}
                libres={libres}
                sustituidas={sustituidas}
                onIr={(mealId) =>
                  document
                    .getElementById(`comida-${mealId}`)
                    ?.scrollIntoView({ behavior: "smooth", block: "start" })
                }
              />
            )}

            {/* Cómo va el día. En fase 4 esto ya está arriba, en gramos. */}
            <div
              className={`tnum flex-wrap items-center gap-x-5 gap-y-1 rounded-xl bg-slate-50 px-4 py-2.5 text-xs no-print ${
                plan.fase === 4 ? "hidden" : "flex"
              }`}
            >
              <ConNumeros>
                <span className="font-medium text-slate-700">
                  {fmt(balance.kcalTotal)} kcal
                  <span className="ml-1 font-normal text-slate-400">
                    de {fmt(balance.kcalPautado)} pautadas
                  </span>
                </span>
                <span className="text-slate-500">
                  P {fmt(balance.total.proteina, 0)} · HC{" "}
                  {fmt(balance.total.hc, 0)} · G {fmt(balance.total.grasa, 0)} g
                </span>
              </ConNumeros>
              {/*
                El «0/3 comidas hechas» se fue de aquí también: justo encima
                están las pastillas de «Cómo va tu día», que lo dicen con
                colores y con palabras. Esta tira es de números —kcal y
                macros—, y contar comidas no es un número de esos.
              */}
              {Math.abs(balance.kcalDiferencia) > 20 && (
                <span
                  className={
                    balance.kcalDiferencia > 0
                      ? "text-amber-700"
                      : "text-slate-500"
                  }
                >
                  {balance.kcalDiferencia > 0 ? "+" : "−"}
                  {fmt(Math.abs(balance.kcalDiferencia))} kcal sobre lo pautado
                </span>
              )}
            </div>

            {/*
          El esquema decía lo mismo tres veces: el total del día ya está arriba
          y el reparto de cada comida está en su propia tarjeta. Se queda en el
          PDF y en la pantalla de la nutricionista, que es donde sirve para
          repasar el plan entero de un vistazo.
        */}

            {/* ── FASE 1 ─────────────────────────────── */}
            {plan.fase === 1 && (
              <div className="space-y-5">
                {comidas.map((m) => {
                  /*
                   * EL AVITUALLAMIENTO VA ANTES QUE LAS RECETAS
                   * Lo que se come encima de la bici no es un plato: son
                   * gramos de hidrato que se suman con lo que lleve en el
                   * bolsillo. En esa comida no hay recetas que elegir.
                   */
                  const avit = dayType.avituallamientos?.[m.id];
                  if (avit)
                    return (
                      <div key={m.id} id={`comida-${m.id}`} className="scroll-mt-20">
                        <AvituallamientoDelDia
                          meal={m}
                          avituallamiento={avit}
                          fuentes={alimentosDeComida(dayType, m, foods)}
                          marcado={porciones[m.id] ?? {}}
                          onMarcar={(foodId, delta) =>
                            guardar({
                              porciones: marcarAlimento(porciones, m.id, foodId, delta),
                            })
                          }
                          acciones={accionesDe(m.id, m.nombre)}
                        />
                        {fijosDe(m.id, m.nombre)}
                        {libreDe(m.id, m.nombre)}
                        {otraCosaDe(m.id, m.nombre)}
                      </div>
                    );

                  const opciones = opcionesDeComida(m);
                  if (!opciones.length) return null;

                  /*
                   * Manda lo que haya elegido hoy; si no ha tocado nada, la
                   * que puso en su semana. Organizar la semana y luego tener
                   * que volver a elegirla cada día sería hacer el trabajo dos
                   * veces.
                   */
                  const elegida =
                    registro?.recetaElegida?.[m.id] ??
                    delMenu[m.id] ??
                    opciones[0].id;
                  const receta =
                    opciones.find((r) => r.id === elegida) ?? opciones[0];
                  const hecha = cumplida(m.id);
                  const cambiadaPor = registro?.cambiadasPorPostre?.[m.id];

                  return (
                    <div
                      key={m.id}
                      id={`comida-${m.id}`}
                      className="scroll-mt-20"
                    >
                      {/*
                        Si hoy se la ha cambiado por un postre, se dice aquí y
                        no en otra pantalla: es donde va a venir a buscarla.
                      */}
                      {cambiadaPor && (
                        <p className="mb-1.5 rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-900">
                          Hoy la cambias por{' '}
                          {recipes.find((r) => r.id === cambiadaPor)?.nombre ?? 'un postre'}.
                          Esta comida no cuenta en tu día.
                        </p>
                      )}
                      <MealCard
                        meal={m}
                        receta={receta}
                        opciones={opciones}
                        hecha={hecha}
                        onElegir={(id) =>
                          guardar({
                            recetaElegida: {
                              ...(registro?.recetaElegida ?? {}),
                              [m.id]: id,
                            },
                          })
                        }
                        onAlternarHecha={() => alternarCumplida(m.id)}
                        /*
                         * Lo que ella le puso al lado del plato, fuera del
                         * pliegue: dentro no lo veía nadie que no abriera la
                         * receta, y es lo que la distingue del plato escrito.
                         */
                        conElPlato={
                          <LoQueVaConElPlato
                            acompanamientos={acompanamientosDeReceta(
                              dayType,
                              m.id,
                              receta.id,
                            )}
                          />
                        }
                        onLibre={
                          libres[m.id] ? undefined : () => setPidiendoLibre(m.id)
                        }
                        /*
                         * Aquí estaba el agujero: la tarjeta de fase 1 pinta
                         * sus propios botones y no pasa por `accionesDe`, así
                         * que «Otra cosa» no salía en ninguna de las comidas
                         * de la fase donde más falta hacía.
                         */
                        onOtra={
                          libres[m.id] || sustituidas[m.id]
                            ? undefined
                            : () => abrirOtraCosa(m.id)
                        }
                      >
                        <ScaledRecipeView
                          recetas={recipes}
                          receta={receta}
                          /*
                            Lo que va siempre con esta comida, dentro de la
                            receta: sus intercambios ya están fuera de la
                            pauta (ver el `dayType` de arriba), así que sin
                            esta línea el aceite recortado no se entiende.
                          */
                          fijos={fijosDeHoy(m.id)}
                          requeridos={dayType.grid[m.id] ?? {}}
                          foods={foods}
                          ajustes={ajustesDeReceta(dayType, m.id, receta.id)}
                          quitados={quitadosDeReceta(dayType, m.id, receta.id)}
                          anadidos={anadidosDeReceta(dayType, m.id, receta.id)}
                          acompanamientos={acompanamientosDeReceta(
                            dayType,
                            m.id,
                            receta.id,
                          )}
                          sinCabecera
                          /*
                            Al cambiar un ingrediente se abre el catálogo de
                            su subgrupo, y ese catálogo no viene filtrado: sin
                            esto se le ofrecía pimiento a quien no puede
                            comerlo. Lo mismo que ya hacía la fase 2.
                          */
                          permitido={sePuedeOfrecer}
                          equivalentes={registro?.sustituciones?.[m.id] ?? {}}
                          onEquivalente={(ingId, foodId) => {
                            const porComida = {
                              ...(registro?.sustituciones?.[m.id] ?? {}),
                            };
                            if (foodId) porComida[ingId] = foodId;
                            else delete porComida[ingId];
                            guardar({
                              sustituciones: {
                                ...(registro?.sustituciones ?? {}),
                                [m.id]: porComida,
                              },
                            });
                          }}
                        />
                      </MealCard>
                      {fijosDe(m.id, m.nombre)}
                      {extrasDe(m.id, m.nombre)}
                      {libreDe(m.id, m.nombre)}
                      {otraCosaDe(m.id, m.nombre)}
                    </div>
                  );
                })}
                {/*
                  Se cuentan también las del reto: mirando sólo las asignadas
                  a mano, una participante con todas sus recetas abiertas veía
                  «tu nutricionista todavía no ha elegido las recetas».
                */}
                {!comidas.some((m) => opcionesDeComida(m).length) && (
                  <EmptyState title="Aún no hay recetas asignadas">
                    Tu nutricionista todavía no ha elegido las recetas de este
                    día.
                  </EmptyState>
                )}
              </div>
            )}

            {/* ── FASE 2 ─────────────────────────────── */}
            {plan.fase === 2 && (
              <div className="space-y-4">
                {comidas.map((m) => (
                  <div
                    key={m.id}
                    id={`comida-${m.id}`}
                    className="scroll-mt-20"
                  >
                    <ScaledOptionsBoard
                      dayType={dayType}
                      meal={m}
                      foods={foods}
                      porciones={porciones}
                      onElegir={(o) => elegirOpcionComida(m.id, o)}
                      acciones={accionesDe(m.id, m.nombre)}
                      permitido={sePuedeOfrecer}
                    />
                    <RecipeShortcuts
                      plan={plan}
                      dayType={dayType}
                      meal={m}
                      recetas={recipes}
                      foods={foods}
                      client={client}
                      porciones={porciones}
                      onUsar={usarReceta}
                    />
                    {fijosDe(m.id, m.nombre)}
                    {extrasDe(m.id, m.nombre)}
                    {libreDe(m.id, m.nombre)}
                    {otraCosaDe(m.id, m.nombre)}
                  </div>
                ))}
              </div>
            )}

            {/* ── FASE 3 ─────────────────────────────── */}
            {plan.fase === 3 &&
              (interactivo ? (
                <div className="space-y-4">
                  {comidas.map((m) => (
                    <div
                      key={m.id}
                      id={`comida-${m.id}`}
                      className="scroll-mt-20"
                    >
                      <FoodPortionPicker
                        dayType={dayType}
                        meal={m}
                        foods={foods}
                        porciones={porciones}
                        onMarcar={marcarPorcion}
                        acciones={accionesDe(m.id, m.nombre)}
                        /*
                         * Para buscar fuera de su despensa: el catálogo que
                         * lee su app no viene filtrado por sus alergias.
                         */
                        permitido={sePuedeOfrecer}
                      />
                      {/* Lo de siempre: repetir esta comida o usar una guardada. */}
                      {atajosDeComida(m)}
                      <RecipeShortcuts
                        plan={plan}
                        dayType={dayType}
                        meal={m}
                        recetas={recipes}
                        foods={foods}
                        client={client}
                        porciones={porciones}
                        onUsar={usarReceta}
                      />
                      {fijosDe(m.id, m.nombre)}
                      {extrasDe(m.id, m.nombre)}
                      {libreDe(m.id, m.nombre)}
                      {otraCosaDe(m.id, m.nombre)}
                    </div>
                  ))}

                  {/*
                Para lo que no está en su despensa: la granola del armario, un
                bote con etiqueta. Va al final, cerca del resumen, porque es
                una consulta puntual y no parte del día.
              */}
                  <CalculadoraPorciones
                    comidas={comidas.map((m) => ({
                      id: m.id,
                      nombre: m.nombre,
                    }))}
                    foods={foods}
                    onAnadir={(alimento, mealId) =>
                      guardar({
                        alimentosPropios: [
                          ...(registro?.alimentosPropios ?? []),
                          alimento,
                        ],
                        porciones: fijarAlimento(
                          porciones,
                          mealId,
                          alimento.id,
                          1,
                        ),
                      })
                    }
                  />

                  {/* Cómo va cada comida, ya al final: informa, no manda. */}
                  <div>
                    <h2 className="mb-2 text-sm font-bold tracking-widest text-brand-800 uppercase">
                      Completado
                    </h2>
                    <DayProgressBar
                      dayType={dayType}
                      porciones={porciones}
                      cumplidas={registro?.cumplidas ?? []}
                      libres={libres}
                      sustituidas={sustituidas}
                      onIr={(mealId) =>
                        document
                          .getElementById(`comida-${mealId}`)
                          ?.scrollIntoView({
                            behavior: "smooth",
                            block: "start",
                          })
                      }
                    />
                  </div>
                </div>
              ) : (
                <div className="space-y-4">
                  {comidas.map((m) => (
                    <MealOptionsBoard
                      key={m.id}
                      dayType={dayType}
                      meal={m}
                      foods={foods}
                      mode="documento"
                    />
                  ))}
                </div>
              ))}

            {/*
          Los extras son «lo que me he comido de más sobre el plan», y en fase
          4 no hay plan que superar: todo lo que come se apunta arriba. Dejarlo
          aquí sería pedirle que apunte la misma comida dos veces con dos
          nombres distintos.
        */}
            {plan.fase !== 4 && (
              <ExtrasPanel
                extras={extras}
                foods={foods}
                balance={balance}
                nombreMomento={nombreMomento}
                puedeContarEnElPlan={puedeContarEnElPlan}
                onChange={(nuevos) => guardar({ extras: nuevos })}
              />
            )}

          </div>
        )}
      </div>

      {/*
        Y EN EL MÓVIL, ABAJO
        ==============================================================
        La app se usa de pie en la cocina, con una mano y el móvil en la otra.
        Arriba del todo no llega el pulgar sin recolocar el teléfono, y encima
        la barra se va con el scroll justo cuando hace falta.

        Abajo está siempre, se alcanza sin mirar y es donde la gente ya la
        busca por costumbre de otras aplicaciones. En pantalla ancha no: ahí el
        ojo va arriba y una barra pegada al borde inferior queda perdida.
      */}
      <div className="fixed inset-x-0 bottom-0 z-40 flex justify-center px-4 pb-[max(0.75rem,env(safe-area-inset-bottom))] no-print sm:hidden">
        {/*
          Pastilla flotante, no una barra pegada al borde: separada del fondo
          se lee como algo que está por encima del contenido, y el contenido se
          ve pasar por debajo en vez de quedar cortado en seco.
        */}
        <nav className="flex w-full max-w-sm items-stretch gap-1 rounded-2xl border border-slate-200 bg-white/95 p-1 shadow-lg shadow-slate-900/10 backdrop-blur">
          {PESTANAS.filter(([id]) => hayPestana(id)).map(([id, label, icono]) => (
            <button
              key={id}
              onClick={() => {
                setTab(id);
                window.scrollTo({ top: 0, behavior: "smooth" });
              }}
              aria-current={laPestana === id}
              className={`flex flex-1 flex-col items-center gap-0.5 rounded-xl px-2 py-2 text-[11px] font-medium transition ${
                laPestana === id
                  ? "bg-brand-50 text-brand-800"
                  : "text-slate-400 hover:text-slate-600"
              }`}
            >
              <Icono d={icono} />
              {label}
            </button>
          ))}
        </nav>
      </div>

      {/*
        El PDF va dentro: es su plan, y si al exportarlo le salieran las kcal
        que no le enseñamos en pantalla, esconderlas no habría servido de nada.
      */}
      <PlanDocument
        client={client}
        plan={plan}
        recipes={recipes}
        foods={foods}
      />
      </SinNumerosProvider>
    </>
  );
}
