import { useState } from "react";
import { edadDe, type Client } from "../types/client";
import type { Plan } from "../types/plan";
import { BasarEnOtroPlan } from "../components/planning/BasarEnOtroPlan";
import { CambiosDesdeLaAnterior } from "../components/planning/CambiosDesdeLaAnterior";
import { anteriorA, recetasPorSlot } from "../utils/compararPlanes";
import { loQueNoCuadra } from "../utils/basarEnOtroPlan";
import { matchRecipes } from "../utils/recipeMatcher";
import { EXCHANGE_GROUPS } from "../data/exchangeGroups";
import { Link, useParams } from "react-router-dom";
import { useAppStore } from "../store/useAppStore";
import { useEnergy } from "../hooks/useEnergy";
import { CalorieCalculator } from "../components/common/CalorieCalculator";
import { PhaseSelector } from "../components/common/PhaseSelector";
import { ValidationPanel } from "../components/common/ValidationPanel";
import { MacroTargets } from "../components/planning/MacroTargets";
import { pesoDeReferencia } from "../utils/pesoReferencia";
import { ExchangeGrid } from "../components/planning/ExchangeGrid";
import { PlanSchemaTable } from "../components/phase2/PlanSchemaTable";
import { ScaledOptionsBoard } from "../components/phase2/ScaledOptionsBoard";
import { RecipeRecommender } from "../components/phase1/RecipeRecommender";
import { AnthroTab } from "../components/anthro/AnthroTab";
import { AdherenceTab } from "../components/client/AdherenceTab";
import { SeguimientoResumen } from "../components/client/SeguimientoResumen";
import { CitaPanel } from "../components/client/AgendaPanel";
import { BonosPanel } from "../components/client/BonosPanel";
import { SusCitas } from "../components/client/SusCitas";
import {
  RecursosDeCliente,
  MetasDeCliente,
} from "../components/planning/RecursosYMetas";
import { PlanHistory } from "../components/client/PlanHistory";
import { FollowUpPanel } from "../components/client/FollowUpPanel";
import { QueRepite } from "../components/client/QueRepite";
import { CheckInsDeLaClienta } from "../components/client/CheckInsDeLaClienta";
import { PatronesDePausa } from "../components/client/PatronesDePausa";
import { PausaDeCliente } from "../components/planning/PausaDeCliente";
import { MedidasDeCliente } from "../components/planning/MedidasDeCliente";
import { MedidasDeLaClienta } from "../components/client/MedidasDeLaClienta";
import { PlanDocument } from "../components/export/PlanDocument";
import { usePrintDocument } from "../components/export/printing";
import { PlatosQueMirar } from "../components/planning/PlatosQueMirar";
import { platosQueMirar } from "../utils/platosQueMirar";
import { recetarioParaElla } from "../utils/recetaParaElla";
import { EntrenosDeCliente } from "../components/planning/EntrenosDeCliente";
import { SinNumerosDeCliente } from "../components/planning/SinNumerosDeCliente";
import { SusEntrenos } from "../components/client/SusEntrenos";
import { RepartirLaSemana } from "../components/planning/RepartirLaSemana";
import { AvituallamientoDeComida } from "../components/planning/AvituallamientoDeComida";
import { LoQueVaSiempre } from "../components/planning/LoQueVaSiempre";
import { DiaEnVivo } from "../components/client/DiaEnVivo";
import {
  NewPlanWizard,
  type MedidasNuevoPlan,
} from "../components/client/NewPlanWizard";
import { SendPlanPanel } from "../components/client/SendPlanPanel";
import { ClientAccountPanel } from "../components/client/ClientAccountPanel";
import { RestrictionsPanel } from "../components/common/RestrictionsPanel";
import { SuggestedDistribution } from "../components/planning/SuggestedDistribution";
import { RepartosGuardados } from "../components/planning/RepartosGuardados";
import { RecetasDeLaParticipante } from "../components/retos/RecetasDeLaParticipante";
import type { Acompanamiento, IngredienteAnadido } from "../types/plan";
import { MealPantryEditor } from "../components/planning/MealPantryEditor";
import { DayTemplateBar } from "../components/planning/DayTemplateBar";
import { ComboEditor } from "../components/phase2/ComboEditor";
import { catalogoPermitido, evaluarAlimento } from "../utils/restrictions";
import {
  RECETAS_POR_COMIDA,
  comidasQueSeLlamanIgual,
  dondeVaLoDelPlato,
  planParaCliente,
  recetasDelPlan,
  fotoDelPlan,
} from "../types/plan";
import { gridMacros } from "../utils/exchanges";
import { planTargets } from "../utils/macros";
import { Button, Card, EmptyState, Input, fmt } from "../components/common/ui";

type Tab =
  | "resumen"
  | "get"
  | "antropometria"
  | "restricciones"
  | "plan"
  | "entrega"
  | "seguimiento"
  | "agenda";

export function ClientDetail() {
  const { id = "" } = useParams();
  const clients = useAppStore((s) => s.clients);
  const client = clients.find((c) => c.id === id);
  const updateClient = useAppStore((s) => s.updateClient);
  const plans = useAppStore((s) => s.plans);
  const ensurePlan = useAppStore((s) => s.ensurePlan);
  const recipes = useAppStore((s) => s.recipes);
  const updateRecipe = useAppStore((s) => s.updateRecipe);
  const registros = useAppStore((s) => s.registros);
  const retos = useAppStore((s) => s.retos);
  const foods = useAppStore((s) => s.foods);
  const recursos = useAppStore((s) => s.recursos);
  const mediciones = useAppStore((s) => s.mediciones);
  const {
    setPhase,
    addDayType,
    updateDayType,
    deleteDayType,
    setCell,
    renameMeal,
    removeMeal,
    addMeal,
    nuevaPlanificacion,
    reactivarPlan,
    deletePlan,
    updatePlan,
    addMedicion,
  } = useAppStore();

  const [tab, setTab] = useState<Tab>("resumen");
  const [verPlanId, setVerPlanId] = useState<string | null>(null);
  const [creandoPlan, setCreandoPlan] = useState(false);
  const [dtIndex, setDtIndex] = useState(0);
  /**
   * Qué comida tiene abierto el selector de recetas. Empieza cerrada del todo:
   * al abrir la pestaña lo primero es ver cómo está el plan entero, no meterse
   * en el desayuno.
   */
  const [comidaAbierta, setComidaAbierta] = useState<string | null>(null);
  /** De quién se acaba de traer el plan, para decírselo una vez y no más. */
  const [copiadoDe, setCopiadoDe] = useState<string | null>(null);
  const calc = useEnergy(client);

  if (!client) return <EmptyState title="Cliente no encontrado" />;

  const planActivo =
    plans.find((p) => p.clientId === client.id && !p.archivado) ??
    ensurePlan(client.id);
  // Al abrir una archivada desde el historial se edita esa; si no, la de uso.
  const plan =
    (verPlanId && plans.find((p) => p.id === verPlanId)) || planActivo;
  const planesCliente = plans
    .filter((p) => p.clientId === client.id)
    .sort((a, b) =>
      (b.fecha ?? b.createdAt).localeCompare(a.fecha ?? a.createdAt),
    );
  const dayType = plan.dayTypes[Math.min(dtIndex, plan.dayTypes.length - 1)];
  const caloriasBase = calc?.energy.caloriasObjetivo ?? 0;
  const kcalDia = dayType.caloriasOverride ?? caloriasBase;

  /**
   * Las recetas que se le ofrecen, sea el día que sea. Junta lo que ya
   * estuviera guardado en los tipos de día con lo que hay en el plan, así que
   * vale tanto para pintar como para escribir encima.
   */
  const recetasEnUso = recetasDelPlan(plan);

  /**
   * Las demás clientas con un plan del que copiar: el que tienen en uso y con
   * comidas montadas. Las participantes de un reto entran igual —una pareja
   * puede haber llegado por ahí— pero los planes archivados no: copiar de uno
   * viejo sería traerse lo que ya se cambió.
   */
  const otrosPlanes = clients
    .filter((c) => c.id !== client.id)
    .map((c) => ({
      client: c,
      plan: plans.find((p) => p.clientId === c.id && !p.archivado),
    }))
    .filter((x): x is { client: Client; plan: Plan } => !!x.plan?.dayTypes?.length);

  /**
   * QUÉ RECETAS NO CUBREN LO QUE SE LE HA PAUTADO A ELLA
   *
   * Sale sobre todo al traerse el plan de la pareja: él lleva carbohidrato en
   * la cena y ella no. Lo calcula el recomendador, que ya sabe qué cubre cada
   * receta de un reparto — así el aviso dice exactamente lo mismo que las
   * tarjetas de abajo y no hay dos cuentas que puedan discrepar.
   */
  const sinCuadrar = loQueNoCuadra(plan, dayType, recipes, (recetaId, mealId) => {
    const receta = recipes.find((r) => r.id === recetaId);
    const reparto = dayType.grid[mealId];
    if (!receta || !reparto) return [];
    const [resultado] = matchRecipes([receta], reparto, {
      slot: 'todas',
      limite: 1,
      incluirBloqueadas: true,
    });
    return (resultado?.faltantes ?? []).map((g) =>
      EXCHANGE_GROUPS[g].nombre.toLowerCase(),
    );
  });

  const foodsPermitidos = catalogoPermitido(foods, client);

  /*
   * El nombre del archivo es lo que ve al guardarlo. Lleva el nombre de la
   * clienta porque va a acabar en una carpeta con veinte más.
   */
  const imprimirPlan = usePrintDocument(`Plan ${client.nombre}`.trim());

  /**
   * Lo que se imprime es **lo que ve ella**: si el plan está enviado, la foto;
   * si todavía no, el borrador tal y como está. Imprimir siempre el borrador
   * daría un papel que no coincide con su app, que es peor que no tener papel.
   */
  const paraElPapel = planParaCliente(plan) ?? plan;
  /**
   * Para los buscadores de la nutricionista se pasa el catálogo entero: un
   * alimento vetado se enseña en ámbar con el motivo en vez de desaparecer,
   * que era lo que hacía pensar que la app no dejaba añadirlo.
   */
  const motivoBloqueo = (f: (typeof foods)[number]) => {
    const b = evaluarAlimento(f, client);
    return b.bloqueado ? b.motivos.join(" · ") : undefined;
  };
  /**
   * LOS RETOQUES DE UNA RECETA PARA ESTA CLIENTA
   *
   * Los gramos a mano, lo que le pusiste al lado, lo que le quitaste y lo que
   * le metiste: cuatro cosas de la misma clase —la receta del banco no se
   * toca— y por eso se guardan juntas. Estaba escrito dos veces (aquí y en la
   * tarjeta del reto) y la del reto se quedó a medias: se perdían lo quitado y
   * lo añadido sin decir nada.
   */
  const guardarRetoques = (
    mealId: string,
    recetaId: string,
    ajustes: Record<string, number>,
    acompanamientos: Acompanamiento[],
    quitados: string[],
    anadidos: IngredienteAnadido[],
  ) => {
    /*
     * LOS GRAMOS SON DE ESTE DÍA; EL PLATO, DE TODOS
     * ==============================================
     * Esto escribía **sólo en el tipo de día que se está mirando**, y con un
     * plan de día base y día de entreno eso significa que la mitad de los días
     * la clienta no ve el arroz que le pusiste al pavo — ni se le quita el
     * pimiento que no puede comer. «Las recetas siguen sin aparecer los
     * acompañamientos»: aparecían, pero sólo los días del tipo en el que
     * estabas al ponerlos.
     *
     * Así que se separan dos cosas que no son iguales:
     *
     *  · **Los gramos a mano** son de este día y se quedan aquí. Es lo que la
     *    propia pantalla promete («los gramos que ajustes a mano sí son de
     *    este día»): un plato lleva más arroz el día que entrena.
     *  · **Lo que le pusiste al lado, lo que le quitaste y lo que le
     *    añadiste** dicen *qué es* ese plato para ella, no cuánto. El arroz
     *    acompaña al pavo coma el día que lo coma, y un pimiento que no puede
     *    comer no puede volver los martes.
     *
     * Se escribe en **todas las comidas que se llaman igual**, que es la misma
     * regla con la que ya se comparten los platos entre tipos de día.
     */
    updateDayType(plan.id, dayType.id, {
      ajustesReceta: {
        ...(dayType.ajustesReceta ?? {}),
        [mealId]: { ...(dayType.ajustesReceta?.[mealId] ?? {}), [recetaId]: ajustes },
      },
    });

    for (const { dayTypeId, mealIds } of dondeVaLoDelPlato(plan, mealId)) {
      const d = plan.dayTypes.find((x) => x.id === dayTypeId);
      if (!d) continue;

      const conLoDelPlato = <T,>(
        mapa: Record<string, Record<string, T>> | undefined,
        valor: T,
      ) => {
        const out = { ...(mapa ?? {}) };
        for (const id of mealIds) out[id] = { ...(out[id] ?? {}), [recetaId]: valor };
        return out;
      };

      updateDayType(plan.id, d.id, {
        acompanamientos: conLoDelPlato(d.acompanamientos, acompanamientos),
        ingredientesQuitados: conLoDelPlato(d.ingredientesQuitados, quitados),
        ingredientesAnadidos: conLoDelPlato(d.ingredientesAnadidos, anadidos),
      });
    }
  };

  /**
   * CORREGIR DESDE LA LISTA DE «PLATOS QUE MIRAR»
   * =============================================
   * `guardarRetoques` escribe en el tipo de día que se está mirando, que es lo
   * correcto cuando se corrige con el plato delante. La lista no: recorre
   * todos los tipos de día a la vez, así que cada línea dice en cuál hay que
   * escribir. Son las dos operaciones que ella hace al corregir —subir o bajar
   * los gramos, y quitar el ingrediente— y nada más.
   */
  const fijarGramosEn = (
    dayTypeId: string,
    mealId: string,
    recetaId: string,
    ingredienteId: string,
    gramos: number,
  ) => {
    const d = plan.dayTypes.find((x) => x.id === dayTypeId);
    if (!d) return;
    const deLaComida = d.ajustesReceta?.[mealId] ?? {};
    updateDayType(plan.id, dayTypeId, {
      ajustesReceta: {
        ...(d.ajustesReceta ?? {}),
        [mealId]: {
          ...deLaComida,
          [recetaId]: { ...(deLaComida[recetaId] ?? {}), [ingredienteId]: gramos },
        },
      },
    });
  };

  /*
   * Quitar un ingrediente dice **qué es** ese plato para ella, no cuánto: si
   * le sacas el aguacate, se lo sacas coma el día que coma. Por eso se escribe
   * en todas las comidas que se llaman igual, igual que el resto de lo del
   * plato. (El tipo de día de la línea entra por `dondeVaLoDelPlato`.)
   */
  const quitarDeLaLista = (
    _dayTypeId: string,
    mealId: string,
    recetaId: string,
    ingredienteId: string,
  ) => {
    for (const { dayTypeId: dtId, mealIds } of dondeVaLoDelPlato(plan, mealId)) {
      const d = plan.dayTypes.find((x) => x.id === dtId);
      if (!d) continue;
      const mapa = { ...(d.ingredientesQuitados ?? {}) };
      for (const id of mealIds) {
        const yaDeLaComida = mapa[id] ?? {};
        const ya = yaDeLaComida[recetaId] ?? [];
        if (ya.includes(ingredienteId)) continue;
        mapa[id] = { ...yaDeLaComida, [recetaId]: [...ya, ingredienteId] };
      }
      updateDayType(plan.id, d.id, { ingredientesQuitados: mapa });
    }
  };

  /**
   * CÓMO SE LE CUENTA A ELLA ESA RECETA
   * ===================================
   * El nombre y los pasos reescritos para esta clienta. Van en el plan y no en
   * el tipo de día porque dicen **qué es** ese plato para ella —como lo
   * quitado y lo añadido—, no cuánto lleva: el wok sin pimiento se llama igual
   * coma el día que coma.
   *
   * Y no tocan el banco: allí sigue con su pimiento para las otras treinta.
   */
  const guardarRetoqueDeReceta = (
    recetaId: string,
    retoque?: { nombre?: string; preparacion?: string },
  ) => {
    const ya = plan.recetasRetocadas ?? {};
    const limpio = {
      nombre: retoque?.nombre?.trim() || undefined,
      preparacion: retoque?.preparacion?.trim() || undefined,
    };

    /* Sin nada escrito no se guarda una entrada vacía: se borra la que hubiera. */
    if (!limpio.nombre && !limpio.preparacion) {
      if (!ya[recetaId]) return;
      const { [recetaId]: fuera, ...resto } = ya;
      void fuera;
      updatePlan(plan.id, { recetasRetocadas: resto });
      return;
    }

    updatePlan(plan.id, { recetasRetocadas: { ...ya, [recetaId]: limpio } });
  };

  /**
   * El banco contado para ella: con los nombres y los pasos que le hayas
   * reescrito. Es lo que tiene que salir en el papel y en lo que miras de su
   * día — no en «Editar receta», que ésa es la del banco.
   */
  const recetasDeElla = recetarioParaElla(plan, recipes);

  /** Lo que hay que repasar antes de enviar. Se recalcula solo al corregir. */
  const aRepasar = platosQueMirar(plan, recipes, foods);

  /** La planificación de la revisión pasada, para poder decir qué cambia. */
  const laAnterior = anteriorA(plan, plans);
  /** Qué recetas llevaba cada comida antes de esta revisión. */
  const recetasDeAntes = laAnterior ? recetasPorSlot(laAnterior) : {};

  const registrosCliente = registros.filter((r) => r.clientId === client.id);
  /** Si está en un reto, aquí sólo se calcula y se reparte: lo demás es del reto. */
  const suReto = retos.find((r) => r.participantes.includes(client.id));
  const medicionesCliente = mediciones.filter((m) => m.clientId === client.id);
  /**
   * Los g/kg se multiplican por el peso de referencia, no siempre por el total:
   * pautar sobre 110 kg da 220 g de proteína, que no necesita nadie.
   */
  const planeado = planTargets(
    kcalDia,
    pesoDeReferencia(client, medicionesCliente).kg,
    dayType.proteinaGkg,
    dayType.hcGkg,
  );
  const pautado = gridMacros(dayType.grid, dayType.meals);

  /**
   * El plan nuevo sale de datos nuevos: se guarda el peso y la actividad en la
   * ficha, la medición queda registrada para el seguimiento y la planificación
   * nace con las kcal que se acaban de calcular.
   */
  const crearPlanificacion = (m: MedidasNuevoPlan, kcal: number) => {
    updateClient(client.id, {
      peso: m.peso,
      altura: m.altura ?? client.altura,
      activityFactorId: m.activityFactorId,
      goalMultiplier: m.goalMultiplier,
    });

    addMedicion({
      clientId: client.id,
      fecha: new Date().toISOString().slice(0, 10),
      peso: m.peso,
      talla: m.altura ?? client.altura,
      pliegues: {},
      perimetros: { cintura: m.cintura, cadera: m.cadera },
      diametros: {},
    });

    const nuevo = nuevaPlanificacion(client.id, kcal);
    if (m.notas) updatePlan(nuevo.id, { notas: m.notas });
    setCreandoPlan(false);
    setVerPlanId(null);
    setDtIndex(0);
    setTab("plan");
  };

  const tabs: { id: Tab; label: string }[] = [
    // El orden es el del trabajo real: primero se mide, luego se calcula,
    // después se pauta y al final se entrega.
    { id: "resumen", label: "Resumen" },
    { id: "antropometria", label: "Antropometría" },
    { id: "get", label: "Cálculo GET" },
    { id: "restricciones", label: "Restricciones" },
    { id: "plan", label: "Cálculo plan" },
    { id: "entrega", label: `Entrega — Fase ${plan.fase}` },
    { id: "seguimiento", label: "Seguimiento" },
    { id: "agenda", label: "Citas y pagos" },
  ];

  return (
    <>
    {/*
     * `screen-only`: al imprimir, la regla de `index.css` esconde esto entero
     * y deja sólo el documento. Sin esta clase saldría la pantalla de montar
     * el plan —pestañas, botones y todo— encima del PDF.
     */}
    <div className="screen-only space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3 no-print">
        <div>
          <Link
            to="/clientes"
            className="text-xs text-slate-400 hover:text-slate-600"
          >
            ← Clientes
          </Link>
          <h1 className="mt-0.5 text-xl font-semibold tracking-tight text-brand-900">
            {client.nombre}
          </h1>
          <p className="tnum text-sm text-slate-500">
            {client.peso} kg · {client.altura} cm · {edadDe(client)} años ·{" "}
            <strong className="text-brand-700">
              {fmt(caloriasBase)} kcal objetivo
            </strong>
          </p>
        </div>
        <Link to={`/clientes/${client.id}/vista`}>
          <Button variant="outline">Vista del cliente →</Button>
        </Link>
      </div>

      {plan.archivado && (
        <div className="flex flex-wrap items-center gap-2 rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2 text-xs text-amber-900 no-print">
          <span>
            Estás viendo <strong>{plan.nombre}</strong>, una planificación
            archivada. Los cambios que hagas aquí no son los que ve el cliente.
          </span>
          <button
            onClick={() => setVerPlanId(null)}
            className="ml-auto font-medium text-amber-900 underline"
          >
            Volver a la que está en uso
          </button>
        </div>
      )}

      <div className="flex gap-1 border-b border-slate-200 no-print">
        {tabs.map((t) => (
          <button
            key={t.id}
            onClick={() => setTab(t.id)}
            className={`-mb-px border-b-2 px-4 py-2 text-sm transition ${
              tab === t.id
                ? "border-brand-600 font-medium text-brand-800"
                : "border-transparent text-slate-500 hover:text-slate-700"
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {tab === "resumen" && creandoPlan && (
        <NewPlanWizard
          client={client}
          onCancelar={() => setCreandoPlan(false)}
          onCrear={(medidas, kcal) => crearPlanificacion(medidas, kcal)}
        />
      )}

      {tab === "resumen" && (
        <div className="grid gap-4 lg:grid-cols-2">
          <PlanHistory
            planes={planesCliente}
            activoId={planActivo.id}
            kcalObjetivo={caloriasBase}
            onNueva={() => setCreandoPlan(true)}
            onVer={(planId) => {
              setVerPlanId(planId === planActivo.id ? null : planId);
              setDtIndex(0);
              setTab("plan");
            }}
            onReactivar={(planId) => {
              reactivarPlan(planId);
              setVerPlanId(null);
            }}
            onBorrar={(planId) => {
              deletePlan(planId);
              if (verPlanId === planId) setVerPlanId(null);
            }}
          />
          {planActivo?.envio && (
            <DiaEnVivo
              client={client}
              plan={planActivo}
              registros={registrosCliente}
              recipes={recetasDeElla}
              foods={foods}
            />
          )}
          <QueRepite
            plan={planActivo}
            registros={registrosCliente}
            recipes={recetasDeElla}
            foods={foods}
          />
          <FollowUpPanel
            client={client}
            plan={planActivo}
            registros={registrosCliente}
            mediciones={mediciones.filter((m) => m.clientId === client.id)}
            foods={foods}
          />
        </div>
      )}

      {tab === "get" && (
        <CalorieCalculator
          client={client}
          onChange={(patch) => updateClient(client.id, patch)}
        />
      )}

      {tab === "seguimiento" && (
        <div className="space-y-5">
          {/*
            Lo primero, lo que hace falta antes de una consulta: si aparece, si
            cumple sus metas, cuántas veces ha comido fuera y cómo va su cuerpo.
            El día a día detallado va debajo, para cuando hay que mirar fino.
          */}
          <SeguimientoResumen
            client={client}
            dayTypes={plan.dayTypes}
            registros={registrosCliente}
            mediciones={medicionesCliente}
          />
          {/*
            Lo que te cuenta cada dos semanas. Va aquí arriba porque es lo que
            se mira antes de una consulta: lo que ella siente no sale de ningún
            otro sitio de la app.
          */}
          <CheckInsDeLaClienta registros={registrosCliente} />
          {/*
            Lo que se ha medido ella. Va aquí y NO en Antropometría porque son
            dos cosas que no se comparan: tus pliegues los tomas tú con el
            mismo plicómetro, y su cinta en el baño de su casa es otra medida.
          */}
          <MedidasDeLaClienta
            registros={registrosCliente}
            mediciones={medicionesCliente}
            clientId={client.id}
            onApuntar={addMedicion}
          />
          {/*
            Lo que entrena. Aquí sí hay medias y comparaciones —en su app no—
            porque es lo que hace falta para preguntar bien en consulta. Ver
            `utils/entrenos.ts`.
          */}
          {client.entrenos && <SusEntrenos registros={registrosCliente} />}
          {/*
            Justo debajo del check-in, que es lo mismo: lo que ella siente. Los
            números de aquí no salen en ninguna pantalla suya.
          */}
          <PatronesDePausa registros={registrosCliente} />
          <AdherenceTab
            client={client}
            plan={plan}
            registros={registrosCliente}
            foods={foods}
          />
        </div>
      )}

      {tab === "antropometria" && (
        <AnthroTab
          client={client}
          onClientChange={(patch) => updateClient(client.id, patch)}
        />
      )}

      {tab === "restricciones" && (
        <Card
          title="Restricciones y gustos"
          subtitle="Filtran el catálogo y las recetas que puede recibir este cliente"
        >
          <RestrictionsPanel
            client={client}
            foods={foods}
            onChange={(patch) => updateClient(client.id, patch)}
          />
        </Card>
      )}

      {tab !== "get" && tab !== "resumen" && (
        <div className="flex flex-wrap items-center gap-1.5 no-print">
          {plan.dayTypes.map((d, i) => {
            const activo = d.id === dayType.id;
            return (
              <span
                key={d.id}
                className={`flex items-center rounded-lg border text-sm transition ${
                  activo
                    ? "border-brand-500 bg-brand-600 text-white"
                    : "border-slate-200 bg-white text-slate-600 hover:border-brand-300"
                }`}
              >
                <button onClick={() => setDtIndex(i)} className="px-3 py-1.5">
                  {d.nombre}
                </button>
                {/* Nunca se borra el último: un plan sin tipos de día no existe. */}
                {plan.dayTypes.length > 1 && (
                  <button
                    onClick={() => {
                      if (
                        !window.confirm(
                          `¿Quitar "${d.nombre}" de ${plan.nombre}? Se borra su reparto de intercambios y sus combinaciones.`,
                        )
                      )
                        return;
                      deleteDayType(plan.id, d.id);
                      setDtIndex((idx) =>
                        Math.max(0, Math.min(idx, plan.dayTypes.length - 2)),
                      );
                    }}
                    aria-label={`Quitar ${d.nombre}`}
                    title={`Quitar ${d.nombre}`}
                    className={`px-2 py-1.5 text-xs transition ${
                      activo
                        ? "text-white/60 hover:text-white"
                        : "text-slate-300 hover:text-red-600"
                    }`}
                  >
                    ×
                  </button>
                )}
              </span>
            );
          })}
          <button
            onClick={() =>
              addDayType(plan.id, `Tipo de día ${plan.dayTypes.length + 1}`)
            }
            className="rounded-lg border border-dashed border-slate-300 px-3 py-1.5 text-sm text-slate-500 hover:border-brand-400 hover:text-brand-700"
          >
            + Tipo de día
          </button>
        </div>
      )}

      {tab === "plan" && (
        <div className="space-y-4">
          {/*
            DE DÓNDE VIENE ESTA PLANIFICACIÓN
            En una revisión mensual la nueva nace clonada de la anterior, así
            que en pantalla son idénticas: lo que hace falta ver no es el plan
            —ése ya se está mirando— sino la diferencia. Va fija arriba porque
            se mira mientras se retoca el reparto, que es cuando se decide.
          */}
          <CambiosDesdeLaAnterior
            plan={plan}
            anterior={laAnterior}
            recetas={recipes}
          />

          <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,340px)]">
            <MacroTargets
              dayType={dayType}
              client={client}
              mediciones={medicionesCliente}
              caloriasBase={caloriasBase}
              onChange={(patch) => updateDayType(plan.id, dayType.id, patch)}
              onCliente={(patch) => updateClient(client.id, patch)}
            />
            <ValidationPanel planeado={planeado} pautado={pautado} />
          </div>

          {/*
            Dos personas con calorías parecidas y las mismas comidas llevan
            casi el mismo reparto: guardarlo una vez es la diferencia entre
            montar un reto de veinte y montarlo veinte veces.
          */}
          <RepartosGuardados
            dayType={dayType}
            kcal={kcalDia}
            onGrid={(grid) => updateDayType(plan.id, dayType.id, { grid })}
          />

          {/*
            PAREJAS: LOS MISMOS PLATOS CON DISTINTAS CANTIDADES
            Comen lo mismo, compran lo mismo y tienen la misma nevera, pero no
            comen lo mismo de cada cosa. Ver `utils/basarEnOtroPlan.ts`.
          */}
          <BasarEnOtroPlan
            client={client}
            plan={plan}
            dayType={dayType}
            otros={otrosPlanes}
            onCopiar={(copiado, de) => {
              if (Object.keys(copiado.plan).length)
                updatePlan(plan.id, copiado.plan);
              if (Object.keys(copiado.dayType).length)
                updateDayType(plan.id, dayType.id, copiado.dayType);
              setCopiadoDe(de.nombre);
            }}
          />

          {copiadoDe && (
            <p className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-xs leading-snug text-emerald-900">
              Traído del plan de <strong className="font-medium">{copiadoDe}</strong>. Baja a las
              recetas para revisar lo que no cuadre con lo que le has pautado a{' '}
              {client.nombre.split(" ")[0]}.{' '}
              <button
                onClick={() => setCopiadoDe(null)}
                className="underline hover:text-emerald-700"
              >
                Vale
              </button>
            </p>
          )}

          <SuggestedDistribution
            planeado={planeado}
            meals={dayType.meals}
            hayReparto={Object.values(dayType.grid).some(
              (c) => Object.keys(c ?? {}).length > 0,
            )}
            onAplicar={(grid) => updateDayType(plan.id, dayType.id, { grid })}
          />

          <Card
            title="Reparto de intercambios"
            subtitle="Pasos de medio intercambio · edita el nombre de una comida haciendo clic"
            actions={
              <div className="flex items-center gap-2">
                <Input
                  value={dayType.nombre}
                  onChange={(e) =>
                    updateDayType(plan.id, dayType.id, {
                      nombre: e.target.value,
                    })
                  }
                  className="w-44 text-xs"
                />
                <Button
                  variant="outline"
                  onClick={() =>
                    addMeal(plan.id, dayType.id, {
                      nombre: "Extra",
                      slot: "extra",
                      orden: dayType.meals.length + 1,
                    })
                  }
                >
                  + Comida
                </Button>
                {plan.dayTypes.length > 1 && (
                  <Button
                    variant="danger"
                    onClick={() => {
                      if (
                        !window.confirm(
                          `¿Quitar "${dayType.nombre}" de ${plan.nombre}? Se borra su reparto de intercambios y sus combinaciones.`,
                        )
                      )
                        return;
                      deleteDayType(plan.id, dayType.id);
                      setDtIndex(0);
                    }}
                  >
                    Eliminar día
                  </Button>
                )}
              </div>
            }
          >
            <ExchangeGrid
              dayType={dayType}
              peso={client.peso}
              onCell={(mealId, group, value) =>
                setCell(plan.id, dayType.id, mealId, group, value)
              }
              onRenameMeal={(mealId, nombre) =>
                renameMeal(plan.id, dayType.id, mealId, nombre)
              }
              onRemoveMeal={(mealId) => removeMeal(plan.id, dayType.id, mealId)}
            />
          </Card>

          {/*
            LO QUE VA SIEMPRE, PEGADO AL REPARTO
            Gasta de lo que se acaba de repartir arriba —el café se lleva su
            medio lácteo— así que es donde se entiende lo que hace. Y el aviso
            de «aquí no tienes pautado lácteo» cae al lado de la casilla que
            hay que subir.
          */}
          <LoQueVaSiempre
            dayType={dayType}
            foods={foods}
            onChange={(fijos) => updateDayType(plan.id, dayType.id, { fijos })}
          />

          {/*
            EL AVITUALLAMIENTO NO ES UNA COMIDA
            Lo que se come encima de la bici se pauta en gramos de hidrato y se
            reparte a lo largo de la salida. Va aquí, pegado al reparto, porque
            al pautarlo se escriben sus porciones en esa comida.
          */}
          <Card
            title="Entrenos largos"
            subtitle="Si alguna toma es un avituallamiento —intra-entreno— se pauta en gramos de hidrato, no en recetas"
          >
            <div className="space-y-3">
              {dayType.meals.map((m) => (
                <div key={m.id}>
                  <p className="text-[10px] font-medium tracking-wide text-slate-500 uppercase">
                    {m.nombre}
                  </p>
                  <AvituallamientoDeComida
                    dayType={dayType}
                    meal={m}
                    foods={foods}
                    onChange={(patch) => updateDayType(plan.id, dayType.id, patch)}
                  />
                  {/*
                    Sus fuentes salen de la despensa de esa comida, así que el
                    editor va aquí mismo: en fase 1 no aparece en ningún otro
                    sitio y sin él no habría geles que elegir.
                  */}
                  {dayType.avituallamientos?.[m.id] && plan.fase <= 2 && (
                    <div className="mt-2">
                      <MealPantryEditor
                        dayType={dayType}
                        meal={m}
                        foods={foods}
                        motivoBloqueo={motivoBloqueo}
                        onDespensa={(despensa) =>
                          updateDayType(plan.id, dayType.id, { despensa })
                        }
                        onAceite={(porciones) =>
                          updateDayType(plan.id, dayType.id, {
                            aceiteCoccion: {
                              ...(dayType.aceiteCoccion ?? {}),
                              [m.id]: porciones,
                            },
                          })
                        }
                        onNota={(t) =>
                          updateDayType(plan.id, dayType.id, {
                            notas: { ...dayType.notas, [m.id]: t },
                          })
                        }
                      />
                    </div>
                  )}
                </div>
              ))}
            </div>
          </Card>
        </div>
      )}

      {tab === "agenda" && (
        <div className="space-y-5">
          <CitaPanel
            client={client}
            onChange={(patch) => updateClient(client.id, patch)}
          />
          {/*
            TODAS SUS CITAS, NO SÓLO LA PRÓXIMA
            Al repasar en consulta hace falta ver cuáles se dieron y cuáles no,
            y poder marcar la que se quedó sin marcar sin irse a buscar la
            semana que fuera. Es el mismo sitio que la agenda, leído aquí.
          */}
          <SusCitas
            client={client}
            onChange={(patch) => updateClient(client.id, patch)}
          />
          {/*
            Todo el dinero en una sola tarjeta. Antes había dos —bonos arriba,
            tarifa y pagos abajo— y no se hablaban: apuntar un pago abajo no lo
            colgaba de ningún bono, así que el «faltan 90» no se enteraba.
          */}
          <BonosPanel
            client={client}
            onChange={(patch) => updateClient(client.id, patch)}
          />
        </div>
      )}

      {tab === "entrega" && (
        <div className="space-y-5">
          {/*
            LO PRIMERO AL ENTREGAR: QUÉ HAY QUE MIRAR
            =========================================
            Arriba del todo porque es lo que se hace antes de enviar, y porque
            si queda debajo de la fase y de los recursos se mira cuando ya has
            pulsado «Enviar». Si no hay nada que mirar, no aparece.
          */}
          <PlatosQueMirar
            platos={aRepasar}
            onFijar={fijarGramosEn}
            onQuitar={quitarDeLaLista}
          />

          <Card
            title="Fase de entrega"
            subtitle="Se aplica a todo el plan del cliente"
          >
            <PhaseSelector
              value={plan.fase}
              onChange={(f) => setPhase(plan.id, f)}
            />
          </Card>

          {/*
            Lo que se le abre además del plan: los recursos que ya puede leer y
            las costumbres que va a marcar cada día.
          */}
          <div className="grid gap-4 lg:grid-cols-2">
            <RecursosDeCliente
              client={client}
              recursos={recursos}
              onChange={(patch) => updateClient(client.id, patch)}
            />
            <MetasDeCliente
              client={client}
              onChange={(patch) => updateClient(client.id, patch)}
            />
            <MedidasDeCliente
              client={client}
              onChange={(patch) => updateClient(client.id, patch)}
            />
            <PausaDeCliente
              client={client}
              onChange={(patch) => updateClient(client.id, patch)}
            />
            <EntrenosDeCliente
              client={client}
              onChange={(patch) => updateClient(client.id, patch)}
            />
            <SinNumerosDeCliente
              client={client}
              fase={plan.fase}
              onChange={(patch) => updateClient(client.id, patch)}
            />
          </div>

          {plan.fase >= 2 && (
            <div className="grid gap-4 lg:grid-cols-2">
              {plan.dayTypes.map((d) => (
                <PlanSchemaTable key={d.id} dayType={d} />
              ))}
            </div>
          )}

          {/*
            EN UN RETO NO HAY QUE ASIGNAR RECETAS
            ==========================================================
            Son las mismas para todo el grupo: se eligen una vez en la pantalla
            del reto y se abren solas en la comida que les toca, escaladas a
            las porciones de cada una. Repetir aquí ese trabajo por cada
            participante es justo lo que un reto viene a evitar.
          */}
          {suReto && (
            <p className="rounded-xl border border-brand-200 bg-brand-50 px-4 py-2.5 text-xs leading-snug text-brand-900">
              <strong className="font-semibold">
                Está en «{suReto.nombre}».
              </strong>{" "}
              Sus recetas salen del reto y ya se le abren solas con estos
              gramos: aquí sólo hay que calcular y repartir las porciones.
              {dayType.meals.length > 0 && (
                <>
                  {" "}
                  Come <strong>{dayType.meals.length} veces al día</strong>, que
                  es lo que dijo al apuntarse.
                </>
              )}
            </p>
          )}

          {/*
            En un reto las recetas son del grupo, pero los gramos son suyos: la
            misma tortilla no lleva lo mismo con 1.500 kcal que con 2.200. Aquí
            se revisan ya escaladas y se retocan si algo no cuadra.
          */}
          {suReto && (
            <Card
              title="Recetas del reto, con sus gramos"
              subtitle="Las mismas para todo el grupo, escaladas a lo que tiene pautado esta persona"
            >
              <RecetasDeLaParticipante
                reto={suReto}
                dayType={dayType}
                recetas={recipes}
                /* Completo: filtrado escalaba mal lo que llevara algo vetado. */
                foods={foods}
                motivoBloqueo={motivoBloqueo}
                onAjustar={guardarRetoques}
              />
            </Card>
          )}

          {/*
            TAMBIÉN EN FASE 2, Y AHÍ SON LAS «IDEAS»
            En fase 1 son los platos que come. En fase 2 no: ahí come
            combinaciones que elige ella, y estas recetas son las ideas que le
            salen en la hoja de la nevera y en «¿sin ideas?». Sin esta tarjeta
            las elegía el recomendador por su cuenta y no había forma de
            quitarle una que no encaja. Y `RepartirLaSemana`, que ya se enseña
            en fase 2, leía estas mismas recetas sin que hubiera dónde ponerlas.
          */}
          {/*
            LAS RECETAS NO SE ACABAN EN LA FASE 2
            Hay quien quiere la autonomía de la fase 3 —componerse la comida
            con sus porciones— pero sigue queriendo las ideas de la 1: «vale,
            dos almidones y un proteico, ¿pero qué cocino?». Elegirle recetas
            aquí le monta su **biblioteca**, que en su app es una pestaña
            aparte: no le dice qué comer, está para cuando no se le ocurra.
          */}
          {!suReto && (
            <Card
              title={plan.fase === 1 ? 'Recetas por comida' : 'Ideas de receta por comida'}
              subtitle={
                plan.fase === 1
                  ? `Al menos ${RECETAS_POR_COMIDA} opciones por comida, y en cada seguimiento puedes sumar más sin quitar las que ya se sabe`
                  : plan.fase === 2
                    ? 'Las que le salen en la hoja de la nevera y al pedir ideas. Si no eliges ninguna, la app propone las que encajan con lo pautado'
                    : 'Su biblioteca: las ve en su pestaña «Recetas» con los gramos hechos y puede marcarlas de un toque. No le dicen qué comer — están para cuando no se le ocurra'
              }
            >
              {/*
                LO QUE NO CUADRA, ANTES DE LA LISTA
                Al traerse el plan de la pareja, él lleva carbohidrato en la
                cena y ella no: sus recetas de cena siguen ahí pero traen un
                arroz que a ella no se le ha pautado. Se dice con nombres y por
                comida, que «la cena no cuadra» a secas obliga a abrirlas todas
                para ver cuál. No bloquea: es lo que ella iba a revisar igual.
              */}
              {sinCuadrar.length > 0 && (
                <div className="mb-4 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3">
                  <p className="text-xs font-medium text-amber-900">
                    {sinCuadrar.length === 1
                      ? 'Una comida tiene recetas que no cubren lo que le has pautado'
                      : `${sinCuadrar.length} comidas tienen recetas que no cubren lo que le has pautado`}
                  </p>
                  <ul className="mt-1.5 space-y-1">
                    {sinCuadrar.map((c) => (
                      <li key={c.mealId} className="text-[11px] leading-snug text-amber-900">
                        <strong className="font-medium">{c.comida}:</strong>{' '}
                        {c.recetas.join(', ')} — falta {c.faltan.join(', ')}
                      </li>
                    ))}
                  </ul>
                  <p className="mt-1.5 text-[11px] leading-snug text-amber-800">
                    Se quedan puestas: cámbialas por otras o ajústale el reparto. Suele pasar al
                    traerse el plan de otra persona.
                  </p>
                </div>
              )}

              {/*
                LOS PLATOS SON DE TODO EL PLAN
                Quien entrena los lunes no come otra cosa: come lo mismo con
                más arroz. Elegir platos aparte para el día de entreno era
                pautar dos veces y dejarle a la clienta el doble de recetas que
                repartir en su semana, sin que ninguna fuera nueva de verdad.
              */}
              {plan.dayTypes.length > 1 && (
                <p className="mb-4 rounded-xl border border-slate-200 bg-slate-50 px-4 py-2.5 text-xs leading-snug text-slate-600">
                  Estas recetas valen para{" "}
                  <strong className="font-semibold">
                    los {plan.dayTypes.length} tipos de día
                  </strong>
                  . Lo que cambia de uno a otro son las cantidades, que salen
                  solas del reparto de cada día — y los gramos que ajustes a
                  mano, que sí son de «{dayType.nombre}».
                </p>
              )}
              {/*
                UNA COMIDA ABIERTA A LA VEZ
                Con las recetas en cuadrícula, cinco comidas abiertas son cinco
                pantallas de fotos: elegir el desayuno y bajar a la cena era un
                viaje y volver arriba otro. Se abre la que se está trabajando y
                el resto se queda en una fila con sus miniaturas, que además
                deja repasar el plan entero de un vistazo.
              */}
              <div className="space-y-2.5">
                {dayType.meals.map((m, i) => (
                  <RecipeRecommender
                    key={m.id}
                    dayType={dayType}
                    meal={m}
                    recetas={recipes}
                    client={client}
                    /*
                     * El catálogo COMPLETO: filtrado, `evaluarReceta` buscaba
                     * el salmón en una lista sin salmón y no bloqueaba nada.
                     * Lo que se filtra es lo que se ofrece, y de eso se
                     * encarga `motivoBloqueo`.
                     */
                    foods={foods}
                    motivoBloqueo={motivoBloqueo}
                    deLaAnterior={recetasDeAntes[m.slot]}
                    abierto={comidaAbierta === m.id}
                    onAlternar={() =>
                      setComidaAbierta((v) => (v === m.id ? null : m.id))
                    }
                    onSiguiente={
                      dayType.meals[i + 1]
                        ? () => setComidaAbierta(dayType.meals[i + 1].id)
                        : /* En la última, «siguiente» sería mentira: se cierra. */
                          undefined
                    }
                    seleccionadas={recetasEnUso[m.id] ?? []}
                    yaAsignadas={dayType.meals
                      .filter((otra) => otra.id !== m.id)
                      .flatMap((otra) => recetasEnUso[otra.id] ?? [])}
                    onEditarReceta={(rid, patch) => updateRecipe(rid, patch)}
                    /**
                     * Los gramos a mano viven en el plan de esta clienta, no
                     * en la receta del banco: la misma receta se cuadra
                     * distinto según a quién se le pauta.
                     */
                    retoques={plan.recetasRetocadas}
                    onAjustarCantidades={(
                      rid,
                      ajustes,
                      acompanamientos,
                      quitados,
                      anadidos,
                      retoque,
                    ) => {
                      guardarRetoques(m.id, rid, ajustes, acompanamientos, quitados, anadidos);
                      guardarRetoqueDeReceta(rid, retoque);
                    }}
                    onToggle={(rid) => {
                      const actuales = recetasEnUso[m.id] ?? [];
                      /*
                       * Sin tope: el repertorio crece en cada seguimiento. Con
                       * un tope de tres, meter una cuarta obligaba a quitar
                       * otra y la clienta perdía el desayuno que ya se sabía.
                       */
                      const nuevas = actuales.includes(rid)
                        ? actuales.filter((x) => x !== rid)
                        : [...actuales, rid];
                      /*
                       * Se escribe el mapa entero, no sólo esta comida: así
                       * lo que estuviera guardado en los tipos de día sube al
                       * plan de una vez y deja de haber dos sitios donde
                       * mirar.
                       */
                      /*
                       * Y se escribe en todas las comidas que se llaman
                       * igual: el desayuno es el desayuno en los dos tipos
                       * de día. Si sólo se escribiera en ésta, quitar una
                       * receta aquí la dejaría puesta por la otra y
                       * parecería que el botón no hace nada.
                       */
                       const alMismoNombre: Record<string, string[]> = {};
                       for (const id of comidasQueSeLlamanIgual(plan, m.id)) {
                         alMismoNombre[id] = [...nuevas];
                       }
                      updatePlan(plan.id, {
                        recetasAsignadas: { ...recetasEnUso, ...alMismoNombre },
                      });
                    }}
                  />
                ))}
              </div>
            </Card>
          )}

          {/*
            Justo debajo de las recetas: primero se eligen los platos y aquí
            mismo se reparten. En fase 3 y 4 no hay recetas que repartir.
          */}
          {plan.fase <= 2 && !suReto && (
            <RepartirLaSemana
              plan={plan}
              recetas={recipes}
              onChange={(menuPropuesto) => updatePlan(plan.id, { menuPropuesto })}
            />
          )}

          {plan.fase === 3 && (
            <Card
              title="Qué puede elegir el cliente"
              subtitle="Comida a comida: escribe los alimentos que quieras incluir y se colocan solos en su grupo. Lo que quede aquí es exactamente lo que verá."
              actions={
                <Input
                  value={dayType.postre ?? ""}
                  onChange={(e) =>
                    updateDayType(plan.id, dayType.id, {
                      postre: e.target.value,
                    })
                  }
                  placeholder="Postre del día (opcional)"
                  className="w-56 text-xs"
                />
              }
            >
              <div className="space-y-2">
                <DayTemplateBar
                  dayType={dayType}
                  onDespensa={(despensa) =>
                    updateDayType(plan.id, dayType.id, { despensa })
                  }
                />
                {dayType.meals.map((m) => (
                  <MealPantryEditor
                    key={m.id}
                    dayType={dayType}
                    meal={m}
                    foods={foods}
                    motivoBloqueo={motivoBloqueo}
                    onDespensa={(despensa) =>
                      updateDayType(plan.id, dayType.id, { despensa })
                    }
                    onAceite={(porciones) =>
                      updateDayType(plan.id, dayType.id, {
                        aceiteCoccion: {
                          ...(dayType.aceiteCoccion ?? {}),
                          [m.id]: porciones,
                        },
                      })
                    }
                    onNota={(t) =>
                      updateDayType(plan.id, dayType.id, {
                        notas: { ...dayType.notas, [m.id]: t },
                      })
                    }
                  />
                ))}
              </div>
            </Card>
          )}

          {/*
            EN FASE 2 NO SE MONTA DESPENSA
            Se abrió aquí cuando las alternativas del cambio salían de ella:
            para que la clienta pudiera cambiar la fruta había que cargarle
            antes cuatro frutas en cada comida de cada tipo de día. Eso es
            media tarde de trabajo por plan, y es trabajo que no se ve.
            Ahora la fruta y la verdura se cambian por cualquiera del catálogo
            (`utils/subgruposAbiertos.ts`), así que no hace falta: la fase 2
            vuelve a ser una sola tarjeta con las combinaciones, que es lo
            único que ella pauta ahí. La despensa sigue viva en fase 3, donde
            es la clienta quien compone la comida y hay que acotarle de qué.
          */}
          {plan.fase === 2 && (
            <Card
              title="Combinaciones que verá el cliente"
              subtitle="La app las propone; tú te quedas con ellas o compones las tuyas"
            >
              {/*
                LA LISTA QUE SE QUEDÓ DE ANTES
                Quitar el editor no borra lo que ya estaba guardado, y una
                lista de alimentos sigue mandando sobre lo que se propone:
                sin decirlo, el desayuno saldría con dos opciones y no habría
                dónde mirar por qué. Sólo sale si de verdad hay alguna.
              */}
              {dayType.meals.some((m) => dayType.despensa?.[m.id]?.seleccion) && (
                <div className="mb-3 flex flex-wrap items-center gap-2 rounded-lg bg-amber-50 px-3 py-2 text-[11px] leading-snug text-amber-900">
                  <span className="flex-1">
                    Este día tiene guardada una lista de alimentos por comida, de cuando la
                    despensa se editaba aquí. Mientras esté, sólo se proponen combinaciones con
                    esos alimentos.
                  </span>
                  <Button
                    variant="ghost"
                    onClick={() => {
                      const despensa = { ...(dayType.despensa ?? {}) };
                      for (const m of dayType.meals) {
                        if (!despensa[m.id]?.seleccion) continue;
                        const { seleccion: _fuera, ...resto } = despensa[m.id]!;
                        despensa[m.id] = resto;
                      }
                      updateDayType(plan.id, dayType.id, { despensa });
                    }}
                  >
                    Quitarla
                  </Button>
                </div>
              )}

              <div className="space-y-2">
                {dayType.meals.map((m) => (
                  <ComboEditor
                    key={m.id}
                    dayType={dayType}
                    meal={m}
                    foods={foods}
                    motivoBloqueo={motivoBloqueo}
                    onCombinaciones={(combinaciones) =>
                      updateDayType(plan.id, dayType.id, { combinaciones })
                    }
                    onAceite={(porciones) =>
                      updateDayType(plan.id, dayType.id, {
                        aceiteCoccion: {
                          ...(dayType.aceiteCoccion ?? {}),
                          [m.id]: porciones,
                        },
                      })
                    }
                    onNota={(t) =>
                      updateDayType(plan.id, dayType.id, {
                        notas: { ...dayType.notas, [m.id]: t },
                      })
                    }
                  />
                ))}
              </div>
            </Card>
          )}

          {plan.fase === 2 && (
            <Card
              title="Vista previa del cliente"
              subtitle="Así queda cada comida"
            >
              <div className="space-y-4">
                {dayType.meals.map((m) => (
                  <ScaledOptionsBoard
                    key={m.id}
                    dayType={dayType}
                    meal={m}
                    foods={foodsPermitidos}
                    modo="editor"
                    onNota={(t) =>
                      updateDayType(plan.id, dayType.id, {
                        notas: { ...dayType.notas, [m.id]: t },
                      })
                    }
                    onPostre={(t) =>
                      updateDayType(plan.id, dayType.id, { postre: t })
                    }
                  />
                ))}
              </div>
            </Card>
          )}

          {/* Lo último de la entrega: darle acceso y mandárselo */}
          <ClientAccountPanel
            client={client}
            onEmail={(email) => updateClient(client.id, { email })}
          />
          {/*
            EL PLAN EN PAPEL, DESDE DONDE SE MONTA
            ======================================
            No había ningún botón de exportar en esta pantalla: la única forma
            era abrir la vista del cliente y bajar hasta el final. Y en fase 3
            allí cae al fondo del día, porque sin recetas asignadas no hay
            pestaña «Recetas» que lo acoja — de ahí «en fase 3 no me deja
            exportar en PDF»: el botón estaba, pero enterrado.
            Va al lado de «Enviar» a propósito: mandarlo y imprimirlo son el
            mismo momento, el de dar el plan por hecho.
          */}
          <Card
            title="El plan en papel"
            subtitle={
              plan.publicado
                ? `Lo mismo que ve ${client.nombre.split(' ')[0]} en su app`
                : 'Todavía sin enviar: sale el borrador tal y como está'
            }
            actions={
              <Button variant="outline" onClick={imprimirPlan}>
                Exportar PDF
              </Button>
            }
          >
            <p className="text-xs leading-snug text-slate-500">
              Para imprimirlo, mandarlo por correo o guardarlo. Sale el formato
              de su fase: la hoja de recetas en fase 1, la de la nevera en fase
              2 y la tabla de porciones en 3 y 4.
            </p>
          </Card>

          <SendPlanPanel
            plan={plan}
            client={client}
            onEnviar={(mensaje) =>
              updatePlan(plan.id, {
                // La foto de lo que se manda: es lo único que verá ella.
                publicado: fotoDelPlan(plan),
                envio: {
                  fecha: new Date().toISOString(),
                  mensaje: mensaje || undefined,
                },
              })
            }
            onRetirar={() =>
              updatePlan(plan.id, { publicado: undefined, envio: undefined })
            }
          />
        </div>
      )}
    </div>

    {/*
      EL DOCUMENTO VA FUERA DE `screen-only`
      ======================================
      Dentro no serviría de nada: la regla de impresión esconde ese bloque
      entero, y un `display: block` dentro de un `display: none` no se pinta.
      Montado siempre y no al pulsar, para que el Ctrl+P del navegador saque
      el plan igual que el botón.

      MENOS EN ANTROPOMETRÍA, QUE IMPRIME LO SUYO
      ===========================================
      «El botón de exportar PDF en antropometría me exporta el Plan.» Con las
      dos hojas montadas a la vez, imprimir sacaba las dos — y el plan, que son
      varias páginas, es lo que se veía. Mientras esa pestaña está abierta, lo
      que se imprime es su informe: es lo que se ha ido a buscar ahí, con el
      botón o con Ctrl+P.
    */}
    {plan && tab !== "antropometria" && (
      <PlanDocument
        client={client}
        plan={paraElPapel}
        recipes={recetasDeElla}
        foods={foods}
      />
    )}
    </>
  );
}
