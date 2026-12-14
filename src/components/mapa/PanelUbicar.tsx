"use client";

// Panel para ubicar un cliente sin punto, un potencial nuevo o mover un punto, y el formulario del potencial.
import { useState } from "react";
import Swal from "sweetalert2";
import { api } from "@/lib/api";
import {
    coordsDeTexto, enVenezuela, esEnlaceCorto, lugarEnTexto, mensajeError, METODO_TEXTO,
    type Metodo, type Punto, type SinUbicar, type Vendedor,
} from "./datos";

export interface DatosPotencial { nombre: string; telefono: string; rif: string; vendedorCodigo: string; nota: string }

export type Objetivo =
    | { tipo: "sinUbicar"; cliente: SinUbicar }
    | { tipo: "mover"; punto: Punto }
    | { tipo: "potencial"; datos: DatosPotencial };

export interface Mensaje { clase: "ok" | "error" | "aprox"; texto: string }

export interface Ubicando {
    objetivo: Objetivo;
    lat: number | null;
    lng: number | null;
    metodo: Metodo | null;
    precision: number | null;
    ajustado: boolean;
    msg: Mensaje | null;
}

export const nombreObjetivo = (o: Objetivo) =>
    o.tipo === "sinUbicar" ? o.cliente.nombre : o.tipo === "mover" ? o.punto.nombre : o.datos.nombre;

export function avisar(texto: string) {
    void Swal.fire({ toast: true, position: "bottom", icon: "success", title: texto, timer: 3200, showConfirmButton: false });
}

const BORDE_MSG: Record<Mensaje["clase"], string> = { ok: "#1f8a5b", error: "#c4302b", aprox: "#d98a00" };

export function CajaMensaje({ msg }: { msg: Mensaje }) {
    return (
        <div role="status" className="my-2 rounded-lg border-l-4 bg-background px-3 py-2 text-sm" style={{ borderLeftColor: BORDE_MSG[msg.clase] }}>
            {msg.texto}
        </div>
    );
}

export const claseVolver = "min-h-11 py-1.5 text-sm font-medium text-primary hover:underline";
export const claseBoton = "flex min-h-11 w-full items-center justify-center rounded-lg border border-border bg-background px-3 text-sm font-medium hover:bg-secondary disabled:cursor-not-allowed disabled:opacity-50";
export const claseBotonPrincipal = "flex min-h-11 w-full items-center justify-center rounded-lg bg-primary px-3 text-sm font-semibold text-primary-foreground hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-50";
export const claseCampo = "w-full rounded-lg border border-border bg-background px-3 py-2.5 text-base outline-none focus:border-primary";

interface Props {
    u: Ubicando;
    /** Pone el pin con su forma; volar: centrar el mapa en él. */
    poner: (lat: number, lng: number, metodo: Metodo, precision: number | null, msg: Mensaje, volar?: boolean) => void;
    setMsg: (msg: Mensaje | null) => void;
    onGuardar: () => void;
    onCancelar: () => void;
    guardando: boolean;
}

export function PanelUbicar({ u, poner, setMsg, onGuardar, onCancelar, guardando }: Props) {
    const [enlaceAbierto, setEnlaceAbierto] = useState(false);
    const [enlace, setEnlace] = useState("");
    const [buscandoEnlace, setBuscandoEnlace] = useState(false);
    const o = u.objetivo;
    const cliente = o.tipo === "sinUbicar" ? o.cliente : null;
    const lugarDir = cliente ? lugarEnTexto(cliente.direccion, cliente.lugar) : null;

    const usarGps = () => {
        if (!navigator.geolocation) { setMsg({ clase: "error", texto: "Este navegador no da la ubicación. Usa otra forma." }); return; }
        setMsg({ clase: "aprox", texto: "Buscando tu ubicación…" });
        navigator.geolocation.getCurrentPosition((p) => {
            const prec = Math.round(p.coords.accuracy);
            const { latitude: lat, longitude: lng } = p.coords;
            if (!enVenezuela(lat, lng)) { setMsg({ clase: "error", texto: "El GPS da una ubicación fuera de Venezuela. Usa otra forma." }); return; }
            poner(lat, lng, "gps", prec, prec > 100
                ? { clase: "aprox", texto: `La precisión es baja (±${prec} m). Revisa el punto y arrástralo a la tienda si hace falta.` }
                : { clase: "ok", texto: `Ubicación tomada del GPS (±${prec} m).` }, true);
        }, (e) => setMsg({
            clase: "error",
            texto: e.code === e.PERMISSION_DENIED
                ? "El navegador no dio permiso para la ubicación. Actívalo en el candado de la barra de direcciones o usa otra forma."
                : "No se pudo leer el GPS (sin señal o es un computador). Usa otra forma.",
        }), { enableHighAccuracy: true, timeout: 15000, maximumAge: 0 });
    };

    const usarEnlace = async () => {
        const t = enlace.trim();
        if (!t) { setMsg({ clase: "error", texto: "Pega un enlace de Google Maps o unas coordenadas." }); return; }
        let c = coordsDeTexto(t);
        if (!c && esEnlaceCorto(t)) {
            setBuscandoEnlace(true);
            try {
                const r = await api.get("/mapa/enlace", { params: { url: t } });
                c = { lat: r.data.lat, lng: r.data.lng };
            } catch (e) {
                setMsg({ clase: "error", texto: mensajeError(e, "No se pudo abrir ese enlace. Prueba con el enlace largo o con otra forma.") });
                return;
            } finally { setBuscandoEnlace(false); }
        }
        if (!c) { setMsg({ clase: "error", texto: "No encontré coordenadas en ese texto. Prueba con el enlace de Google Maps o con algo como 10.4806, -66.9036." }); return; }
        if (!enVenezuela(c.lat, c.lng)) { setMsg({ clase: "error", texto: "Ese punto queda fuera de Venezuela. Revisa el enlace (¿latitud y longitud al revés?)." }); return; }
        setEnlaceAbierto(false);
        poner(c.lat, c.lng, "enlace", null, { clase: "ok", texto: "Punto tomado del enlace. Revisa que quede sobre la tienda." }, true);
    };

    const usarDireccion = () => {
        if (!lugarDir) { setMsg({ clase: "error", texto: "No reconozco la zona de esa dirección. Usa otra forma." }); return; }
        poner(lugarDir.lat, lugarDir.lng, "direccion", null, {
            clase: "aprox", texto: `Punto aproximado en el centro de ${lugarDir.nombre}. Arrástralo hasta la tienda antes de guardar.`,
        }, true);
    };

    const metodo = (n: number, titulo: string, detalle: string, onClick: () => void, presionado?: boolean) => (
        <button type="button" onClick={onClick} aria-pressed={presionado}
            className="flex min-h-11 w-full items-start gap-3 rounded-lg border border-border bg-background p-3 text-left hover:bg-secondary aria-pressed:border-primary">
            <span className="grid h-7 w-7 flex-none place-items-center rounded-full bg-primary text-sm font-bold text-primary-foreground">{n}</span>
            <span><b className="block text-sm font-semibold">{titulo}</b><small className="text-[13px] text-muted-foreground">{detalle}</small></span>
        </button>
    );

    const forma = u.metodo ? METODO_TEXTO[u.metodo] + (u.ajustado ? " · ajustado a mano" : "") + (u.precision != null ? ` (±${u.precision} m)` : "") : null;

    return (
        <div className="p-4">
            <button type="button" className={claseVolver} onClick={onCancelar}>← Cancelar</button>
            <h2 className="mb-1 mt-1 text-xl font-bold leading-tight">{o.tipo === "mover" ? "Mover ubicación" : "Ubicar en el mapa"}: {nombreObjetivo(o)}</h2>
            <p className="mb-3 text-sm text-muted-foreground">
                {cliente?.direccion ? `Dirección en Valery: ${cliente.direccion}` : o.tipo === "mover"
                    ? "Arrastra el punto rojo hasta la ubicación correcta, o elige otra forma."
                    : "Elige cómo poner el punto. Después puedes arrastrarlo para afinarlo."}
            </p>
            <div className="grid gap-2">
                {metodo(1, "Estoy aquí", "Usa el GPS del teléfono. Lo más exacto si estás en la tienda.", usarGps)}
                {metodo(2, "Pegar enlace de Google Maps", "El que manda el cliente por WhatsApp, o unas coordenadas.", () => { setEnlaceAbierto((a) => !a); setMsg(null); }, enlaceAbierto)}
                {enlaceAbierto && (
                    <div className="grid gap-1.5">
                        <label htmlFor="enlace-mapa" className="text-sm text-muted-foreground">Enlace o coordenadas</label>
                        <input id="enlace-mapa" autoFocus autoComplete="off" value={enlace} onChange={(e) => setEnlace(e.target.value)}
                            onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); void usarEnlace(); } }}
                            placeholder="https://maps.app.goo.gl/… o 10.4806, -66.9036" className={claseCampo} />
                        <button type="button" className={claseBoton} onClick={() => void usarEnlace()} disabled={buscandoEnlace}>
                            {buscandoEnlace ? "Abriendo el enlace…" : "Poner el punto"}
                        </button>
                    </div>
                )}
                {metodo(3, "Tocar en el mapa", "Toca el lugar exacto; el punto se puede arrastrar.", () => setMsg({ clase: "aprox", texto: "Toca en el mapa el lugar exacto de la tienda. Después puedes arrastrar el punto." }))}
                {cliente && metodo(4, "Usar la dirección de Valery",
                    lugarDir ? `Punto aproximado en ${lugarDir.nombre}; hay que confirmarlo.` : "No reconozco la zona de esta dirección.", usarDireccion)}
            </div>
            {u.msg && <CajaMensaje msg={u.msg} />}
            {u.lat != null && u.lng != null && (
                <dl className="mt-2 text-sm">
                    <div className="flex justify-between gap-3 border-t border-border py-2"><dt className="text-muted-foreground">Punto</dt><dd>{u.lat.toFixed(5)}, {u.lng.toFixed(5)}</dd></div>
                    {forma && <div className="flex justify-between gap-3 border-t border-border py-2"><dt className="text-muted-foreground">Forma</dt><dd className="text-right">{forma}</dd></div>}
                </dl>
            )}
            <div className="mt-3">
                <button type="button" className={claseBotonPrincipal} onClick={onGuardar} disabled={u.lat == null || !u.metodo || guardando}>
                    {guardando ? "Guardando…" : "Guardar ubicación"}
                </button>
            </div>
            <p className="mt-3 text-[13px] text-muted-foreground">El cambio queda en el registro de Actividad con tu usuario.</p>
        </div>
    );
}

interface PropsPotencial {
    vendedores: Vendedor[];
    /** Sin "Ver todos los clientes" el potencial queda a nombre del propio vendedor. */
    eligeVendedor: boolean;
    onSiguiente: (d: DatosPotencial) => void;
    onVolver: () => void;
}

export function FormPotencial({ vendedores, eligeVendedor, onSiguiente, onVolver }: PropsPotencial) {
    const [d, setD] = useState<DatosPotencial>({ nombre: "", telefono: "", rif: "", vendedorCodigo: "", nota: "" });
    const [error, setError] = useState(false);
    const campo = (id: keyof DatosPotencial, etiqueta: string, extra: React.InputHTMLAttributes<HTMLInputElement> = {}) => (
        <div className="grid gap-1">
            <label htmlFor={`pot-${id}`} className="text-sm text-muted-foreground">{etiqueta}</label>
            <input id={`pot-${id}`} autoComplete="off" value={d[id]} onChange={(e) => setD({ ...d, [id]: e.target.value })} className={claseCampo} {...extra} />
        </div>
    );
    return (
        <form className="grid gap-3 p-4" noValidate onSubmit={(e) => {
            e.preventDefault();
            if (!d.nombre.trim()) { setError(true); return; }
            onSiguiente({ ...d, nombre: d.nombre.trim() });
        }}>
            <div>
                <button type="button" className={claseVolver} onClick={onVolver}>← Volver a la lista</button>
                <h2 className="mt-1 text-xl font-bold">Agregar potencial</h2>
                <p className="text-sm text-muted-foreground">Un negocio que todavía no compra. Si le pones el RIF, cuando aparezca en Valery se une solo con su ficha y conserva la ubicación.</p>
            </div>
            {campo("nombre", "Nombre del negocio", { autoFocus: true, maxLength: 120, "aria-invalid": error })}
            {error && <CajaMensaje msg={{ clase: "error", texto: "Escribe el nombre del negocio." }} />}
            {campo("telefono", "Teléfono", { type: "tel", maxLength: 60, placeholder: "0414-555-1234" })}
            {campo("rif", "RIF (si lo sabes)", { maxLength: 20, placeholder: "J-12345678-9" })}
            {eligeVendedor && (
                <div className="grid gap-1">
                    <label htmlFor="pot-vendedor" className="text-sm text-muted-foreground">Vendedor</label>
                    <select id="pot-vendedor" value={d.vendedorCodigo} onChange={(e) => setD({ ...d, vendedorCodigo: e.target.value })} className={claseCampo}>
                        <option value="">Sin asignar</option>
                        {vendedores.map((v) => <option key={v.codigo} value={v.codigo}>{v.codigo} · {v.nombre}</option>)}
                    </select>
                </div>
            )}
            <div className="grid gap-1">
                <label htmlFor="pot-nota" className="text-sm text-muted-foreground">Nota</label>
                <textarea id="pot-nota" rows={2} maxLength={300} value={d.nota} onChange={(e) => setD({ ...d, nota: e.target.value })}
                    placeholder="Ej. trabaja Hilux y Fortuner, pidió lista de precios" className={claseCampo} />
            </div>
            <button type="submit" className={claseBotonPrincipal}>Siguiente: ubicarlo</button>
        </form>
    );
}
