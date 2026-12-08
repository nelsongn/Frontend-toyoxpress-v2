"use client";

import { useEffect, useRef, useState, type FormEvent, type KeyboardEvent } from "react";
import { usePathname } from "next/navigation";
import { BookMarked, Eye, FileSpreadsheet, History, Loader2, Maximize2, Minimize2, Plus, Send, Sparkles, Square, X } from "lucide-react";
import axios from "axios";
import { api } from "@/lib/api";
import { cn } from "@/lib/utils";
import { useAuthStore } from "@/lib/store/useAuthStore";
import { ordenarContexto, useContexto } from "@/lib/store/useContextoAsistente";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { EstadoCuenta } from "@/components/analisis/EstadoCuentaCliente";
import { FacturaModal, FichaRepuestoModal } from "@/components/analisis/FacturaYRepuesto";
import { TextoMarkdown, type TipoEnlace } from "./TextoMarkdown";
import { exportarExcel, hojasDeRespuesta } from "./exportarExcel";
import { HistorialAsistente } from "./HistorialAsistente";
import { ResumenDelDia } from "./ResumenDelDia";
import { MemoriaAsistente } from "./MemoriaAsistente";
import { BotonDictado } from "./BotonDictado";

/**
 * Asistente de Análisis (versión 1: solo consulta). Botón flotante abajo a la derecha que abre un
 * panel lateral para preguntar en lenguaje natural sobre ventas, inventario, cobranza, caja y compras.
 * Solo lo ve quien tiene "Acceso a Análisis"; el backend vuelve a validar el permiso.
 */

type Mensaje = { rol: "usuario" | "asistente"; texto: string; herramientas?: string[]; error?: boolean };

const NOMBRES_HERRAMIENTA: Record<string, string> = {
    estado_datos: "Estado de los datos",
    resumen_ventas: "Ventas",
    inventario: "Inventario",
    cobranza: "Cobranza",
    por_cobrar_vendedores: "Por cobrar por vendedor",
    caja: "Caja",
    planificador_compras: "Planificador de compras",
    pedidos_en_camino: "Pedidos en camino",
    liquidacion: "Liquidación",
    buscar_clientes: "Buscar clientes",
    estado_cuenta_cliente: "Estado de cuenta",
    factura: "Factura",
    buscar_repuestos: "Buscar repuestos",
    ficha_repuesto: "Ficha del repuesto",
    movimientos_repuesto: "Movimientos del repuesto",
    consulta_sql: "Consulta a la base",
};

const PAGINAS: { prefijo: string; nombre: string; sugerencias: string[] }[] = [
    {
        prefijo: "/analisis", nombre: "Análisis", sugerencias: [
            "¿Cómo van las ventas de este mes contra el mes anterior?",
            "¿Qué clientes deben más y desde cuándo?",
            "¿Qué repuestos clave están agotados y a quién se los pido?",
        ],
    },
    {
        prefijo: "/productos", nombre: "Productos", sugerencias: [
            "¿Cuáles fueron los 10 repuestos más vendidos en los últimos 3 meses?",
            "¿Qué repuestos tienen dinero parado sin venderse?",
            "¿Cuántos filtros de aceite tenemos en stock?",
        ],
    },
    {
        prefijo: "/clientes", nombre: "Clientes", sugerencias: [
            "¿Qué clientes compraban seguido y dejaron de comprar en los últimos 3 meses?",
            "¿Quiénes son los 10 mejores clientes del año?",
        ],
    },
    {
        prefijo: "/pedidos", nombre: "Pedidos", sugerencias: [
            "¿Cuántos pedidos de la app se hicieron esta semana y cuántos quedaron con error?",
            "¿Qué vendedor vendió más este mes?",
        ],
    },
    {
        prefijo: "/movimientos", nombre: "Movimientos", sugerencias: [
            "¿Cuánto entró y salió de caja este mes, por cuenta?",
            "¿Cuáles fueron los egresos más grandes del mes?",
        ],
    },
    {
        prefijo: "/cuentas", nombre: "Cuentas", sugerencias: [
            "¿Cuál es el saldo de cada cuenta?",
            "¿Cuánto entró y salió de caja este mes, por cuenta?",
        ],
    },
];

const SUGERENCIAS_GENERALES = [
    "¿Cómo van las ventas de este mes contra el mes anterior?",
    "¿Qué clientes tienen deuda vencida de más de 30 días?",
    "¿Qué repuestos clave están agotados?",
];

// Preguntas sugeridas cuando hay algo abierto en pantalla (la más específica gana)
const SUGERENCIAS_CONTEXTO: Record<string, string[]> = {
    repuesto: ["¿Cuánto se vendió de este repuesto en el año y cuándo hay que reponerlo?", "¿Quiénes son los clientes que más lo compran?"],
    "movimientos-repuesto": ["¿Por qué bajó tanto el stock de este repuesto?", "¿Cuánto se vendió de este repuesto en el año y cuándo hay que reponerlo?"],
    factura: ["¿Qué margen dejó esta factura?", "¿Esta factura ya está pagada?"],
    cliente: ["¿Cuánto debe este cliente y qué tiene vencido?", "¿Qué le compra más este cliente y cómo van sus compras este año?"],
    "venta-cliente": ["¿Cuánto debe este cliente y qué tiene vencido?", "¿Qué le compra más este cliente?"],
    movimiento: ["¿Hay otros movimientos parecidos a este en el mes?"],
    planificador: ["¿Por qué conviene este pedido y qué repuestos son los más urgentes?"],
};

/** Guarda la conversación en la pestaña del navegador: no se pierde al recargar (sí al cerrar la pestaña). */
const CLAVE_GUARDADO = (usuario: string | null) => `toyoxpress-asistente:${usuario ?? ""}`;

/** Aviso mientras consulta: "Consultando cobranza…" */
const avisoHerramienta = (nombre: string) => `Consultando ${(NOMBRES_HERRAMIENTA[nombre] ?? "los datos").toLowerCase()}…`;

type Respuesta = { respuesta: string; herramientas?: string[]; conversacionId?: number | null };
type EnVivo = { texto: string; herramientas: string[]; aviso: string; escribiendo: boolean };

/** Error que no amerita volver a intentar por la vía sin streaming (ya respondió el servidor). */
class ErrorRespuesta extends Error { }

/**
 * Pregunta por /asistente/preguntar-en-vivo (eventos del servidor) e informa cada paso.
 * Devuelve null si el servidor no tiene esa ruta o la red falló antes del primer evento: entonces se usa /preguntar.
 */
async function preguntarEnVivo(cuerpo: object, senal: AbortSignal, alEvento: (evento: string, datos: Record<string, unknown>) => void): Promise<Respuesta | null> {
    let r: Response;
    try {
        r = await fetch(`${api.defaults.baseURL}/asistente/preguntar-en-vivo`, {
            method: "POST",
            headers: { "Content-Type": "application/json", Authorization: `Bearer ${useAuthStore.getState().token ?? ""}`, Accept: "text/event-stream" },
            body: JSON.stringify(cuerpo),
            signal: senal,
        });
    } catch (e) {
        if (senal.aborted) throw e;
        return null;
    }
    if (r.status === 401) {
        useAuthStore.getState().logout();
        window.location.href = "/login";
        throw new ErrorRespuesta("Tu sesión expiró.");
    }
    if (r.status === 404) return null;
    if (!r.ok || !r.body) {
        const datos = await r.json().catch(() => null) as { message?: string } | null;
        throw new ErrorRespuesta(datos?.message ?? "El asistente no pudo responder. Intenta de nuevo.");
    }

    const lector = r.body.getReader();
    const decodificador = new TextDecoder();
    let pendiente = "";
    let final: Respuesta | null = null;
    for (; ;) {
        const { done, value } = await lector.read();
        if (done) break;
        pendiente += decodificador.decode(value, { stream: true });
        let corte: number;
        while ((corte = pendiente.indexOf("\n\n")) >= 0) {
            const bloque = pendiente.slice(0, corte);
            pendiente = pendiente.slice(corte + 2);
            let evento = "message";
            let datos = "";
            for (const linea of bloque.split("\n")) {
                if (linea.startsWith("event:")) evento = linea.slice(6).trim();
                else if (linea.startsWith("data:")) datos += linea.slice(5).trim();
            }
            if (!datos) continue; // latido
            const json = JSON.parse(datos) as Record<string, unknown>;
            if (evento === "error") throw new ErrorRespuesta(String(json.message ?? "El asistente no pudo responder."));
            if (evento === "fin") final = json as unknown as Respuesta;
            else alEvento(evento, json);
        }
    }
    if (!final) throw new ErrorRespuesta("Se cortó la conexión con el asistente. Intenta de nuevo.");
    return final;
}

/** Fecha local AAAA-MM-DD (respaldo si el servidor no informa la fecha de los datos). */
const hoyLocal = () => {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};

/** Fichas con las consultas que hizo el asistente */
function Consultas({ herramientas }: { herramientas?: string[] }) {
    if (!herramientas?.length) return null;
    return (
        <div className="flex flex-wrap gap-1.5 text-[11px] text-muted-foreground">
            <span className="py-0.5">Consultó:</span>
            {[...new Set(herramientas)].map((h) => (
                <span key={h} className="rounded-md bg-muted px-2 py-0.5">{NOMBRES_HERRAMIENTA[h] ?? h}</span>
            ))}
        </div>
    );
}

function paginaActual(pathname: string) {
    if (pathname === "/") return { nombre: "Dashboard", sugerencias: SUGERENCIAS_GENERALES };
    return PAGINAS.find((p) => pathname.startsWith(p.prefijo)) ?? { nombre: "", sugerencias: SUGERENCIAS_GENERALES };
}

export function AsistenteFlotante() {
    const pathname = usePathname();
    const [abierto, setAbierto] = useState(false);
    const [ampliado, setAmpliado] = useState(false);
    const [mensajes, setMensajes] = useState<Mensaje[]>([]);
    const [texto, setTexto] = useState("");
    // Aviso del dictado por voz (escuchando o un error); reemplaza la nota de abajo de la caja
    const [avisoDictado, setAvisoDictado] = useState<string | null>(null);
    const [cargando, setCargando] = useState(false);
    const [estado, setEstado] = useState<{ disponible: boolean; historial: boolean; memoria: boolean; puedeEnsenar: boolean; hoy: string | null } | null>(null);
    // Respuesta que va llegando (texto y consultas) y el control para detenerla
    const [enVivo, setEnVivo] = useState<EnVivo | null>(null);
    const detenerRef = useRef<AbortController | null>(null);
    // Cliente, factura o repuesto abierto desde un enlace de la respuesta
    const [enlace, setEnlace] = useState<{ tipo: TipoEnlace; valor: string } | null>(null);
    // Conversación guardada en el historial del servidor (null = nueva o sin historial)
    const [conversacionId, setConversacionId] = useState<number | null>(null);
    const [vista, setVista] = useState<"chat" | "historial" | "memoria">("chat");
    const finRef = useRef<HTMLDivElement>(null);
    const entradaRef = useRef<HTMLTextAreaElement>(null);
    const ventanaRef = useRef<HTMLElement>(null);
    const botonRef = useRef<HTMLButtonElement>(null);
    const pagina = paginaActual(pathname);
    const usuario = useAuthStore((s) => s.name);
    const entradas = useContexto((s) => s.entradas);
    const contexto = ordenarContexto(entradas);
    const especifica = [...contexto].reverse().find((e) => SUGERENCIAS_CONTEXTO[e.clave]);
    const sugerencias = especifica ? SUGERENCIAS_CONTEXTO[especifica.clave] : pagina.sugerencias;
    const viendo = [pagina.nombre, ...contexto.map((e) => e.etiqueta)].filter(Boolean);
    // Lo que va al asistente: la sección y, debajo, cada cosa abierta con sus datos (ids, filtros)
    const enPantalla = [
        pagina.nombre ? `${pagina.nombre} (${pathname})` : pathname,
        ...contexto.map((e) => `- ${e.etiqueta}${e.detalle ? ` (${e.detalle})` : ""}`),
    ].join("\n");

    // Recupera la conversación (y si la ventana estaba abierta) al recargar la página
    const [recuperado, setRecuperado] = useState(false);
    useEffect(() => {
        try {
            const guardado = JSON.parse(sessionStorage.getItem(CLAVE_GUARDADO(usuario)) ?? "null");
            if (guardado && Array.isArray(guardado.mensajes)) {
                setMensajes(guardado.mensajes);
                setAbierto(!!guardado.abierto);
                setConversacionId(typeof guardado.conversacionId === "number" ? guardado.conversacionId : null);
            }
        } catch { /* guardado dañado: se empieza de cero */ }
        setRecuperado(true);
    }, [usuario]);
    useEffect(() => {
        if (!recuperado) return;
        try {
            sessionStorage.setItem(CLAVE_GUARDADO(usuario), JSON.stringify({ mensajes: mensajes.slice(-40), abierto, conversacionId }));
        } catch { /* sin espacio: no se guarda */ }
    }, [mensajes, abierto, conversacionId, usuario, recuperado]);

    // Al abrir por primera vez se consulta si el asistente está activado en el servidor
    useEffect(() => {
        if (!abierto || estado) return;
        api.get("/asistente/estado")
            .then((r) => setEstado({ disponible: !!r.data?.disponible, historial: !!r.data?.historial, memoria: !!r.data?.memoria, puedeEnsenar: !!r.data?.puedeEnsenar, hoy: r.data?.hoy ?? null }))
            .catch(() => setEstado({ disponible: false, historial: false, memoria: false, puedeEnsenar: false, hoy: null }));
    }, [abierto, estado]);

    useEffect(() => {
        finRef.current?.scrollIntoView({ behavior: enVivo ? "auto" : "smooth", block: "end" });
    }, [mensajes, cargando, enVivo]);

    // Si se desmonta (cierre de sesión, recarga) con una pregunta en curso, se corta
    useEffect(() => () => detenerRef.current?.abort(), []);

    // Esc cierra el panel. Si se pulsa dentro del asistente no llega a la factura o ficha abierta detrás.
    useEffect(() => {
        if (!abierto) return;
        const alPresionar = (e: globalThis.KeyboardEvent) => {
            // Con una factura o ficha abierta desde un enlace, Esc cierra esa ventana y no el asistente
            if (e.key !== "Escape" || enlace) return;
            if (e.target instanceof Node && ventanaRef.current?.contains(e.target)) e.stopPropagation();
            setAbierto(false);
            setAmpliado(false);
        };
        window.addEventListener("keydown", alPresionar, true);
        return () => window.removeEventListener("keydown", alPresionar, true);
    }, [abierto, enlace]);

    // Con una factura, ficha u otro diálogo abierto (Radix, modal), el diálogo atrapa el foco y se cierra
    // con cualquier clic fuera. Para poder preguntar por "esta factura", lo que pasa dentro del asistente
    // no le llega al documento, donde el diálogo escucha: clics, foco y rueda del ratón.
    useEffect(() => {
        // Abierto: la ventana; cerrado: el botón flotante (también tiene que poder usarse sobre un diálogo)
        const ventana: HTMLElement | null = abierto ? ventanaRef.current : botonRef.current;
        if (!ventana) return;
        const cortar = (e: Event) => e.stopPropagation();
        const tipos = ["pointerdown", "mousedown", "touchstart", "focusin", "wheel", "touchmove"] as const;
        tipos.forEach((t) => ventana.addEventListener(t, cortar));
        // El foco que sale del diálogo hacia el asistente se corta antes de que el diálogo lo devuelva
        const alSalirFoco = (e: FocusEvent) => {
            if (e.relatedTarget instanceof Node && ventana.contains(e.relatedTarget)) e.stopPropagation();
        };
        document.addEventListener("focusout", alSalirFoco, true);
        return () => {
            tipos.forEach((t) => ventana.removeEventListener(t, cortar));
            document.removeEventListener("focusout", alSalirFoco, true);
        };
    }, [abierto]);

    // Va después del efecto anterior: si hay un diálogo abierto, el foco solo se queda en la caja con ese corte puesto
    useEffect(() => {
        if (abierto && vista === "chat") entradaRef.current?.focus();
    }, [abierto, vista]);

    const enviar = async (pregunta: string) => {
        const limpia = pregunta.trim();
        if (!limpia || cargando) return;
        const conversacion: Mensaje[] = [...mensajes, { rol: "usuario", texto: limpia }];
        setMensajes(conversacion);
        setTexto("");
        setCargando(true);
        const cuerpo = {
            mensajes: conversacion.filter((m) => !m.error).map((m) => ({ rol: m.rol, texto: m.texto })),
            pagina: enPantalla,
            conversacionId,
        };
        const detener = new AbortController();
        detenerRef.current = detener;
        // Tope de espera por si el servidor no contesta (el servidor corta a los 150 s)
        const tope = setTimeout(() => detener.abort("tiempo"), 175_000);
        setEnVivo({ texto: "", herramientas: [], aviso: "Pensando…", escribiendo: false });
        try {
            let r = await preguntarEnVivo(cuerpo, detener.signal, (evento, datos) => {
                setEnVivo((v) => {
                    if (!v) return v;
                    if (evento === "herramienta") {
                        const nombre = String(datos.nombre ?? "");
                        return { ...v, herramientas: [...v.herramientas, nombre], aviso: avisoHerramienta(nombre), escribiendo: false };
                    }
                    if (evento === "texto") return { ...v, texto: v.texto + String(datos.delta ?? ""), escribiendo: true };
                    // Nueva vuelta tras consultar: lo escrito antes ("voy a revisar…") era un preámbulo
                    if (evento === "vuelta") return { ...v, texto: "", aviso: v.herramientas.length ? "Analizando…" : v.aviso, escribiendo: false };
                    return v;
                });
            });
            // Servidor sin respuesta en vivo (o la red falló antes de empezar): se pregunta de la forma anterior
            if (!r) r = (await api.post("/asistente/preguntar", cuerpo, { timeout: 170_000, signal: detener.signal })).data as Respuesta;
            setMensajes((prev) => [...prev, { rol: "asistente", texto: r.respuesta, herramientas: r.herramientas }]);
            if (typeof r.conversacionId === "number") setConversacionId(r.conversacionId);
        } catch (e) {
            let mensaje: string;
            if (detener.signal.aborted) {
                mensaje = detener.signal.reason === "tiempo"
                    ? "La pregunta tardó demasiado. Prueba con algo más acotado."
                    : "Detuviste la respuesta.";
            } else if (e instanceof ErrorRespuesta) {
                mensaje = e.message;
            } else if (axios.isAxiosError(e)) {
                mensaje = (e.response?.data as { message?: string } | undefined)?.message
                    ?? (e.code === "ECONNABORTED" ? "La pregunta tardó demasiado. Prueba con algo más acotado." : "No se pudo conectar con el asistente.");
            } else {
                mensaje = "Se cortó la conexión con el asistente. Intenta de nuevo.";
            }
            setMensajes((prev) => [...prev, { rol: "asistente", texto: mensaje, error: true }]);
        } finally {
            clearTimeout(tope);
            detenerRef.current = null;
            setEnVivo(null);
            setCargando(false);
        }
    };

    const abrirEnlace = (tipo: TipoEnlace, valor: string) => setEnlace({ tipo, valor });

    const nuevaConversacion = () => {
        setMensajes([]);
        setConversacionId(null);
        setTexto("");
        setVista("chat");
        entradaRef.current?.focus();
    };

    const abrirConversacion = async (id: number) => {
        const r = await api.get(`/asistente/conversaciones/${id}`);
        const guardados: Mensaje[] = (r.data.mensajes ?? []).map((m: Mensaje) => ({ rol: m.rol, texto: m.texto, herramientas: m.herramientas }));
        setMensajes(guardados);
        setConversacionId(id);
        setTexto("");
        setVista("chat");
    };

    // Si se borra la conversación que está abierta, la ventana queda en una nueva
    const alBorrar = (ids: number[] | "todas") => {
        if (conversacionId !== null && (ids === "todas" || ids.includes(conversacionId))) {
            setMensajes([]);
            setConversacionId(null);
        }
    };

    const alEnviar = (e: FormEvent) => {
        e.preventDefault();
        enviar(texto);
    };

    const alTeclear = (e: KeyboardEvent<HTMLTextAreaElement>) => {
        if (e.key === "Enter" && !e.shiftKey) {
            e.preventDefault();
            enviar(texto);
        }
    };

    if (!abierto) {
        return (
            <button
                ref={botonRef}
                type="button"
                onClick={() => setAbierto(true)}
                aria-label="Abrir asistente"
                className="pointer-events-auto fixed bottom-5 right-5 z-40 flex h-12 xl:z-[60] items-center gap-2 rounded-full bg-primary pl-3.5 pr-4 text-sm font-semibold text-primary-foreground shadow-lg shadow-primary/30 transition hover:brightness-110 md:bottom-7 md:right-7 md:h-14 md:pl-4 md:pr-5 md:text-[15px] print:hidden"
            >
                <Sparkles className="h-5 w-5" aria-hidden="true" />
                Preguntar
            </button>
        );
    }

    const desactivado = estado !== null && !estado.disponible;

    return (
        <>
            {ampliado && !enlace && <div className="fixed inset-0 z-[55] bg-black/30" onClick={() => setAmpliado(false)} aria-hidden="true" />}
            <aside
                ref={ventanaRef}
                aria-label="Asistente"
                className={cn(
                    // pointer-events-auto: con un diálogo abierto, Radix desactiva los clics en el resto de la página
                    // Con una factura o ficha abierta desde un enlace, queda debajo de esa ventana (z-50)
                    "pointer-events-auto fixed flex flex-col overflow-hidden border-border bg-background text-foreground shadow-2xl print:hidden",
                    enlace ? "z-40" : "z-[60]",
                    ampliado
                        ? "inset-0 md:inset-x-[8%] md:inset-y-6 md:rounded-xl md:border"
                        // Ventana flotante abajo a la derecha (donde está el botón); en el teléfono, pantalla completa
                        : "inset-0 sm:inset-auto sm:bottom-5 sm:right-5 sm:h-[min(620px,calc(100dvh-2.5rem))] sm:w-[420px] sm:rounded-2xl sm:border md:bottom-7 md:right-7 md:h-[min(620px,calc(100dvh-3.5rem))] sm:origin-bottom-right sm:animate-in sm:fade-in sm:zoom-in-95 sm:duration-150",
                )}
            >
                <div className="flex items-center gap-1 border-b border-border py-2 pl-4 pr-2">
                    <div className="mr-1 flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-primary/10 text-primary" aria-hidden="true">
                        <Sparkles className="h-4 w-4" />
                    </div>
                    <h2 className="flex-1 text-base font-semibold">Asistente</h2>
                    {estado?.historial && (
                        <button type="button" aria-label="Historial de conversaciones" title="Historial" disabled={cargando}
                            aria-pressed={vista === "historial"}
                            onClick={() => setVista((v) => (v === "historial" ? "chat" : "historial"))}
                            className={cn("flex h-10 w-10 items-center justify-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground disabled:opacity-50",
                                vista === "historial" && "bg-muted text-foreground")}>
                            <History className="h-[18px] w-[18px]" />
                        </button>
                    )}
                    {estado?.memoria && (
                        <button type="button" aria-label="Memoria del negocio" title="Memoria del negocio" disabled={cargando}
                            aria-pressed={vista === "memoria"}
                            onClick={() => setVista((v) => (v === "memoria" ? "chat" : "memoria"))}
                            className={cn("flex h-10 w-10 items-center justify-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground disabled:opacity-50",
                                vista === "memoria" && "bg-muted text-foreground")}>
                            <BookMarked className="h-[18px] w-[18px]" />
                        </button>
                    )}
                    <button type="button" aria-label="Nueva conversación" title="Nueva conversación" disabled={cargando}
                        onClick={nuevaConversacion}
                        className="flex h-10 w-10 items-center justify-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground disabled:opacity-50">
                        <Plus className="h-[18px] w-[18px]" />
                    </button>
                    <button type="button" aria-label={ampliado ? "Reducir" : "Ampliar"} title={ampliado ? "Reducir" : "Ampliar"}
                        onClick={() => setAmpliado((a) => !a)}
                        className="hidden h-10 w-10 items-center justify-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground sm:flex">
                        {ampliado ? <Minimize2 className="h-[18px] w-[18px]" /> : <Maximize2 className="h-[18px] w-[18px]" />}
                    </button>
                    <button type="button" aria-label="Cerrar asistente" title="Cerrar"
                        onClick={() => { setAbierto(false); setAmpliado(false); }}
                        className="flex h-10 w-10 items-center justify-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground">
                        <X className="h-[18px] w-[18px]" />
                    </button>
                </div>

                {vista === "historial" ? (
                    <HistorialAsistente actual={conversacionId} onAbrir={abrirConversacion} onBorradas={alBorrar} onVolver={() => setVista("chat")} />
                ) : vista === "memoria" ? (
                    <MemoriaAsistente onVolver={() => setVista("chat")} />
                ) : (<>
                {viendo.length > 0 && (
                    <div className="flex items-start gap-2 border-b border-border bg-muted/60 px-4 py-2 text-xs text-muted-foreground"
                        title="El asistente sabe qué tienes abierto: puedes preguntar por «este cliente» o «este repuesto»">
                        <Eye className="mt-px h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                        <span className="min-w-0">
                            Viendo:{" "}
                            {viendo.map((v, i) => (
                                <span key={i}>{i > 0 && <span className="px-1 text-muted-foreground/70">›</span>}<strong className="font-medium text-foreground">{v}</strong></span>
                            ))}
                        </span>
                    </div>
                )}

                <div className="flex flex-1 flex-col gap-4 overflow-y-auto bg-muted/30 px-4 py-4">

                    {desactivado && (
                        <div className="rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-sm text-amber-900 dark:border-amber-700 dark:bg-amber-950 dark:text-amber-100">
                            El asistente todavía no está activado en el servidor. Avísale al administrador.
                        </div>
                    )}

                    {mensajes.length === 0 && !desactivado && (
                        <div className="flex flex-col gap-3">
                            <ResumenDelDia onPreguntar={enviar} />
                            <p className="text-sm text-muted-foreground">
                                O pregunta en tus palabras sobre ventas, inventario, cobranza, caja o compras. Consulta los mismos datos de Análisis.
                            </p>
                            <div className="flex flex-col gap-2">
                                {sugerencias.map((s) => (
                                    <button key={s} type="button" onClick={() => enviar(s)}
                                        className="rounded-lg border border-border bg-background px-3 py-2 text-left text-sm hover:border-primary/50 hover:bg-primary/5">
                                        {s}
                                    </button>
                                ))}
                            </div>
                        </div>
                    )}

                    {mensajes.map((m, i) => m.rol === "usuario" ? (
                        <div key={i} className="max-w-[85%] self-end whitespace-pre-wrap rounded-2xl rounded-br-sm bg-primary px-3.5 py-2.5 text-sm leading-snug text-primary-foreground">
                            {m.texto}
                        </div>
                    ) : (
                        <div key={i} className="flex flex-col gap-2">
                            <Consultas herramientas={m.herramientas} />
                            {m.error
                                ? <p className="text-sm text-red-600 dark:text-red-400">{m.texto}</p>
                                : <TextoMarkdown texto={m.texto} onEnlace={abrirEnlace} puedeRecordar={!!(estado?.memoria && estado.puedeEnsenar)} />}
                            {!m.error && hojasDeRespuesta(m.texto).length > 0 && (
                                <button type="button" onClick={() => exportarExcel(m.texto, mensajes[i - 1]?.texto ?? "")}
                                    title="Descarga las tablas y gráficos de esta respuesta en un Excel"
                                    className="flex items-center gap-1.5 self-start rounded-md border border-border bg-background px-2.5 py-1 text-xs font-medium text-muted-foreground hover:border-primary/50 hover:text-foreground">
                                    <FileSpreadsheet className="h-3.5 w-3.5" aria-hidden="true" />
                                    Pásalo a Excel
                                </button>
                            )}
                        </div>
                    ))}

                    {cargando && (
                        <div className="flex flex-col gap-2" aria-live="polite">
                            <Consultas herramientas={enVivo?.herramientas} />
                            {!!enVivo?.texto && <TextoMarkdown texto={enVivo.texto} onEnlace={abrirEnlace} />}
                            {!enVivo?.escribiendo && (
                                <div className="flex items-center gap-2 text-sm text-muted-foreground">
                                    <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                                    {enVivo?.aviso ?? "Consultando los datos…"}
                                </div>
                            )}
                        </div>
                    )}
                    <div ref={finRef} />
                </div>

                <form onSubmit={alEnviar} className="flex flex-col gap-1.5 border-t border-border bg-background px-3 pb-3 pt-3">
                    <label htmlFor="pregunta-asistente" className="sr-only">Tu pregunta</label>
                    <div className="flex items-end gap-2 rounded-xl border border-input py-1.5 pl-3 pr-1.5 focus-within:border-primary/60">
                        <textarea
                            id="pregunta-asistente"
                            ref={entradaRef}
                            rows={2}
                            value={texto}
                            maxLength={2000}
                            onChange={(e) => setTexto(e.target.value)}
                            onKeyDown={alTeclear}
                            disabled={desactivado}
                            placeholder="Escribe tu pregunta…"
                            className="min-w-0 flex-1 resize-none bg-transparent py-1 text-base leading-snug sm:text-sm outline-none placeholder:text-muted-foreground disabled:opacity-60"
                        />
                        <BotonDictado texto={texto} alCambiar={setTexto} detener={cargando || desactivado}
                            alAviso={setAvisoDictado} maximo={2000} />
                        {cargando ? (
                            <button type="button" aria-label="Detener respuesta" title="Detener" onClick={() => detenerRef.current?.abort()}
                                className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-border bg-background text-foreground hover:bg-muted">
                                <Square className="h-4 w-4 fill-current" />
                            </button>
                        ) : (
                            <button type="submit" aria-label="Enviar pregunta" disabled={!texto.trim() || desactivado}
                                className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-primary text-primary-foreground disabled:opacity-40">
                                <Send className="h-[18px] w-[18px]" />
                            </button>
                        )}
                    </div>
                    <p className="text-[11px] text-muted-foreground" aria-live="polite">
                        {avisoDictado ?? "Puede equivocarse: revisa las cifras importantes. Solo consulta datos, no cambia nada."}
                    </p>
                </form>
                </>)}
            </aside>

            <FacturaModal documentoId={enlace?.tipo === "factura" ? Number(enlace.valor) : null} onClose={() => setEnlace(null)} />
            <FichaRepuestoModal codigo={enlace?.tipo === "repuesto" ? enlace.valor : null} onClose={() => setEnlace(null)} />
            {enlace?.tipo === "cliente" && (
                <Dialog open onOpenChange={(a) => !a && setEnlace(null)}>
                    <DialogContent showCloseButton={false} className="max-h-[90vh] overflow-y-auto p-4 sm:max-w-[960px] sm:p-6">
                        <DialogTitle className="sr-only">Estado de cuenta del cliente</DialogTitle>
                        <EstadoCuenta clienteId={Number(enlace.valor)} hasta={estado?.hoy ?? hoyLocal()} onCerrar={() => setEnlace(null)} />
                    </DialogContent>
                </Dialog>
            )}
        </>
    );
}
