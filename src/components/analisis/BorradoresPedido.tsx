"use client";

import { useState } from "react";
import { FileSpreadsheet } from "lucide-react";
import { api } from "@/lib/api";
import { cn } from "@/lib/utils";
import { mensajeError, Panel, Tabla, td, tdCodigo, tdNum, th, thNum, useAnalitica } from "./Bloques";
import { fecha, num, usd } from "./formato";
import { ArticuloProveedor, excelParaProveedor } from "./exportarPedido";

interface LineaBorrador {
    linea: number; productoId: number; codigo: string; descripcion: string; cantidad: number; stock: number;
    costo?: number; articulo: ArticuloProveedor | null;
}
interface Borrador {
    id: number; proveedorId: number; proveedor: string; fecha: string; creadoPor: string | null;
    unidades: number; total?: number; lineas: LineaBorrador[];
}

const boton = "rounded-md border border-border px-2 py-1 text-xs font-medium text-muted-foreground hover:text-foreground";

/**
 * Borradores de pedido: lo que se va sumando desde la ficha de un repuesto (Cobranza → factura →
 * repuesto → Agregar al pedido). Hay uno por proveedor; al enviarlo pasa a "Pedidos en camino".
 * Solo se muestra si hay alguno.
 */
export function BorradoresPedido({ recarga, onCambio }: { recarga: number; onCambio: () => void }) {
    const { datos } = useAnalitica<{ borradores: Borrador[] }>(`borradores?r=${recarga}`, { conservar: true });
    const [abierto, setAbierto] = useState<number | null>(null);
    if (!datos?.borradores.length) return null;
    return (
        <Panel
            titulo="Borradores de pedido"
            detalle="Repuestos sumados desde la ficha de un repuesto, uno por proveedor. Todavía no cuentan como en camino: revisa las cantidades y envía el pedido cuando se lo mandes al proveedor."
        >
            <Tabla>
                <thead><tr><th className={th}>Proveedor</th><th className={thNum}>Repuestos</th><th className={thNum}>Unidades</th><th className={thNum}>Monto</th><th className={th}>Desde</th><th className={th}></th></tr></thead>
                <tbody>
                    {datos.borradores.map((b) => (
                        <FilaBorrador key={b.id} borrador={b} abierto={abierto === b.id} onAbrir={() => setAbierto(abierto === b.id ? null : b.id)} onCambio={onCambio} />
                    ))}
                </tbody>
            </Tabla>
        </Panel>
    );
}

function FilaBorrador({ borrador: b, abierto, onAbrir, onCambio }: { borrador: Borrador; abierto: boolean; onAbrir: () => void; onCambio: () => void }) {
    const [cantidades, setCantidades] = useState<Record<string, string>>({});
    const [confirmar, setConfirmar] = useState<"enviar" | "descartar" | null>(null);
    const [notas, setNotas] = useState("");
    const [fallo, setFallo] = useState<string | null>(null);
    const [guardando, setGuardando] = useState(false);

    const cambiadas = b.lineas
        .filter((l) => cantidades[l.codigo] != null && cantidades[l.codigo] !== "" && Number(cantidades[l.codigo]) !== l.cantidad)
        .map((l) => ({ codigo: l.codigo, cantidad: Math.max(0, Math.floor(Number(cantidades[l.codigo]))) }));

    const hacer = async (accion: () => Promise<unknown>, error: string) => {
        setFallo(null);
        setGuardando(true);
        try {
            await accion();
            setCantidades({});
            setConfirmar(null);
            onCambio();
        } catch (e) {
            setFallo(mensajeError(e, error));
        } finally {
            setGuardando(false);
        }
    };
    const guardar = () => hacer(() => api.put(`/analitica/borradores/${b.id}/lineas`, { lineas: cambiadas }), "No se pudo guardar el borrador.");
    const enviar = () => hacer(() => api.post(`/analitica/borradores/${b.id}/enviar`, { notas }), "No se pudo enviar el pedido.");
    const descartar = () => hacer(() => api.delete(`/analitica/borradores/${b.id}`), "No se pudo descartar el borrador.");

    return (
        <>
            <tr>
                <td className={td}>{b.proveedor}</td>
                <td className={tdNum}>{num(b.lineas.length)}</td>
                <td className={tdNum}>{num(b.unidades)}</td>
                <td className={tdNum}>{b.total != null ? usd(b.total) : "—"}</td>
                <td className={cn(td, "whitespace-nowrap text-xs text-muted-foreground")}>{fecha(b.fecha)}{b.creadoPor ? ` · ${b.creadoPor}` : ""}</td>
                <td className={cn(td, "whitespace-nowrap text-right")}>
                    <button type="button" className={boton} onClick={onAbrir}>{abierto ? "Ocultar" : "Revisar"}</button>
                </td>
            </tr>
            {abierto && (
                <tr>
                    <td colSpan={6} className="space-y-3 border-b border-border bg-muted px-3 py-3">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                            <p className="text-xs text-muted-foreground">Cambia una cantidad (0 la quita) y guarda. El costo es el de la última compra a este proveedor.</p>
                            {b.total != null && <button
                                type="button"
                                onClick={() => excelParaProveedor(b.lineas.map((l) => ({ codigo: l.codigo, nombre: l.descripcion, cantidad: l.cantidad, costo: l.costo ?? 0, articulo: l.articulo })), b.proveedor, b.fecha)}
                                className={cn(boton, "inline-flex items-center gap-1")}
                            >
                                <FileSpreadsheet className="h-3.5 w-3.5" /> Excel para el proveedor
                            </button>}
                        </div>
                        <table className="w-full text-xs">
                            <thead><tr><th className={th}>Código</th><th className={th}>Repuesto</th><th className={thNum}>Stock</th><th className={thNum}>Pedir</th>{b.total != null && <th className={thNum}>Costo</th>}</tr></thead>
                            <tbody>
                                {b.lineas.map((l) => (
                                    <tr key={l.codigo}>
                                        <td className={tdCodigo}>{l.codigo}</td>
                                        <td className={td}>{l.descripcion}</td>
                                        <td className={tdNum}>{num(l.stock)}</td>
                                        <td className={tdNum}>
                                            <span className="inline-flex items-center gap-1">
                                                <input
                                                    inputMode="numeric" aria-label={`Cantidad a pedir de ${l.codigo}`}
                                                    value={cantidades[l.codigo] ?? String(l.cantidad)}
                                                    onChange={(e) => { const v = e.target.value.replace(/\D/g, ""); setCantidades((c) => ({ ...c, [l.codigo]: v })); }}
                                                    className="w-16 rounded border border-border bg-card px-1.5 py-0.5 text-right font-mono"
                                                />
                                                <button type="button" className={boton} onClick={() => setCantidades((c) => ({ ...c, [l.codigo]: "0" }))}>Quitar</button>
                                            </span>
                                        </td>
                                        {l.costo != null && <td className={tdNum}>{usd(l.costo)}</td>}
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                        {fallo && <p className="text-xs text-red-600 dark:text-red-400">{fallo}</p>}
                        <div className="flex flex-wrap items-center gap-2">
                            <button type="button" disabled={!cambiadas.length || guardando} onClick={guardar} className={cn(boton, "disabled:opacity-60")}>
                                Guardar cantidades{cambiadas.length ? ` (${num(cambiadas.length)})` : ""}
                            </button>
                            {confirmar === "enviar" ? (
                                <span className="inline-flex flex-wrap items-center gap-1 text-xs">
                                    <input value={notas} onChange={(e) => setNotas(e.target.value)} placeholder="Nota (opcional)" aria-label="Nota del pedido" className="w-48 rounded border border-border bg-card px-1.5 py-0.5" />
                                    ¿Se lo enviaste al proveedor?
                                    <button type="button" disabled={guardando} className="rounded-md bg-primary px-2 py-1 text-xs font-medium text-primary-foreground disabled:opacity-60" onClick={enviar}>Sí, guardar pedido</button>
                                    <button type="button" className={boton} onClick={() => setConfirmar(null)}>No</button>
                                </span>
                            ) : confirmar === "descartar" ? (
                                <span className="inline-flex items-center gap-1 text-xs">
                                    ¿Descartar el borrador completo?
                                    <button type="button" disabled={guardando} className={cn(boton, "text-red-600 dark:text-red-400")} onClick={descartar}>Sí</button>
                                    <button type="button" className={boton} onClick={() => setConfirmar(null)}>No</button>
                                </span>
                            ) : (
                                <>
                                    <button type="button" disabled={!!cambiadas.length} onClick={() => setConfirmar("enviar")} className="rounded-md bg-primary px-3 py-1.5 text-xs font-medium text-primary-foreground disabled:opacity-60">Enviar pedido</button>
                                    <button type="button" onClick={() => setConfirmar("descartar")} className={boton}>Descartar</button>
                                    {cambiadas.length > 0 && <span className="text-xs text-muted-foreground">Guarda las cantidades antes de enviar.</span>}
                                </>
                            )}
                        </div>
                    </td>
                </tr>
            )}
        </>
    );
}
