import { Clock } from "lucide-react";
import type { DatosOficina } from "./perfil";
import { Fila, FilaKpis, Kpi, Tarjeta, Vacio, entero, fechaCorta, usd } from "./piezas";

interface Props {
    datos: DatosOficina;
}

/**
 * Lo del día (oficina): qué falta por aprobar y en qué cuenta, cuánto entró y salió hoy
 * (comparado con ayer) y cómo van los pedidos de la semana. Los saldos y el estado del sistema
 * los pone la página con los componentes de siempre.
 */
export function LoDelDiaKpis({ datos }: Props) {
    const pendientes = datos.pendientes.reduce((s, p) => ({ n: s.n + p.cantidad, monto: s.monto + p.monto }), { n: 0, monto: 0 });
    const desde = datos.pendientes.map((p) => p.desde).sort()[0];
    const pedidos = Object.values(datos.pedidosSemana).reduce((s, n) => s + n, 0);
    const conError = datos.pedidosSemana.error ?? 0;
    const enCola = (datos.pedidosSemana.pendiente ?? 0) + (datos.pedidosSemana.procesando ?? 0);

    return (
        <FilaKpis>
            <Kpi
                etiqueta="Por aprobar"
                valor={entero(pendientes.n)}
                alerta={pendientes.n > 0}
                detalle={pendientes.n > 0 ? `${usd(pendientes.monto, true)} · desde el ${fechaCorta(desde)}` : "Todo aprobado"}
            />
            <Kpi etiqueta="Entró hoy" valor={usd(datos.hoy.ingresos, true)} tono="positivo" detalle={`ayer ${usd(datos.ayer.ingresos, true)}`} />
            <Kpi
                etiqueta="Salió hoy"
                valor={usd(datos.hoy.egresos, true)}
                tono="negativo"
                detalle={`${datos.hoy.cantidad} ${datos.hoy.cantidad === 1 ? "movimiento" : "movimientos"} hoy · ayer ${usd(datos.ayer.egresos, true)}`}
            />
            <Kpi
                etiqueta="Pedidos esta semana"
                valor={entero(pedidos)}
                detalle={
                    conError > 0 ? (
                        <span className="text-red-600 dark:text-red-400">{conError} con error</span>
                    ) : enCola > 0 ? (
                        `${enCola} en cola`
                    ) : pedidos > 0 ? (
                        <span className="text-emerald-600 dark:text-emerald-400">todos completados</span>
                    ) : (
                        "últimos 7 días"
                    )
                }
            />
        </FilaKpis>
    );
}

export function PendientesPorCuenta({ datos }: Props) {
    return (
        <Tarjeta titulo="Por aprobar, por cuenta" icono={Clock} enlace={{ href: "/movimientos", texto: "Aprobar" }}>
            {datos.pendientes.length === 0 ? (
                <Vacio>No hay movimientos por aprobar.</Vacio>
            ) : (
                datos.pendientes.map((p) => (
                    <Fila
                        key={p.cuenta}
                        izquierda={
                            <>
                                <span className="block font-medium">{p.cuenta}</span>
                                <span className="text-xs text-muted-foreground">desde el {fechaCorta(p.desde)}</span>
                            </>
                        }
                        derecha={<span className="font-mono tabular-nums">{p.cantidad} · {usd(p.monto, true)}</span>}
                    />
                ))
            )}
        </Tarjeta>
    );
}
