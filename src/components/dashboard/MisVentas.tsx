import { HandCoins, PhoneCall } from "lucide-react";
import { UltimosPedidos } from "./ListasRecientes";
import { mesCerrado, type DatosVendedor } from "./perfil";
import type { PedidoReciente } from "./tipos";
import {
    Fila, FilaKpis, Kpi, Pastilla, Tarjeta, Vacio, Variacion, diasEntre, entero, fechaCorta, nombreMes, nombrePropio, porcentaje,
    sumarMeses, usd,
} from "./piezas";

interface Props {
    datos: DatosVendedor;
    fechaDatos: string;
    hoy: string;
    pedidos: PedidoReciente[];
}

/** Vencimiento de un cliente: rojo si está vencido, ámbar si vence en 3 días o menos. */
function Vence({ dias }: { dias: number }) {
    if (dias > 0) return <Pastilla tono="error">{dias} d vencido</Pastilla>;
    if (dias === 0) return <Pastilla tono="aviso">vence hoy</Pastilla>;
    if (dias >= -3) return <Pastilla tono="aviso">vence en {-dias} d</Pastilla>;
    return <span className="text-xs text-muted-foreground">vence en {-dias} d</span>;
}

/**
 * Mis ventas (vendedor): solo lo suyo. Lo vendido y cobrado del último mes cerrado, su comisión
 * estimada por cobranza, lo que le deben (a quién cobrar primero) y clientes que dejaron de comprar.
 */
export function MisVentas({ datos, fechaDatos, hoy, pedidos }: Props) {
    const mes = mesCerrado(fechaDatos);
    const mesAnterior = sumarMeses(mes, -1);
    const mesDatos = fechaDatos.slice(0, 7);
    const venta = (m: string) => datos.ventas.find((v) => v.mes === m)?.venta ?? 0;
    const cobro = (m: string) => datos.cobrado.find((c) => c.mes === m);
    const cobrado = cobro(mes)?.cobrado ?? 0;
    const comision = datos.comisionPct !== null ? (cobrado * datos.comisionPct) / 100 : null;

    const ultimoPedido = pedidos[0]?.creadoEn || pedidos[0]?.createdAt;
    const sinPedidosHace = ultimoPedido ? diasEntre(ultimoPedido.slice(0, 10), hoy) : null;

    return (
        <div className="space-y-4">
            <FilaKpis>
                <Kpi
                    etiqueta={`Vendí en ${nombreMes(mes)}`}
                    valor={usd(venta(mes))}
                    detalle={
                        <>
                            <Variacion actual={venta(mes)} anterior={venta(mesAnterior)} /> vs {nombreMes(mesAnterior, true)} ({usd(venta(mesAnterior))})
                            {mesDatos !== mes && <> · {nombreMes(mesDatos, true)} va {usd(venta(mesDatos))}</>}
                        </>
                    }
                />
                <Kpi
                    etiqueta={`Cobré en ${nombreMes(mes)}`}
                    valor={usd(cobrado)}
                    detalle={`${entero(cobro(mes)?.cobros ?? 0)} cobros · ${nombreMes(mesAnterior, true)} ${usd(cobro(mesAnterior)?.cobrado ?? 0)}`}
                />
                {comision !== null ? (
                    <Kpi etiqueta="Mi comisión estimada" valor={usd(comision, true)} detalle={`${porcentaje(datos.comisionPct ?? 0)} de lo cobrado en ${nombreMes(mes, true)}`} />
                ) : (
                    <Kpi etiqueta="Clientes con compras" valor={entero(datos.cxc.clientes)} detalle="con saldo pendiente" />
                )}
                <Kpi
                    etiqueta="Me deben"
                    valor={usd(datos.cxc.total)}
                    detalle={
                        <>
                            {datos.cxc.vencido > 0 && <span className="text-red-600 dark:text-red-400">{usd(datos.cxc.vencido)} vencido · </span>}
                            {datos.cxc.clientes} {datos.cxc.clientes === 1 ? "cliente" : "clientes"}
                        </>
                    }
                />
            </FilaKpis>

            <div className="grid gap-4 lg:grid-cols-3">
                <Tarjeta titulo="Cobrar primero" icono={HandCoins} enlace={{ href: "/clientes", texto: "Mis clientes" }}>
                    {datos.cobrarPrimero.length === 0 ? (
                        <Vacio>Tus clientes no deben nada.</Vacio>
                    ) : (
                        datos.cobrarPrimero.map((c) => (
                            <Fila
                                key={c.clienteId}
                                izquierda={<span className="block truncate" title={c.nombre}>{nombrePropio(c.nombre)}</span>}
                                derecha={
                                    <span className="flex items-center gap-2">
                                        <span className="font-mono tabular-nums">{usd(c.saldo)}</span>
                                        <Vence dias={c.dias} />
                                    </span>
                                }
                            />
                        ))
                    )}
                </Tarjeta>

                <Tarjeta titulo="Clientes para llamar" icono={PhoneCall}>
                    {datos.inactivos.total > 0 && (
                        <p className="pt-2 text-xs text-muted-foreground">
                            {datos.inactivos.total} {datos.inactivos.total === 1 ? "cliente" : "clientes"} sin comprar hace más de 60 días
                        </p>
                    )}
                    {datos.inactivos.clientes.length === 0 ? (
                        <Vacio>Todos tus clientes compraron en los últimos 60 días.</Vacio>
                    ) : (
                        datos.inactivos.clientes.map((c) => (
                            <Fila
                                key={c.clienteId}
                                izquierda={
                                    <>
                                        <span className="block truncate" title={c.nombre}>{nombrePropio(c.nombre)}</span>
                                        <span className="text-xs text-muted-foreground">última compra {fechaCorta(c.ultima)} · {c.dias} d</span>
                                    </>
                                }
                                derecha={
                                    <span className="text-xs text-muted-foreground">
                                        histórico<br />
                                        <span className="font-mono text-sm tabular-nums text-foreground">{usd(c.historico)}</span>
                                    </span>
                                }
                            />
                        ))
                    )}
                </Tarjeta>

                <div className="flex min-w-0 flex-col gap-2">
                    <UltimosPedidos pedidos={pedidos} />
                    {sinPedidosHace !== null && sinPedidosHace > 30 && (
                        <p className="px-1 text-xs text-muted-foreground">
                            Sin pedidos en la app desde el {fechaCorta(ultimoPedido, true)}.
                        </p>
                    )}
                </div>
            </div>
        </div>
    );
}
