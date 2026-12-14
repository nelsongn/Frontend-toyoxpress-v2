"use client";

// Mapa de clientes: puntos de Valery con su estado de compra, filtros, ficha y "Por completar".
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import dynamic from "next/dynamic";
import { useRouter } from "next/navigation";
import Swal from "sweetalert2";
import { X } from "lucide-react";
import { api } from "@/lib/api";
import { useAuthStore } from "@/lib/store/useAuthStore";
import { tienePermiso } from "@/lib/permissions";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { EstadoCuenta } from "@/components/analisis/EstadoCuentaCliente";
import {
    COLOR_SIN_VENDEDOR, ESTADOS, LUGARES, METODO_TEXTO, RADIO_KM, SIN_VENDEDOR,
    coloresVendedores, estadoDe, fechaCorta, fechaHora, km, mensajeError, normalizar, usd,
    type DatosMapa, type Estado, type Lugar, type Metodo, type Punto,
} from "./datos";
import type { Vuelo } from "./MapaLeaflet";
import {
    CajaMensaje, FormPotencial, PanelUbicar, avisar, claseBoton, claseBotonPrincipal, claseVolver, nombreObjetivo,
    type Mensaje, type Objetivo, type Ubicando,
} from "./PanelUbicar";
import { BuscarClienteValery, PorCompletar } from "./PorCompletar";

const MapaLeaflet = dynamic(() => import("./MapaLeaflet"), { ssr: false, loading: () => <div className="h-full w-full bg-muted" /> });

const TODOS_ESTADOS = Object.keys(ESTADOS) as Estado[];
const codigoDe = (p: Punto) => p.vendedorCodigo ?? SIN_VENDEDOR;
/** "YHORNAY OROPEZA" → "Yhornay Oropeza" */
const titulo = (s: string) => s.toLowerCase().replace(/(^|\s)\S/g, (l) => l.toUpperCase());

const claseChip = "inline-flex h-9 items-center gap-1.5 rounded-full border border-border bg-background px-3 text-sm aria-pressed:border-foreground aria-pressed:bg-foreground aria-pressed:text-background";

type Sugerencia = { t: "c"; p: Punto } | { t: "z"; z: Lugar; n: number };

export default function MapaClientes() {
    const router = useRouter();
    const permissions = useAuthStore((s) => s.permissions);
    const veAnalitica = tienePermiso(permissions, "verAnalitica");

    const [datos, setDatos] = useState<DatosMapa | null>(null);
    const [error, setError] = useState<string | null>(null);
    const [estados, setEstados] = useState<Set<Estado>>(() => new Set(TODOS_ESTADOS));
    const [vendSel, setVendSel] = useState<Set<string> | null>(null); // null: todos
    const [deuda, setDeuda] = useState(false);
    const [zona, setZona] = useState<Lugar | null>(null);
    const [colorPor, setColorPor] = useState<"estado" | "vendedor">("estado");
    const [seleccion, setSeleccion] = useState<string | null>(null);
    const [vista, setVista] = useState<"lista" | "porCompletar" | "potencial">("lista");
    const [u, setU] = useState<Ubicando | null>(null);
    const [pinFijo, setPinFijo] = useState<{ lat: number; lng: number } | null>(null);
    const [guardando, setGuardando] = useState(false);
    const [vuelo, setVuelo] = useState<Vuelo | null>(null);
    const [encuadre, setEncuadre] = useState(0);
    const [filtrosAbiertos, setFiltrosAbiertos] = useState(false);
    const [estadoCuenta, setEstadoCuenta] = useState<string | null>(null);
    const [porElegir, setPorElegir] = useState<string | null>(null);
    const [q, setQ] = useState("");
    const [sugAbiertas, setSugAbiertas] = useState(false);
    const [activa, setActiva] = useState(0);
    const cajaMapa = useRef<HTMLDivElement>(null);
    const panel = useRef<HTMLElement>(null);
    const primeraCarga = useRef(true);

    const cargar = useCallback(async () => {
        try {
            const r = await api.get("/mapa");
            setDatos(r.data);
            setError(null);
            if (primeraCarga.current) { primeraCarga.current = false; setEncuadre((n) => n + 1); }
        } catch (e) {
            setError(mensajeError(e, "No se pudo cargar el mapa."));
        }
    }, []);
    useEffect(() => { void cargar(); }, [cargar]);

    const puntos = useMemo(() => datos?.puntos ?? [], [datos]);
    const colores = useMemo(() => coloresVendedores(datos?.vendedores ?? []), [datos]);
    const nombreVend = useMemo(() => {
        const r: Record<string, string> = { [SIN_VENDEDOR]: "Sin asignar" };
        for (const v of datos?.vendedores ?? []) r[v.codigo] = titulo(v.nombre);
        return r;
    }, [datos]);
    // Chips de vendedor: los que tienen puntos en el mapa, y "Sin asignar" al final
    const chipsVend = useMemo(() => {
        const codigos = [...(datos?.vendedores ?? []).map((v) => v.codigo), SIN_VENDEDOR];
        return codigos.map((c) => ({ codigo: c, n: puntos.filter((p) => codigoDe(p) === c).length })).filter((c) => c.n > 0);
    }, [datos, puntos]);

    const visible = useCallback((p: Punto) =>
        estados.has(estadoDe(p)) && (!vendSel || vendSel.has(codigoDe(p))) && (!deuda || p.saldo > 0) && (!zona || km(p, zona) <= RADIO_KM),
    [estados, vendSel, deuda, zona]);
    const visibles = useMemo(() => puntos.filter(visible), [puntos, visible]);
    const colorDe = useCallback((p: Punto) =>
        colorPor === "vendedor" ? colores[codigoDe(p)] ?? COLOR_SIN_VENDEDOR : ESTADOS[estadoDe(p)].color, [colorPor, colores]);
    const etiquetaDe = useCallback((p: Punto) => `${p.nombre} · ${nombreVend[codigoDe(p)] ?? "Sin asignar"}`, [nombreVend]);

    const verMapaEnMovil = () => {
        if (window.matchMedia("(max-width: 767px)").matches) cajaMapa.current?.scrollIntoView({ behavior: "smooth", block: "start" });
    };

    /** Abre la ficha de un punto; si los filtros lo esconden, los abre lo justo para mostrarlo. */
    const elegir = useCallback((id: string, volar: boolean) => {
        const p = puntos.find((x) => x.id === id);
        if (!p) return;
        if (!visible(p)) {
            setZona(null);
            setDeuda(false);
            setEstados((s) => new Set(s).add(estadoDe(p)));
            setVendSel((s) => (s && !s.has(codigoDe(p)) ? new Set(s).add(codigoDe(p)) : s));
        }
        setSeleccion(id);
        setVista("lista");
        if (volar) setVuelo({ lat: p.lat, lng: p.lng, zoom: 15, n: Date.now() });
        panel.current?.scrollTo({ top: 0 });
    }, [puntos, visible]);

    // Después de guardar, abrir la ficha del punto cuando lleguen los datos nuevos
    useEffect(() => {
        if (porElegir && datos) { elegir(porElegir, false); setPorElegir(null); }
    }, [porElegir, datos, elegir]);

    // ── Ubicar ───────────────────────────────────────────────────────────────
    const iniciarUbicar = (objetivo: Objetivo) => {
        const mover = objetivo.tipo === "mover";
        setU({
            objetivo,
            lat: mover ? objetivo.punto.lat : null,
            lng: mover ? objetivo.punto.lng : null,
            metodo: null, precision: null, ajustado: false,
            msg: null,
        });
        setPinFijo(null);
        if (mover) setVuelo({ lat: objetivo.punto.lat, lng: objetivo.punto.lng, zoom: 16, n: Date.now() });
        panel.current?.scrollTo({ top: 0 });
    };
    const poner = useCallback((lat: number, lng: number, metodo: Metodo, precision: number | null, msg: Mensaje, volar = false) => {
        setU((x) => x && { ...x, lat, lng, metodo, precision, ajustado: false, msg });
        if (volar) setVuelo({ lat, lng, zoom: 17, n: Date.now() });
        verMapaEnMovil();
    }, []);
    const onPonerPin = useCallback((lat: number, lng: number, comoArrastre: boolean) => {
        setU((x) => {
            if (!x) return x;
            if (!comoArrastre) return { ...x, lat, lng, metodo: "mapa", precision: null, ajustado: false, msg: { clase: "ok", texto: "Punto puesto. Arrástralo para afinarlo y guarda." } };
            const metodo = x.metodo ?? "mapa";
            return { ...x, lat, lng, metodo, ajustado: metodo !== "mapa", msg: { clase: "ok", texto: "Punto ajustado. Revisa que quede sobre la tienda y guarda." } };
        });
    }, []);
    const setMsg = useCallback((msg: Mensaje | null) => setU((x) => x && { ...x, msg }), []);
    const onVerPunto = useCallback((p: { lat: number; lng: number } | null) => {
        setPinFijo(p);
        if (p) { setVuelo({ lat: p.lat, lng: p.lng, zoom: 16, n: Date.now() }); }
    }, []);

    const guardar = async () => {
        if (!u || u.lat == null || u.lng == null || !u.metodo) return;
        const o = u.objetivo;
        const coords = { lat: u.lat, lng: u.lng, metodo: u.metodo, precision: u.precision, ajustado: u.ajustado };
        setGuardando(true);
        try {
            const r = o.tipo === "sinUbicar" ? await api.post("/mapa/puntos", { clienteId: o.cliente.clienteId, ...coords })
                : o.tipo === "mover" ? await api.patch(`/mapa/puntos/${o.punto.id}`, coords)
                : await api.post("/mapa/potenciales", { ...o.datos, ...coords });
            avisar(`Ubicación guardada: ${nombreObjetivo(o)}`);
            setU(null);
            // Después de cargar: si se marca antes, se busca en los datos viejos y no se encuentra
            await cargar();
            setPorElegir(String(r.data?.punto?.id ?? (o.tipo === "mover" ? o.punto.id : "")));
        } catch (e) {
            void Swal.fire("", mensajeError(e), "error");
        } finally { setGuardando(false); }
    };

    const pin = useMemo(() =>
        u && u.lat != null && u.lng != null ? { lat: u.lat, lng: u.lng, arrastrable: true }
            : pinFijo ? { ...pinFijo, arrastrable: false } : null,
    [u, pinFijo]);

    // ── Filtros ──────────────────────────────────────────────────────────────
    const alternarEstado = (k: Estado) => {
        setEstados((s) => { const n = new Set(s); if (n.has(k)) n.delete(k); else n.add(k); return n; });
        setSeleccion(null);
    };
    // Con todos marcados, tocar uno deja solo ese; después cada toque suma o quita
    const alternarVendedor = (c: string) => {
        setVendSel((s) => {
            if (!s) return new Set([c]);
            const n = new Set(s);
            if (n.has(c)) n.delete(c); else n.add(c);
            return n.size === 0 || n.size === chipsVend.length ? null : n;
        });
        setSeleccion(null);
    };
    const quitarZona = () => { setZona(null); setQ(""); };

    // ── Buscador ─────────────────────────────────────────────────────────────
    const sugerencias = useMemo<Sugerencia[]>(() => {
        const t = normalizar(q);
        if (!t) return [];
        const tRif = t.replace(/ /g, "");
        const cli = puntos.filter((p) => normalizar(p.nombre).includes(t) || normalizar(p.razonSocial).includes(t)
            || (tRif.length >= 3 && normalizar(p.rif).replace(/ /g, "").includes(tRif))).slice(0, 8);
        const zon = LUGARES.filter((z) => normalizar(z.nombre).includes(t)).slice(0, 4);
        return [...cli.map((p) => ({ t: "c" as const, p })), ...zon.map((z) => ({ t: "z" as const, z, n: puntos.filter((p) => km(p, z) <= RADIO_KM).length }))];
    }, [q, puntos]);
    const usarSugerencia = (s: Sugerencia | undefined) => {
        if (!s) return;
        setSugAbiertas(false);
        if (s.t === "c") { setQ(s.p.nombre); elegir(s.p.id, true); verMapaEnMovil(); }
        else { setQ(s.z.nombre); setSeleccion(null); setVista("lista"); setZona(s.z); verMapaEnMovil(); }
    };

    // ── Acciones de la ficha ─────────────────────────────────────────────────
    const quitarDelMapa = async (p: Punto) => {
        const r = await Swal.fire({
            title: `¿Quitar “${p.nombre}” del mapa?`,
            text: p.tipo === "cliente" ? "El cliente vuelve a la lista de sin ubicar. Queda anotado en Actividad." : "El potencial sale del mapa. Queda anotado en Actividad.",
            icon: "warning", showCancelButton: true, confirmButtonText: "Quitar", cancelButtonText: "Cancelar", confirmButtonColor: "#a32240",
        });
        if (!r.isConfirmed) return;
        try {
            await api.delete(`/mapa/puntos/${p.id}`);
            avisar(`${p.nombre} salió del mapa`);
            setSeleccion(null);
            await cargar();
        } catch (e) { void Swal.fire("", mensajeError(e), "error"); }
    };
    const enlazar = async (p: Punto, clienteId: string, nombre: string) => {
        try {
            await api.post(`/mapa/puntos/${p.id}/confirmar`, { clienteId });
            avisar(`${p.nombre} quedó como ${nombre}`);
            await cargar();
            setPorElegir(p.id);
        } catch (e) { void Swal.fire("", mensajeError(e), "error"); }
    };

    // ── Panel ────────────────────────────────────────────────────────────────
    const elegido = seleccion ? puntos.find((p) => p.id === seleccion) ?? null : null;
    const pendientes = datos?.pendientes ? datos.pendientes.porConfirmar + datos.pendientes.sinUbicar : 0;

    let contenido: React.ReactNode;
    if (!datos) {
        contenido = <p className="p-4 text-sm text-muted-foreground">{error ?? "Cargando el mapa…"}</p>;
    } else if (u) {
        contenido = <PanelUbicar key={nombreObjetivo(u.objetivo)} u={u} poner={poner} setMsg={setMsg} onGuardar={() => void guardar()} onCancelar={() => setU(null)} guardando={guardando} />;
    } else if (vista === "potencial") {
        contenido = <FormPotencial vendedores={datos.vendedores} eligeVendedor={datos.veTodos} onVolver={() => setVista("lista")}
            onSiguiente={(d) => iniciarUbicar({ tipo: "potencial", datos: d })} />;
    } else if (vista === "porCompletar") {
        contenido = <PorCompletar veTodos={datos.veTodos} onUbicar={(c) => iniciarUbicar({ tipo: "sinUbicar", cliente: c })}
            onVerPunto={onVerPunto} onCambio={() => void cargar()} onVolver={() => setVista("lista")} />;
    } else if (elegido) {
        contenido = <Ficha p={elegido} colorVend={colores[codigoDe(elegido)] ?? COLOR_SIN_VENDEDOR} vendedor={nombreVend[codigoDe(elegido)] ?? "Sin asignar"}
            puedeUbicar={datos.puedeUbicar} veAnalitica={veAnalitica}
            onVolver={() => setSeleccion(null)}
            onNuevaVenta={() => elegido.rif && router.push(`/pedidos?cliente=${encodeURIComponent(elegido.rif)}`)}
            onEstadoCuenta={() => elegido.clienteId && setEstadoCuenta(elegido.clienteId)}
            onMover={() => iniciarUbicar({ tipo: "mover", punto: elegido })}
            onQuitar={() => void quitarDelMapa(elegido)}
            onEnlazar={(id, nombre) => void enlazar(elegido, id, nombre)} />;
    } else {
        const orden = [...visibles].sort((a, b) => (zona ? km(a, zona) - km(b, zona) : a.nombre.localeCompare(b.nombre, "es")));
        contenido = (
            <>
                <div className="px-4 pb-2 pt-3.5 text-[13px] text-muted-foreground">
                    {zona ? (
                        <>Clientes a menos de {RADIO_KM} km de <b>{zona.nombre}</b> · <button type="button" onClick={quitarZona} className="text-primary hover:underline">quitar zona</button></>
                    ) : "Toca un punto o un nombre para ver su ficha"}
                </div>
                {orden.length ? orden.map((p) => (
                    <button key={p.id} type="button" onClick={() => elegir(p.id, true)}
                        className="flex min-h-[52px] w-full items-center gap-2.5 border-t border-border px-4 py-2.5 text-left hover:bg-background">
                        <PuntoColor color={colorDe(p)} hueco={p.tipo === "potencial"} />
                        <span className="min-w-0">
                            <b className="block font-medium">{p.nombre}</b>
                            <small className="text-[13px] text-muted-foreground">
                                {[p.zona || p.lugar, nombreVend[codigoDe(p)]].filter(Boolean).join(" · ")}{zona ? ` · ${km(p, zona).toFixed(1)} km` : ""}
                            </small>
                        </span>
                    </button>
                )) : <p className="border-t border-border p-4 text-sm text-muted-foreground">Ningún cliente con estos filtros.</p>}
            </>
        );
    }

    return (
        <div className="flex flex-col gap-3 md:h-full md:min-h-0">
            <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
                <h1 className="text-xl font-bold tracking-tight">Mapa de clientes</h1>
                {datos && <p className="text-[13px] text-muted-foreground">{visibles.length} de {puntos.length} en el mapa · Datos de Valery al {fechaCorta(datos.fechaDatos)}</p>}
            </div>

            {/* Barra: buscador, filtros y Por completar */}
            <div className="flex flex-wrap items-center gap-x-3.5 gap-y-2">
                <div className="relative min-w-[200px] max-w-[520px] flex-[1_1_320px]">
                    <input value={q} type="text" enterKeyHint="search" autoComplete="off" role="combobox" aria-expanded={sugAbiertas && !!q}
                        aria-controls="sug-mapa" aria-label="Buscar cliente, RIF o zona" placeholder="Buscar cliente, RIF o zona (ej. La Guaira)"
                        onChange={(e) => { setQ(e.target.value); setSugAbiertas(true); setActiva(0); if (!e.target.value) quitarZona(); }}
                        onFocus={() => setSugAbiertas(true)}
                        onBlur={() => setTimeout(() => setSugAbiertas(false), 150)}
                        onKeyDown={(e) => {
                            if (e.key === "ArrowDown" && sugerencias.length) { setActiva((a) => (a + 1) % sugerencias.length); e.preventDefault(); }
                            else if (e.key === "ArrowUp" && sugerencias.length) { setActiva((a) => (a - 1 + sugerencias.length) % sugerencias.length); e.preventDefault(); }
                            else if (e.key === "Enter") { usarSugerencia(sugerencias[activa]); e.preventDefault(); }
                            else if (e.key === "Escape") setSugAbiertas(false);
                        }}
                        className="h-11 w-full rounded-lg border border-border bg-background pl-3.5 pr-10 text-base outline-none focus:border-primary" />
                    {q && (
                        <button type="button" aria-label="Limpiar búsqueda" onClick={() => { quitarZona(); setSeleccion(null); }}
                            className="absolute right-1 top-1 grid h-9 w-9 place-items-center rounded-md text-muted-foreground hover:text-foreground">
                            <X className="h-4 w-4" />
                        </button>
                    )}
                    {sugAbiertas && q && (
                        <div id="sug-mapa" role="listbox" className="absolute left-0 right-0 top-12 z-[1100] max-h-[360px] overflow-auto rounded-lg border border-border bg-card shadow-lg">
                            {!sugerencias.length && <p className="px-3 py-2 text-[13px] text-muted-foreground">Sin resultados para “{q}”</p>}
                            {sugerencias.map((s, i) => (
                                <div key={s.t === "c" ? `c${s.p.id}` : `z${s.z.nombre}`}>
                                    {(i === 0 || sugerencias[i - 1].t !== s.t) && (
                                        <p className="px-3 pb-0.5 pt-2 text-xs font-bold text-muted-foreground">{s.t === "c" ? "Clientes" : "Zonas"}</p>
                                    )}
                                    <button type="button" role="option" aria-selected={i === activa}
                                        onMouseDown={(e) => { e.preventDefault(); usarSugerencia(s); }}
                                        className="flex min-h-11 w-full items-center gap-2.5 px-3 py-2 text-left hover:bg-secondary aria-selected:bg-secondary">
                                        {s.t === "c" ? <PuntoColor color={ESTADOS[estadoDe(s.p)].color} hueco={s.p.tipo === "potencial"} />
                                            : <PuntoColor color="#a32240" hueco />}
                                        <span className="min-w-0">
                                            {s.t === "c" ? s.p.nombre : s.z.nombre}
                                            <small className="block text-[13px] text-muted-foreground">
                                                {s.t === "c" ? [s.p.rif || "Potencial", s.p.zona || s.p.lugar].filter(Boolean).join(" · ")
                                                    : `${s.n} cliente${s.n === 1 ? "" : "s"} a menos de ${RADIO_KM} km`}
                                            </small>
                                        </span>
                                    </button>
                                </div>
                            ))}
                        </div>
                    )}
                </div>
                <button type="button" aria-expanded={filtrosAbiertos} onClick={() => setFiltrosAbiertos((a) => !a)} className={`${claseChip} md:hidden`}>Filtros</button>

                <div className={`${filtrosAbiertos ? "flex" : "hidden"} flex-wrap items-center gap-1.5 md:flex`}>
                    <span className="mr-0.5 text-[13px] text-muted-foreground">Estado</span>
                    {TODOS_ESTADOS.map((k) => (
                        <button key={k} type="button" aria-pressed={estados.has(k)} title={ESTADOS[k].detalle} onClick={() => alternarEstado(k)} className={claseChip}>
                            <PuntoColor color={ESTADOS[k].color} hueco={k === "potencial"} />{ESTADOS[k].nombre}
                        </button>
                    ))}
                </div>
                {chipsVend.length > 1 && (
                    <div className={`${filtrosAbiertos ? "flex" : "hidden"} flex-wrap items-center gap-1.5 md:flex`}>
                        <span className="mr-0.5 text-[13px] text-muted-foreground">Vendedor</span>
                        {chipsVend.map(({ codigo, n }) => (
                            <button key={codigo || "sin"} type="button" aria-pressed={!vendSel || vendSel.has(codigo)} onClick={() => alternarVendedor(codigo)} className={claseChip}>
                                <PuntoColor color={colores[codigo] ?? COLOR_SIN_VENDEDOR} />{nombreVend[codigo] ?? codigo}<small className="ml-0.5 text-xs opacity-70">{n}</small>
                            </button>
                        ))}
                        {vendSel && <button type="button" onClick={() => setVendSel(null)} className={claseChip}>Todos</button>}
                    </div>
                )}
                <div className={`${filtrosAbiertos ? "flex" : "hidden"} flex-wrap items-center gap-1.5 md:flex`}>
                    <button type="button" aria-pressed={deuda} onClick={() => { setDeuda((d) => !d); setSeleccion(null); }} className={claseChip}>Con saldo pendiente</button>
                    <span className="ml-2 mr-0.5 text-[13px] text-muted-foreground">Color</span>
                    <button type="button" aria-pressed={colorPor === "estado"} onClick={() => setColorPor("estado")} className={claseChip}>Por estado</button>
                    <button type="button" aria-pressed={colorPor === "vendedor"} onClick={() => setColorPor("vendedor")} className={claseChip}>Por vendedor</button>
                </div>
                {datos?.puedeUbicar && (
                    <div className="flex flex-wrap gap-1.5">
                        <button type="button" onClick={() => { setU(null); setSeleccion(null); setVista("porCompletar"); }}
                            className="inline-flex h-9 items-center gap-1.5 rounded-full border px-3 text-sm" style={{ borderColor: "#d98a00" }}>
                            Por completar
                            {pendientes > 0 && <b className="rounded-full px-1.5 text-[13px] text-white" style={{ background: "#d98a00" }}>{pendientes}</b>}
                        </button>
                        <button type="button" onClick={() => { setU(null); setSeleccion(null); setVista("potencial"); }}
                            className="inline-flex h-9 items-center rounded-full border border-primary px-3 text-sm font-semibold text-primary">
                            + Agregar potencial
                        </button>
                    </div>
                )}
            </div>

            {error && datos && <CajaMensaje msg={{ clase: "error", texto: error }} />}

            <div className="grid overflow-hidden rounded-xl border border-border md:min-h-[440px] md:flex-1 md:grid-cols-[minmax(0,1fr)_360px]">
                <div ref={cajaMapa} className="h-[60vh] min-h-[360px] md:h-auto md:min-h-0">
                    <MapaLeaflet puntos={visibles} colorDe={colorDe} etiquetaDe={etiquetaDe} seleccion={seleccion}
                        onElegir={(id) => elegir(id, false)} zona={zona} pin={pin} ubicando={!!u} onPonerPin={onPonerPin}
                        vuelo={vuelo} encuadre={encuadre} />
                </div>
                <aside ref={panel} aria-label="Panel del mapa" className="border-t border-border bg-muted md:overflow-y-auto md:border-l md:border-t-0">
                    {contenido}
                </aside>
            </div>

            {/* Leyenda */}
            <div className="flex flex-wrap gap-x-3.5 gap-y-1.5 text-[13px] text-muted-foreground">
                {colorPor === "vendedor" ? (
                    <>
                        {chipsVend.map(({ codigo }) => <span key={codigo || "sin"} className="inline-flex items-center gap-1.5"><PuntoColor color={colores[codigo] ?? COLOR_SIN_VENDEDOR} chico />{nombreVend[codigo] ?? codigo}</span>)}
                        <span className="inline-flex items-center gap-1.5"><PuntoColor color="#8a8a8a" hueco chico />Círculo hueco: potencial</span>
                    </>
                ) : TODOS_ESTADOS.map((k) => (
                    <span key={k} className="inline-flex items-center gap-1.5"><PuntoColor color={ESTADOS[k].color} hueco={k === "potencial"} chico />{ESTADOS[k].nombre}: {ESTADOS[k].detalle}</span>
                ))}
                <span>Mapa: © Esri y colaboradores de OpenStreetMap</span>
            </div>

            <Dialog open={!!estadoCuenta} onOpenChange={(o) => { if (!o) setEstadoCuenta(null); }}>
                <DialogContent showCloseButton={false} className="max-h-[90vh] w-[95vw] max-w-4xl overflow-y-auto sm:max-w-4xl">
                    <DialogTitle className="sr-only">Estado de cuenta</DialogTitle>
                    {estadoCuenta && datos && <EstadoCuenta clienteId={Number(estadoCuenta)} hasta={datos.fechaDatos} onCerrar={() => setEstadoCuenta(null)} />}
                </DialogContent>
            </Dialog>
        </div>
    );
}

function PuntoColor({ color, hueco, chico }: { color: string; hueco?: boolean; chico?: boolean }) {
    return (
        <span aria-hidden="true" className={`flex-none rounded-full ${chico ? "h-2.5 w-2.5" : "h-3 w-3"}`}
            style={hueco ? { border: `2px solid ${color}` } : { background: color }} />
    );
}

interface PropsFicha {
    p: Punto;
    colorVend: string;
    vendedor: string;
    puedeUbicar: boolean;
    veAnalitica: boolean;
    onVolver: () => void;
    onNuevaVenta: () => void;
    onEstadoCuenta: () => void;
    onMover: () => void;
    onQuitar: () => void;
    onEnlazar: (clienteId: string, nombre: string) => void;
}

function Ficha({ p, colorVend, vendedor, puedeUbicar, veAnalitica, onVolver, onNuevaVenta, onEstadoCuenta, onMover, onQuitar, onEnlazar }: PropsFicha) {
    const [enlazando, setEnlazando] = useState(false);
    const e = ESTADOS[estadoDe(p)];
    const potencial = p.tipo === "potencial";
    const ub = p.ubicacion;
    const linea = (etiqueta: string, valor: React.ReactNode) => valor ? (
        <div className="flex justify-between gap-3 border-t border-border py-2 text-[15px]">
            <dt className="flex-none text-muted-foreground">{etiqueta}</dt><dd className="min-w-0 text-right">{valor}</dd>
        </div>
    ) : null;
    const dato = (etiqueta: string, valor: React.ReactNode, rojo = false) => (
        <div className="rounded-lg bg-background px-3 py-2.5">
            <small className="block text-[13px] text-muted-foreground">{etiqueta}</small>
            <b className="text-lg font-bold" style={rojo ? { color: "#c4302b" } : undefined}>{valor}</b>
        </div>
    );
    const metodo = METODO_TEXTO[ub.metodo] ?? ub.metodo;
    return (
        <div className="p-4">
            <button type="button" className={claseVolver} onClick={onVolver}>← Volver a la lista</button>
            <div className="mt-1">
                <span className="inline-flex items-center rounded-full px-2.5 py-1 text-[13px] font-bold text-white" style={{ background: e.color }}>{e.nombre}</span>
            </div>
            <h2 className="mb-0.5 mt-1.5 text-2xl font-bold leading-tight">{p.nombre}</h2>
            <p className="mb-2 text-sm text-muted-foreground">
                {potencial ? `Potencial cliente, aún sin ficha en Valery${p.rif ? ` · RIF ${p.rif}` : ""}` : [p.razonSocial !== p.nombre ? p.razonSocial : null, p.rif].filter(Boolean).join(" · ")}
            </p>
            <div className="my-3 grid grid-cols-2 gap-2.5">
                {dato("Última compra", p.diasSinComprar == null ? "—" : p.diasSinComprar <= 0 ? "Hoy" : `Hace ${p.diasSinComprar} d`)}
                {dato("Compras 12 meses", potencial ? "—" : usd(p.compras12))}
                {dato("Saldo pendiente", potencial ? "—" : usd(p.saldo), p.vencido > 0)}
                {dato("Vendedor", <span className="inline-flex items-center gap-1.5 text-[15px]"><PuntoColor color={colorVend} chico />{vendedor}</span>)}
            </div>
            <dl>
                {!potencial && p.vencido > 0 && linea("Vencido", <span style={{ color: "#c4302b" }}>{usd(p.vencido)}</span>)}
                {!potencial && linea("Fecha última compra", fechaCorta(p.ultimaCompra))}
                {linea("Zona", p.zona)}
                {linea("Lugar", p.lugar)}
                {linea("Teléfono", p.telefono)}
                {linea("Dirección (Valery)", p.direccion)}
                {linea("Nota", p.nota)}
                {linea("Ubicación", (
                    <>
                        {metodo}{ub.ajustado ? " · ajustado a mano" : ""}{ub.precision != null ? ` (±${ub.precision} m)` : ""}
                        <small className="block text-[13px] text-muted-foreground">{[ub.por, fechaHora(ub.fecha)].filter(Boolean).join(" · ")}</small>
                    </>
                ))}
            </dl>
            <div className="mt-3.5 grid gap-2">
                {!potencial && p.rif && <button type="button" className={claseBotonPrincipal} onClick={onNuevaVenta}>Nueva venta</button>}
                {!potencial && p.clienteId && veAnalitica && <button type="button" className={claseBoton} onClick={onEstadoCuenta}>Estado de cuenta</button>}
                <a className={claseBoton} href={`https://www.google.com/maps/dir/?api=1&destination=${p.lat},${p.lng}`} target="_blank" rel="noopener noreferrer">Cómo llegar (Google Maps)</a>
                {puedeUbicar && <button type="button" className={claseBoton} onClick={onMover}>Mover ubicación</button>}
                {puedeUbicar && potencial && (
                    enlazando ? (
                        <div className="grid gap-2 rounded-lg border border-border p-3">
                            <p className="text-sm">¿Ya compra? Búscalo en Valery y queda unido con su ficha, en este mismo punto.</p>
                            <BuscarClienteValery ocupado={false} onElegir={(c) => onEnlazar(c.id, c.nombre)} />
                            <button type="button" className={claseVolver} onClick={() => setEnlazando(false)}>Cancelar</button>
                        </div>
                    ) : <button type="button" className={claseBoton} onClick={() => setEnlazando(true)}>Ya compra: unir con Valery</button>
                )}
                {puedeUbicar && <button type="button" className={`${claseBoton} text-muted-foreground`} onClick={onQuitar}>Quitar del mapa</button>}
            </div>
        </div>
    );
}
