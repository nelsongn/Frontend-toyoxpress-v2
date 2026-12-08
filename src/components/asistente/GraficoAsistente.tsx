"use client";

import { useState } from "react";
import { BarChart3, Table2 } from "lucide-react";
import { cn } from "@/lib/utils";
import { mesCorto, usd, usdCorto } from "@/components/analisis/formato";

/**
 * Gráfico dentro de una respuesta del asistente. El modelo escribe un bloque ```grafico con JSON:
 *   { "tipo": "barras" | "barras_horizontales" | "lineas", "titulo": "...", "formato": "usd" | "numero" | "porcentaje",
 *     "etiquetas": ["2026-01", ...], "series": [{ "nombre": "Ventas", "valores": [1234.5, ...] }] }
 * SVG propio, como BarrasMes (sin librerías, funciona en el Chrome 109 de la bodega).
 * Siempre trae "Ver datos" (tabla) para quien no distingue los colores o necesita la cifra exacta.
 */

type Tipo = "barras" | "barras_horizontales" | "lineas";
type Formato = "usd" | "numero" | "porcentaje";
export type Grafico = { tipo: Tipo; titulo: string; formato: Formato; etiquetas: string[]; series: { nombre: string; valores: number[] }[] };

// Paleta categórica validada (claro y oscuro) para 2 a 4 series; una sola serie va con el color de la marca
const COLORES = [
    { fill: "fill-[#257de0] dark:fill-[#338ced]", stroke: "stroke-[#257de0] dark:stroke-[#338ced]", bg: "bg-[#257de0] dark:bg-[#338ced]" },
    { fill: "fill-[#f47230] dark:fill-[#e76624]", stroke: "stroke-[#f47230] dark:stroke-[#e76624]", bg: "bg-[#f47230] dark:bg-[#e76624]" },
    { fill: "fill-[#00b894] dark:fill-[#00a888]", stroke: "stroke-[#00b894] dark:stroke-[#00a888]", bg: "bg-[#00b894] dark:bg-[#00a888]" },
    { fill: "fill-[#f2a600] dark:fill-[#d28e05]", stroke: "stroke-[#f2a600] dark:stroke-[#d28e05]", bg: "bg-[#f2a600] dark:bg-[#d28e05]" },
];
const MARCA = { fill: "fill-primary", stroke: "stroke-primary", bg: "bg-primary" };

/** Lee y valida el JSON del bloque. Devuelve null si no sirve para dibujar. */
export function leerGrafico(texto: string): Grafico | null {
    let g: Record<string, unknown>;
    try { g = JSON.parse(texto); } catch { return null; }
    if (!g || typeof g !== "object") return null;
    const tipo = (["barras", "barras_horizontales", "lineas"] as const).find((t) => t === g.tipo) ?? "barras";
    const formato = (["usd", "numero", "porcentaje"] as const).find((f) => f === g.formato) ?? "numero";
    const etiquetas = Array.isArray(g.etiquetas) ? g.etiquetas.map((e) => String(e)) : [];
    const maxEtiquetas = tipo === "barras_horizontales" ? 20 : 36;
    const series = (Array.isArray(g.series) ? g.series : [])
        .slice(0, tipo === "barras_horizontales" ? 1 : 4)
        .map((s: { nombre?: unknown; valores?: unknown }) => ({
            nombre: String(s?.nombre ?? ""),
            valores: (Array.isArray(s?.valores) ? s.valores : []).map((v) => (typeof v === "number" && isFinite(v) ? v : Number(v) || 0)),
        }))
        .filter((s) => s.valores.length);
    if (!etiquetas.length || etiquetas.length > maxEtiquetas || !series.length) return null;
    return { tipo, titulo: String(g.titulo ?? ""), formato, etiquetas, series };
}

const entero = new Intl.NumberFormat("es-VE", { maximumFractionDigits: 0 });
const conDecimales = new Intl.NumberFormat("es-VE", { maximumFractionDigits: 2 });

function formatos(f: Formato): { valor: (n: number) => string; eje: (n: number) => string } {
    if (f === "usd") return { valor: usd, eje: (n) => (n < 0 ? `-${usdCorto(-n)}` : usdCorto(n)) };
    if (f === "porcentaje") return { valor: (n) => `${conDecimales.format(n)} %`, eje: (n) => `${entero.format(n)} %` };
    return {
        valor: (n) => conDecimales.format(n),
        eje: (n) => (Math.abs(n) >= 10_000 ? `${entero.format(n / 1000)}k` : entero.format(n)),
    };
}

/** 'AAAA-MM' se muestra como 'mar 26'; lo demás tal cual */
const etiquetaCorta = (e: string) => (/^\d{4}-\d{2}$/.test(e) ? mesCorto(e) : e);

/** Barra con la punta redondeada (arriba si es positiva, abajo si es negativa) y la base recta sobre el eje. */
function barra(x: number, top: number, w: number, h: number, negativa: boolean): string {
    if (h <= 0) return "";
    const r = Math.min(3, w / 2, h);
    const fondo = top + h;
    return negativa
        ? `M${x},${top} H${x + w} V${fondo - r} Q${x + w},${fondo} ${x + w - r},${fondo} H${x + r} Q${x},${fondo} ${x},${fondo - r} Z`
        : `M${x},${fondo} V${top + r} Q${x},${top} ${x + r},${top} H${x + w - r} Q${x + w},${top} ${x + w},${top + r} V${fondo} Z`;
}

/** Redondea hacia arriba a 1, 2 o 5 × 10ⁿ para que las guías caigan en números limpios. */
function escalaBonita(v: number): number {
    if (v <= 0) return 0;
    const p = Math.pow(10, Math.floor(Math.log10(v)));
    for (const m of [1, 2, 5, 10]) if (v <= m * p) return m * p;
    return 10 * p;
}

export function GraficoAsistente({ grafico }: { grafico: Grafico }) {
    const [verDatos, setVerDatos] = useState(false);
    const { valor } = formatos(grafico.formato);
    const colores = grafico.series.length > 1 ? COLORES : [MARCA];

    return (
        <figure className="flex w-full max-w-[560px] flex-col gap-2 rounded-lg border border-border bg-background p-3">
            <figcaption className="flex items-start gap-2">
                <span className="min-w-0 flex-1 text-xs font-semibold">{grafico.titulo}</span>
                <button type="button" onClick={() => setVerDatos((v) => !v)}
                    className="flex shrink-0 items-center gap-1 rounded-md px-1.5 py-0.5 text-[11px] text-muted-foreground hover:bg-muted hover:text-foreground">
                    {verDatos ? <BarChart3 className="h-3.5 w-3.5" aria-hidden="true" /> : <Table2 className="h-3.5 w-3.5" aria-hidden="true" />}
                    {verDatos ? "Ver gráfico" : "Ver datos"}
                </button>
            </figcaption>

            {grafico.series.length > 1 && !verDatos && (
                <div className="flex flex-wrap gap-x-3 gap-y-1 text-[11px] text-muted-foreground">
                    {grafico.series.map((s, i) => (
                        <span key={i} className="flex items-center gap-1.5">
                            <span className={cn("inline-block h-2.5 w-2.5 rounded-sm", colores[i].bg)} aria-hidden="true" />
                            {s.nombre}
                        </span>
                    ))}
                </div>
            )}

            {verDatos ? <TablaDatos grafico={grafico} valor={valor} />
                : grafico.tipo === "barras_horizontales" ? <BarrasHorizontales grafico={grafico} valor={valor} />
                    : <Plano grafico={grafico} colores={colores} />}
        </figure>
    );
}

function TablaDatos({ grafico, valor }: { grafico: Grafico; valor: (n: number) => string }) {
    return (
        <div className="max-h-64 overflow-auto">
            <table className="w-full text-xs">
                <thead className="bg-muted/60">
                    <tr>
                        <th className="px-2 py-1 text-left font-semibold" />
                        {grafico.series.map((s, i) => <th key={i} className="px-2 py-1 text-right font-semibold">{s.nombre}</th>)}
                    </tr>
                </thead>
                <tbody>
                    {grafico.etiquetas.map((e, j) => (
                        <tr key={j} className="border-t border-border">
                            <td className="px-2 py-1">{etiquetaCorta(e)}</td>
                            {grafico.series.map((s, i) => (
                                <td key={i} className="whitespace-nowrap px-2 py-1 text-right font-mono tabular-nums">{s.valores[j] != null ? valor(s.valores[j]) : "—"}</td>
                            ))}
                        </tr>
                    ))}
                </tbody>
            </table>
        </div>
    );
}

/** Ranking: una fila por elemento, nombre a la izquierda y la cifra al final de la barra. */
function BarrasHorizontales({ grafico, valor }: { grafico: Grafico; valor: (n: number) => string }) {
    const valores = grafico.series[0].valores;
    const max = Math.max(...valores.map((v) => Math.abs(v)), 0) || 1;
    return (
        <ul className="flex flex-col gap-1.5">
            {grafico.etiquetas.map((e, j) => {
                const v = valores[j] ?? 0;
                return (
                    <li key={j} className="grid grid-cols-[minmax(0,38%)_1fr] items-center gap-2 text-[11px]">
                        <span className="truncate text-muted-foreground" title={e}>{etiquetaCorta(e)}</span>
                        <span className="flex min-w-0 items-center gap-1.5">
                            <span className={cn("h-3 shrink-0 rounded-r-[4px]", v < 0 ? "bg-muted-foreground" : "bg-primary")}
                                style={{ width: `${Math.max((Math.abs(v) / max) * 72, v ? 1 : 0)}%` }} aria-hidden="true" />
                            <span className="whitespace-nowrap font-mono tabular-nums">{valor(v)}</span>
                        </span>
                    </li>
                );
            })}
        </ul>
    );
}

/** Barras verticales (agrupadas si hay varias series) o líneas, con guías, eje y recuadro al pasar el mouse. */
function Plano({ grafico, colores }: { grafico: Grafico; colores: typeof COLORES }) {
    const [activo, setActivo] = useState<number | null>(null);
    const { valor, eje } = formatos(grafico.formato);
    const n = grafico.etiquetas.length;
    const todos = grafico.series.flatMap((s) => s.valores);
    const arribaV = escalaBonita(Math.max(...todos, 0));
    const abajoV = -escalaBonita(-Math.min(...todos, 0));
    const rango = arribaV - abajoV || 1;

    const W = 400, H = 200, izq = 6, der = 6, arriba = 16, abajo = 22;
    const alto = H - arriba - abajo;
    const ancho = (W - izq - der) / n;
    const y = (v: number) => arriba + alto * (arribaV - v) / rango;
    const xc = (i: number) => izq + i * ancho + ancho / 2;
    // Etiquetas del eje: como mucho ~7, repartidas
    const cada = Math.ceil(n / 7);
    const guias = [arribaV, arribaV / 2, ...(abajoV < 0 ? [abajoV] : [])].filter((g) => g !== 0);
    const lineas = grafico.tipo === "lineas";

    return (
        <div className="relative">
            <svg viewBox={`0 0 ${W} ${H}`} className="h-auto w-full" role="img" aria-label={grafico.titulo}>
                {guias.map((g) => (
                    <g key={g}>
                        <line x1={izq} x2={W - der} y1={y(g)} y2={y(g)} className="stroke-border" strokeWidth={1} strokeDasharray="3 4" />
                        <text x={W - der} y={y(g) - 4} textAnchor="end" fontSize={10} className="fill-muted-foreground">{eje(g)}</text>
                    </g>
                ))}
                <line x1={izq} x2={W - der} y1={y(0)} y2={y(0)} className="stroke-border" strokeWidth={1} />

                {lineas ? (<>
                    {activo != null && <line x1={xc(activo)} x2={xc(activo)} y1={arriba} y2={arriba + alto} className="stroke-muted-foreground/50" strokeWidth={1} />}
                    {grafico.series.map((s, k) => (
                        <g key={k}>
                            <polyline fill="none" strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" className={colores[k].stroke}
                                points={s.valores.slice(0, n).map((v, i) => `${xc(i)},${y(v)}`).join(" ")} />
                            {/* Una sola serie corta: puntos visibles; si no, solo el punto bajo el mouse */}
                            {s.valores.slice(0, n).map((v, i) => (activo === i || (n <= 12 && grafico.series.length === 1)) && (
                                <circle key={i} cx={xc(i)} cy={y(v)} r={activo === i ? 4 : 3} strokeWidth={2} className={cn(colores[k].fill, "stroke-background")} />
                            ))}
                        </g>
                    ))}
                </>) : grafico.series.map((s, k) => {
                    const grupo = Math.min(ancho * 0.7, 48);
                    const w = Math.max((grupo - 2 * (grafico.series.length - 1)) / grafico.series.length, 2);
                    return s.valores.slice(0, n).map((v, i) => {
                        const x = xc(i) - grupo / 2 + k * (w + 2);
                        const top = Math.min(y(v), y(0));
                        const h = Math.max(Math.abs(y(v) - y(0)), v ? 1.5 : 0);
                        return <path key={`${k}-${i}`} d={barra(x, top, w, h, v < 0)}
                            className={cn(colores[k].fill, activo != null && activo !== i && "opacity-40")} />;
                    });
                })}

                {grafico.etiquetas.map((e, i) => (
                    <g key={i}>
                        {i % cada === 0 && (
                            <text x={xc(i)} y={H - 6} textAnchor="middle" fontSize={10}
                                className={cn("pointer-events-none", activo === i ? "fill-foreground font-semibold" : "fill-muted-foreground")}>
                                {etiquetaCorta(e).slice(0, 12)}
                            </text>
                        )}
                        {/* Zona de toque de toda la columna */}
                        <rect x={izq + i * ancho} y={arriba} width={ancho} height={alto + abajo} fill="transparent"
                            onMouseEnter={() => setActivo(i)} onMouseLeave={() => setActivo(null)}
                            onClick={() => setActivo(activo === i ? null : i)} />
                    </g>
                ))}
            </svg>

            {activo != null && (
                <div className="pointer-events-none absolute top-0 z-10 rounded-md border border-border bg-popover px-2.5 py-1.5 text-[11px] text-popover-foreground shadow-md"
                    style={{ left: `${Math.min(Math.max(((activo + 0.5) / n) * 100 - 15, 0), 58)}%` }}>
                    <p className="font-semibold">{etiquetaCorta(grafico.etiquetas[activo])}</p>
                    {grafico.series.map((s, k) => (
                        <p key={k} className="flex items-center gap-1.5 whitespace-nowrap">
                            {grafico.series.length > 1 && <span className={cn("inline-block h-2 w-2 rounded-sm", colores[k].bg)} aria-hidden="true" />}
                            {grafico.series.length > 1 && <span className="text-muted-foreground">{s.nombre}:</span>}
                            <span className="font-mono tabular-nums">{s.valores[activo] != null ? valor(s.valores[activo]) : "—"}</span>
                        </p>
                    ))}
                </div>
            )}
        </div>
    );
}
