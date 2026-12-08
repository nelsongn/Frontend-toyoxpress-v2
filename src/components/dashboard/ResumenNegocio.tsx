"use client";

import { useState } from "react";
import { AlertTriangle, ChartColumn, Clock, HandCoins, Package, PackageX, Users, Bike, Wallet } from "lucide-react";
import { cn } from "@/lib/utils";
import { mesCerrado, type DatosNegocio } from "./perfil";
import {
    Fila, FilaKpis, Kpi, Tarjeta, Vacio, Variacion, diasEntre, fechaCorta, nombreMes, nombrePropio, porcentaje, sumarMeses, usd,
} from "./piezas";

interface Props {
    datos: DatosNegocio;
    /** Última factura cargada (AAAA-MM-DD) */
    fechaDatos: string;
    ultimaCargaValery: string | null;
    /** Hoy en Caracas (AAAA-MM-DD) */
    hoy: string;
}

/** Tramos de antigüedad de lo por cobrar: verde (al día) a rojo (más de 60 días). */
const TRAMOS = [
    { clave: "alDia", nombre: "Al día", color: "bg-emerald-500" },
    { clave: "d1a30", nombre: "1 a 30 días", color: "bg-amber-400" },
    { clave: "d31a60", nombre: "31 a 60 días", color: "bg-orange-500" },
    { clave: "mas60", nombre: "Más de 60 días", color: "bg-red-600" },
] as const;

/**
 * Resumen del negocio (perfil con acceso a Análisis): ventas y margen del mes, cobranza,
 * ventas por mes, antigüedad de lo por cobrar, morosos, quiebres de stock, vendedores y caja.
 * Al tocar un mes del gráfico, los indicadores pasan a ese mes.
 */
export function ResumenNegocio({ datos, fechaDatos, ultimaCargaValery, hoy }: Props) {
    const mesDatos = fechaDatos.slice(0, 7);
    const [mes, setMes] = useState(() => mesCerrado(fechaDatos));
    const enCurso = mes === mesDatos && mes !== mesCerrado(fechaDatos);

    const venta = (m: string) => datos.ventas.find((v) => v.mes === m);
    const actual = venta(mes) ?? { mes, venta: 0, costo: 0, facturas: 0 };
    const anterior = venta(sumarMeses(mes, -1));
    const haceUnAnio = venta(sumarMeses(mes, -12));
    const ganancia = actual.venta - actual.costo;
    const margen = actual.venta ? (ganancia / actual.venta) * 100 : 0;
    const margenAnterior = anterior?.venta ? ((anterior.venta - anterior.costo) / anterior.venta) * 100 : null;
    const cobrado = datos.cobrado.find((c) => c.mes === mes)?.cobrado ?? 0;
    const delivery = datos.delivery.find((d) => d.mes === mes);

    // 13 meses hasta el de los datos; si ese mes no terminó, va marcado como "en curso"
    const barras = Array.from({ length: 13 }, (_, i) => sumarMeses(mesDatos, i - 12))
        .map((m) => ({ mes: m, venta: venta(m)?.venta ?? 0, parcial: m === mesDatos && mesCerrado(fechaDatos) !== mesDatos }));
    const maximo = Math.max(...barras.map((b) => b.venta), 1);

    const vendedores = datos.vendedores.filter((v) => v.mes === mes).sort((a, b) => b.venta - a.venta).slice(0, 6);
    const maxVendedor = Math.max(...vendedores.map((v) => v.venta), 1);

    const pendientes = datos.pendientes.reduce((s, p) => ({ n: s.n + p.cantidad, monto: s.monto + p.monto }), { n: 0, monto: 0 });
    const diasCarga = ultimaCargaValery ? diasEntre(ultimaCargaValery.slice(0, 10), hoy) : null;

    return (
        <div className="space-y-4">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
                <p className="text-sm text-muted-foreground">
                    <span className="font-medium capitalize text-foreground">{nombreMes(mes)} {mes.slice(0, 4)}</span>
                    {enCurso ? ` · en curso, hasta el ${fechaCorta(fechaDatos)}` : anterior ? ` · comparado con ${nombreMes(sumarMeses(mes, -1))}` : ""}
                </p>
                {mes !== mesCerrado(fechaDatos) && (
                    <button type="button" onClick={() => setMes(mesCerrado(fechaDatos))} className="text-xs font-medium text-primary hover:underline dark:text-red-400">
                        Volver a {nombreMes(mesCerrado(fechaDatos))}
                    </button>
                )}
            </div>

            {diasCarga !== null && diasCarga >= 2 && (
                <p role="status" className="flex items-center gap-2 rounded-md border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-xs text-amber-700 dark:text-amber-300">
                    <AlertTriangle className="h-4 w-4 shrink-0" aria-hidden="true" />
                    Ventas y cobranza de Valery al {fechaCorta(fechaDatos, true)}: la última carga fue hace {diasCarga} días.
                </p>
            )}

            <FilaKpis>
                <Kpi
                    etiqueta="Ventas netas"
                    valor={usd(actual.venta)}
                    detalle={
                        enCurso ? (
                            anterior ? <>va {porcentaje((actual.venta / (anterior.venta || 1)) * 100, 0)} de {nombreMes(anterior.mes)}</> : `${actual.facturas} facturas`
                        ) : (
                            <>
                                {anterior && <><Variacion actual={actual.venta} anterior={anterior.venta} /> vs {nombreMes(anterior.mes, true)}</>}
                                {haceUnAnio && <> · <Variacion actual={actual.venta} anterior={haceUnAnio.venta} /> vs {nombreMes(haceUnAnio.mes, true)} {haceUnAnio.mes.slice(2, 4)}</>}
                            </>
                        )
                    }
                />
                <Kpi
                    etiqueta="Margen bruto"
                    valor={porcentaje(margen)}
                    detalle={<>{usd(ganancia)} de ganancia{margenAnterior !== null && <> · {nombreMes(sumarMeses(mes, -1), true)} {porcentaje(margenAnterior)}</>}</>}
                />
                <Kpi
                    etiqueta="Por cobrar"
                    valor={usd(datos.cxc.total)}
                    detalle={
                        datos.cxc.mas60 > 0 ? (
                            <span className="text-red-600 dark:text-red-400">{usd(datos.cxc.mas60)} con más de 60 días</span>
                        ) : (
                            `${datos.cxc.clientes} clientes`
                        )
                    }
                />
                <Kpi
                    etiqueta={`Cobrado en ${nombreMes(mes)}`}
                    valor={usd(cobrado)}
                    detalle={actual.venta > 0 ? `${porcentaje((cobrado / actual.venta) * 100, 0)} de lo vendido` : undefined}
                />
            </FilaKpis>

            <div className="grid gap-4 lg:grid-cols-5">
                <Tarjeta titulo="Ventas por mes" icono={ChartColumn} nota="netas de devoluciones · toca un mes" className="lg:col-span-3">
                    <div className="flex h-36 items-end gap-1 pt-3" role="group" aria-label="Ventas netas por mes">
                        {barras.map((b) => (
                            <button
                                key={b.mes}
                                type="button"
                                onClick={() => setMes(b.mes)}
                                aria-pressed={b.mes === mes}
                                aria-label={`${nombreMes(b.mes)} ${b.mes.slice(0, 4)}: ${usd(b.venta)}${b.parcial ? " (en curso)" : ""}`}
                                title={`${nombreMes(b.mes)} ${b.mes.slice(0, 4)}: ${usd(b.venta)}${b.parcial ? " (en curso)" : ""}`}
                                className="group flex h-full flex-1 items-end"
                            >
                                <span
                                    className={cn(
                                        "w-full rounded-t-[4px] transition-colors",
                                        b.mes === mes ? "bg-primary dark:bg-red-400" : "bg-muted-foreground/30 group-hover:bg-muted-foreground/50",
                                        b.parcial && b.mes !== mes && "bg-muted-foreground/15"
                                    )}
                                    style={{ height: `${Math.max(2, Math.round((b.venta / maximo) * 100))}%` }}
                                />
                            </button>
                        ))}
                    </div>
                    <div className="flex gap-1 pb-2 pt-1" aria-hidden="true">
                        {barras.map((b) => (
                            <span key={b.mes} className={cn("flex-1 text-center text-[10px] text-muted-foreground", b.mes === mes && "font-semibold text-foreground")}>
                                {nombreMes(b.mes, true)}{b.parcial ? "*" : ""}
                            </span>
                        ))}
                    </div>
                </Tarjeta>

                <Tarjeta titulo="Por cobrar por antigüedad" icono={Clock} enlace={{ href: "/analisis?vista=cobranza", texto: "Cobranza" }} className="lg:col-span-2">
                    <div className="my-3 flex h-3.5 gap-0.5 overflow-hidden rounded" role="img" aria-label="Por cobrar por antigüedad">
                        {TRAMOS.map((t) =>
                            datos.cxc[t.clave] > 0 ? (
                                <span key={t.clave} className={t.color} style={{ flexGrow: datos.cxc[t.clave] }} title={`${t.nombre}: ${usd(datos.cxc[t.clave])}`} />
                            ) : null
                        )}
                    </div>
                    {TRAMOS.map((t) => (
                        <Fila
                            key={t.clave}
                            izquierda={
                                <span className="flex items-center gap-2">
                                    <span className={cn("h-2 w-2 shrink-0 rounded-sm", t.color)} aria-hidden="true" />
                                    {t.nombre}
                                </span>
                            }
                            derecha={
                                <span className="font-mono tabular-nums">
                                    {usd(datos.cxc[t.clave])}{" "}
                                    <span className="text-xs text-muted-foreground">· {porcentaje(datos.cxc.total ? (datos.cxc[t.clave] / datos.cxc.total) * 100 : 0, 0)}</span>
                                </span>
                            }
                        />
                    ))}
                </Tarjeta>
            </div>

            <div className="grid gap-4 md:grid-cols-2">
                <Tarjeta titulo="Clientes que más deben" icono={HandCoins} nota="vencido" enlace={{ href: "/analisis?vista=cobranza", texto: "Ver" }}>
                    {datos.morosos.length === 0 ? (
                        <Vacio>Nadie tiene deuda vencida.</Vacio>
                    ) : (
                        datos.morosos.map((c) => (
                            <Fila
                                key={c.clienteId}
                                izquierda={<span className="block truncate" title={c.nombre}>{nombrePropio(c.nombre)}</span>}
                                derecha={
                                    <span className="font-mono tabular-nums">
                                        {usd(c.vencido)}{" "}
                                        <span className={cn("text-xs", c.dias > 60 ? "text-red-600 dark:text-red-400" : "text-muted-foreground")}>· {c.dias} d</span>
                                    </span>
                                }
                            />
                        ))
                    )}
                </Tarjeta>

                <Tarjeta titulo="Se agotan los que más venden" icono={PackageX} enlace={{ href: "/analisis?vista=planificador", texto: "Pedir" }}>
                    <p className="pt-2 text-xs text-muted-foreground">
                        {datos.quiebres.agotados} de los 100 más vendidos sin stock
                        {datos.quiebres.bajos > 0 ? ` · ${datos.quiebres.bajos} por agotarse` : ""}
                    </p>
                    {datos.quiebres.lista.map((p) => (
                        <Fila
                            key={p.codigo}
                            izquierda={<span className="block truncate" title={`${p.codigo} · ${p.descripcion}`}>{p.descripcion}</span>}
                            derecha={
                                <span className="text-xs">
                                    <span className={cn("font-mono font-semibold tabular-nums", p.stock <= 0 ? "text-red-600 dark:text-red-400" : "text-foreground")}>{p.stock}</span>
                                    <span className="text-muted-foreground"> · vende {p.vendidas}/trim</span>
                                </span>
                            }
                        />
                    ))}
                </Tarjeta>

                <Tarjeta titulo="Vendedores" icono={Users} nota={`${nombreMes(mes, true)} · venta y margen`}>
                    {vendedores.length === 0 ? (
                        <Vacio>Sin ventas en {nombreMes(mes)}.</Vacio>
                    ) : (
                        vendedores.map((v) => (
                            <div key={v.nombre} className="py-1.5 text-sm">
                                <div className="flex justify-between gap-2">
                                    <span className="truncate">{nombrePropio(v.nombre)}</span>
                                    <span className="shrink-0 font-mono tabular-nums">
                                        {usd(v.venta)} <span className="text-xs text-muted-foreground">· {porcentaje(v.venta ? ((v.venta - v.costo) / v.venta) * 100 : 0)}</span>
                                    </span>
                                </div>
                                <div className="mt-1 h-1 rounded-full bg-muted">
                                    <div className="h-1 rounded-full bg-primary dark:bg-red-400" style={{ width: `${Math.max(0, Math.round((v.venta / maxVendedor) * 100))}%` }} />
                                </div>
                            </div>
                        ))
                    )}
                </Tarjeta>

                <Tarjeta titulo="Caja e inventario" icono={Wallet} enlace={{ href: "/movimientos", texto: "Aprobar" }}>
                    <Fila
                        izquierda={<span className="flex items-center gap-2"><Clock className="h-4 w-4 text-amber-500" aria-hidden="true" />Por aprobar</span>}
                        derecha={<span className="font-mono tabular-nums">{pendientes.n} · {usd(pendientes.monto)}</span>}
                    />
                    <Fila
                        izquierda={<span className="flex items-center gap-2"><Bike className="h-4 w-4 text-muted-foreground" aria-hidden="true" />Delivery en {nombreMes(mes, true)}</span>}
                        derecha={<span className="font-mono tabular-nums">{usd(delivery?.gasto ?? 0)} · {delivery?.envios ?? 0} envíos</span>}
                    />
                    <Fila
                        izquierda={<span className="flex items-center gap-2"><Package className="h-4 w-4 text-muted-foreground" aria-hidden="true" />Inventario al costo</span>}
                        derecha={<span className="font-mono tabular-nums">{usd(datos.inventario)}</span>}
                    />
                </Tarjeta>
            </div>
        </div>
    );
}
