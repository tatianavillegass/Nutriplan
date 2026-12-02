import { useAppStore } from "../store/useAppStore";
import { storage } from "./storage";
import { esDataUrl, guardarFoto, guardarFotoPersonal, olvidarEnlaces } from "./almacen";
import { hayNube, nube } from "./supabase";
import {
  bajar,
  bajarPlanDelCliente,
  bajarRegistros,
  subirTodo,
  olvidarLoEnviado,
  subirRegistros,
  type Foto,
  type Perfil,
} from "./nube";
import type { RegistroDia } from "../types/diary";
import {
  guardarPlantillas,
  guardarPlantillasDia,
  leerPlantillas,
  leerPlantillasDia,
  observarPlantillas,
  sinAvisar,
} from "./plantillas";
import {
  guardarOmitidos,
  guardarRepartos,
  leerOmitidos,
  leerRepartos,
} from "./repartos";

/**
 * MANTENER LOS DOS LADOS IGUALES
 *
 * La app no espera al servidor para nada: se trabaja en memoria, se pinta al
 * instante, y por detrás se va subiendo. Si se cae la conexión no se pierde
 * el trabajo — sigue en el navegador — y se sube en cuanto vuelve.
 *
 * Quién escribe qué:
 *   · la nutricionista sube todo lo suyo
 *   · el cliente sólo sube sus registros del día
 *
 * Se espera un momento antes de subir para no mandar veinte veces lo mismo
 * mientras se teclea un nombre o se sube y baja una porción.
 */

const ESPERA_MS = 1500;

let temporizador: ReturnType<typeof setTimeout> | null = null;
let desuscribir: (() => void) | null = null;
let desuscribirPlantillas: (() => void) | null = null;
let perfilActivo: Perfil | null = null;
let pendiente = false;

/**
 * Se avisa a la app de si hay algo por guardar, para poder enseñarlo.
 *
 * «Sin conexión» sólo cuando de verdad no hay red. Que el servidor tarde
 * veinte segundos —el plan gratuito se duerme y despertarlo cuesta— no es
 * quedarse sin wifi, y decírselo así la mandaba a mirar el router.
 */
type Estado = "al-dia" | "guardando" | "reintentando" | "sin-red" | "error";
let alCambiarEstado: ((e: Estado) => void) | null = null;

export function observarSincronizacion(fn: ((e: Estado) => void) | null): void {
  alCambiarEstado = fn;
}

function avisar(e: Estado) {
  alCambiarEstado?.(e);
}

/**
 * POR QUÉ NO SE PUDO CARGAR
 *
 * «Plan no disponible» no distingue entre «tu nutricionista aún no te lo ha
 * enviado» y «no he podido leer tus datos». Con veinte participantes en un
 * reto, esa diferencia es una hora de llamadas: hay que poder decirle a quien
 * mira la pantalla qué ha pasado y darle un botón para reintentar.
 */
let fallo: string | null = null;
let alFallar: ((m: string | null) => void) | null = null;

export function observarFallo(fn: ((m: string | null) => void) | null): void {
  alFallar = fn;
  fn?.(fallo);
}

export function ultimoFallo(): string | null {
  return fallo;
}

function ponerFallo(m: string | null) {
  fallo = m;
  alFallar?.(m);
}

/** El estado completo, incluidas las plantillas, que viven aparte. */
export function fotoActual(): Foto {
  const s = useAppStore.getState();
  return {
    clients: s.clients,
    plans: s.plans,
    recipes: s.recipes,
    foods: s.foods,
    mediciones: s.mediciones,
    registros: s.registros,
    plantillas: leerPlantillas(),
    plantillasDia: leerPlantillasDia(),
    plantillasReparto: leerRepartos(),
    alimentosOmitidos: leerOmitidos(),
    recursos: s.recursos,
    retos: s.retos,
    gastos: s.gastos,
  };
}

/**
 * De quién es lo que hay guardado en este navegador. Sin esto, una segunda
 * nutricionista que se registrara en el mismo ordenador se llevaría los
 * clientes de la primera a su cuenta.
 */
const DUENO_KEY = "nube_dueno";

/** Deja el navegador como recién estrenado. Se llama al cerrar sesión. */
export function olvidarLocal(): void {
  useAppStore.getState().hidratar({
    clients: [],
    plans: [],
    recipes: [],
    foods: [],
    mediciones: [],
    registros: [],
    recursos: [],
    retos: [],
  });
  sinAvisar(() => {
    guardarPlantillas([]);
    guardarPlantillasDia([]);
    guardarRepartos([]);
    guardarOmitidos([]);
  });
  void storage.remove(DUENO_KEY);
}

/**
 * Al entrar: se trae lo que hay en el servidor y se sustituye lo local.
 * Manda la nube, no el navegador — si no, dos dispositivos se pisarían.
 *
 * La única excepción es la primera vez de todas: una cuenta recién creada no
 * tiene nada arriba y lo que hay en este navegador es suyo, así que se sube
 * en lugar de tirarlo. Sólo si nadie más lo ha reclamado antes.
 */
export async function cargarDesdeNube(perfil: Perfil): Promise<void> {
  if (!hayNube) return;
  avisar("guardando");

  try {
    const foto = await bajar(perfil);
    const arribaVacio =
      !foto.clients.length && !foto.recipes.length && !foto.foods.length;
    const dueno = storage.getSync<string>(DUENO_KEY);
    const heredable = !dueno || dueno === perfil.nutriId;

    if (arribaVacio && perfil.rol === "nutricionista" && heredable) {
      // Primera vez: lo que hay en este navegador pasa a ser lo de la cuenta.
      void storage.set(DUENO_KEY, perfil.nutriId);
      await subirTodo(perfil, fotoActual());
    } else {
      if (arribaVacio && !heredable) olvidarLocal();
      void storage.set(DUENO_KEY, perfil.nutriId);
      useAppStore.getState().hidratar(foto);
      // Lo que acaba de bajar ya está arriba: guardarlo no es un cambio.
      sinAvisar(() => {
        guardarPlantillas(foto.plantillas);
        guardarPlantillasDia(foto.plantillasDia);
        guardarRepartos(foto.plantillasReparto);
        guardarOmitidos(foto.alimentosOmitidos);
      });
    }
    ponerFallo(null);
    avisar("al-dia");
  } catch (e) {
    console.error("[nube] no se pudo cargar", e);
    ponerFallo(e instanceof Error ? e.message : String(e));
    avisar("error");
  }
}

/**
 * SEGUIMIENTO EN VIVO
 *
 * La nutricionista se queda escuchando la tabla de registros: en cuanto una
 * clienta marca una comida en su móvil, el cambio entra en la app sin recargar.
 * Antes los datos se bajaban una sola vez al entrar, así que aunque la clienta
 * marcara todo el día, en la pantalla de la nutricionista no aparecía nada.
 */
let canal: { unsubscribe: () => void } | null = null;
let repaso: ReturnType<typeof setInterval> | null = null;
let repasoDelPlan: ReturnType<typeof setInterval> | null = null;
let alLlegarRegistro: ((r: RegistroDia) => void) | null = null;
/** Lo que llega del servidor no debe disparar una subida de vuelta. */
let aplicandoRemoto = false;

/** Cada cuánto se pregunta por si el aviso en directo no llega. */
const REPASO_MS = 20_000;

export type EstadoVivo = "conectando" | "en-directo" | "preguntando";
let estadoVivo: EstadoVivo = "conectando";
let alCambiarVivo: ((e: EstadoVivo) => void) | null = null;

export function observarRegistrosEnVivo(
  fn: ((r: RegistroDia) => void) | null,
): void {
  alLlegarRegistro = fn;
}

export function observarEstadoVivo(fn: ((e: EstadoVivo) => void) | null): void {
  alCambiarVivo = fn;
  fn?.(estadoVivo);
}

function ponerEstadoVivo(e: EstadoVivo) {
  estadoVivo = e;
  alCambiarVivo?.(e);
}

/** Mete el registro en el estado sin que eso dispare una subida. */
function aplicar(registro: RegistroDia): void {
  if (!registro?.clientId) return;
  aplicandoRemoto = true;
  try {
    useAppStore.getState().aplicarRegistroRemoto(registro);
  } finally {
    aplicandoRemoto = false;
  }
  alLlegarRegistro?.(registro);
}

function escucharRegistros(perfil: Perfil): void {
  if (!hayNube || perfil.rol !== "nutricionista") return;
  const sb = nube();
  ponerEstadoVivo("conectando");

  /**
   * La conexión en directo tiene que ir firmada con la sesión de quien mira.
   * Sin esto conectaba igual y decía «SUBSCRIBED», pero el servidor no sabía
   * quién era y las reglas de la tabla no le dejaban ver ninguna fila: no
   * llegaba ni un aviso, y sin ningún error de por medio.
   */
  void sb.auth.getSession().then(({ data }) => {
    const token = data.session?.access_token;
    if (token) sb.realtime.setAuth(token);

    canal = sb
      .channel("registros-en-vivo")
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "registros" },
        (payload: {
          new?: { datos?: RegistroDia };
          old?: { datos?: RegistroDia };
        }) => {
          const registro = payload.new?.datos ?? payload.old?.datos;
          if (registro) aplicar(registro);
        },
      )
      .subscribe((estado: string) => {
        ponerEstadoVivo(estado === "SUBSCRIBED" ? "en-directo" : "preguntando");
      });
  });

  /**
   * Y por si el directo se cae sin avisar —se duerme el portátil, cambia el
   * wifi, Supabase corta el socket—, cada poco se pregunta igualmente. Es una
   * consulta pequeña y evita que el seguimiento se quede mudo sin que nadie
   * se entere, que es lo que pasaba.
   *
   * ERA EL PLAN B Y CORRÍA COMO PLAN A
   *
   * Preguntaba cada veinte segundos aunque el directo estuviera perfectamente
   * conectado, y seguía preguntando con la pestaña al fondo toda la tarde. Eso
   * y traer el histórico entero en cada vuelta (ver `bajarRegistros`) es lo que
   * se comió la cuota del servidor. Ahora sólo pregunta cuando de verdad hace
   * falta: con el directo caído, y con la pantalla delante.
   */
  repaso = setInterval(() => {
    if (estadoVivo === "en-directo") return;
    if (typeof document !== "undefined" && document.hidden) return;
    void preguntarPorLoNuevo(perfil);
  }, REPASO_MS);
}

/** Desde cuándo pedir: la última vez que se trajo algo, o nada la primera. */
let ultimoRepaso: string | undefined;

/**
 * MARCAR UNA PORCIÓN NO PUEDE REENVIAR MEDIO AÑO
 *
 * El cliente subía **todos** sus registros en cada guardado: ciento ochenta
 * días, con sus fotos de progreso dentro, cada vez que tocaba un botón. Y como
 * el envío reescribe la fecha de «actualizado» de todas las filas, cada toque
 * disparaba ciento ochenta avisos en directo hacia la pantalla de la
 * nutricionista, cada uno con su día entero.
 *
 * Se guarda lo que se mandó la última vez y sólo sale lo que de verdad ha
 * cambiado — que al marcar el desayuno es **un** día. Lo que no se envió sigue
 * pendiente, así que un fallo de red no se pierde: al reintentar vuelve a
 * salir porque no llegó a apuntarse como enviado.
 */
const yaEnviados = new Map<string, string>();

function soloLosQueCambiaron(registros: RegistroDia[]): RegistroDia[] {
  return registros.filter((r) => yaEnviados.get(r.id) !== JSON.stringify(r));
}

function darPorEnviados(registros: RegistroDia[]): void {
  for (const r of registros) yaEnviados.set(r.id, JSON.stringify(r));
}

/** Marca el momento del que parte el siguiente repaso incremental. */
export function registrosAlDia(cuando = new Date()): void {
  // Un segundo de holgura: dos escrituras en el mismo instante no se pierden
  // por el redondeo del reloj del servidor.
  ultimoRepaso = new Date(cuando.getTime() - 1000).toISOString();
}

async function preguntarPorLoNuevo(perfil: Perfil): Promise<void> {
  const pedidoA = new Date();
  try {
    const rs = await bajarRegistros(perfil, ultimoRepaso);
    rs.forEach(aplicar);
    registrosAlDia(pedidoA);
  } catch {
    ponerEstadoVivo("preguntando");
  }
}

/**
 * Trae los registros ahora mismo, sin esperar al siguiente repaso. Es el botón
 * «Actualizar»: ahí sí se trae todo, porque se pulsa cuando se sospecha que
 * falta algo y es una vez, no cada veinte segundos.
 */
export async function refrescarRegistros(): Promise<void> {
  const perfil = perfilActivo;
  if (!perfil || !hayNube) return;
  const pedidoA = new Date();
  const rs = await bajarRegistros(perfil);
  rs.forEach(aplicar);
  registrosAlDia(pedidoA);
}

/**
 * EL CLIENTE TAMBIÉN TIENE QUE ENTERARSE
 *
 * Sus datos se leían UNA sola vez, al abrir sesión. La nutricionista le
 * cambiaba la fase, se guardaba bien en el servidor, y él seguía viendo lo de
 * antes hasta que cerraba la app y volvía a entrar — que en un móvil puede ser
 * nunca, porque la pestaña se queda abierta días.
 *
 * Se vuelve a mirar al recuperar el foco (que es cuando desbloquea el móvil) y
 * cada pocos minutos. **No se tocan los registros**: los del servidor pueden ir
 * por detrás de lo que acaba de marcar, y traerlos le borraría el día.
 */
/**
 * Cada cuánto vuelve a leer su plan. Cinco minutos cuando ya lo tiene —no hay
 * prisa por un cambio— y cada medio minuto mientras no tenga nada que ver: es
 * el rato en que la nutricionista está al otro lado dándole a enviar.
 */
const REPASO_DEL_PLAN_MS = 5 * 60_000;
const REPASO_SIN_PLAN_MS = 30_000;

/** Lo pone la pantalla del cliente: si tiene plan o si sigue esperándolo. */
let esperandoPlan = false;

export function esperaSuPlan(espera: boolean): void {
  if (espera === esperandoPlan) return;
  esperandoPlan = espera;
  // Se reprograma con el ritmo que toca.
  if (repasoDelPlan) {
    clearInterval(repasoDelPlan);
    repasoDelPlan = setInterval(
      () => void repasarPlan(),
      espera ? REPASO_SIN_PLAN_MS : REPASO_DEL_PLAN_MS,
    );
  }
}

/**
 * Vuelve a leer su plan del servidor. Se llama sola cada poco y al volver a la
 * app, pero también desde el botón de «volver a comprobar»: cuando la
 * nutricionista acaba de enviarlo, esperar cinco minutos mirando una pantalla
 * que dice «se está preparando» es innecesario y desconcierta.
 */
export async function repasarPlanAhora(): Promise<void> {
  await repasarPlan();
}

async function repasarPlan(): Promise<void> {
  const perfil = perfilActivo;
  if (!perfil || perfil.rol !== "cliente") return;
  try {
    const suyo = await bajarPlanDelCliente(perfil);
    if (suyo)
      useAppStore.getState().aplicarPlanRemoto(suyo.clients, suyo.plans);
  } catch (e) {
    console.warn("[nube] no se pudo repasar el plan", e);
  }
}

function alVolverAlSeguimiento() {
  if (document.visibilityState !== "visible") return;
  const perfil = perfilActivo;
  if (perfil) void preguntarPorLoNuevo(perfil);
}

/**
 * LO MARCADO SE SUBE AL SALIR, NO AL VOLVER
 * =========================================
 * «Me aparece que la persona no ha marcado las comidas, pero ella me dice que
 * sí — y en cuanto marcan otra cosa de ese día se me pone todo verde.»
 *
 * Era esto. Cada cambio espera un segundo y medio antes de subir, para no
 * mandar una petición por cada toque. En un ordenador no se nota; en un móvil
 * **ese segundo y medio casi nunca llega**: se marca el desayuno y se bloquea
 * la pantalla o se cambia de app, y el navegador congela los temporizadores de
 * la pestaña que se va al fondo. `beforeunload`, que era lo único que había
 * para ese caso, **no suena en móvil** al cambiar de app — sólo al cerrar la
 * pestaña a mano, que nadie hace.
 *
 * Así que el día se quedaba en su teléfono hasta que volvía a tocar algo, y
 * entonces subía todo de golpe: de ahí lo de «se pone todo verde de pronto».
 * No era que no lo hubieran marcado; era que no había llegado.
 *
 * `visibilitychange → hidden` es la señal que sí da el móvil al irse, y es la
 * última oportunidad de mandarlo. No se espera a que termine —la pestaña ya se
 * va— pero la petición sale, y si no llegara, lo que no se dio por enviado
 * vuelve a salir en el siguiente intento.
 */
function alIrseDeLaApp() {
  if (document.visibilityState !== "hidden") return;
  if (temporizador) {
    clearTimeout(temporizador);
    temporizador = null;
  }
  if (pendiente) void empujar();
}

function alVolverAlaApp() {
  if (document.visibilityState !== "visible") return;
  void repasarPlan();
  // Si algo se quedó sin guardar —se cayó el wifi en el metro—, al volver a
  // mirar el móvil se intenta otra vez sin que ella tenga que hacer nada.
  if (pendiente) void empujar();
}

/** A partir de aquí, cada cambio se sube solo. */
export function arrancarSincronizacion(perfil: Perfil): void {
  /*
   * Lo que se recuerda como «ya enviado» es de la sesión anterior: al entrar
   * otra persona —o la misma tras cerrar— hay que mandar todo de nuevo.
   */
  olvidarLoEnviado();
  yaEnviados.clear();
  if (!hayNube) return;
  pararSincronizacion();
  perfilActivo = perfil;
  escucharRegistros(perfil);

  /*
   * Lo que ya se trajo al entrar no hay que volver a pedirlo: a partir de
   * ahora sólo se pregunta por lo tocado después de este momento.
   */
  registrosAlDia();

  /*
   * Irse de la app es la última oportunidad de subir lo que falte, y le pasa a
   * cualquiera de los dos: ella montando un plan en el móvil entre consultas,
   * y la clienta marcando el desayuno antes de guardar el teléfono.
   */
  if (typeof document !== "undefined") {
    document.addEventListener("visibilitychange", alIrseDeLaApp);
  }
  /*
   * `pagehide` cubre lo que `visibilitychange` no: en iOS, salir con el gesto
   * de volver atrás puede llevarse la página sin pasar por «oculta».
   */
  if (typeof window !== "undefined") {
    window.addEventListener("pagehide", alSalirDeLaPagina);
  }

  if (perfil.rol === "cliente" && typeof document !== "undefined") {
    document.addEventListener("visibilitychange", alVolverAlaApp);
    repasoDelPlan = setInterval(() => void repasarPlan(), REPASO_DEL_PLAN_MS);
  }

  /*
   * Mientras la pestaña está al fondo no se pregunta nada, así que al volver a
   * ella hay que ponerse al día de una vez — si no, el seguimiento enseñaría
   * lo de hace una hora hasta el siguiente repaso.
   */
  if (perfil.rol === "nutricionista" && typeof document !== "undefined") {
    document.addEventListener("visibilitychange", alVolverAlSeguimiento);
  }

  desuscribir = useAppStore.subscribe(() => {
    // Lo que acaba de llegar del servidor ya está arriba: subirlo otra vez
    // sólo daría vueltas.
    if (aplicandoRemoto) return;
    programarSubida();
  });

  /**
   * Las plantillas de despensa y de día no viven en el estado de la app, así
   * que hay que escucharlas aparte. Sin esto se guardaban sólo en el navegador
   * y al volver a entrar las borraba lo que había en el servidor.
   */
  desuscribirPlantillas = observarPlantillas(programarSubida);

  // Si se cierra la pestaña con algo a medias, se intenta un último envío.
  if (typeof window !== "undefined") {
    window.addEventListener("beforeunload", alSalirDeLaPagina);
    // Y en cuanto vuelva el wifi, sin esperar al siguiente reintento.
    window.addEventListener("online", alVolverLaRed);
  }
}

function alVolverLaRed() {
  fallos = 0;
  if (pendiente) void empujar();
}

export function pararSincronizacion(): void {
  olvidarLoEnviado();
  // Lo firmado para otra persona no vale, y además caduca.
  olvidarEnlaces();
  yaEnviados.clear();
  ultimoRepaso = undefined;
  if (reintento) clearTimeout(reintento);
  reintento = null;
  subiendo = false;
  fallos = 0;
  if (temporizador) clearTimeout(temporizador);
  temporizador = null;
  desuscribir?.();
  desuscribir = null;
  desuscribirPlantillas?.();
  desuscribirPlantillas = null;
  canal?.unsubscribe();
  canal = null;
  if (repaso) clearInterval(repaso);
  repaso = null;
  if (repasoDelPlan) clearInterval(repasoDelPlan);
  repasoDelPlan = null;
  if (typeof document !== "undefined") {
    document.removeEventListener("visibilitychange", alVolverAlaApp);
    document.removeEventListener("visibilitychange", alVolverAlSeguimiento);
    document.removeEventListener("visibilitychange", alIrseDeLaApp);
  }
  perfilActivo = null;
  pendiente = false;
  if (typeof window !== "undefined") {
    window.removeEventListener("beforeunload", alSalirDeLaPagina);
    window.removeEventListener("pagehide", alSalirDeLaPagina);
    window.removeEventListener("online", alVolverLaRed);
  }
}

function alSalirDeLaPagina() {
  if (pendiente) void empujar();
}

/** Apunta que hay algo que subir y lo manda en cuanto se deje de teclear. */
function programarSubida(): void {
  pendiente = true;
  avisar("guardando");
  if (temporizador) clearTimeout(temporizador);
  temporizador = setTimeout(() => void empujar(), ESPERA_MS);
}

/**
 * LAS FOTOS QUE TODAVÍA VIVEN DENTRO DE LOS DATOS
 *
 * Las de siempre y las que se acaban de subir desde el formulario. Se pasan al
 * almacén de una en una, antes de guardar, y en los datos queda el enlace.
 *
 * Se hacen de a poco —tres por guardado— para no bloquear nada: si hay
 * cuarenta recetas viejas, se irán moviendo solas en los siguientes guardados
 * sin que ella note ninguna espera. Y si el almacén no está creado, se quedan
 * como están y la app sigue funcionando igual que hasta ahora.
 */
const FOTOS_POR_VEZ = 3;

async function pasarFotosAlAlmacen(perfil: Perfil): Promise<void> {
  if (perfil.rol !== "nutricionista") return;

  const conFoto = useAppStore
    .getState()
    .recipes.filter((r) => esDataUrl(r.foto_url))
    .slice(0, FOTOS_POR_VEZ);
  if (!conFoto.length) return;

  for (const receta of conFoto) {
    const enlace = await guardarFoto(receta.foto_url as string, perfil.nutriId, receta.id);
    // Sin enlace no se toca nada: la foto sigue donde estaba y se reintenta.
    if (enlace) useAppStore.getState().updateRecipe(receta.id, { foto_url: enlace });
  }
}

/**
 * Y LAS PERSONALES, QUE SON LAS QUE PESAN
 *
 * Las de progreso y las de antropometría son medio mega cada una y están
 * escritas dentro de los datos: son las que llenaron la base de datos y las
 * que reventaban la memoria del navegador.
 *
 * Se mueven con el mismo cuidado que las de receta: **de tres en tres por
 * guardado**, para que nadie note una espera, y **si el almacén no contesta se
 * quedan donde están** y se reintenta en el siguiente. Nunca se pierde una por
 * intentar moverla.
 *
 * Cada una la mueve quien puede escribirla: la clienta las suyas —el registro
 * del día sólo lo escribe ella, y esa regla no se toca— y la nutricionista las
 * mediciones que ella misma apuntó.
 */
/**
 * ¿QUEDA ALGUNA POR MOVER?
 *
 * Se mira antes de nada y sin esperar a nadie. La inmensa mayoría de los
 * guardados no tienen ninguna foto que mover —se marca una porción, se escribe
 * una nota— y recorrer el histórico entero en cada uno sería pagar el arrastre
 * para siempre por un trabajo que se termina una vez.
 */
function quedanFotosEnTexto(perfil: Perfil): boolean {
  const { registros, mediciones } = useAppStore.getState();

  if (perfil.rol === "cliente" && perfil.clientId) {
    return registros.some(
      (r) =>
        r.clientId === perfil.clientId &&
        (esDataUrl(r.preparacion?.foto) ||
          (!!r.medidas?.fotos &&
            Object.values(r.medidas.fotos).some((f) => esDataUrl(f)))),
    );
  }

  if (perfil.rol !== "nutricionista") return false;
  return mediciones.some(
    (m) =>
      esDataUrl(m.foto) ||
      (!!m.fotos && Object.values(m.fotos).some((f) => esDataUrl(f))),
  );
}

async function pasarFotosPersonalesAlAlmacen(perfil: Perfil): Promise<void> {
  const estado = useAppStore.getState();
  let movidas = 0;

  if (perfil.rol === "cliente" && perfil.clientId) {
    for (const r of estado.registros) {
      if (movidas >= FOTOS_POR_VEZ) break;
      if (r.clientId !== perfil.clientId) continue;

      const fotos = r.medidas?.fotos;
      if (fotos) {
        const nuevas: Record<string, string | undefined> = { ...fotos };
        let cambio = false;
        for (const angulo of ["frente", "perfil", "espalda"] as const) {
          if (movidas >= FOTOS_POR_VEZ) break;
          const foto = fotos[angulo];
          if (!esDataUrl(foto)) continue;
          const ruta = await guardarFotoPersonal(foto as string, r.clientId, `${r.fecha}-${angulo}`);
          if (ruta) {
            nuevas[angulo] = ruta;
            cambio = true;
            movidas++;
          }
        }
        if (cambio)
          useAppStore
            .getState()
            .upsertRegistro(r.clientId, r.fecha, {
              medidas: { ...r.medidas, fotos: nuevas },
            });
      }

      if (movidas < FOTOS_POR_VEZ && esDataUrl(r.preparacion?.foto)) {
        const ruta = await guardarFotoPersonal(
          r.preparacion!.foto as string,
          r.clientId,
          "primer-dia",
        );
        if (ruta) {
          useAppStore
            .getState()
            .upsertRegistro(r.clientId, r.fecha, {
              preparacion: { ...r.preparacion!, foto: ruta },
            });
          movidas++;
        }
      }
    }
    return;
  }

  if (perfil.rol !== "nutricionista") return;

  for (const m of estado.mediciones) {
    if (movidas >= FOTOS_POR_VEZ) break;
    const patch: { foto?: string; fotos?: Record<string, string | undefined> } = {};

    if (esDataUrl(m.foto)) {
      const ruta = await guardarFotoPersonal(m.foto as string, m.clientId, `${m.fecha}-toma`);
      if (ruta) {
        patch.foto = ruta;
        movidas++;
      }
    }
    if (m.fotos) {
      const nuevas: Record<string, string | undefined> = { ...m.fotos };
      let cambio = false;
      for (const angulo of ["frente", "perfil", "espalda"] as const) {
        if (movidas >= FOTOS_POR_VEZ) break;
        const foto = m.fotos[angulo];
        if (!esDataUrl(foto)) continue;
        const ruta = await guardarFotoPersonal(foto as string, m.clientId, `${m.fecha}-${angulo}`);
        if (ruta) {
          nuevas[angulo] = ruta;
          cambio = true;
          movidas++;
        }
      }
      if (cambio) patch.fotos = nuevas;
    }

    if (Object.keys(patch).length) useAppStore.getState().updateMedicion(m.id, patch);
  }
}

/**
 * UN GUARDADO CADA VEZ
 *
 * El guardado sale 1,5 segundos después de dejar de teclear, pero contra un
 * servidor dormido tarda veinte o treinta. Sin esta cerradura, escribir un
 * nombre despacio lanzaba cinco envíos a la vez, todos con los mismos datos,
 * peleándose por el mismo servidor: iban aún más lentos y bastaba con que uno
 * fallara para pintar «Sin conexión».
 *
 * Ahora se manda uno y lo que llegue mientras tanto se apunta y sale detrás.
 */
let subiendo = false;

/** Sube lo que toque según quién esté dentro. */
export async function empujar(): Promise<void> {
  const perfil = perfilActivo;
  if (!perfil || !hayNube) return;
  if (subiendo) {
    // Hay uno en camino: que lo de ahora salga cuando aquél termine.
    pendiente = true;
    return;
  }
  subiendo = true;
  pendiente = false;

  try {
    if (perfil.rol === "cliente") {
      // Primero las fotos: así lo que se guarda ya lleva rutas y no fotos.
      if (quedanFotosEnTexto(perfil)) await pasarFotosPersonalesAlAlmacen(perfil);
      const mios = useAppStore
        .getState()
        .registros.filter((r) => r.clientId === perfil.clientId);
      const nuevos = soloLosQueCambiaron(mios);
      await subirRegistros(nuevos);
      // Sólo después de que el envío entre: si falla, vuelven a salir.
      darPorEnviados(nuevos);
    } else {
      // Primero las fotos: así lo que se guarda ya lleva enlaces y no fotos.
      await pasarFotosAlAlmacen(perfil);
      if (quedanFotosEnTexto(perfil)) await pasarFotosPersonalesAlAlmacen(perfil);
      await subirTodo(perfil, fotoActual());
    }
    fallos = 0;
    subiendo = false;
    // Si mientras subía ella siguió tocando cosas, eso sale ahora.
    if (pendiente) {
      avisar("guardando");
      void empujar();
    } else {
      avisar("al-dia");
    }
  } catch (e) {
    console.error("[nube] no se pudo guardar", e);
    subiendo = false;
    pendiente = true;
    fallos++;
    avisar(comoDecirlo());
    /*
     * Y se vuelve a intentar solo. Antes, si fallaba y ella dejaba de teclear,
     * el cambio se quedaba esperando a que tocara cualquier otra cosa: el
     * aviso decía «se reintenta solo» y no era verdad.
     */
    reintentarLuego();
  }
}

/**
 * QUÉ SE LE DICE CUANDO FALLA
 *
 * Sin red es sin red: no hay nada que hacer más que esperar. Pero si hay wifi
 * y el que tarda es el servidor, decir «Sin conexión» es mentirle y mandarla a
 * reiniciar el router. Mientras se reintenta se dice eso, y sólo si tras
 * varios intentos sigue sin entrar se pone el aviso serio.
 */
const FALLOS_PARA_ALARMAR = 3;
let fallos = 0;

function hayRed(): boolean {
  return typeof navigator === "undefined" || navigator.onLine !== false;
}

function comoDecirlo(): Estado {
  if (!hayRed()) return "sin-red";
  return fallos >= FALLOS_PARA_ALARMAR ? "error" : "reintentando";
}

/**
 * Cada cuánto se reintenta. Va creciendo: si el servidor está despertando,
 * insistirle cada ocho segundos con todo el envío sólo lo entretiene más.
 */
const REINTENTO_MS = 8000;
const REINTENTO_TOPE_MS = 60_000;
let reintento: ReturnType<typeof setTimeout> | null = null;

function reintentarLuego(): void {
  if (reintento) clearTimeout(reintento);
  const espera = Math.min(REINTENTO_MS * 2 ** (fallos - 1), REINTENTO_TOPE_MS);
  reintento = setTimeout(() => {
    reintento = null;
    if (pendiente) void empujar();
  }, espera);
}
