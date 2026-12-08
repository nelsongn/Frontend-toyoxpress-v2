import Link from "next/link";
import type { ReactNode } from "react";
import { ArrowDownRight, ArrowRight, ArrowUpRight, type LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";

/** Piezas comunes de las secciones del dashboard por perfil (indicadores, tarjetas y formatos). */

const USD0 = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 });
const USD2 = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", minimumFractionDigits: 2, maximumFractionDigits: 2 });

/** $9,914 (sin decimales) o $68.61 con `decimales`. */
export const usd = (monto: number, decimales = false) => (decimales ? USD2 : USD0).format(monto || 0);

export const entero = (n: number) => (n || 0).toLocaleString("en-US");

/** 38.8 % */
export const porcentaje = (n: number, decimales = 1) =>
    `${(Number.isFinite(n) ? n : 0).toLocaleString("en-US", { maximumFractionDigits: decimales })} %`;

const MESES = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"];

/** "2026-11" → "noviembre" (o "nov" con corto) */
export function nombreMes(mes: string, corto = false) {
    const n = MESES[Number(mes.slice(5, 7)) - 1] ?? mes;
    return corto ? n.slice(0, 3) : n;
}

/** "2026-11" → "2026-10" (n = -1) */
export function sumarMeses(mes: string, n: number) {
    const total = Number(mes.slice(0, 4)) * 12 + Number(mes.slice(5, 7)) - 1 + n;
    return `${Math.floor(total / 12)}-${String((total % 12) + 1).padStart(2, "0")}`;
}

/** "2026-12-03" → "03/12" (o "03/12/2026" con anio) */
export function fechaCorta(fecha: string | null | undefined, anio = false) {
    if (!fecha) return "—";
    const [a, m, d] = fecha.slice(0, 10).split("-");
    return anio ? `${d}/${m}/${a}` : `${d}/${m}`;
}

/** Días entre dos fechas "AAAA-MM-DD" (hasta − desde). */
export function diasEntre(desde: string, hasta: string) {
    return Math.round((Date.parse(`${hasta.slice(0, 10)}T12:00:00Z`) - Date.parse(`${desde.slice(0, 10)}T12:00:00Z`)) / 86_400_000);
}

const MINUSCULAS = new Set(["de", "del", "la", "las", "los", "el", "y", "e"]);

/** "AUTO REPUESTOS RL 2020 C.A." → "Auto Repuestos RL 2020 C.A." (Valery guarda los nombres en mayúsculas) */
export function nombrePropio(texto: string) {
    return (texto || "")
        .replace(/,(?=\S)/g, ", ")
        .toLowerCase()
        .split(/\s+/)
        .map((p, i) => {
            if (i > 0 && MINUSCULAS.has(p)) return p;
            // Siglas: sin vocales (RL, FP, C.A.) o "ca"
            if (!/[aeiouáéíóú]/.test(p) || /^c\.?a\.?,?$/.test(p)) return p.toUpperCase();
            return p.charAt(0).toUpperCase() + p.slice(1);
        })
        .join(" ");
}

/** Variación porcentual con flecha: verde si sube, roja si baja. */
export function Variacion({ actual, anterior }: { actual: number; anterior: number }) {
    if (!anterior) return null;
    const v = ((actual - anterior) / Math.abs(anterior)) * 100;
    const sube = v >= 0;
    const Icono = sube ? ArrowUpRight : ArrowDownRight;
    return (
        <span className={cn("inline-flex items-center gap-0.5 font-medium", sube ? "text-emerald-600 dark:text-emerald-400" : "text-red-600 dark:text-red-400")}>
            <Icono className="h-3.5 w-3.5" aria-hidden="true" />
            {sube ? "" : "−"}{porcentaje(Math.abs(v), 0)}
        </span>
    );
}

/** Indicador principal: etiqueta, valor grande y una línea de contexto. */
export function Kpi({
    etiqueta, valor, detalle, tono, alerta,
}: {
    etiqueta: string;
    valor: ReactNode;
    detalle?: ReactNode;
    tono?: "positivo" | "negativo";
    /** Borde ámbar a la izquierda: algo espera una acción */
    alerta?: boolean;
}) {
    return (
        <section
            aria-label={etiqueta}
            className={cn("rounded-lg border border-border bg-card px-4 py-3 shadow-sm", alerta && "border-l-4 border-l-amber-500")}
        >
            <p className="text-xs text-muted-foreground">{etiqueta}</p>
            <p
                className={cn(
                    "mt-0.5 font-mono text-2xl font-semibold tabular-nums text-foreground",
                    tono === "positivo" && "text-emerald-600 dark:text-emerald-400",
                    tono === "negativo" && "text-red-600 dark:text-red-400"
                )}
            >
                {valor}
            </p>
            {detalle && <p className="mt-0.5 text-xs text-muted-foreground">{detalle}</p>}
        </section>
    );
}

/** Fila de indicadores que se acomoda al ancho (2 columnas en celular, hasta 4). */
export function FilaKpis({ children }: { children: ReactNode }) {
    return <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">{children}</div>;
}

/** Tarjeta con encabezado (icono, título, nota y enlace opcional) y contenido. */
export function Tarjeta({
    titulo, icono: Icono, nota, enlace, children, className,
}: {
    titulo: string;
    icono: LucideIcon;
    nota?: string;
    enlace?: { href: string; texto: string };
    children: ReactNode;
    className?: string;
}) {
    return (
        <section aria-label={titulo} className={cn("flex min-w-0 flex-col rounded-lg border border-border bg-card shadow-sm", className)}>
            <div className="flex items-center justify-between gap-3 border-b border-border px-4 py-3">
                <h2 className="flex min-w-0 items-center gap-2 text-sm font-semibold text-foreground">
                    <Icono className="h-4 w-4 shrink-0 text-primary dark:text-red-400" aria-hidden="true" />
                    <span className="truncate">{titulo}</span>
                    {nota && <span className="hidden truncate text-xs font-normal text-muted-foreground sm:inline">{nota}</span>}
                </h2>
                {enlace && (
                    <Link href={enlace.href} className="inline-flex shrink-0 items-center gap-1 text-xs font-medium text-muted-foreground hover:text-foreground">
                        {enlace.texto}
                        <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                    </Link>
                )}
            </div>
            <div className="flex-1 px-4 py-1">{children}</div>
        </section>
    );
}

/** Fila de una lista dentro de una tarjeta: texto a la izquierda, valor a la derecha. */
export function Fila({ izquierda, derecha, className }: { izquierda: ReactNode; derecha: ReactNode; className?: string }) {
    return (
        <div className={cn("flex items-center justify-between gap-3 border-t border-border py-2 text-sm first:border-t-0", className)}>
            <div className="min-w-0 flex-1">{izquierda}</div>
            <div className="shrink-0 text-right">{derecha}</div>
        </div>
    );
}

/** Etiqueta de estado (verde, ámbar, rojo o neutra). */
export function Pastilla({ tono, children }: { tono: "ok" | "aviso" | "error" | "neutro"; children: ReactNode }) {
    const clases = {
        ok: "text-emerald-600 dark:text-emerald-400 border-emerald-500",
        aviso: "text-amber-600 dark:text-amber-400 border-amber-500",
        error: "text-red-600 dark:text-red-400 border-red-500",
        neutro: "text-muted-foreground border-border",
    }[tono];
    return <span className={cn("inline-block whitespace-nowrap rounded-full border px-2 py-px text-[11px] font-medium", clases)}>{children}</span>;
}

export function Vacio({ children }: { children: ReactNode }) {
    return <p className="py-6 text-center text-sm text-muted-foreground">{children}</p>;
}
