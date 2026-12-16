import type { User } from "@supabase/supabase-js";
import { nube, puedeSerNutricionista } from "./supabase";
import { emailDeAcceso } from "./correo";
import type { Client } from "../types/client";
import type { Plan } from "../types/plan";
import type { Receta } from "../types/recipe";
import type { Alimento } from "../types/food";
import type { Medicion } from "../types/anthropometry";
import type { RegistroDia } from "../types/diary";
import type { PlantillaDespensa, PlantillaDia } from "./plantillas";
import type { PlantillaReparto } from "./repartos";
import type { Recurso } from "../types/recursos";
import type { Reto } from "../types/reto";
import type { Gasto } from "../types/finanzas";
import { publicarRetos } from "./solicitudes";

/**
 * SUBIR Y BAJAR
 *
 * La app sigue trabajando en memoria como siempre; esto sólo traduce ese
 * estado a filas y al revés.
 *
 * El reparto es el que dicta quién puede ver qué:
 *
 *   nutricionistas → lo que comparte con todos sus clientes
 *                    (recetas, catálogo de alimentos, plantillas)
 *   clientes       → una fila por persona, con su ficha, sus planes y
 *                    sus mediciones. Es lo que baja el cliente al entrar.
 *   registros      → lo que el cliente marca cada día. Es el único sitio
 *                    donde escribe él, y de aquí sale el seguimiento.
 *
 * Nadie tiene que fiarse de que la app haga lo correcto: las reglas están
 * en la base de datos (`supabase/esquema.sql`).
 */

/** Quién eres y de dónde cuelgan tus datos. */
export interface Perfil {
  rol: "nutricionista" | "cliente";
  /** Dueña de los datos: la propia nutricionista, o la del cliente. */
  nutriId: string;
  /** Sólo en clientes: qué ficha le toca. */
  clientId?: string;
  nombre: string;
  email: string;
}

/** El estado completo de la app, tal y como vive en los stores. */
export interface Foto {
  clients: Client[];
  plans: Plan[];
  recipes: Receta[];
  foods: Alimento[];
  mediciones: Medicion[];
  registros: RegistroDia[];
  plantillas: PlantillaDespensa[];
  plantillasDia: PlantillaDia[];
  /** Repartos de intercambios guardados para reutilizar. */
  plantillasReparto: PlantillaReparto[];
  /** Alimentos de clientes que ella ha descartado para el catálogo. */
  alimentosOmitidos: string[];
  /** Material de consulta: lo mismo para todas las clientas. */
  recursos: Recurso[];
  /** Grupos que empiezan el mismo día. */
  retos: Reto[];
  /** Lo que le cuesta tener la consulta abierta. */
  gastos: Gasto[];
}

/**
 * Lo que vuelve del servidor. Es la Foto, pero con las columnas nuevas
 * pudiendo faltar: mientras no estén creadas en Supabase, la fila no las trae
 * y eso NO significa que no haya nada — significa que el servidor todavía no
 * sabe de ellas y hay que quedarse con lo del navegador.
 */
export type FotoDelServidor = Omit<Foto, "recursos" | "retos" | "gastos"> & {
  recursos?: Recurso[];
  retos?: Reto[];
  gastos?: Gasto[];
};

export interface FilaCliente {
  id: string;
  nutri_id: string;
  email: string | null;
  ficha: Client;
  planes: Plan[];
  mediciones: Medicion[];
}

interface FilaRegistro {
  id: string;
  cliente_id: string;
  fecha: string;
  datos: RegistroDia;
}

// ------------------------------------------------------------------
//  QUIÉN ERES
// ------------------------------------------------------------------

/**
 * Al entrar hay que averiguar si esta persona es una nutricionista o el
 * cliente de alguien. Manda el email: si la nutricionista ya dio de alta
 * ese correo en una ficha, entra como cliente y ve su plan. Si no, es una
 * nutricionista y se le crea su espacio.
 *
 * Se comprueba en cada acceso, no sólo al registrarse: así da igual que el
 * cliente se cree la cuenta antes de que le den de alta.
 */
export async function resolverPerfil(user: User): Promise<Perfil> {
  const email = (user.email ?? "").toLowerCase();
  /*
   * Se busca por la forma canónica (ver `utils/correo.ts`): quien se dio de
   * alta como `nombre.apellido@gmail.com` y entra escribiendo
   * `nombreapellido@gmail.com` es la misma persona, y Google lo trata como la
   * misma dirección. La columna `email` de la fila se guarda ya canónica en
   * `aFilas`, así que las dos puntas comparan lo mismo.
   */
  const buscado = emailDeAcceso(email) ?? email;
  const sb = nube();

  const { data: fichas } = await sb
    .from("clientes")
    .select("id, nutri_id, ficha")
    .eq("email", buscado)
    .limit(1);

  const ficha = fichas?.[0];
  if (ficha) {
    return {
      rol: "cliente",
      nutriId: ficha.nutri_id,
      clientId: ficha.id,
      nombre: (ficha.ficha as Client)?.nombre ?? email,
      email,
    };
  }

  // No es cliente de nadie. Sólo queda que sea la dueña de la consulta; si no
  // lo es, se para aquí: nadie abre consulta por su cuenta.
  /*
   * El correo va en el error a propósito: «no estoy dada de alta» sin decir
   * con cuál se ha entrado no se puede resolver por WhatsApp. Casi siempre la
   * respuesta es que la ficha tiene otra dirección, y verlas las dos al lado
   * lo resuelve en un segundo.
   */
  if (!puedeSerNutricionista(email)) throw new Error(`SIN_ALTA:${email}`);

  const nombre = (user.user_metadata?.nombre as string) || email.split("@")[0];

  const { data: mia } = await sb
    .from("nutricionistas")
    .select("id, nombre")
    .eq("id", user.id)
    .maybeSingle();

  if (!mia) {
    // Primera vez: se crea el espacio vacío. Si dos pestañas lo intentan a
    // la vez, `upsert` deja una sola fila en lugar de reventar.
    await sb
      .from("nutricionistas")
      .upsert({ id: user.id, nombre }, { onConflict: "id" });
  }

  return {
    rol: "nutricionista",
    nutriId: user.id,
    nombre: mia?.nombre || nombre,
    email,
  };
}

// ------------------------------------------------------------------
//  TRADUCIR: DE LA APP A LAS FILAS Y AL REVÉS
// ------------------------------------------------------------------
//  Estas dos no hablan con nadie: son las que se pueden comprobar.

/** Reparte el estado plano de la app en una fila por cliente. */
export function aFilas(nutriId: string, foto: Foto): FilaCliente[] {
  return foto.clients.map((c) => ({
    id: c.id,
    nutri_id: nutriId,
    /* Canónica: es la que da acceso. La de la ficha se queda como la escribió ella. */
    email: emailDeAcceso(c.email),
    ficha: c,
    planes: foto.plans.filter((p) => p.clientId === c.id),
    mediciones: foto.mediciones.filter((m) => m.clientId === c.id),
  }));
}

/** Y al revés: de las filas al estado plano que esperan los stores. */
export function deFilas(
  filas: FilaCliente[],
): Pick<Foto, "clients" | "plans" | "mediciones"> {
  return {
    // El email manda el de la fila: es el que da acceso, y si se cambió
    // desde otro dispositivo la ficha guardada podría ir atrasada.
    clients: filas.map((f) => ({
      ...f.ficha,
      id: f.id,
      email: f.email ?? f.ficha?.email,
    })),
    plans: filas.flatMap((f) => f.planes ?? []),
    mediciones: filas.flatMap((f) => f.mediciones ?? []),
  };
}

// ------------------------------------------------------------------
//  BAJAR
// ------------------------------------------------------------------

/** Todo lo que esta persona puede ver, montado como lo espera la app. */
export async function bajar(perfil: Perfil): Promise<FotoDelServidor> {
  const sb = nube();

  const [compartido, fichas] = await Promise.all([
    /**
     * SE PIDE LA FILA ENTERA, NO COLUMNA A COLUMNA
     *
     * Pidiendo `recursos` por su nombre, una base de datos que todavía no
     * tuviera esa columna devolvía un error y con él se caía la consulta
     * completa: sin recetas, sin catálogo y sin plantillas. Todo el trabajo de
     * la nutricionista desaparecía de la pantalla por una columna que ni
     * siquiera hace falta para comer.
     *
     * Con `*` viene lo que haya. Lo que falte se queda vacío y la app sigue.
     */
    sb
      .from("nutricionistas")
      .select("*")
      .eq("id", perfil.nutriId)
      .maybeSingle(),
    perfil.rol === "cliente"
      ? sb.from("clientes").select("*").eq("id", perfil.clientId!)
      : sb.from("clientes").select("*").eq("nutri_id", perfil.nutriId),
  ]);

  /**
   * SI NO SE PUEDE LEER, NO SE FINGE QUE NO HAY NADA
   *
   * Cuando esta consulta fallaba, la app se quedaba con la respuesta vacía y la
   * trataba igual que una cuenta recién estrenada: recetas de ejemplo, catálogo
   * de fábrica y las plantillas borradas. Un error de una columna acababa
   * pareciendo que el trabajo de meses no existía.
   *
   * Fallar en alto es lo correcto: quien llama se queda con lo que ya tenía en
   * el navegador y enseña que no se ha podido guardar.
   */
  if (compartido.error)
    throw new Error(`No se pudo leer la consulta: ${compartido.error.message}`);
  if (fichas.error)
    throw new Error(
      `No se pudieron leer los clientes: ${fichas.error.message}`,
    );

  const filas = (fichas.data ?? []) as FilaCliente[];
  const ids = filas.map((f) => f.id);

  const registros: RegistroDia[] = [];
  if (ids.length) {
    const { data } = await sb
      .from("registros")
      .select("*")
      .in("cliente_id", ids);
    for (const r of (data ?? []) as FilaRegistro[]) registros.push(r.datos);
  }

  const plantillas = (compartido.data?.plantillas ?? {}) as {
    comidas?: PlantillaDespensa[];
    dias?: PlantillaDia[];
    repartos?: PlantillaReparto[];
    omitidos?: string[];
  };

  return {
    ...deFilas(filas),
    registros,
    recipes: (compartido.data?.recetas ?? []) as Receta[],
    foods: (compartido.data?.alimentos ?? []) as Alimento[],
    plantillas: plantillas.comidas ?? [],
    plantillasDia: plantillas.dias ?? [],
    plantillasReparto: plantillas.repartos ?? [],
    alimentosOmitidos: plantillas.omitidos ?? [],
    /**
     * COLUMNA QUE NO EXISTE NO ES «NO TIENES NADA»
     *
     * Mientras la columna no esté creada en Supabase, la fila que vuelve no
     * trae la clave. Dándolo por una lista vacía se borraba lo que había en el
     * navegador: se creaba un reto, se subía —el envío se guarda sin esa
     * columna, que para eso es tolerante—, y al recargar volvía sin retos y se
     * llevaba por delante el que se acababa de crear.
     *
     * Devolviendo `undefined` se distingue una cosa de la otra, y quien lo
     * recibe se queda con lo suyo.
     */
    recursos: leerColumna<Recurso>(compartido.data, "recursos"),
    retos: leerColumna<Reto>(compartido.data, "retos"),
    gastos: leerColumna<Gasto>(compartido.data, "gastos"),
  };
}

/** La lista de esa columna, o `undefined` si el servidor no la tiene todavía. */
function leerColumna<T>(
  fila: Record<string, unknown> | null | undefined,
  columna: string,
): T[] | undefined {
  if (!fila || !(columna in fila)) return undefined;
  return (fila[columna] ?? []) as T[];
}

// ------------------------------------------------------------------
//  SUBIR
// ------------------------------------------------------------------

/**
 * La nutricionista sube todo lo suyo. Se manda entero en vez de ir
 * apuntando qué cambió: son unos pocos kilobytes y evita que un fallo de
 * red deje mitad de un plan arriba y mitad abajo.
 */
/**
 * LO ÚLTIMO QUE SE ENVIÓ, PARA NO REPETIRLO
 *
 * La app guarda sola cada vez que se deja de teclear, y antes cada guardado
 * mandaba TODO: el banco de recetas con sus fotos dentro, el catálogo, las
 * plantillas y la ficha de cada clienta. Cambiar un gramo de una receta
 * reenviaba varios megas de fotos, y dar de alta a alguien reenviaba también
 * las de todas las demás. De ahí que fuera lento.
 *
 * Ahora se recuerda lo enviado y se salta lo que no ha cambiado. Es una copia
 * del texto, no un truco raro: si algo se toca, su texto cambia y se manda.
 */
const enviado = new Map<string, string>();

/** Se olvida al cambiar de cuenta: lo de una nutricionista no vale para otra. */
export function olvidarLoEnviado(): void {
  enviado.clear();
}

/**
 * ¿Ha cambiado desde la última vez? Si no, no hace falta enviarlo.
 *
 * Apuntar que se ha enviado se hace DESPUÉS, y sólo si el servidor dijo que
 * sí: si se apuntara antes y el envío fallara, el siguiente guardado se lo
 * saltaría por «ya enviado» y ese cambio se perdería para siempre.
 */
function cambio(clave: string, valor: unknown): { hayQue: boolean; hecho: () => void } {
  const texto = JSON.stringify(valor);
  if (enviado.get(clave) === texto) return { hayQue: false, hecho: () => {} };
  return { hayQue: true, hecho: () => enviado.set(clave, texto) };
}

export async function subirTodo(perfil: Perfil, foto: Foto): Promise<void> {
  if (perfil.rol !== "nutricionista") return;
  const sb = nube();

  const suyo = {
    id: perfil.nutriId,
    nombre: perfil.nombre,
    recetas: foto.recipes,
    alimentos: foto.foods,
    /**
     * Los tres tipos de plantilla van en la misma columna: es un jsonb, así que
     * añadir una clase nueva no pide tocar la base de datos.
     */
    plantillas: {
      comidas: foto.plantillas,
      dias: foto.plantillasDia,
      repartos: foto.plantillasReparto,
      omitidos: foto.alimentosOmitidos,
    },
    actualizado: new Date().toISOString(),
  };

  /**
   * COLUMNAS QUE PUEDE QUE NO EXISTAN TODAVÍA
   *
   * Cada cosa nueva que se guarda —los recursos, los retos— necesita una
   * columna que hay que crear a mano en Supabase. Mientras no esté, el envío
   * entero fallaba y no se guardaba NADA: ni las recetas, ni los planes.
   *
   * Se intenta con todo y, si el servidor se queja, se van quitando de la más
   * nueva a la más vieja hasta que entre. Que falte la guía de raciones no
   * puede impedir que se guarde un plan.
   */
  const extras: [string, unknown][] = [
    ["recursos", foto.recursos],
    ["retos", foto.retos],
    ["gastos", foto.gastos],
  ];

  const loSuyo = cambio("nutri", [
    suyo.nombre,
    foto.recipes,
    foto.foods,
    suyo.plantillas,
    foto.recursos,
    foto.retos,
    foto.gastos,
  ]);

  for (let cuantos = loSuyo.hayQue ? extras.length : -1; cuantos >= 0; cuantos--) {
    const fila = { ...suyo, ...Object.fromEntries(extras.slice(0, cuantos)) };
    const { error } = await sb
      .from("nutricionistas")
      .upsert(fila, { onConflict: "id" });
    if (!error) {
      loSuyo.hecho();
      break;
    }
    if (cuantos === 0) throw new Error(`No se pudo guardar: ${error.message}`);
    console.warn(
      `[nube] falta la columna «${extras[cuantos - 1][0]}»; se reintenta sin ella`,
      error.message,
    );
  }

  /**
   * Los retos se publican aparte, con lo mínimo para que el enlace público
   * funcione: nombre, fecha y días. Ni participantes, ni recetas, ni nada de
   * nadie.
   */
  await publicarRetos(perfil.nutriId, foto.retos);

  /**
   * Y de las fichas, sólo las que se hayan tocado. Con veinte clientas, subir
   * las veinte por cambiar una era mandar veinte veces lo mismo.
   */
  const cambiadas = aFilas(perfil.nutriId, foto)
    .map((f) => ({ fila: f, marca: cambio(`cliente:${f.id}`, f) }))
    .filter((x) => x.marca.hayQue);

  if (cambiadas.length) {
    const { error } = await sb.from("clientes").upsert(
      cambiadas.map((x) => ({ ...x.fila, actualizado: new Date().toISOString() })),
      { onConflict: "id" },
    );
    if (error) throw new Error(`No se pudieron guardar las fichas: ${error.message}`);
    for (const x of cambiadas) x.marca.hecho();
  }

  // Lo que ya no está en la app se va también del servidor: si no, un
  // cliente borrado seguiría entrando en su plan desde su móvil.
  const vivos = foto.clients.map((c) => c.id);
  const sobran = sb.from("clientes").delete().eq("nutri_id", perfil.nutriId);
  await (vivos.length
    ? sobran.not("id", "in", `(${vivos.map(comillas).join(",")})`)
    : sobran);

  /**
   * LOS REGISTROS NO SE SUBEN DESDE AQUÍ
   *
   * Antes se subían con todo lo demás, y eso borraba datos: la nutricionista
   * baja los registros una vez al entrar, la clienta marca sus comidas
   * después, y en cuanto la nutricionista guardaba cualquier cosa su copia
   * vieja pisaba lo que la clienta acababa de marcar.
   *
   * El registro es del cliente y sólo lo escribe él. Aquí no se toca.
   */
}

/**
 * SÓLO SU FICHA Y SUS PLANES
 *
 * Lo que el cliente vuelve a leer cada poco para enterarse de que la
 * nutricionista le ha cambiado algo. **No trae los registros**: los del
 * servidor pueden ir por detrás de lo que acaba de marcar en el móvil, y
 * traerlos aquí le borraría el día.
 */
export async function bajarPlanDelCliente(
  perfil: Perfil,
): Promise<Pick<Foto, "clients" | "plans"> | undefined> {
  if (perfil.rol !== "cliente" || !perfil.clientId) return undefined;

  /*
   * SIN `select("*")`, Y SÓLO SI HA CAMBIADO
   *
   * Traía la fila entera cada cinco minutos —y cada treinta segundos mientras
   * esperaba plan—: todas sus planificaciones y todas sus mediciones, con las
   * fotos de antropometría metidas dentro. Y las mediciones se tiraban aquí
   * mismo, porque de esta consulta sólo se usan la ficha y los planes.
   *
   * Primero se pregunta la fecha del último cambio, que son unos pocos bytes.
   * Si no se ha tocado nada desde la última vez —que es casi siempre— ahí
   * acaba la consulta.
   */
  const sb = nube();
  const { data: sello } = await sb
    .from("clientes")
    .select("actualizado")
    .eq("id", perfil.clientId)
    .maybeSingle();

  const cuando = (sello as { actualizado?: string } | null)?.actualizado;
  if (cuando && cuando === ultimoPlanVisto) return undefined;

  const { data, error } = await sb
    .from("clientes")
    .select("id, nutri_id, email, ficha, planes")
    .eq("id", perfil.clientId)
    .maybeSingle();

  if (error || !data) return undefined;
  ultimoPlanVisto = cuando;
  // `mediciones` no se pide: las escribe la nutricionista y aquí no se leen.
  const fila = {
    ...(data as Omit<FilaCliente, "mediciones">),
    mediciones: [],
  } satisfies FilaCliente;
  const { clients, plans } = deFilas([fila]);
  return { clients, plans };
}

/** La última versión de su ficha que ya se ha leído. */
let ultimoPlanVisto: string | undefined;

/** Al cambiar de sesión, lo leído antes no vale. */
export function olvidarElPlanLeido(): void {
  ultimoPlanVisto = undefined;
}

/**
 * SÓLO LOS REGISTROS, Y SÓLO LOS QUE HAN CAMBIADO
 *
 * Es la consulta del seguimiento en vivo, así que se repite cada poco y tiene
 * que ser barata. **No lo era**: traía el registro entero de todas las
 * clientas, de todas las fechas, cada veinte segundos — con cuarenta fichas y
 * medio año de histórico son unos catorce megas por consulta, y encima las
 * fotos de progreso viajan dentro. Eso solo se come la cuota del mes en un día.
 *
 * Con `desde` se piden únicamente las filas tocadas después de la última vez,
 * que en un rato tranquilo son **cero**. El histórico completo sigue bajando
 * una vez al entrar (`bajar`), que es donde tiene sentido traerlo: la racha,
 * las comidas fuera del mes y los check-ins se leen de ahí y no se enteran de
 * este cambio.
 */
export async function bajarRegistros(
  perfil: Perfil,
  desde?: string,
): Promise<RegistroDia[]> {
  const sb = nube();

  const { data: fichas } =
    perfil.rol === "cliente"
      ? await sb.from("clientes").select("id").eq("id", perfil.clientId!)
      : await sb.from("clientes").select("id").eq("nutri_id", perfil.nutriId);

  const ids = (fichas ?? []).map((f) => (f as { id: string }).id);
  if (!ids.length) return [];

  let q = sb.from("registros").select("datos").in("cliente_id", ids);
  if (desde) q = q.gt("actualizado", desde);

  const { data } = await q;
  return (data ?? []).map((r) => (r as { datos: RegistroDia }).datos);
}

/** Lo que el cliente marca. Es lo único que escribe él. */
export async function subirRegistros(registros: RegistroDia[]): Promise<void> {
  if (!registros.length) return;
  await nube()
    .from("registros")
    .upsert(
      registros.map((r) => ({
        id: r.id,
        cliente_id: r.clientId,
        fecha: r.fecha,
        datos: r,
        actualizado: new Date().toISOString(),
      })),
      { onConflict: "cliente_id,fecha" },
    );
}

/** Los ids son nuestros (cl_xxxx), pero se citan igual por costumbre. */
function comillas(id: string): string {
  return `"${id.replace(/"/g, "")}"`;
}
