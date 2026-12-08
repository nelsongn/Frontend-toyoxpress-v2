import { Fragment, type ReactNode } from "react";
import { BarChart3 } from "lucide-react";
import { cn } from "@/lib/utils";
import { GraficoAsistente, leerGrafico } from "./GraficoAsistente";
import { PropuestaRecuerdo } from "./PropuestaRecuerdo";

/**
 * Markdown sencillo para las respuestas del asistente: títulos, listas, tablas, **negritas**,
 * _cursivas_, `código`, bloques ```grafico (gráficos), ```recordar (propuesta para la memoria del negocio) y enlaces internos. Arma elementos de React (nunca HTML crudo), así el texto no puede inyectar nada.
 * Los enlaces solo pueden abrir algo de la app: [Cliente](cliente:ID), [FAC 123](factura:ID) y [CODIGO](repuesto:CODIGO).
 * Cualquier otro enlace se muestra como texto.
 */

export type TipoEnlace = "cliente" | "factura" | "repuesto";
export type AlEnlace = (tipo: TipoEnlace, valor: string) => void;

const TIPOS: TipoEnlace[] = ["cliente", "factura", "repuesto"];

function enLinea(texto: string, onEnlace?: AlEnlace, clave = ""): ReactNode[] {
    const partes: ReactNode[] = [];
    const patron = /(\[[^\]\n]+\]\([^)\s]+\)|\*\*[^*]+\*\*|`[^`]+`|_[^_\s][^_]*_|\*[^*\s][^*]*\*)/g;
    let ultimo = 0;
    let m: RegExpExecArray | null;
    let i = 0;
    while ((m = patron.exec(texto))) {
        if (m.index > ultimo) partes.push(texto.slice(ultimo, m.index));
        const t = m[0];
        const k = `${clave}${i++}`;
        if (t.startsWith("[")) {
            const enlace = t.match(/^\[([^\]]+)\]\(([a-z]+):([^)]+)\)$/);
            const etiqueta = (enlace?.[1] ?? t.slice(1, t.indexOf("]"))).replace(/\*\*/g, "");
            const tipo = enlace?.[2] as TipoEnlace | undefined;
            const valor = enlace?.[3]?.trim() ?? "";
            const valido = tipo && TIPOS.includes(tipo) && valor && (tipo === "repuesto" || /^\d+$/.test(valor));
            partes.push(valido && onEnlace
                ? <button key={k} type="button" onClick={() => onEnlace(tipo, valor)}
                    title={tipo === "cliente" ? "Abrir estado de cuenta" : tipo === "factura" ? "Abrir factura" : "Abrir ficha del repuesto"}
                    // Códigos y números de factura no se parten (los nombres de cliente sí, son largos)
                    className={cn(tipo !== "cliente" && "whitespace-nowrap", "inline rounded-sm text-left font-medium text-primary underline decoration-primary/40 underline-offset-2 hover:decoration-primary focus-visible:outline-2 focus-visible:outline-primary")}>
                    {etiqueta}
                </button>
                : etiqueta);
        }
        else if (t.startsWith("**")) partes.push(<strong key={k}>{enLinea(t.slice(2, -2), onEnlace, `${k}-`)}</strong>);
        else if (t.startsWith("`")) partes.push(<code key={k} className="rounded bg-muted px-1 font-mono text-[0.9em]">{t.slice(1, -1)}</code>);
        else partes.push(<em key={k}>{enLinea(t.slice(1, -1), onEnlace, `${k}-`)}</em>);
        ultimo = m.index + t.length;
    }
    if (ultimo < texto.length) partes.push(texto.slice(ultimo));
    return partes;
}

export function celdas(linea: string): string[] {
    return linea.trim().replace(/^\|/, "").replace(/\|$/, "").split("|").map((c) => c.trim());
}

export const esSeparador = (linea: string) => /^\s*\|?\s*:?-{2,}:?\s*(\|\s*:?-{2,}:?\s*)*\|?\s*$/.test(linea);
const pareceNumero = (c: string) => /^[-+]?[$]?\s?[\d.,]+\s?(%|días|u)?$/.test(c);

export function TextoMarkdown({ texto, onEnlace, puedeRecordar = false }: { texto: string; onEnlace?: AlEnlace; puedeRecordar?: boolean }) {
    const lineas = texto.replace(/\r\n/g, "\n").split("\n");
    const bloques: ReactNode[] = [];
    let i = 0;
    let k = 0;

    while (i < lineas.length) {
        const linea = lineas[i];

        if (!linea.trim()) { i++; continue; }

        // Bloque ``` (```grafico se dibuja; otro lenguaje se muestra como código)
        const cerca = linea.match(/^\s*```\s*([\w-]*)\s*$/);
        if (cerca) {
            const lenguaje = cerca[1].toLowerCase();
            const contenido: string[] = [];
            i++;
            while (i < lineas.length && !/^\s*```\s*$/.test(lineas[i])) contenido.push(lineas[i++]);
            const cerrado = i < lineas.length;
            i++;
            if (lenguaje === "recordar") {
                // Propuesta para la memoria: solo con el bloque completo y si el usuario puede enseñar
                if (cerrado && puedeRecordar) bloques.push(<PropuestaRecuerdo key={k++} contenido={contenido.join("\n")} />);
            } else if (lenguaje === "grafico") {
                const grafico = cerrado ? leerGrafico(contenido.join("\n")) : null;
                bloques.push(grafico
                    ? <GraficoAsistente key={k++} grafico={grafico} />
                    : (
                        <p key={k++} className="flex items-center gap-2 rounded-lg border border-dashed border-border px-3 py-4 text-xs text-muted-foreground">
                            <BarChart3 className="h-4 w-4" aria-hidden="true" />
                            {cerrado ? "No se pudo dibujar el gráfico." : "Preparando el gráfico…"}
                        </p>
                    ));
            } else {
                bloques.push(<pre key={k++} className="overflow-x-auto rounded-lg bg-muted px-3 py-2 font-mono text-xs">{contenido.join("\n")}</pre>);
            }
            continue;
        }

        // Tabla: fila de títulos + separador |---|
        if (linea.includes("|") && i + 1 < lineas.length && esSeparador(lineas[i + 1])) {
            const titulos = celdas(linea);
            const derecha = celdas(lineas[i + 1]).map((c) => /-:$/.test(c));
            const filas: string[][] = [];
            i += 2;
            while (i < lineas.length && lineas[i].includes("|") && lineas[i].trim()) {
                filas.push(celdas(lineas[i]));
                i++;
            }
            bloques.push(
                <div key={k++} className="overflow-x-auto rounded-lg border border-border bg-background">
                    <table className="w-full text-xs">
                        <thead className="bg-muted/60">
                            <tr>{titulos.map((t, j) => <th key={j} className={cn("whitespace-nowrap px-2.5 py-1.5 font-semibold", derecha[j] ? "text-right" : "text-left")}>{enLinea(t)}</th>)}</tr>
                        </thead>
                        <tbody>
                            {filas.map((f, r) => (
                                <tr key={r} className="border-t border-border">
                                    {f.map((c, j) => (
                                        <td key={j} className={cn("px-2.5 py-1.5", (derecha[j] || pareceNumero(c)) && "whitespace-nowrap text-right font-mono tabular-nums")}>{enLinea(c, onEnlace)}</td>
                                    ))}
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>,
            );
            continue;
        }

        // Títulos
        const titulo = linea.match(/^(#{1,4})\s+(.*)$/);
        if (titulo) {
            bloques.push(<p key={k++} className="text-sm font-semibold">{enLinea(titulo[2], onEnlace)}</p>);
            i++;
            continue;
        }

        // Listas (con viñetas o numeradas)
        if (/^\s*([-*•]|\d+[.)])\s+/.test(linea)) {
            const numerada = /^\s*\d+[.)]\s+/.test(linea);
            const patron = numerada ? /^\s*\d+[.)]\s+/ : /^\s*[-*•]\s+/;
            const items: string[] = [];
            while (i < lineas.length && patron.test(lineas[i])) {
                items.push(lineas[i].replace(patron, ""));
                i++;
            }
            const Lista = numerada ? "ol" : "ul";
            bloques.push(
                <Lista key={k++} className={numerada ? "list-decimal space-y-1 pl-5 text-sm leading-relaxed" : "list-disc space-y-1 pl-5 text-sm leading-relaxed"}>
                    {items.map((it, j) => <li key={j}>{enLinea(it, onEnlace)}</li>)}
                </Lista>,
            );
            continue;
        }

        // Párrafo: líneas seguidas hasta una vacía o un bloque distinto
        const parrafo: string[] = [];
        while (
            i < lineas.length && lineas[i].trim() &&
            !/^\s*```/.test(lineas[i]) &&
            !/^(#{1,4})\s+/.test(lineas[i]) &&
            !/^\s*([-*•]|\d+[.)])\s+/.test(lineas[i]) &&
            !(lineas[i].includes("|") && i + 1 < lineas.length && esSeparador(lineas[i + 1]))
        ) {
            parrafo.push(lineas[i]);
            i++;
        }
        bloques.push(
            <p key={k++} className="text-sm leading-relaxed">
                {parrafo.map((p, j) => <Fragment key={j}>{j > 0 && <br />}{enLinea(p, onEnlace)}</Fragment>)}
            </p>,
        );
    }

    return <div className="flex flex-col gap-2.5">{bloques}</div>;
}
