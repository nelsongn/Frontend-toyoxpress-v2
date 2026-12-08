"use client";

import { useEffect, useState } from "react";
import { ChevronRight, Clock, PackageX, TrendingDown, TrendingUp } from "lucide-react";
import { api } from "@/lib/api";
import { cn } from "@/lib/utils";
import { num, pct, usd, variacion } from "@/components/analisis/formato";

/**
 * Resumen al abrir el asistente: ventas del último día cargado, clientes que pasaron de 60 días de
 * deuda esta semana y repuestos clase A que se agotan esta semana. Las cifras vienen calculadas del
 * servidor sin IA; solo al tocar una tarjeta se le pregunta al asistente para que la explique.
 */

type Resumen = {
    fecha: string;
    ventas: {
        fecha: string; venta: number; facturas: number; clientes: number;
        comparacion: { fecha: string; venta: number; facturas: number };
        mes: { desde: string; hasta: string; venta: number; facturas: number };
        mesAnterior: { desde: string; hasta: string; venta: number };
    };
    deudores: {
        dias: number; clientes: number; saldo: number;
        lista: { clienteId: number; nombre: string; saldo: number; vencido: number; diasMax: number }[];
    };
    agotandose: {
        dias: number; productos: number; yaAgotados: number;
        lista: { codigo: string; nombre: string; stock: number; ventaSemana: number; diasCobertura: number }[];
    };
};

// Se guarda unos minutos: abrir y cerrar el asistente o empezar otra conversación no vuelve a consultar
const VIGENCIA_MS = 10 * 60_000;
let guardado: { datos: Resumen; hora: number } | null = null;
const leerGuardado = () => (guardado && Date.now() - guardado.hora < VIGENCIA_MS ? guardado.datos : null);

const DIAS = ["dom", "lun", "mar", "mié", "jue", "vie", "sáb"];
const MESES = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"];

/** '2026-11-17' → 'mar 17 nov' */
function dia(f: string): string {
    const d = new Date(`${f.slice(0, 10)}T12:00:00Z`);
    return `${DIAS[d.getUTCDay()]} ${d.getUTCDate()} ${MESES[d.getUTCMonth()]}`;
}

function Variacion({ actual, anterior, texto }: { actual: number; anterior: number; texto: string }) {
    const v = variacion(actual, anterior);
    if (v == null) return <span>sin ventas el {texto} para comparar</span>;
    const sube = v >= 0;
    const Icono = sube ? TrendingUp : TrendingDown;
    return (
        <span className="inline-flex flex-wrap items-center gap-1">
            <span className={cn("inline-flex items-center gap-0.5 font-medium",
                sube ? "text-emerald-700 dark:text-emerald-400" : "text-red-700 dark:text-red-400")}>
                <Icono className="size-3.5" aria-hidden />
                {sube ? "+" : "−"}{pct(Math.abs(v))}
            </span>
            vs {texto}
        </span>
    );
}

function Tarjeta({ icono: Icono, titulo, onClick, children }: {
    icono: typeof Clock; titulo: string; onClick: () => void; children: React.ReactNode;
}) {
    return (
        <button type="button" onClick={onClick}
            className="group flex flex-col gap-1.5 rounded-lg border border-border bg-background px-3 py-2.5 text-left text-sm hover:border-primary/50 hover:bg-primary/5">
            <span className="flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
                <Icono className="size-3.5" aria-hidden />
                {titulo}
            </span>
            {children}
            <span className="flex items-center gap-0.5 self-end text-xs font-medium text-primary opacity-80 group-hover:opacity-100">
                Explícamelo <ChevronRight className="size-3.5" aria-hidden />
            </span>
        </button>
    );
}

export function ResumenDelDia({ onPreguntar }: { onPreguntar: (pregunta: string) => void }) {
    const [datos, setDatos] = useState<Resumen | null>(leerGuardado);
    const [fallo, setFallo] = useState(false);

    useEffect(() => {
        if (datos) return;
        let activo = true;
        api.get("/asistente/resumen")
            .then((r) => {
                if (!r.data?.success) throw new Error("sin resumen");
                guardado = { datos: r.data, hora: Date.now() };
                if (activo) setDatos(r.data);
            })
            .catch(() => { if (activo) setFallo(true); });
        return () => { activo = false; };
    }, [datos]);

    // Si el resumen no carga, el asistente sigue funcionando con las sugerencias de siempre
    if (fallo) return null;
    if (!datos) {
        return (
            <div className="flex flex-col gap-2" aria-busy="true" aria-label="Cargando el resumen del día">
                {[0, 1, 2].map((i) => <div key={i} className="h-[92px] animate-pulse rounded-lg border border-border bg-background" />)}
            </div>
        );
    }

    const { ventas, deudores, agotandose } = datos;
    const diaVentas = dia(ventas.fecha);
    const diaComparacion = dia(ventas.comparacion.fecha);
    const vDia = variacion(ventas.venta, ventas.comparacion.venta);
    const cambio = vDia == null ? "" : `${vDia >= 0 ? "subieron" : "bajaron"} ${pct(Math.abs(vDia))} frente al ${diaComparacion}`;

    return (
        <div className="flex flex-col gap-2">
            <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">Lo importante al {diaVentas}</p>

            <Tarjeta icono={TrendingUp} titulo={`Ventas del ${diaVentas}`}
                onClick={() => onPreguntar(
                    `Explícame las ventas del ${diaVentas}${cambio ? ` (${cambio})` : ""}. ¿Qué clientes y repuestos explican la diferencia?`)}>
                <span className="text-lg font-semibold tabular-nums">{usd(ventas.venta)}</span>
                <span className="text-xs text-muted-foreground">
                    <Variacion actual={ventas.venta} anterior={ventas.comparacion.venta} texto={diaComparacion} />
                    {" · "}{num(ventas.facturas)} {ventas.facturas === 1 ? "factura" : "facturas"}
                </span>
                <span className="flex flex-wrap items-center gap-x-1.5 text-xs text-muted-foreground">
                    <span>En el mes: <span className="font-medium text-foreground tabular-nums">{usd(ventas.mes.venta)}</span></span>
                    <Variacion actual={ventas.mes.venta} anterior={ventas.mesAnterior.venta} texto="el mismo tramo del mes anterior" />
                </span>
            </Tarjeta>

            <Tarjeta icono={Clock} titulo={`Pasaron de ${deudores.dias} días de deuda esta semana`}
                onClick={() => onPreguntar(deudores.clientes > 0
                    ? `¿Qué clientes pasaron de ${deudores.dias} días de deuda esta semana? Dame cuánto debe cada uno, desde cuándo, su vendedor y cuándo pagó por última vez.`
                    : `¿Qué clientes están por pasar de ${deudores.dias} días de deuda en los próximos días?`)}>
                {deudores.clientes > 0 ? (
                    <>
                        <span className="text-lg font-semibold tabular-nums">
                            {num(deudores.clientes)} {deudores.clientes === 1 ? "cliente" : "clientes"} · {usd(deudores.saldo)}
                        </span>
                        <ul className="flex flex-col gap-0.5 text-xs text-muted-foreground">
                            {deudores.lista.slice(0, 3).map((d) => (
                                <li key={d.clienteId} className="flex justify-between gap-2">
                                    <span className="truncate">{d.nombre}</span>
                                    <span className="shrink-0 tabular-nums">{usd(d.saldo)}</span>
                                </li>
                            ))}
                            {deudores.clientes > 3 && <li>y {num(deudores.clientes - 3)} más</li>}
                        </ul>
                    </>
                ) : (
                    <span className="text-sm text-muted-foreground">Ningún cliente cruzó los {deudores.dias} días esta semana.</span>
                )}
            </Tarjeta>

            <Tarjeta icono={PackageX} titulo="Clase A que se agotan esta semana"
                onClick={() => onPreguntar(agotandose.productos > 0
                    ? "¿Qué repuestos de clase A se agotan esta semana? Para cada uno dime stock, venta semanal, proveedor, cuánto tarda en llegar y cuánto pedir."
                    : "¿Qué repuestos de clase A están sin stock y cuánto debería pedir de cada uno?")}>
                {agotandose.productos > 0 ? (
                    <>
                        <span className="text-lg font-semibold tabular-nums">
                            {num(agotandose.productos)} {agotandose.productos === 1 ? "repuesto" : "repuestos"}
                        </span>
                        <ul className="flex flex-col gap-0.5 text-xs text-muted-foreground">
                            {agotandose.lista.slice(0, 3).map((p) => (
                                <li key={p.codigo} className="flex justify-between gap-2">
                                    <span className="truncate"><span className="font-medium text-foreground">{p.codigo}</span> {p.nombre}</span>
                                    <span className="shrink-0 tabular-nums">quedan {num(p.stock)}</span>
                                </li>
                            ))}
                            {agotandose.productos > 3 && <li>y {num(agotandose.productos - 3)} más</li>}
                        </ul>
                    </>
                ) : (
                    <span className="text-sm text-muted-foreground">Ninguno se acaba esta semana.</span>
                )}
                {agotandose.yaAgotados > 0 && (
                    <span className="text-xs text-muted-foreground">
                        {agotandose.productos > 0 ? "Además, " : ""}{num(agotandose.yaAgotados)} de clase A ya {agotandose.yaAgotados === 1 ? "está" : "están"} en cero.
                    </span>
                )}
            </Tarjeta>
        </div>
    );
}
