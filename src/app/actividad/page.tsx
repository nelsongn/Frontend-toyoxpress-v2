"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { History, LogIn, Loader2, X } from "lucide-react";
import { api } from "@/lib/api";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import RequirePermission from "@/components/auth/RequirePermission";

interface Fila {
    fecha: string;
    usuarioId: string;
    usuario: string;
    accion: string;
    detalle: string | null;
}

interface UsuarioFiltro {
    id: string;
    nombre: string;
}

const ZONA = "America/Caracas";
const ENTRO = "Entró a la app";
const diaEnZona = (d: Date) =>
    new Intl.DateTimeFormat("en-CA", { timeZone: ZONA, year: "numeric", month: "2-digit", day: "2-digit" }).format(d);
const hora = (iso: string) =>
    new Intl.DateTimeFormat("es-VE", { timeZone: ZONA, hour: "numeric", minute: "2-digit" }).format(new Date(iso));

/** "Hoy", "Ayer" o "lunes, 7 de diciembre" (con año si no es este). */
function tituloDia(dia: string): string {
    const ahora = new Date();
    if (dia === diaEnZona(ahora)) return "Hoy";
    if (dia === diaEnZona(new Date(ahora.getTime() - 86_400_000))) return "Ayer";
    const [a, m, d] = dia.split("-").map(Number);
    const fecha = new Date(Date.UTC(a, m - 1, d, 12));
    const mismoAnio = String(a) === diaEnZona(ahora).slice(0, 4);
    const texto = new Intl.DateTimeFormat("es-VE", {
        timeZone: "UTC", weekday: "long", day: "numeric", month: "long", ...(mismoAnio ? {} : { year: "numeric" }),
    }).format(fecha);
    return texto.charAt(0).toUpperCase() + texto.slice(1);
}

function iniciales(nombre: string) {
    const partes = nombre.trim().split(/[\s._-]+/).filter(Boolean);
    if (partes.length === 0) return "?";
    return (partes.length > 1 ? partes[0][0] + partes[1][0] : partes[0].slice(0, 2)).toUpperCase();
}

function Registro() {
    const [filas, setFilas] = useState<Fila[]>([]);
    const [usuarios, setUsuarios] = useState<UsuarioFiltro[]>([]);
    const [hayMas, setHayMas] = useState(false);
    const [cargando, setCargando] = useState(true);
    const [cargandoMas, setCargandoMas] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [usuario, setUsuario] = useState("");
    const [desde, setDesde] = useState("");
    const [hasta, setHasta] = useState("");
    const pedido = useRef(0);

    const cargar = useCallback(async (antes?: string) => {
        const n = ++pedido.current;
        if (antes) setCargandoMas(true); else setCargando(true);
        setError(null);
        try {
            const res = await api.get("/actividad", { params: { usuario: usuario || undefined, desde: desde || undefined, hasta: hasta || undefined, antes } });
            if (n !== pedido.current) return;
            const nuevas: Fila[] = res.data.actividad ?? [];
            setFilas((previas) => (antes ? [...previas, ...nuevas] : nuevas));
            setHayMas(Boolean(res.data.hayMas));
            if (res.data.usuarios) setUsuarios(res.data.usuarios);
        } catch {
            if (n === pedido.current) setError("No se pudo cargar la actividad. Intenta de nuevo.");
        } finally {
            if (n === pedido.current) { setCargando(false); setCargandoMas(false); }
        }
    }, [usuario, desde, hasta]);

    useEffect(() => { cargar(); }, [cargar]);

    const porDia = useMemo(() => {
        const grupos: { dia: string; filas: Fila[] }[] = [];
        for (const f of filas) {
            const dia = diaEnZona(new Date(f.fecha));
            const ultimo = grupos.at(-1);
            if (ultimo?.dia === dia) ultimo.filas.push(f); else grupos.push({ dia, filas: [f] });
        }
        return grupos;
    }, [filas]);

    const hayFiltros = Boolean(usuario || desde || hasta);

    return (
        <div className="space-y-4">
            {/* Filtros */}
            <div className="flex flex-col gap-3 rounded-lg border border-border bg-card p-4 sm:flex-row sm:flex-wrap sm:items-end">
                <label className="flex flex-col gap-1.5 text-xs font-medium text-muted-foreground">
                    Persona
                    <select
                        value={usuario}
                        onChange={(e) => setUsuario(e.target.value)}
                        className="h-9 min-w-48 rounded-md border border-border bg-background px-3 text-sm text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                    >
                        <option value="">Todas</option>
                        {usuarios.map((u) => <option key={u.id} value={u.id}>{u.nombre}</option>)}
                    </select>
                </label>
                <label className="flex flex-col gap-1.5 text-xs font-medium text-muted-foreground">
                    Desde
                    <Input type="date" value={desde} max={hasta || undefined} onChange={(e) => setDesde(e.target.value)} className="h-9 w-full sm:w-40" />
                </label>
                <label className="flex flex-col gap-1.5 text-xs font-medium text-muted-foreground">
                    Hasta
                    <Input type="date" value={hasta} min={desde || undefined} onChange={(e) => setHasta(e.target.value)} className="h-9 w-full sm:w-40" />
                </label>
                {hayFiltros && (
                    <Button variant="ghost" size="sm" className="gap-1.5 self-start sm:self-end" onClick={() => { setUsuario(""); setDesde(""); setHasta(""); }}>
                        <X className="h-4 w-4" aria-hidden="true" />
                        Quitar filtros
                    </Button>
                )}
            </div>

            {/* Lista */}
            <div className="overflow-hidden rounded-lg border border-border bg-card" aria-busy={cargando}>
                {cargando ? (
                    <div className="divide-y divide-border" aria-label="Cargando actividad">
                        {[0, 1, 2, 3, 4].map((i) => (
                            <div key={i} className="flex items-center gap-3 px-5 py-3.5">
                                <div className="h-3 w-14 rounded bg-muted animate-pulse" />
                                <div className="h-7 w-7 rounded-full bg-muted animate-pulse" />
                                <div className="h-3 w-64 rounded bg-muted animate-pulse" />
                            </div>
                        ))}
                    </div>
                ) : error ? (
                    <div className="flex flex-col items-center gap-3 p-8 text-center">
                        <p className="text-sm text-muted-foreground">{error}</p>
                        <Button variant="outline" size="sm" onClick={() => cargar()}>Reintentar</Button>
                    </div>
                ) : filas.length === 0 ? (
                    <div className="p-8 text-center text-sm text-muted-foreground">
                        {hayFiltros ? "No hay actividad con estos filtros." : "Todavía no hay actividad registrada."}
                    </div>
                ) : (
                    <>
                        {porDia.map((g) => (
                            <section key={g.dia} aria-label={tituloDia(g.dia)}>
                                <h2 className="sticky top-0 z-[1] border-b border-border bg-muted/80 px-5 py-2 text-xs font-semibold text-muted-foreground backdrop-blur">
                                    {tituloDia(g.dia)}
                                </h2>
                                <ul className="divide-y divide-border">
                                    {g.filas.map((f, i) => {
                                        const ingreso = f.accion === ENTRO;
                                        return (
                                            <li key={`${f.fecha}-${f.usuarioId}-${i}`} className="grid grid-cols-[4.5rem_minmax(0,1fr)] items-start gap-3 px-5 py-3 sm:grid-cols-[4.5rem_10rem_minmax(0,1fr)]">
                                                <time dateTime={f.fecha} className="pt-0.5 text-xs tabular-nums text-muted-foreground">{hora(f.fecha)}</time>
                                                <div className="flex min-w-0 items-center gap-2">
                                                    <span aria-hidden="true" className="grid h-6 w-6 shrink-0 place-items-center rounded-full bg-primary/10 text-[10px] font-semibold text-primary dark:text-red-400">
                                                        {iniciales(f.usuario)}
                                                    </span>
                                                    <span className="truncate text-sm font-medium text-foreground">{f.usuario}</span>
                                                </div>
                                                <div className="col-span-2 min-w-0 sm:col-span-1">
                                                    {ingreso ? (
                                                        <p className="flex items-center gap-1.5 text-sm text-muted-foreground">
                                                            <LogIn className="h-3.5 w-3.5" aria-hidden="true" />
                                                            {f.accion}
                                                        </p>
                                                    ) : (
                                                        <p className="text-sm text-foreground">{f.accion}</p>
                                                    )}
                                                    {f.detalle && <p className="mt-0.5 break-words text-xs text-muted-foreground">{f.detalle}</p>}
                                                </div>
                                            </li>
                                        );
                                    })}
                                </ul>
                            </section>
                        ))}
                        {hayMas && (
                            <div className="border-t border-border p-3 text-center">
                                <Button variant="outline" size="sm" disabled={cargandoMas} onClick={() => cargar(filas.at(-1)?.fecha)} className="gap-2">
                                    {cargandoMas && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
                                    {cargandoMas ? "Cargando…" : "Ver más antiguos"}
                                </Button>
                            </div>
                        )}
                    </>
                )}
            </div>
        </div>
    );
}

export default function ActividadPage() {
    return (
        <div className="space-y-6">
            <div className="flex items-center gap-3">
                <History className="h-8 w-8 text-primary" aria-hidden="true" />
                <div>
                    <h1 className="text-3xl font-bold tracking-tight text-foreground">Actividad</h1>
                    <p className="text-muted-foreground mt-1">Qué hizo cada usuario en la app y cuándo entró. Se guarda un año.</p>
                </div>
            </div>
            <RequirePermission
                perm="verActividad"
                fallback={<p className="text-sm text-muted-foreground">No tienes permiso para ver la actividad.</p>}
            >
                <Registro />
            </RequirePermission>
        </div>
    );
}
