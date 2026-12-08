import { ArrowLeftRight } from "lucide-react";
import { cn } from "@/lib/utils";
import type { DatosCaja } from "./perfil";
import { Fila, FilaKpis, Kpi, Pastilla, Tarjeta, Vacio, entero, fechaCorta, nombreMes, usd } from "./piezas";

interface Props {
    datos: DatosCaja;
    /** Hoy en Caracas (AAAA-MM-DD) */
    hoy: string;
}

/**
 * Mi caja (quien registra movimientos sin ver los de otros): saldo de la caja chica,
 * lo que registró hoy, lo suyo que falta por aprobar, su mes en caja chica y sus últimos movimientos.
 */
export function MiCaja({ datos, hoy }: Props) {
    const pendientes = datos.pendientes.reduce((s, p) => s + p.cantidad, 0);
    const mes = nombreMes(hoy.slice(0, 7));

    return (
        <div className="space-y-4">
            <FilaKpis>
                {datos.saldoCajaChica !== null && (
                    <Kpi
                        etiqueta="Saldo caja chica"
                        valor={usd(datos.saldoCajaChica, true)}
                        tono={datos.saldoCajaChica < 0 ? "negativo" : undefined}
                        detalle="movimientos aprobados"
                    />
                )}
                <Kpi
                    etiqueta="Hoy registré"
                    valor={entero(datos.hoy.cantidad)}
                    detalle={
                        <>
                            <span className="text-emerald-600 dark:text-emerald-400">+{usd(datos.hoy.ingresos, true)}</span>
                            {" · "}
                            <span className="text-red-600 dark:text-red-400">−{usd(datos.hoy.egresos, true)}</span>
                        </>
                    }
                />
                <Kpi
                    etiqueta="Míos sin aprobar"
                    valor={entero(pendientes)}
                    alerta={pendientes > 0}
                    detalle={pendientes > 0 ? `en ${datos.pendientes.map((p) => p.cuenta).join(", ")}` : "Todo aprobado"}
                />
                <Kpi
                    etiqueta={`Mi ${mes} en caja chica`}
                    valor={entero(datos.mesCajaChica.cantidad)}
                    detalle={`entró ${usd(datos.mesCajaChica.ingresos)} · salió ${usd(datos.mesCajaChica.egresos)}`}
                />
            </FilaKpis>

            <Tarjeta titulo="Mis últimos movimientos" icono={ArrowLeftRight} enlace={{ href: "/movimientos", texto: "Ver todos" }}>
                {datos.ultimos.length === 0 ? (
                    <Vacio>Aún no registras movimientos.</Vacio>
                ) : (
                    datos.ultimos.map((m) => {
                        const ingreso = m.tipo === "ingreso";
                        return (
                            <Fila
                                key={m._id}
                                izquierda={
                                    <>
                                        <span className="block text-xs text-muted-foreground">
                                            <span className={cn("font-medium", ingreso ? "text-emerald-600 dark:text-emerald-400" : "text-red-600 dark:text-red-400")}>
                                                {ingreso ? "Ingreso" : "Egreso"}
                                            </span>
                                            {" · "}{m.cuenta} · {fechaCorta(m.fecha)}
                                        </span>
                                        <span className="block truncate" title={m.referencia}>{m.referencia}</span>
                                    </>
                                }
                                derecha={
                                    <span className="flex flex-col items-end gap-0.5">
                                        <span className={cn("font-mono font-semibold tabular-nums", ingreso ? "text-emerald-600 dark:text-emerald-400" : "text-red-600 dark:text-red-400")}>
                                            {ingreso ? "+" : "−"}{usd(m.monto, true)}
                                        </span>
                                        <Pastilla tono={m.aprobado ? "ok" : "aviso"}>{m.aprobado ? "Aprobado" : "Por aprobar"}</Pastilla>
                                    </span>
                                }
                            />
                        );
                    })
                )}
            </Tarjeta>
        </div>
    );
}
