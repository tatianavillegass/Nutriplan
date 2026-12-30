import type { ExchangeGroupId } from "../data/exchangeGroups";
import type { MacroBucket } from "../data/exchangeGroups";
import type { MealSlot } from "./food";

export type Phase = 1 | 2 | 3 | 4;

export interface FaseInfo {
  fase: Phase;
  titulo: string;
  resumen: string;
  recibe: string;
  paraQuien: string;
  autonomia: string;
}

/**
 * LAS FASES DE ENTREGA
 *
 * Progresión natural: el cliente entra en la 1 y va ganando autonomía.
 * Cambiar de fase nunca toca los intercambios pautados, sólo la presentación.
 * La 4 es la salida: los mismos macros del plan, contados en gramos.
 */
export const FASES: FaseInfo[] = [
  {
    fase: 1,
    titulo: "Recetas cerradas",
    resumen: "Recetas concretas con los gramajes ya multiplicados",
    recibe:
      "Tres recetas por comida entre las que elegir, con los gramos hechos",
    paraQuien: "Cliente nuevo, poca autonomía, quiere que le digan qué comer",
    autonomia: "Baja",
  },
  {
    fase: 2,
    titulo: "Alimentos con cantidades hechas",
    resumen: "Listas de alimentos con los gramos ya calculados para esa comida",
    recibe:
      'Opciones completas: "2 huevos (120 g) + 2 lonchas de jamón (40 g)"',
    paraQuien: "Ya sabe combinar, pero prefiere no contar porciones",
    autonomia: "Media",
  },
  {
    fase: 3,
    titulo: "Intercambios abiertos",
    resumen: "Sus porciones por comida y el menú de opciones para armarlas",
    recibe: '"Proteína: escoge 3" y la lista de la que escoger',
    paraQuien: "Cliente con experiencia, come fuera, quiere flexibilidad",
    autonomia: "Alta",
  },
  {
    fase: 4,
    titulo: "Conteo de macros",
    resumen: "Los macros del día en gramos, sin porciones de por medio",
    recibe: '"1.900 kcal · P 140 · HC 190 · G 60" y lo que va apuntando',
    paraQuien:
      "Quien ya domina el sistema y va a seguir sola: es el alta, no el principio",
    autonomia: "Total",
  },
];

export const FASE_POR_NUMERO = Object.fromEntries(
  FASES.map((f) => [f.fase, f]),
) as Record<Phase, FaseInfo>;

export interface Meal {
  id: string;
  nombre: string; // "Desayuno", "Post-entreno"…
  slot: MealSlot; // para filtrar el catálogo de opciones
  orden: number;
}

/** Reparto de intercambios: mealId → grupo → cantidad (múltiplos de 0.5). */
export type ExchangeGrid = Record<
  string,
  Partial<Record<ExchangeGroupId, number>>
>;

/**
 * DESPENSA DE UNA COMIDA
 *
 * Tres formas de decidir qué ve el cliente, de más a menos explícita:
 *   1. `seleccion` — la nutricionista lista los alimentos uno a uno.
 *   2. `anadidos` / `excluidos` — parte del catálogo y lo ajusta.
 *   3. Nada — el catálogo filtrado por el tipo de comida.
 */
export interface DespensaComida {
  /** Si tiene contenido, sustituye al catálogo por completo. */
  seleccion?: string[];
  /** Alimentos añadidos aunque no estén sugeridos para esa comida. */
  anadidos?: string[];
  /** Alimentos quitados sólo de esta comida. */
  excluidos?: string[];
}

/**
 * COMBINACIÓN GUARDADA (Fase 2)
 *
 * Cuando la nutricionista guarda combinaciones para una comida, son las
 * únicas que ve el cliente. Si no guarda ninguna, se usan las propuestas
 * automáticas.
 */
export interface CombinacionGuardada {
  id: string;
  bucket: MacroBucket;
  items: { foodId: string; porciones: number }[];
}

/** Alimento por defecto para el aceite de cocción. */
export const FOOD_ACEITE = "a-aceite-de-oliva-virgen-extra";

/** Comidas que llevan aceite de cocción por defecto. */
export const SLOTS_CON_COCCION: MealSlot[] = ["comida", "cena"];

/**
 * UN AVITUALLAMIENTO NO ES UNA COMIDA
 *
 * Lo que se come encima de la bici se pauta en gramos de hidrato y se reparte a
 * lo largo de la salida, no se elige como un plato. Ver
 * `utils/avituallamiento.ts`.
 *
 * Las dos formas no son intercambiables: **total** vale para quien sale hora y
 * media, **por hora** hace falta en cuanto la salida se alarga —60 g para dos
 * horas y media no es el avituallamiento, son los primeros cuarenta y cinco
 * minutos—. Es la diferencia entre una amateur y alguien que compite, así que
 * se elige persona a persona.
 */
/**
 * UNA TOMA CON SU MINUTO
 *
 * «A los 30 minutos, un gel». En bici se elige sobre la marcha —lo que apetece,
 * lo que se lleva en el maillot— pero corriendo eso no funciona: quien no
 * tiene pautado cuándo, o se toma los tres geles en la última media hora o no
 * se toma ninguno.
 */
export interface TomaPautada {
  /** Minutos desde que empieza la sesión. */
  minuto: number;
  foodId: string;
  /** Cuántas medidas caseras: un gel, dos dátiles. */
  unidades: number;
}

export interface Avituallamiento {
  modo: 'total' | 'hora';
  /** Gramos de hidrato de toda la sesión, cuando se pauta en total. */
  gramos?: number;
  /** Gramos de hidrato por hora. */
  porHora?: number;
  /** Cuánto dura la sesión, en horas. */
  horas?: number;
  /**
   * EL RELOJ, SI ELLA LO PAUTA
   *
   * Vacío es lo de siempre: la clienta suma fuentes hasta llegar a los gramos,
   * eligiendo ella. Relleno, ve **qué y cuándo** — y sigue pudiendo cambiarlo
   * si ese día no tiene ese gel, porque lo que cuenta es lo que se tomó de
   * verdad. Es la misma regla de las combinaciones de fase 2: lo que se pauta
   * manda, y lo que no se pauta lo elige quien come.
   */
  pauta?: TomaPautada[];
}

export interface DayType {
  id: string;
  nombre: string; // "Día descanso", "Día entreno CrossFit"
  /** Si se define, sobreescribe las calorías objetivo del cliente. */
  caloriasOverride?: number;
  /** Objetivos introducidos por la nutricionista en g/kg. */
  proteinaGkg: number;
  hcGkg: number;
  meals: Meal[];
  grid: ExchangeGrid;
  /** Notas libres por comida (se imprimen en Fase 2). */
  notas: Record<string, string>;
  /** Postre de la cena (campo libre §6.2). */
  postre?: string;
  /**
   * Alimentos excluidos para todo el día. Se mantiene por compatibilidad con
   * los planes antiguos; lo nuevo se configura comida a comida en `despensa`.
   */
  alimentosExcluidos?: string[];
  /** Qué alimentos ve el cliente en cada comida. */
  despensa?: Record<string, DespensaComida>;
  /** Combinaciones elegidas por la nutricionista: mealId → lista. */
  combinaciones?: Record<string, CombinacionGuardada[]>;
  /**
   * Las comidas que son un avituallamiento: mealId → cómo se pauta. En ellas
   * no hay recetas ni combinaciones, hay un objetivo en gramos y las fuentes
   * que ella le monte en la despensa.
   */
  avituallamientos?: Record<string, Avituallamiento>;
  /**
   * Porciones de grasa reservadas para el aceite de cocción, por comida.
   * Salen de las opciones y aparecen como nota fija.
   */
  aceiteCoccion?: Record<string, number>;
  /**
   * FORMATO VIEJO: las recetas se elegían tipo de día a tipo de día.
   *
   * Ahora viven en el plan (`Plan.recetasAsignadas`), porque los platos son
   * los mismos coma lo que coma ese día: lo que cambia son las cantidades.
   * Se sigue leyendo para no perder lo que ya estaba pautado —lo junta
   * `recetasDelPlan`— y en cuanto se toca una comida, esa comida pasa al
   * plan.
   */
  recetasAsignadas?: Record<string, string[]>;
  /**
   * CANTIDADES AJUSTADAS A MANO, PARA ESTA CLIENTA
   *
   * La app calcula los gramos escalando la receta a lo pautado, pero la última
   * palabra es de quien pauta: a veces conviene subir el pan y bajar el aceite
   * aunque los macros salgan igual. Esos gramos viven aquí, en el plan, y no
   * en la receta del banco: la misma receta se cuadra distinto según a quién
   * se le pauta.
   *
   * mealId → recetaId → ingredienteId → gramos.
   */
  ajustesReceta?: Record<string, Record<string, Record<string, number>>>;
  /**
   * Lo que se le pone al lado a una receta para tapar un hueco de macro.
   * mealId → recetaId → lista.
   */
  acompanamientos?: Record<string, Record<string, Acompanamiento[]>>;
  /**
   * INGREDIENTES QUE ESA CLIENTA NO SE COME
   *
   * «Le cuadra todo menos el pimentón.» La receta del banco es la misma para
   * todas y el plato de ella no, así que se quita aquí y no allí: cambiarla en
   * el banco se la cambiaría a las otras treinta.
   *
   * mealId → recetaId → ingredienteId[]. Mismo sitio y misma forma que
   * `ajustesReceta`, porque es la misma clase de cosa: retoques de esta
   * clienta sobre un plato que sigue siendo el del banco.
   */
  ingredientesQuitados?: Record<string, Record<string, string[]>>;
  /**
   * INGREDIENTES QUE ESA CLIENTA SÍ LLEVA
   *
   * La otra mitad de lo de arriba: se le quita el pimentón y se le pone
   * zanahoria. Y la zanahoria va **dentro de la receta**, no al lado: forma
   * parte del plato, se pica con lo demás y se cocina con lo demás.
   *
   * Por eso no son acompañamientos, aunque se parezcan por dentro. Un
   * acompañamiento es el yogur que se come después; esto es el sofrito.
   *
   * mealId → recetaId → lista.
   */
  ingredientesAnadidos?: Record<string, Record<string, IngredienteAnadido[]>>;
  /**
   * LO QUE VA SIEMPRE CON ESA COMIDA
   *
   * El café con leche del desayuno, el cuadrito de chocolate de después de
   * cenar. Antes había que meterlo **opción por opción** —cinco desayunos,
   * cinco cafés— y cambiar la leche era volver a entrar cinco veces.
   *
   * Va en la comida, no en la receta: con todas sus opciones, elija la que
   * elija. Y **gasta de lo pautado de esa comida**, como el aceite de cocción:
   * si el desayuno lleva 1 lácteo y el café se lleva medio, a las opciones les
   * queda medio y se escalan con eso. Ver `utils/fijos.ts`.
   *
   * mealId → lista.
   */
  fijos?: Record<string, Fijo[]>;
}

/**
 * ALGO QUE ACOMPAÑA SIEMPRE A UNA COMIDA
 *
 * Sin `dias` va todos los días, que es el caso del café. Con días es el
 * postre: «chocolate los martes y los viernes». Es el mismo concepto y la
 * misma cuenta, y por eso no son dos cosas distintas.
 */
/**
 * LAS CUATRO COSAS QUE PUEDEN IR SIEMPRE CON UNA COMIDA
 *
 * El café con leche va **con** el desayuno; el yogur con frutos rojos va
 * **después** de la cena; la ensalada va **al lado**; y la creatina no es
 * comida, es un suplemento. Todas se pautan igual y gastan igual —si tienen
 * alimento detrás—, y lo único que cambia es cómo se le dice.
 *
 * Sin esto todo se leía como «con esta comida», y un flan de proteína de
 * postre puesto en esa línea parecía un ingrediente del plato.
 */
export type TipoDeFijo = 'con' | 'postre' | 'acompanamiento' | 'suplemento';

export interface Fijo {
  id: string;
  /** Sin alimento del catálogo no gasta intercambios: es una nota. */
  foodId?: string;
  nombre: string;
  gramos: number;
  unidad?: string;
  /** 0 = lunes … 6 = domingo. Vacío o sin poner: todos los días. */
  dias?: number[];
  /**
   * De qué es: parte de la comida, postre, acompañamiento o suplemento.
   *
   * Sólo cambia **cómo se lee**, no la cuenta: los cuatro gastan igual de lo
   * pautado si tienen alimento detrás. Hacía falta porque «yogur Alpro con
   * frutos rojos» y «creatina» no se leen igual puestos en la misma línea: uno
   * es el postre de la cena y el otro no es comida.
   */
  tipo?: TipoDeFijo;
  nota?: string;
  /**
   * Si la clienta puede cambiarlo por otro equivalente.
   *
   * Sin poner manda el subgrupo (`SUBGRUPOS_ABIERTOS`): una porción de fruta
   * es cualquier fruta, así que la manzana del postre se cambia sola; una
   * leche concreta, no. `true` lo abre a mano —la leche del café— y `false`
   * lo cierra cuando ese alimento y no otro es la pauta.
   */
  abierto?: boolean;
}

/**
 * ALGO QUE ENTRA EN LA RECETA, SÓLO PARA ESTA CLIENTA
 *
 * No escala: son los gramos que ella escriba. La receta del banco no se toca,
 * igual que con los gramos a mano y con lo quitado.
 */
export interface IngredienteAnadido {
  id: string;
  /** Vacío cuando no está en el catálogo: una especia, un chorro de limón. */
  foodId?: string;
  /** Copia del nombre, por si el alimento se renombra o se borra. */
  nombre: string;
  gramos: number;
  unidad?: string;
}

/** Lo que Tats le haya metido a esa receta para esta clienta. */
export function anadidosDeReceta(
  dayType: DayType,
  mealId: string,
  recetaId: string,
): IngredienteAnadido[] {
  return dayType.ingredientesAnadidos?.[mealId]?.[recetaId] ?? [];
}

/** Los gramos que Tats haya fijado a mano para esa receta en esa comida. */
export function ajustesDeReceta(
  dayType: DayType,
  mealId: string,
  recetaId: string,
): Record<string, number> {
  return dayType.ajustesReceta?.[mealId]?.[recetaId] ?? {};
}

/** Los ingredientes que Tats le ha quitado a esa receta para esta clienta. */
export function quitadosDeReceta(
  dayType: DayType,
  mealId: string,
  recetaId: string,
): string[] {
  return dayType.ingredientesQuitados?.[mealId]?.[recetaId] ?? [];
}

export const TIPOS_ACOMPANAMIENTO = [
  "acompanamiento",
  "postre",
  "cafe",
  "suplemento",
] as const;
export type TipoAcompanamiento = (typeof TIPOS_ACOMPANAMIENTO)[number];

export const LABEL_ACOMPANAMIENTO: Record<TipoAcompanamiento, string> = {
  acompanamiento: "Acompañamiento",
  postre: "Postre",
  cafe: "Café",
  suplemento: "Suplemento",
};

/**
 * ALGO QUE SE AÑADE A LA RECETA
 *
 * Cuando a una comida le falta media porción y no tiene sentido subir lo que
 * ya hay —a una arepa con huevo no se le echa más huevo— se le pone al lado
 * otra cosa: un yogur, una fruta, un café con leche. La receta del banco no se
 * toca; esto vive en el plan de esa clienta, como los gramos ajustados.
 */
export interface Acompanamiento {
  id: string;
  /**
   * Vacío cuando no está en el catálogo: la sal, el eneldo, un chorrito de
   * limón. Se enseñan igual —forman parte de lo que hay que echarle— y suman
   * cero, que es lo que aportan.
   */
  foodId?: string;
  /** Copia del nombre, por si el alimento se renombra o se borra. */
  nombre: string;
  gramos: number;
  unidad?: string;
  tipo: TipoAcompanamiento;
  /**
   * De qué acompañamiento del banco salió. Sin esto, en la pantalla de la
   * clienta la ensalada de tomate se deshace en cuatro alimentos sueltos y se
   * pierde la foto y la preparación: no sabe que eso era una receta.
   */
  deReceta?: string;
  /** Copia del nombre, para poder decir «de la salsa de yogur» sin el banco. */
  deRecetaNombre?: string;
}

/**
 * LOS GRAMOS SON DE ESTE DÍA; EL PLATO, DE TODOS
 * ==============================================
 * Los retoques de una receta se guardaban **sólo en el tipo de día que se
 * está mirando**, y con un plan de día base y día de entreno eso es la mitad
 * de los días sin el arroz que se le puso al pavo — y, peor, con el pimiento
 * que no puede comer de vuelta. «Las recetas siguen sin aparecer los
 * acompañamientos»: aparecían, pero sólo los días del tipo en el que estaba
 * al ponerlos.
 *
 * Son dos cosas distintas y por eso van a sitios distintos:
 *
 *  · **Los gramos a mano** son de ese día. Es lo que la pantalla promete —«los
 *    gramos que ajustes a mano sí son de este día»— y tiene sentido: un plato
 *    lleva más arroz el día que entrena.
 *  · **Lo puesto al lado, lo quitado y lo añadido** dicen *qué es* ese plato
 *    para ella, no cuánto. El arroz acompaña al pavo coma el día que lo coma.
 *
 * Esto devuelve en qué tipos de día hay que escribir lo segundo: todos los que
 * tengan una comida que se llame igual, que es la misma regla con la que ya se
 * comparten los platos (`comidasQueSeLlamanIgual`).
 */
export function dondeVaLoDelPlato(
  plan: Pick<Plan, 'dayTypes'>,
  mealId: string,
): { dayTypeId: string; mealIds: string[] }[] {
  const mismas = new Set(comidasQueSeLlamanIgual(plan as Plan, mealId));
  return plan.dayTypes
    .map((d) => ({
      dayTypeId: d.id,
      mealIds: d.meals.filter((m) => mismas.has(m.id)).map((m) => m.id),
    }))
    .filter((x) => x.mealIds.length > 0);
}

/** Lo que Tats le haya puesto al lado a esa receta en esa comida. */
export function acompanamientosDeReceta(
  dayType: DayType,
  mealId: string,
  recetaId: string,
): Acompanamiento[] {
  return dayType.acompanamientos?.[mealId]?.[recetaId] ?? [];
}

/** Lo que se le ha cambiado a una receta para una clienta concreta. */
export interface RetoqueDeReceta {
  /** Vacío o ausente = el del banco. */
  nombre?: string;
  /** Idem: los pasos de siempre mientras no se escriban otros. */
  preparacion?: string;
}

export interface Plan {
  id: string;
  clientId: string;
  nombre: string;
  fase: Phase;
  dayTypes: DayType[];
  /**
   * LOS PLATOS SON DEL PLAN; LAS CANTIDADES, DE CADA DÍA
   *
   * Fase 1: qué recetas se le ofrecen en cada comida (mealId → recetas). Vive
   * aquí y no en el tipo de día porque quien entrena los lunes no come otra
   * cosa: come lo mismo con más arroz. Elegir platos distintos para el día de
   * pierna multiplicaba el trabajo de pautar y le dejaba a la clienta ochenta
   * recetas que repartir en su semana, sin que ninguna fuera realmente nueva.
   *
   * Lo que sí es de cada tipo de día: el reparto de intercambios (`grid`), los
   * gramos ajustados a mano (`ajustesReceta`) y los acompañamientos. La misma
   * tortilla escalada a dos días distintos son dos platos distintos en la
   * cocina, pero una sola decisión al pautar.
   *
   * Una comida que sólo existe un día —la merienda del día de entreno— no
   * necesita nada especial: tiene su propio mealId aquí y sólo se le enseña
   * los días en que ese mealId lleva intercambios repartidos.
   */
  recetasAsignadas?: Record<string, string[]>;
  /**
   * LA RECETA, CONTADA PARA ELLA
   * ============================
   * «Quiero poder corregir el nombre de la receta y el procedimiento. Por
   * ejemplo: en el arroz al wok no come pimiento, entonces le quito el
   * pimiento de los ingredientes y del procedimiento, y si en el título tiene
   * algo alusivo al pimiento se lo quito también.»
   *
   * Quitar el ingrediente ya se podía (`ingredientesQuitados`), pero la receta
   * seguía llamándose «wok de pollo y pimiento» y el paso 2 seguía diciendo
   * «saltea el pimiento dos minutos». Una receta que nombra lo que no te vas a
   * comer no es un despiste: es la clienta preguntando si se ha equivocado de
   * plan.
   *
   * Vive **en el plan y no en el tipo de día**, porque esto dice *qué es* ese
   * plato para ella —como lo quitado y lo añadido—, no cuánto lleva. El wok
   * sin pimiento se llama igual coma el día que coma.
   *
   * Y **no toca la receta del banco**: la del banco sigue teniendo su pimiento
   * para todas las demás. Si algún día se cambia allí, el retoque de ella
   * manda y la ficha lo marca; perder el retoque en silencio sería devolverle
   * el pimiento sin que nadie se entere.
   */
  recetasRetocadas?: Record<string, RetoqueDeReceta>;
  /**
   * La semana repartida por la nutricionista, para quien no se la organiza.
   * Es el punto de partida: lo que la clienta cambie manda sobre esto.
   */
  menuPropuesto?: MenuPropuesto;
  /**
   * Sólo hay una planificación en uso por cliente; las demás quedan como
   * histórico de solo lectura. Así se ve lo que se pautó en cada momento sin
   * riesgo de tocarlo por error.
   */
  archivado?: boolean;
  /** Fecha en la que se pautó, para ordenar el historial. */
  fecha?: string;
  /** Kcal objetivo con las que se cerró, congeladas al archivar. */
  kcalObjetivo?: number;
  /** Qué se cambió respecto a la anterior. */
  notas?: string;
  /**
   * Mientras no se envía, el cliente no ve nada: puedes montar el plan con
   * calma. Al enviarlo se guarda la fecha y el mensaje que le acompaña, que
   * es lo primero que lee al abrir su vista.
   */
  envio?: {
    fecha: string;
    mensaje?: string;
    /** El cliente ya lo ha abierto. */
    visto?: boolean;
  };
  /**
   * LO QUE EL CLIENTE VE DE VERDAD
   *
   * El plan de arriba es el borrador: lo que la nutricionista está tocando
   * ahora mismo. Esta copia es lo último que le envió, y es lo único que
   * llega a su pantalla.
   *
   * Sin esto, cambiar la fase a media tarde le cambiaba la app mientras
   * cenaba, y un plan a medio montar se veía en el móvil de alguien. Ahora se
   * trabaja con calma y se manda cuando está.
   */
  publicado?: PlanPublicado;
  createdAt: string;
  updatedAt: string;
}

/**
 * LA SEMANA YA REPARTIDA
 *
 * Organizarse la semana es lo que hace posible la compra y el batch cooking,
 * pero a mucha gente le da pereza y acaba sin hacerlo. Así que la nutricionista
 * puede dejársela hecha: qué plato en qué comida y en qué día.
 *
 * SIGUE SIENDO UNA PROPUESTA
 * ==========================
 * Lo que ella reparte es el punto de partida, no un contrato. La clienta abre
 * su semana y la ve puesta; si cambia algo, manda lo suyo y la app no dice
 * nada. Un menú que riñe se convierte en una jaula y se deja de abrir.
 *
 * Y NO SE COPIA A SU REGISTRO
 * ===========================
 * La propuesta se lee y se solapa al vuelo (`menuEfectivo`). Copiándola, un
 * cambio de la nutricionista no le llegaría nunca, y lo que la clienta ya
 * hubiera tocado se perdería al volver a repartir.
 */
export interface DiaPropuesto {
  /** mealId → recetaId. Una receta por comida: si no, no es un reparto. */
  comidas: Record<string, string>;
  /** Qué días entrena, para que las cantidades salgan solas. */
  dayTypeId?: string;
}

export interface SemanaPropuesta {
  /** Día de la semana (0 lunes … 6 domingo) → lo que toca. */
  dias: Record<number, DiaPropuesto>;
}

export interface MenuPropuesto {
  /**
   * Desde qué lunes se cuenta el ciclo. Sin esto no se sabe cuál de las dos
   * semanas toca.
   */
  desde: string;
  /**
   * Una o dos. Con dos se van alternando —que es lo que evita comer lo mismo
   * cada siete días—; con una se repite siempre la misma.
   */
  semanas: SemanaPropuesta[];
}

/** La foto del plan tal y como se envió. Sólo lo que el cliente usa. */
export interface PlanPublicado {
  fase: Phase;
  dayTypes: DayType[];
  /**
   * Las recetas del día que se envió. En las fotos de antes de que esto
   * existiera no está, y entonces se leen las de los `dayTypes` de la foto,
   * que es donde vivían: nadie se queda sin recetas por haber enviado antes.
   */
  recetasAsignadas?: Record<string, string[]>;
  /** La semana repartida que se le envió. */
  menuPropuesto?: MenuPropuesto;
  fecha: string;
}

/**
 * El MÍNIMO recomendable de recetas por comida en fase 1, no un tope: el
 * repertorio crece en cada seguimiento y quitar una para meter otra le borra a
 * la clienta el desayuno que ya se sabía de memoria.
 */
export const RECETAS_POR_COMIDA = 3;

/** Compatibilidad: las versiones antiguas guardaban una sola receta por comida. */
export function recetasDeComida(
  asignadas: Record<string, string | string[]> | undefined,
  mealId: string,
): string[] {
  const v = asignadas?.[mealId];
  if (!v) return [];
  return (Array.isArray(v) ? v : [v]).filter(Boolean);
}

/**
 * LAS RECETAS DEL PLAN, VENGAN DE DONDE VENGAN
 *
 * Ahora se eligen una vez para todo el plan, pero durante un tiempo se
 * eligieron tipo de día a tipo de día. Aquí se juntan las dos cosas para que
 * nadie tenga que volver a pautar lo que ya estaba pautado:
 *
 *   1. Se parte de lo que hubiera en los tipos de día, en su orden y sin
 *      repetir. Si el día base tenía tostada y el de entreno tenía tostada y
 *      avena, la comida se queda con las dos: no se pierde ninguna.
 *   2. Encima manda lo que haya en el plan. En cuanto se toca una comida, esa
 *      comida pasa al plan y el formato viejo deja de contar para ella.
 *
 * Vale igual para un `Plan` y para la foto de lo enviado (`PlanPublicado`).
 */
/**
 * DESAYUNO CON DESAYUNO, PRE-ENTRENO CON PRE-ENTRENO
 * ==================================================
 * Las comidas se emparejan entre tipos de día **por el nombre**, no por la
 * identidad que llevan por dentro. Es como ella lo piensa: el desayuno es el
 * desayuno coma lo que coma ese día, y lo único que cambia son las cantidades.
 *
 * Hacía falta decirlo explícitamente porque las identidades ya no bastan: una
 * comida añadida a mano en el día de tirada nace con identidad propia, así que
 * un «Desayuno» nuevo ahí no compartía nada con el «Desayuno» del día base y
 * había que elegirle las recetas dos veces. Y al revés: el pre-entreno, que se
 * llama distinto, no comparte con nadie — que es lo que tiene que pasar.
 *
 * Sin nombre no hay con qué emparejar, así que esa comida va sola.
 */
function claveDeComida(nombre: string): string {
  return nombre
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
}

/** Todas las comidas del plan que se llaman igual que ésta, ella incluida. */
export function comidasQueSeLlamanIgual(
  plan: { dayTypes: DayType[] },
  mealId: string,
): string[] {
  const todas = plan.dayTypes.flatMap((d) => d.meals);
  const suyo = todas.find((m) => m.id === mealId);
  const clave = suyo ? claveDeComida(suyo.nombre) : '';
  if (!clave) return [mealId];
  const ids = todas.filter((m) => claveDeComida(m.nombre) === clave).map((m) => m.id);
  return ids.length ? [...new Set(ids)] : [mealId];
}

export function recetasDelPlan(plan: {
  recetasAsignadas?: Record<string, string[]>;
  dayTypes: DayType[];
}): Record<string, string[]> {
  const out: Record<string, string[]> = {};

  for (const d of plan.dayTypes) {
    for (const mealId of Object.keys(d.recetasAsignadas ?? {})) {
      const ya = out[mealId] ?? [];
      const nuevas = recetasDeComida(d.recetasAsignadas, mealId).filter(
        (r) => !ya.includes(r),
      );
      if (ya.length || nuevas.length) out[mealId] = [...ya, ...nuevas];
    }
  }

  for (const mealId of Object.keys(plan.recetasAsignadas ?? {})) {
    out[mealId] = recetasDeComida(plan.recetasAsignadas, mealId);
  }

  /*
   * Y lo que se llama igual se junta: el «Desayuno» del día base y el del día
   * de tirada ofrecen los mismos platos, se hayan montado como se hayan
   * montado. Se escribe en todas sus identidades para que quitar una receta
   * en un día la quite en el otro — si no, se quitaría de una y seguiría
   * saliendo por la otra.
   */
  const porNombre = new Map<string, string[]>();
  for (const d of plan.dayTypes) {
    for (const m of d.meals) {
      const clave = claveDeComida(m.nombre);
      if (!clave) continue;
      porNombre.set(clave, [...(porNombre.get(clave) ?? []), m.id]);
    }
  }

  for (const ids of porNombre.values()) {
    if (ids.length < 2) continue;
    const juntas: string[] = [];
    for (const id of ids) {
      for (const r of out[id] ?? []) if (!juntas.includes(r)) juntas.push(r);
    }
    if (!juntas.length) continue;
    for (const id of ids) out[id] = [...juntas];
  }

  return out;
}

/** Las recetas que se le ofrecen en una comida, mire el día que mire. */
export function recetasDeLaComida(
  plan: { recetasAsignadas?: Record<string, string[]>; dayTypes: DayType[] },
  mealId: string,
): string[] {
  return recetasDelPlan(plan)[mealId] ?? [];
}

/**
 * LAS COMIDAS QUE EL DÍA TIENE DE VERDAD
 *
 * Un tipo de día arranca con las cinco de siempre, pero si a la merienda no se
 * le reparte ningún intercambio es que ese día no hay merienda. No debe contar
 * en «cómo va tu día» ni dejar el anillo a medias: quien desayuna, come y cena
 * y lo marca todo, ha terminado el día.
 *
 * Si no hay nada repartido en ninguna comida el día está a medio hacer, así
 * que se devuelven todas y ya se irá viendo.
 */
export function comidasConPauta(dayType: DayType): Meal[] {
  const conPauta = dayType.meals.filter((m) =>
    Object.values(dayType.grid[m.id] ?? {}).some((n) => (n ?? 0) > 0),
  );
  return conPauta.length ? conPauta : dayType.meals;
}

/**
 * LAS COMIDAS DE LA SEMANA, NO LAS DE HOY
 *
 * Para organizar la semana hacen falta todas las comidas que va a hacer en
 * ella, no sólo las del día en que abre la pantalla. Si la merienda sólo
 * existe los días de entreno y hoy es domingo, sin esto no había forma de
 * dejar puesta la merienda del martes.
 */
/**
 * QUÉ COMIDAS TIENE ESE DÍA DE VERDAD
 * ===================================
 * La semana se reparte con la unión de las comidas de todos los tipos de día
 * —si hay un día de tirada larga, en la semana hay pre-entreno— pero **no
 * todas valen todos los días**: en un día base no hay pre-entreno ni
 * intra-entreno, y ofrecérselos ahí es invitar a poner la tostada en una
 * comida que ese día no existe. De ahí salían los cruces: una receta puesta
 * en el pre-entreno de un día base acababa apareciendo donde no tocaba.
 *
 * El tipo de día de cada día lo decide ella misma arriba, así que basta con
 * mirarlo.
 */
export function comidaEsDeEseDia(
  plan: { dayTypes: DayType[] },
  dayTypeId: string | undefined,
  mealId: string,
): boolean {
  const suyo =
    plan.dayTypes.find((d) => d.id === dayTypeId) ?? plan.dayTypes[0];
  if (!suyo) return true;
  return suyo.meals.some((m) => m.id === mealId);
}

export function comidasDeLaSemana(plan: {
  dayTypes: DayType[];
}): Meal[] {
  const porId = new Map<string, Meal>();
  for (const d of plan.dayTypes) {
    for (const m of comidasConPauta(d)) if (!porId.has(m.id)) porId.set(m.id, m);
  }
  return [...porId.values()].sort((a, b) => a.orden - b.orden);
}

/**
 * CÓMO SE LLAMA UNA COMIDA DECIDE QUÉ RECETAS SE LE OFRECEN
 * ========================================================
 * El `slot` es lo que filtra las recetas del banco: en el desayuno salen las
 * de desayuno. Las comidas nacen con su slot puesto (`DEFAULT_MEALS`) y
 * **renombrarlas no lo cambiaba**, así que una «Comida» renombrada a
 * «Desayuno» seguía ofreciendo las recetas de la comida — camarones en el
 * desayuno— y lo mismo al revés. Y una comida añadida a mano nace como
 * «Extra», así que llamarla «Cena» no le traía ninguna cena.
 *
 * El nombre manda, que es lo coherente con el resto: las porciones y los
 * platos ya se emparejan por nombre entre tipos de día
 * (`comidasQueSeLlamanIgual`).
 *
 * **Sólo cuando el nombre dice de qué comida se trata.** «Pre-entreno» o
 * «Post-entreno» no son ninguno de los cinco, y ahí se respeta el que tenga:
 * cambiárselo a «extra» le dejaría la pantalla sin recetas que ofrecer, que es
 * peor que lo que había.
 */
const SLOT_POR_NOMBRE: Record<string, MealSlot> = {
  desayuno: 'desayuno',
  desayunos: 'desayuno',
  almuerzo: 'almuerzo',
  'media manana': 'almuerzo',
  'medio dia': 'comida',
  comida: 'comida',
  comidas: 'comida',
  almuerzos: 'almuerzo',
  merienda: 'merienda',
  meriendas: 'merienda',
  cena: 'cena',
  cenas: 'cena',
};

export function slotDelNombre(nombre: string): MealSlot | undefined {
  const palabras = (nombre ?? '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z\s]/g, ' ')
    .split(/\s+/)
    .filter(Boolean);

  /*
   * «Cena (tarde)», «Desayuno 2», «Comida del finde»: lo que acompaña no
   * cambia de qué comida se trata. Se prueba la frase entera y se va
   * recortando por detrás, para que «media mañana» —que son dos palabras— se
   * reconozca antes que su primera palabra suelta.
   */
  for (let n = palabras.length; n > 0; n--) {
    const suyo = SLOT_POR_NOMBRE[palabras.slice(0, n).join(' ')];
    if (suyo) return suyo;
  }
  return undefined;
}

/** Las comidas de un tipo de día con el slot que les toca por su nombre. */
export function slotsSegunElNombre(plan: Plan): Plan {
  let cambiado = false;
  const dayTypes = plan.dayTypes.map((d) => ({
    ...d,
    meals: d.meals.map((m) => {
      const suyo = slotDelNombre(m.nombre);
      if (!suyo || suyo === m.slot) return m;
      cambiado = true;
      return { ...m, slot: suyo };
    }),
  }));
  return cambiado ? { ...plan, dayTypes } : plan;
}

export const DEFAULT_MEALS: Meal[] = [
  { id: "desayuno", nombre: "Desayuno", slot: "desayuno", orden: 1 },
  { id: "almuerzo", nombre: "Almuerzo", slot: "almuerzo", orden: 2 },
  { id: "comida", nombre: "Comida", slot: "comida", orden: 3 },
  { id: "merienda", nombre: "Merienda", slot: "merienda", orden: 4 },
  { id: "cena", nombre: "Cena", slot: "cena", orden: 5 },
];

// ── Borrador y envío ────────────────────────────────────────

/**
 * EL PLAN QUE VE EL CLIENTE
 *
 * Lo último enviado. Si no se ha enviado nada todavía, no hay plan que
 * enseñar — y eso es lo correcto: un plan a medio montar no es un plan.
 */
export function planParaCliente(plan: Plan): Plan | undefined {
  if (plan.publicado) {
    return {
      ...plan,
      fase: plan.publicado.fase,
      dayTypes: plan.publicado.dayTypes,
      /*
       * Si la foto es de antes de que las recetas subieran al plan, no trae
       * ninguna: entonces se dejan sin poner y `recetasDelPlan` las saca de
       * los tipos de día de la propia foto, que es donde estaban.
       */
      recetasAsignadas: plan.publicado.recetasAsignadas,
      menuPropuesto: plan.publicado.menuPropuesto,
    };
  }

  /**
   * LOS PLANES DE ANTES DE QUE HUBIERA BORRADOR
   *
   * Se enviaron cuando enviar era sólo abrir la puerta, así que no tienen foto
   * guardada. Sin esto, el día que esto se publique todas las clientas se
   * quedarían sin plan hasta que la nutricionista fuera una por una dándole a
   * enviar — y se enterarían ellas antes que ella.
   *
   * Se les enseña el plan tal cual está. En cuanto se envíe una vez, ese plan
   * ya tiene su foto y pasa a funcionar como los demás.
   */
  return plan.envio ? plan : undefined;
}

/**
 * MIENTRAS SE LE MONTA EL SIGUIENTE, SIGUE COMIENDO EL DE AHORA
 * ============================================================
 * Empezar una planificación nueva archivaba la de antes, y hasta que se
 * enviara la nueva la clienta se quedaba **sin plan**: «tu plan todavía se
 * está preparando» durante las horas —a veces el día entero— que ella tarda en
 * montarlo. Justo el día en que más mira la app.
 *
 * Al clonar, la foto (`publicado`) se copia y eso ya lo tapaba. Pero una
 * planificación hecha desde cero, desde una plantilla o basada en otra nace
 * sin foto, y ahí el agujero seguía abierto.
 *
 * Así que si la planificación en uso todavía no tiene nada que enseñar, se
 * busca hacia atrás: **la última que sí se le mandó**. No es un plan viejo que
 * se cuela, es literalmente lo último que ella le dijo que comiera.
 */
export function planVisibleParaCliente(planes: Plan[]): {
  /** Lo que se le enseña: el de ahora, o el último que se le mandó. */
  plan?: Plan;
  /** Si lo que ve es el anterior porque el nuevo está a medio montar. */
  preparando?: Plan;
} {
  const suyos = [...planes].sort((a, b) =>
    (b.fecha ?? b.createdAt).localeCompare(a.fecha ?? a.createdAt),
  );
  const enUso = suyos.find((p) => !p.archivado);
  const deEnUso = enUso ? planParaCliente(enUso) : undefined;
  if (deEnUso)
    /*
     * Lo normal es que la nueva nazca **clonada**: se queda con la foto de la
     * anterior —que es lo que la clienta está comiendo— y sin `envio`, porque
     * lo nuevo todavía no se ha mandado. Entonces lo que tiene delante es lo
     * de antes y hay que decírselo, igual que cuando la nueva se hace desde
     * cero. Sin esto el aviso sólo salía en el caso raro.
     */
    return enUso && !enUso.envio
      ? { plan: deEnUso, preparando: enUso }
      : { plan: deEnUso };

  /*
   * El anterior: el más reciente de los archivados que llegó a enviarse. Los
   * que nunca se mandaron no cuentan — nunca fueron su plan.
   */
  const anterior = suyos
    .filter((p) => p.id !== enUso?.id)
    .map((p) => planParaCliente(p))
    .find(Boolean);

  return anterior ? { plan: anterior, preparando: enUso } : {};
}

/** La foto que se guarda al enviar. */
export function fotoDelPlan(plan: Plan): PlanPublicado {
  return {
    fase: plan.fase,
    dayTypes: plan.dayTypes,
    // Ya juntadas: lo que se envía es lo que se ve, sin depender de dónde
    // estuvieran guardadas.
    recetasAsignadas: recetasDelPlan(plan),
    menuPropuesto: plan.menuPropuesto,
    fecha: new Date().toISOString(),
  };
}

/**
 * ¿HAY ALGO TOCADO SIN ENVIAR?
 *
 * Se comparan las dos cosas que el cliente usa: la fase y los días. El resto
 * —el nombre del plan, las notas de la nutricionista— no le llega, así que
 * cambiarlo no es un cambio que haya que enviar.
 *
 * Trabajar en borrador tiene un precio: si se olvida de enviar, el cliente
 * come el plan de antes. Por eso esto existe y se enseña bien visible.
 */
export function hayCambiosSinEnviar(plan: Plan): boolean {
  /*
   * Sin envío, nada de esto se ha mandado — y da igual lo que diga la foto.
   * Una planificación nueva hereda la foto de la anterior a propósito, para
   * que la clienta siga comiendo mientras se le monta; sin esta línea salía
   * como enviada porque la foto heredada coincidía con el clon.
   */
  if (!plan.envio) return true;
  if (!plan.publicado) return true;
  const ahora = JSON.stringify({
    fase: plan.fase,
    dayTypes: plan.dayTypes,
    recetas: recetasDelPlan(plan),
    menu: plan.menuPropuesto,
  });
  const enviado = JSON.stringify({
    fase: plan.publicado.fase,
    dayTypes: plan.publicado.dayTypes,
    recetas: recetasDelPlan(plan.publicado),
    menu: plan.publicado.menuPropuesto,
  });
  return ahora !== enviado;
}

/** Qué cambió respecto a lo enviado, en castellano y para la nutricionista. */
export function queCambio(plan: Plan): string[] {
  if (!plan.publicado) return ["Todavía no le has enviado nada."];
  const cambios: string[] = [];

  if (plan.fase !== plan.publicado.fase) {
    cambios.push(`La fase pasa de ${plan.publicado.fase} a ${plan.fase}.`);
  }

  const antes = new Map(plan.publicado.dayTypes.map((d) => [d.id, d]));
  for (const d of plan.dayTypes) {
    const viejo = antes.get(d.id);
    if (!viejo) {
      cambios.push(`«${d.nombre}» es nuevo.`);
      continue;
    }
    if (JSON.stringify(viejo) !== JSON.stringify(d)) {
      cambios.push(`«${d.nombre}» ha cambiado.`);
    }
    antes.delete(d.id);
  }
  for (const [, viejo] of antes) cambios.push(`«${viejo.nombre}» ya no está.`);

  /*
   * Las recetas son del plan, así que su cambio no se ve en ningún tipo de
   * día. Sin esta línea, quitarle un desayuno y ponerle otro salía como que no
   * había nada que enviar.
   */
  if (
    JSON.stringify(recetasDelPlan(plan)) !==
    JSON.stringify(recetasDelPlan(plan.publicado))
  ) {
    cambios.push("Las recetas entre las que puede elegir han cambiado.");
  }

  if (
    JSON.stringify(plan.menuPropuesto) !== JSON.stringify(plan.publicado.menuPropuesto)
  ) {
    cambios.push("Le has repartido la semana de otra manera.");
  }

  return cambios;
}
