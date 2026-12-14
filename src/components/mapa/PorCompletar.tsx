"use client";

// "Por completar": puntos traídos del mapa de Google sin cliente y clientes de Valery sin ubicar.
import { useCallback, useEffect, useRef, useState } from "react";
import Swal from "sweetalert2";
import { api } from "@/lib/api";
import { fechaCorta, mensajeError, normalizar, usd, type Candidato, type PorConfirmar, type SinUbicar } from "./datos";
import { avisar, claseBoton, claseBotonPrincipal, claseCampo, claseVolver } from "./PanelUbicar";

/** Busca un cliente de Valery por nombre o RIF y avisa cuál se eligió. */
export function BuscarClienteValery({ onElegir, ocupado }: { onElegir: (c: Candidato) => void; ocupado: boolean }) {
    const [q, setQ] = useState("");
    // Resultados de la última búsqueda, con el texto que los trajo
    const [encontrados, setEncontrados] = useState<{ q: string; clientes: Candidato[] } | null>(null);
    const espera = useRef<ReturnType<typeof setTimeout> | null>(null);
    const texto = q.trim();
    useEffect(() => {
        if (espera.current) clearTimeout(espera.current);
        if (texto.length < 2) return;
        let vigente = true;
        espera.current = setTimeout(() => {
            api.get("/mapa/clientes", { params: { q: texto } })
                .then((r) => { if (vigente) setEncontrados({ q: texto, clientes: r.data.clientes ?? [] }); })
                .catch(() => { if (vigente) setEncontrados({ q: texto, clientes: [] }); });
        }, 300);
        return () => { vigente = false; };
    }, [texto]);
    const res = texto.length >= 2 && encontrados?.q === texto ? encontrados.clientes : null;
    return (
        <div className="grid gap-1.5">
            <label className="text-sm text-muted-foreground">
                Buscar otro cliente por nombre o RIF
                <input value={q} onChange={(e) => setQ(e.target.value)} autoComplete="off" placeholder="Ej. J-31549382 o Repuestos AG" className={`${claseCampo} mt-1`} />
            </label>
            {res && (res.length ? res.map((c) => <FilaCandidato key={c.id} c={c} onElegir={onElegir} ocupado={ocupado} />)
                : <p className="text-sm text-muted-foreground">Sin resultados.</p>)}
        </div>
    );
}

function FilaCandidato({ c, onElegir, ocupado }: { c: Candidato; onElegir: (c: Candidato) => void; ocupado: boolean }) {
    return (
        <div className="flex items-center justify-between gap-2 rounded-lg border border-border bg-background p-2.5">
            <div className="min-w-0 text-sm">
                <b className="block font-medium">{c.nombre}</b>
                <small className="text-[13px] text-muted-foreground">
                    {c.rif}{c.vendedor ? ` · ${c.vendedor}` : ""}{c.ultima !== undefined ? ` · Última compra: ${fechaCorta(c.ultima ?? null)}` : ""}
                </small>
                {c.ubicadoComo && <small className="block text-[13px] text-muted-foreground">Ya está en el mapa como “{c.ubicadoComo}”</small>}
            </div>
            <button type="button" disabled={ocupado || !!c.ubicadoComo} onClick={() => onElegir(c)}
                className="min-h-11 flex-none rounded-lg border border-border px-3 text-sm font-medium hover:bg-secondary disabled:cursor-not-allowed disabled:opacity-50">
                Es este
            </button>
        </div>
    );
}

interface Props {
    veTodos: boolean;
    onUbicar: (c: SinUbicar) => void;
    /** Muestra en el mapa el punto por confirmar abierto (null: ninguno). */
    onVerPunto: (p: { lat: number; lng: number } | null) => void;
    /** Algo cambió en el mapa: recargar los puntos. */
    onCambio: () => void;
    onVolver: () => void;
}

export function PorCompletar({ veTodos, onUbicar, onVerPunto, onCambio, onVolver }: Props) {
    const [pestana, setPestana] = useState<"porConfirmar" | "sinUbicar">(veTodos ? "porConfirmar" : "sinUbicar");
    const [todos, setTodos] = useState(false);
    const [datos, setDatos] = useState<{ porConfirmar: PorConfirmar[]; sinUbicar: SinUbicar[] } | null>(null);
    const [error, setError] = useState<string | null>(null);
    const [abierto, setAbierto] = useState<string | null>(null);
    const [filtro, setFiltro] = useState("");
    const [ocupado, setOcupado] = useState(false);

    const cargar = useCallback(() => {
        setError(null);
        api.get("/mapa/pendientes", { params: todos ? { todos: 1 } : {} })
            .then((r) => setDatos({ porConfirmar: r.data.porConfirmar ?? [], sinUbicar: r.data.sinUbicar ?? [] }))
            .catch((e) => setError(mensajeError(e, "No se pudo cargar la lista.")));
    }, [todos]);
    useEffect(() => { cargar(); }, [cargar]);
    useEffect(() => () => onVerPunto(null), [onVerPunto]);

    const abrir = (p: PorConfirmar | null) => {
        setAbierto(p?.id ?? null);
        onVerPunto(p ? { lat: p.lat, lng: p.lng } : null);
    };

    const accion = async (fn: () => Promise<unknown>, aviso: string) => {
        setOcupado(true);
        try {
            await fn();
            avisar(aviso);
            abrir(null);
            cargar();
            onCambio();
        } catch (e) {
            void Swal.fire("", mensajeError(e), "error");
        } finally { setOcupado(false); }
    };

    const confirmar = (p: PorConfirmar, c: Candidato) =>
        accion(() => api.post(`/mapa/puntos/${p.id}/confirmar`, { clienteId: c.id }), `${p.nombre} quedó como ${c.nombre}`);
    const aPotencial = (p: PorConfirmar) => accion(() => api.post(`/mapa/puntos/${p.id}/potencial`), `${p.nombre} quedó como potencial`);
    const borrar = async (p: PorConfirmar) => {
        const r = await Swal.fire({
            title: `¿Borrar “${p.nombre}”?`, text: "El punto sale del mapa. Queda anotado en Actividad.", icon: "warning",
            showCancelButton: true, confirmButtonText: "Borrar", cancelButtonText: "Cancelar", confirmButtonColor: "#a32240",
        });
        if (r.isConfirmed) await accion(() => api.delete(`/mapa/puntos/${p.id}`), `${p.nombre} se borró del mapa`);
    };

    const f = normalizar(filtro);
    const coincide = (...t: (string | null)[]) => !f || t.some((x) => normalizar(x).includes(f));
    const porConfirmar = (datos?.porConfirmar ?? []).filter((p) => coincide(p.nombre, p.nota, ...p.candidatos.map((c) => c.nombre)));
    const sinUbicar = (datos?.sinUbicar ?? []).filter((c) => coincide(c.nombre, c.rif, c.lugar, c.direccion, c.vendedor));
    const pestanaBoton = (id: typeof pestana, texto: string, n: number | undefined) => (
        <button type="button" role="tab" aria-selected={pestana === id} onClick={() => { setPestana(id); abrir(null); }}
            className="min-h-11 flex-1 rounded-md px-3 text-sm font-medium text-muted-foreground aria-selected:bg-card aria-selected:text-foreground aria-selected:shadow-sm">
            {texto}{n !== undefined ? ` (${n})` : ""}
        </button>
    );

    return (
        <div>
            <div className="grid gap-2 p-4 pb-2">
                <button type="button" className={`${claseVolver} justify-self-start`} onClick={onVolver}>← Volver a la lista</button>
                <h2 className="text-xl font-bold">Por completar</h2>
                {veTodos && (
                    <div role="tablist" className="flex gap-1 rounded-lg bg-muted p-1">
                        {pestanaBoton("porConfirmar", "Por confirmar", datos?.porConfirmar.length)}
                        {pestanaBoton("sinUbicar", "Sin ubicar", datos?.sinUbicar.length)}
                    </div>
                )}
                <p className="text-sm text-muted-foreground">
                    {pestana === "porConfirmar"
                        ? "Puntos del mapa de Google que no se pudieron unir solos con un cliente de Valery. Elige el cliente, pásalo a potencial o bórralo."
                        : "Clientes de Valery que todavía no tienen punto, de mayor a menor compra. Toca uno para ubicarlo."}
                </p>
                <input value={filtro} onChange={(e) => setFiltro(e.target.value)} placeholder="Filtrar esta lista" aria-label="Filtrar esta lista" className={claseCampo} />
                {pestana === "sinUbicar" && (
                    <label className="flex min-h-11 items-center gap-2 text-sm">
                        <input type="checkbox" checked={todos} onChange={(e) => setTodos(e.target.checked)} className="h-4 w-4 accent-[#a32240]" />
                        Incluir los que no compraron en 12 meses
                    </label>
                )}
            </div>
            {error && <p className="px-4 text-sm text-destructive">{error}</p>}
            {!datos && !error && <p className="px-4 text-sm text-muted-foreground">Cargando…</p>}

            {datos && pestana === "porConfirmar" && (porConfirmar.length ? porConfirmar.map((p) => (
                <div key={p.id} className="border-t border-border">
                    <button type="button" aria-expanded={abierto === p.id} onClick={() => abrir(abierto === p.id ? null : p)}
                        className="flex min-h-[52px] w-full items-center gap-2.5 px-4 py-2.5 text-left hover:bg-background">
                        <span className="h-3 w-3 flex-none rounded-full border-2" style={{ borderColor: "#a32240" }} />
                        <span className="min-w-0">
                            <b className="block font-medium">{p.nombre}</b>
                            <small className="text-[13px] text-muted-foreground">
                                {p.candidatos.length ? `${p.candidatos.length} posible${p.candidatos.length === 1 ? "" : "s"} cliente${p.candidatos.length === 1 ? "" : "s"}` : "Sin candidatos"}
                                {p.nota ? ` · ${p.nota}` : ""}
                            </small>
                        </span>
                    </button>
                    {abierto === p.id && (
                        <div className="grid gap-2 px-4 pb-4">
                            {p.candidatos.length > 0 && <p className="text-sm font-medium">¿Cuál de estos es?</p>}
                            {p.candidatos.map((c) => <FilaCandidato key={c.id} c={c} onElegir={(x) => void confirmar(p, x)} ocupado={ocupado} />)}
                            <BuscarClienteValery onElegir={(c) => void confirmar(p, c)} ocupado={ocupado} />
                            <div className="grid grid-cols-2 gap-2 pt-1">
                                <button type="button" className={claseBoton} disabled={ocupado} onClick={() => void aPotencial(p)}>Es un potencial</button>
                                <button type="button" className={claseBoton} disabled={ocupado} onClick={() => void borrar(p)}>Borrar punto</button>
                            </div>
                        </div>
                    )}
                </div>
            )) : <p className="border-t border-border p-4 text-sm text-muted-foreground">{filtro ? "Nada coincide con el filtro." : "No queda ningún punto por confirmar."}</p>)}

            {datos && pestana === "sinUbicar" && (sinUbicar.length ? sinUbicar.map((c) => (
                <button key={c.clienteId} type="button" onClick={() => onUbicar(c)}
                    className="flex min-h-[52px] w-full items-center gap-2.5 border-t border-border px-4 py-2.5 text-left hover:bg-background">
                    <span className="h-3 w-3 flex-none rounded-full border-2" style={{ borderColor: "#d98a00" }} />
                    <span className="min-w-0">
                        <b className="block font-medium">{c.nombre}</b>
                        <small className="block text-[13px] text-muted-foreground">
                            {c.rif}{c.vendedor ? ` · ${c.vendedor}` : ""} · {c.compras12 > 0 ? `${usd(c.compras12)} en 12 meses` : `Última compra: ${fechaCorta(c.ultimaCompra)}`}
                        </small>
                        {(c.lugar || c.direccion) && <small className="block text-[13px] text-muted-foreground">{c.lugar || c.direccion}</small>}
                    </span>
                </button>
            )) : <p className="border-t border-border p-4 text-sm text-muted-foreground">{filtro ? "Nada coincide con el filtro." : "Todos estos clientes ya tienen ubicación."}</p>)}
            {datos && pestana === "sinUbicar" && datos.sinUbicar.length >= 500 && (
                <p className="px-4 pb-4 text-[13px] text-muted-foreground">Se muestran los primeros 500.</p>
            )}
            <div className="p-4 pt-2">
                <button type="button" className={claseBotonPrincipal} onClick={onVolver}>Listo</button>
            </div>
        </div>
    );
}
