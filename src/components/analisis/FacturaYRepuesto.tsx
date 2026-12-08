"use client";

import { useEffect, useState } from "react";
import { CheckCircle2, History, Loader2, PackagePlus } from "lucide-react";
import { api } from "@/lib/api";
import { cn } from "@/lib/utils";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { MovimientosProductoModal } from "@/components/productos/MovimientosProductoModal";
import { mensajeError, td, tdCodigo, tdNum, th, thNum } from "./Bloques";
import { decimal, fecha, num, pct, usd } from "./formato";
import { useContextoAsistente } from "@/lib/store/useContextoAsistente";

/**
 * Pedido de Javier (4-dic-2026): desde el estado de cuenta se abre una factura con sus repuestos y,
 * con otro clic, la ficha de cada repuesto: cuánto hay, cuánto se vende y se compra, para cuántos días
 * alcanza y cuánto pedir. Desde la ficha se suma al borrador de pedido del proveedor.
 */

/**
 * Pide una ruta de análisis y la vuelve a pedir si cambia. Mientras carga, conserva lo anterior
 * si es del mismo grupo (el mismo repuesto con otra cobertura, o después de agregarlo al pedido).
 */
function useConsulta<T>(ruta: string | null, grupo: string | null = ruta) {
    const [estado, setEstado] = useState<{ ruta: string; grupo: string | null; datos: T | null; error: string | null } | null>(null);
    useEffect(() => {
        if (!ruta) return;
        let vigente = true;
        api.get(`/analitica/${ruta}`)
            .then((r) => vigente && setEstado({ ruta, grupo, datos: r.data, error: null }))
            .catch((e) => vigente && setEstado({ ruta, grupo, datos: null, error: mensajeError(e, "No se pudo cargar.") }));
        return () => { vigente = false; };
    }, [ruta, grupo]);
    const listo = !!ruta && estado?.ruta === ruta;
    const anteriores = !!ruta && estado?.grupo === grupo ? estado.datos : null;
    return { datos: listo ? estado.datos : anteriores, error: listo ? estado.error : null };
}

function Cargando({ error, texto }: { error: string | null; texto: string }) {
    return error
        ? <p className="py-6 text-sm text-red-600 dark:text-red-400">{error}</p>
        : <p className="flex items-center gap-2 py-10 text-sm text-muted-foreground"><Loader2 className="h-4 w-4 animate-spin" /> {texto}</p>;
}

// ---------------------------------------------------------------------------------------------
// Factura con sus repuestos
// ---------------------------------------------------------------------------------------------

interface LineaFactura {
    linea: number; codigo: string; descripcion: string; cantidad: number; precio: number; descuento: number; total: number;
    stock: number; esRepuesto: boolean; devuelto: number; costo?: number; margen?: number;
}
interface Factura {
    verCostos: boolean;
    documento: {
        id: number; tipo: string; etiqueta: string; numero: string; fecha: string; vencimiento: string | null; condicion: string;
        cliente: string; vendedor: string; subtotal: number; descuento: number; impuesto: number; total: number;
    };
    lineas: LineaFactura[];
}

/** Factura (o nota de entrega) con sus repuestos; cada repuesto abre su ficha. */
export function FacturaModal({ documentoId, onClose }: { documentoId: number | null; onClose: () => void }) {
    const { datos, error } = useConsulta<Factura>(documentoId ? `documentos-venta/${documentoId}` : null);
    const [repuesto, setRepuesto] = useState<string | null>(null);
    const d = datos?.documento;
    const ver = !!datos?.verCostos;
    useContextoAsistente("factura", documentoId && d ? `${d.etiqueta} ${d.numero}` : null, 4,
        documentoId && d ? `documento_id ${documentoId} de ${d.cliente}, ${d.fecha}` : undefined);

    return (
        <>
            <Dialog open={documentoId != null} onOpenChange={(abierto) => !abierto && onClose()}>
                <DialogContent className="flex max-h-[90vh] flex-col gap-4 overflow-hidden sm:max-w-[960px]">
                    <DialogHeader>
                        <DialogTitle className="pr-6">{d ? `${d.etiqueta} ${d.numero}` : "Factura"}</DialogTitle>
                        <DialogDescription>
                            {d ? `${d.cliente} · ${fecha(d.fecha)}${d.vencimiento ? ` · vence ${fecha(d.vencimiento)}` : ""} · Vendedor: ${d.vendedor}` : "Cargando…"}
                        </DialogDescription>
                    </DialogHeader>
                    {!datos || !d ? (
                        <Cargando error={error} texto="Cargando la factura…" />
                    ) : (
                        <>
                            <p className="text-xs text-muted-foreground">Toca un repuesto para ver su stock, cuánto se vende y cuánto pedir.</p>
                            <div className="min-h-0 flex-1 overflow-auto">
                                <table className="w-full min-w-[640px] text-sm">
                                    <thead className="sticky top-0 bg-background">
                                        <tr>
                                            <th className={th}>Código</th><th className={th}>Repuesto</th><th className={thNum}>Cant.</th>
                                            <th className={thNum}>Precio</th><th className={thNum}>Total</th>
                                            {ver && <th className={thNum}>Margen</th>}
                                            <th className={thNum}>Stock hoy</th>
                                        </tr>
                                    </thead>
                                    <tbody>
                                        {datos.lineas.map((l) => (
                                            <tr
                                                key={l.linea}
                                                onClick={l.esRepuesto ? () => setRepuesto(l.codigo) : undefined}
                                                className={cn(l.esRepuesto && "cursor-pointer hover:bg-muted")}
                                            >
                                                <td className={tdCodigo}>
                                                    {l.esRepuesto
                                                        ? <button type="button" className="font-mono text-primary underline-offset-2 hover:underline" onClick={(e) => { e.stopPropagation(); setRepuesto(l.codigo); }}>{l.codigo}</button>
                                                        : l.codigo}
                                                </td>
                                                <td className={td}>
                                                    {l.descripcion}
                                                    {l.devuelto > 0 && <span className="block text-[11px] text-amber-700 dark:text-amber-300">Devolvió {num(l.devuelto)}</span>}
                                                </td>
                                                <td className={tdNum}>{num(l.cantidad)}</td>
                                                <td className={tdNum}>{usd(l.precio)}{l.descuento > 0 && <span className="block text-[11px] text-muted-foreground">−{decimal(l.descuento, 1)} %</span>}</td>
                                                <td className={tdNum}>{usd(l.total)}</td>
                                                {ver && <td className={cn(tdNum, (l.margen ?? 0) < 0 && "text-red-600 dark:text-red-400")}>{l.total ? pct((l.margen ?? 0) / l.total) : "—"}</td>}
                                                <td className={cn(tdNum, l.esRepuesto && l.stock <= 0 && "font-semibold text-red-600 dark:text-red-400")}>{l.esRepuesto ? num(l.stock) : ""}</td>
                                            </tr>
                                        ))}
                                    </tbody>
                                </table>
                            </div>
                            <div className="flex flex-wrap justify-end gap-x-6 gap-y-1 border-t border-border pt-3 text-sm">
                                {d.descuento > 0 && <span className="text-muted-foreground">Subtotal {usd(d.subtotal)} · Descuento −{usd(d.descuento)}</span>}
                                {d.impuesto > 0 && <span className="text-muted-foreground">Impuesto {usd(d.impuesto)}</span>}
                                <span className="font-semibold">Total {usd(d.total)}</span>
                            </div>
                        </>
                    )}
                </DialogContent>
            </Dialog>
            <FichaRepuestoModal codigo={repuesto} onClose={() => setRepuesto(null)} />
        </>
    );
}

// ---------------------------------------------------------------------------------------------
// Ficha del repuesto
// ---------------------------------------------------------------------------------------------

interface Periodo { unidades: number; monto?: number; clientes?: number; facturas?: number; compras?: number; margen?: number }
interface ProveedorFicha { id: number; nombre: string; ultimaCompra: string; transito: number; sugerido: number; enBorrador: number; costo?: number }
interface Ficha {
    datosAl: string; verCostos: boolean; cobertura: number; coberturas: number[];
    repuesto: {
        codigo: string; nombre: string; nombreCorto: string | null; familia: string | null; activo: boolean; marca: string | null; origen: string | null;
        precios: { detal: number; mayor: number; minimo: number; oferta: number }; costoPromedio?: number; ultimoCosto?: number | null;
    };
    stock: { total: number; depositos: { deposito: string; cantidad: number; ubicacion: string | null }[] };
    ventas: { meses6: Periodo; meses12: Periodo; ultimaVenta: string | null; clientes: { id: number; nombre: string; unidades: number; monto: number; ultima: string }[] };
    compras: { meses6: Periodo; meses12: Periodo; ultima: { proveedor: string; fecha: string; numero: string; cantidad: number; costo?: number } | null };
    margen12: number | null;
    clase: "A" | "B" | "C" | "sin_venta";
    clave: boolean;
    demanda: {
        ventaMes: number; puntual: boolean; diasAlcanza: number | null; enCamino: number; transito: number; sugerido: number;
        pedidos: { id: number; numero: string; proveedor: string; fecha: string; llegadaEstimada: string; pendiente: number }[];
    };
    proveedores: ProveedorFicha[];
}

const CLASE: Record<Ficha["clase"], string> = { A: "A · se vende mucho", B: "B · venta media", C: "C · se vende poco", sin_venta: "Sin venta en 12 meses" };
const boton = "inline-flex items-center gap-1.5 rounded-md border border-border px-3 py-1.5 text-xs font-medium hover:bg-muted";
const control = "rounded-md border border-border bg-background px-2 py-1.5 text-sm text-foreground";

function Dato({ titulo, valor, detalle, alerta }: { titulo: string; valor: React.ReactNode; detalle?: React.ReactNode; alerta?: boolean }) {
    return (
        <div className="rounded-lg border border-border p-3">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">{titulo}</p>
            <p className={cn("mt-1 font-mono text-xl font-semibold tabular-nums", alerta && "text-red-600 dark:text-red-400")}>{valor}</p>
            {detalle && <p className="mt-0.5 text-xs text-muted-foreground">{detalle}</p>}
        </div>
    );
}

/** Ficha de un repuesto: stock, ventas, compras, cuánto pedir y agregar al borrador de pedido. */
export function FichaRepuestoModal({ codigo, onClose }: { codigo: string | null; onClose: () => void }) {
    const [cobertura, setCobertura] = useState(30);
    const [recarga, setRecarga] = useState(0);
    const { datos, error } = useConsulta<Ficha>(codigo ? `repuestos/${encodeURIComponent(codigo)}?cobertura=${cobertura}&r=${recarga}` : null, codigo);
    const [movimientos, setMovimientos] = useState(false);
    useContextoAsistente("repuesto", codigo ? `Repuesto ${codigo}` : null, 5, codigo ? `ficha abierta del repuesto ${codigo}${datos ? ` (${datos.repuesto.nombre})` : ""}` : undefined);

    return (
        <>
            <Dialog open={!!codigo} onOpenChange={(abierto) => !abierto && onClose()}>
                <DialogContent className="flex max-h-[90vh] flex-col gap-4 overflow-y-auto sm:max-w-[960px]">
                    <DialogHeader>
                        <DialogTitle className="pr-6">Ficha del repuesto</DialogTitle>
                        <DialogDescription>
                            <span className="font-mono">{codigo}</span> · {datos?.repuesto.nombre ?? "Cargando…"}
                        </DialogDescription>
                    </DialogHeader>
                    {!datos ? (
                        <Cargando error={error} texto="Cargando la ficha…" />
                    ) : (
                        <ContenidoFicha
                            key={datos.repuesto.codigo}
                            ficha={datos}
                            cobertura={cobertura}
                            onCobertura={setCobertura}
                            onMovimientos={() => setMovimientos(true)}
                            onAgregado={() => setRecarga((n) => n + 1)}
                        />
                    )}
                </DialogContent>
            </Dialog>
            <MovimientosProductoModal codigo={movimientos ? codigo : null} nombre={datos?.repuesto.nombre} onClose={() => setMovimientos(false)} />
        </>
    );
}

function ContenidoFicha({ ficha, cobertura, onCobertura, onMovimientos, onAgregado }: {
    ficha: Ficha; cobertura: number; onCobertura: (c: number) => void; onMovimientos: () => void; onAgregado: () => void;
}) {
    const r = ficha.repuesto;
    const dem = ficha.demanda;
    const ubicaciones = ficha.stock.depositos.filter((d) => d.ubicacion).map((d) => `${ficha.stock.depositos.length > 1 ? `${d.deposito} ` : ""}${d.ubicacion}`);
    const marca = [r.marca, r.origen].filter(Boolean).join(" · ");

    return (
        <div className="space-y-4">
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm">
                {r.familia && <span className="text-muted-foreground">{r.familia}</span>}
                {marca && <span>{marca}</span>}
                {r.nombreCorto && <span className="font-mono text-xs text-muted-foreground">{r.nombreCorto}</span>}
                {!r.activo && <span className="rounded bg-muted px-1.5 py-0.5 text-[11px]">Inactivo</span>}
                <span className={cn("rounded px-1.5 py-0.5 text-[11px] font-medium", ficha.clave ? "bg-primary/10 text-primary" : "bg-muted text-muted-foreground")}>
                    {ficha.clave ? "Repuesto clave · " : ""}Clase {CLASE[ficha.clase]}
                </span>
                <button type="button" onClick={onMovimientos} className={cn(boton, "ml-auto")}><History className="h-3.5 w-3.5" /> Ver movimientos</button>
            </div>

            <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
                <Dato titulo="Stock" valor={num(ficha.stock.total)} alerta={ficha.stock.total <= 0} detalle={ubicaciones.length ? `Ubicación ${ubicaciones.join(", ")}` : "Sin ubicación"} />
                <Dato
                    titulo="Se vende al mes"
                    valor={decimal(dem.ventaMes, 1)}
                    detalle={dem.puntual ? "Venta puntual: no se repite" : "Promedio de 24 meses, el último año pesa el doble"}
                />
                <Dato
                    titulo="Alcanza para"
                    valor={dem.diasAlcanza == null ? "—" : `${num(dem.diasAlcanza)} días`}
                    alerta={dem.diasAlcanza != null && dem.diasAlcanza < dem.transito}
                    detalle={dem.diasAlcanza != null && dem.diasAlcanza < dem.transito ? `Se acaba antes de que llegue un pedido (${num(dem.transito)} días)` : dem.enCamino > 0 ? `Más ${num(dem.enCamino)} en camino` : undefined}
                />
                <Dato
                    titulo={ficha.verCostos ? "Margen 12 meses" : "Última venta"}
                    valor={ficha.verCostos ? (ficha.margen12 == null ? "—" : pct(ficha.margen12)) : fecha(ficha.ventas.ultimaVenta)}
                    detalle={`Precio mínimo ${usd(r.precios.minimo)} · mayor ${usd(r.precios.mayor)}`}
                />
            </div>

            <div className="grid gap-4 md:grid-cols-2">
                <div>
                    <p className="mb-1 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">Vendido</p>
                    <table className="w-full text-sm">
                        <thead><tr><th className={th}></th><th className={thNum}>6 meses</th><th className={thNum}>12 meses</th></tr></thead>
                        <tbody>
                            <tr><td className={td}>Unidades</td><td className={tdNum}>{num(ficha.ventas.meses6.unidades)}</td><td className={tdNum}>{num(ficha.ventas.meses12.unidades)}</td></tr>
                            <tr><td className={td}>Monto</td><td className={tdNum}>{usd(ficha.ventas.meses6.monto)}</td><td className={tdNum}>{usd(ficha.ventas.meses12.monto)}</td></tr>
                            <tr><td className={td}>Clientes</td><td className={tdNum}>{num(ficha.ventas.meses6.clientes)}</td><td className={tdNum}>{num(ficha.ventas.meses12.clientes)}</td></tr>
                            {ficha.verCostos && <tr><td className={td}>Margen</td><td className={tdNum}>{usd(ficha.ventas.meses6.margen)}</td><td className={tdNum}>{usd(ficha.ventas.meses12.margen)}</td></tr>}
                        </tbody>
                    </table>
                </div>
                <div>
                    <p className="mb-1 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">Comprado</p>
                    <table className="w-full text-sm">
                        <thead><tr><th className={th}></th><th className={thNum}>6 meses</th><th className={thNum}>12 meses</th></tr></thead>
                        <tbody>
                            <tr><td className={td}>Unidades</td><td className={tdNum}>{num(ficha.compras.meses6.unidades)}</td><td className={tdNum}>{num(ficha.compras.meses12.unidades)}</td></tr>
                            <tr><td className={td}>Compras</td><td className={tdNum}>{num(ficha.compras.meses6.compras)}</td><td className={tdNum}>{num(ficha.compras.meses12.compras)}</td></tr>
                            {ficha.verCostos && <tr><td className={td}>Monto</td><td className={tdNum}>{usd(ficha.compras.meses6.monto)}</td><td className={tdNum}>{usd(ficha.compras.meses12.monto)}</td></tr>}
                        </tbody>
                    </table>
                    <p className="mt-2 text-xs text-muted-foreground">
                        {ficha.compras.ultima
                            ? <>Última compra: {ficha.compras.ultima.proveedor}, {fecha(ficha.compras.ultima.fecha)} · {num(ficha.compras.ultima.cantidad)} u.{ficha.compras.ultima.costo != null && ` a ${usd(ficha.compras.ultima.costo)}`}</>
                            : "No se ha comprado en los últimos 3 años."}
                    </p>
                </div>
            </div>

            {ficha.ventas.clientes.length > 0 && (
                <div>
                    <p className="mb-1 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">Quién lo compra (12 meses)</p>
                    <table className="w-full text-sm">
                        <tbody>
                            {ficha.ventas.clientes.map((c) => (
                                <tr key={c.id}>
                                    <td className={td}>{c.nombre}</td>
                                    <td className={tdNum}>{num(c.unidades)} u.</td>
                                    <td className={tdNum}>{usd(c.monto)}</td>
                                    <td className={cn(td, "whitespace-nowrap text-right text-xs text-muted-foreground")}>{fecha(c.ultima)}</td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>
            )}

            <Pedir ficha={ficha} cobertura={cobertura} onCobertura={onCobertura} onAgregado={onAgregado} />
        </div>
    );
}

/** Cuánto pedir (igual que el planificador) y agregar al borrador de pedido del proveedor. */
function Pedir({ ficha, cobertura, onCobertura, onAgregado }: { ficha: Ficha; cobertura: number; onCobertura: (c: number) => void; onAgregado: () => void }) {
    const dem = ficha.demanda;
    const [proveedorId, setProveedorId] = useState<number | null>(ficha.proveedores[0]?.id ?? null);
    const proveedor = ficha.proveedores.find((p) => p.id === proveedorId) ?? null;
    const sugerido = proveedor?.sugerido ?? dem.sugerido;
    // La cantidad escrita se guarda con el proveedor y la cobertura: si cambian, vuelve a la sugerida
    const claveCantidad = `${proveedorId}|${cobertura}`;
    const [escrita, setEscrita] = useState<{ clave: string; valor: string } | null>(null);
    const cantidad = escrita?.clave === claveCantidad ? escrita.valor : String(Math.max(sugerido, 1));
    const [estado, setEstado] = useState<{ ok: boolean; texto: string } | null>(null);
    const [guardando, setGuardando] = useState(false);

    const agregar = async () => {
        if (!proveedor) return;
        setGuardando(true);
        setEstado(null);
        try {
            const r = await api.post("/analitica/borradores", { proveedorId: proveedor.id, codigo: ficha.repuesto.codigo, cantidad: Number(cantidad) });
            const b = r.data.borrador;
            setEstado({ ok: true, texto: `Listo: ${cantidad} al borrador de ${proveedor.nombre} (${num(b.lineas.length)} repuestos${b.total != null ? `, ${usd(b.total)}` : ""}). Se envía desde el Planificador de compras.` });
            setEscrita(null);
            onAgregado();
        } catch (e) {
            setEstado({ ok: false, texto: mensajeError(e, "No se pudo agregar al pedido.") });
        } finally {
            setGuardando(false);
        }
    };

    const valida = /^\d+$/.test(cantidad) && Number(cantidad) > 0;

    return (
        <div className="space-y-3 rounded-lg border border-border p-3">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
                <p className="text-sm font-semibold">Cuánto pedir</p>
                <label className="inline-flex items-center gap-1 text-xs text-muted-foreground">
                    cubrir
                    <select aria-label="Días de venta a cubrir" value={cobertura} onChange={(e) => onCobertura(Number(e.target.value))} className="rounded border border-border bg-card px-1 py-0.5 text-xs text-foreground">
                        {ficha.coberturas.map((c) => <option key={c} value={c}>{c} días</option>)}
                    </select>
                    después de que llegue
                </label>
            </div>
            <p className="text-sm">
                {dem.puntual
                    ? "Se vendió una sola vez o en un solo mes: el planificador no lo repone."
                    : sugerido > 0
                        ? <>Con {proveedor ? `${proveedor.nombre} (llega en ~${num(proveedor.transito)} días)` : `un tránsito de ${num(dem.transito)} días`} hay que pedir <span className="font-semibold">{num(sugerido)}</span> para cubrir {cobertura} días.</>
                        : "Con el stock y lo que viene en camino alcanza: el planificador no pediría más."}
                {dem.enCamino > 0 && <span className="text-muted-foreground"> Ya vienen {num(dem.enCamino)} en camino.</span>}
            </p>
            {dem.pedidos.length > 0 && (
                <ul className="text-xs text-muted-foreground">
                    {dem.pedidos.map((p) => <li key={p.id}>{p.numero} · {p.proveedor} · faltan {num(p.pendiente)} · llega aprox. {fecha(p.llegadaEstimada)}</li>)}
                </ul>
            )}
            {!ficha.proveedores.length ? (
                <p className="text-xs text-muted-foreground">No se le ha comprado a ningún proveedor en los últimos 3 años, así que no hay a quién sumarlo. Pídelo desde el Planificador de compras.</p>
            ) : (
                <div className="flex flex-wrap items-end gap-2">
                    <label className="flex flex-col gap-1 text-xs text-muted-foreground">
                        Proveedor
                        <select aria-label="Proveedor" value={proveedorId ?? ""} onChange={(e) => setProveedorId(Number(e.target.value))} className={control}>
                            {ficha.proveedores.map((p) => (
                                <option key={p.id} value={p.id}>
                                    {p.nombre}{p.costo != null ? ` · ${usd(p.costo)}` : ""} · última compra {fecha(p.ultimaCompra)}
                                </option>
                            ))}
                        </select>
                    </label>
                    <label className="flex flex-col gap-1 text-xs text-muted-foreground">
                        Cantidad
                        <input
                            inputMode="numeric" aria-label="Cantidad a pedir" value={cantidad}
                            onChange={(e) => setEscrita({ clave: claveCantidad, valor: e.target.value.replace(/\D/g, "") })}
                            className={cn(control, "w-24 text-right font-mono")}
                        />
                    </label>
                    <button
                        type="button" disabled={!valida || guardando} onClick={agregar}
                        className="inline-flex items-center gap-1.5 rounded-md bg-primary px-3 py-2 text-xs font-medium text-primary-foreground disabled:opacity-60"
                    >
                        {guardando ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <PackagePlus className="h-3.5 w-3.5" />} Agregar al pedido
                    </button>
                    {proveedor && proveedor.enBorrador > 0 && (
                        <span className="pb-2 text-xs text-muted-foreground">Ya hay {num(proveedor.enBorrador)} en el borrador de este proveedor: se suman.</span>
                    )}
                </div>
            )}
            {estado && (
                <p className={cn("flex items-start gap-1.5 text-xs", estado.ok ? "text-emerald-700 dark:text-emerald-300" : "text-red-600 dark:text-red-400")}>
                    {estado.ok && <CheckCircle2 className="mt-px h-3.5 w-3.5 shrink-0" />} {estado.texto}
                </p>
            )}
        </div>
    );
}
