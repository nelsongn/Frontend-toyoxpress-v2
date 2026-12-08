import { CreditCard } from "lucide-react";
import { formatoMoneda, type CuentaSaldo } from "./tipos";

interface Props {
    cuentas: CuentaSaldo[];
    /** Solo con el permiso "Ver saldo total" (verSaldoTotal); si no, null y no se muestra */
    total: number | null;
}

/**
 * Saldo por cuenta, a lo ancho arriba del dashboard: las cuentas en fila (de menor a mayor saldo),
 * cada una con barra proporcional sobre la suma de los saldos positivos, y el total en el encabezado.
 */
export function SaldosCuentas({ cuentas, total }: Props) {
    const sumaPositivos = cuentas.reduce((s, c) => s + Math.max(c.balance, 0), 0);
    const ordenadas = [...cuentas].sort((a, b) => a.balance - b.balance);

    return (
        <section aria-labelledby="saldos-cuentas" className="rounded-lg border border-border bg-card shadow-sm">
            <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 border-b border-border px-5 py-3">
                <h2 id="saldos-cuentas" className="flex items-center gap-2 text-sm font-semibold text-foreground">
                    <CreditCard className="h-4 w-4 text-primary dark:text-red-400" aria-hidden="true" />
                    Distribución de saldos
                </h2>
                {total !== null && (
                    <p className="flex items-baseline gap-2">
                        <span className="text-xs font-medium uppercase tracking-wider text-muted-foreground">Total</span>
                        <span className={`font-mono font-semibold tabular-nums ${total < 0 ? "text-red-600 dark:text-red-400" : "text-foreground"}`}>
                            {formatoMoneda(total)}
                        </span>
                    </p>
                )}
            </div>
            {cuentas.length === 0 ? (
                <p className="px-5 py-6 text-center text-sm text-muted-foreground">No hay cuentas configuradas.</p>
            ) : (
                <ul className="grid grid-cols-2 gap-x-4 gap-y-4 p-5 sm:grid-cols-[repeat(auto-fit,minmax(10.5rem,1fr))] sm:gap-x-6">
                    {ordenadas.map((c) => {
                        const color = c.color || "#94a3b8";
                        const porcentaje = sumaPositivos > 0 && c.balance > 0 ? (c.balance / sumaPositivos) * 100 : 0;
                        return (
                            <li key={c.nombre} className="min-w-0">
                                <span className="flex min-w-0 items-center gap-2 text-sm font-medium text-muted-foreground">
                                    <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ backgroundColor: color }} aria-hidden="true" />
                                    <span className="truncate">{c.nombre}</span>
                                </span>
                                <p
                                    className={`mt-1 font-mono text-lg font-semibold tabular-nums ${c.balance < 0 ? "text-red-600 dark:text-red-400" : "text-emerald-600 dark:text-emerald-400"}`}
                                >
                                    {formatoMoneda(c.balance)}
                                </p>
                                <div className="mt-1.5 h-1 rounded-full bg-muted" aria-hidden="true">
                                    {porcentaje > 0 && (
                                        <div className="h-1 rounded-full" style={{ width: `${porcentaje}%`, backgroundColor: color }} />
                                    )}
                                </div>
                            </li>
                        );
                    })}
                </ul>
            )}
        </section>
    );
}
