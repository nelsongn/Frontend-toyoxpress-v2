import { Fragment, type ReactNode } from "react";
import { cn } from "@/lib/utils";

/**
 * Markdown sencillo para las respuestas del asistente: títulos, listas, tablas, **negritas**,
 * _cursivas_ y `código`. Arma elementos de React (nunca HTML crudo), así el texto no puede inyectar nada.
 */

function enLinea(texto: string): ReactNode[] {
    const partes: ReactNode[] = [];
    const patron = /(\*\*[^*]+\*\*|`[^`]+`|_[^_\s][^_]*_|\*[^*\s][^*]*\*)/g;
    let ultimo = 0;
    let m: RegExpExecArray | null;
    let i = 0;
    while ((m = patron.exec(texto))) {
        if (m.index > ultimo) partes.push(texto.slice(ultimo, m.index));
        const t = m[0];
        if (t.startsWith("**")) partes.push(<strong key={i++}>{t.slice(2, -2)}</strong>);
        else if (t.startsWith("`")) partes.push(<code key={i++} className="rounded bg-muted px-1 font-mono text-[0.9em]">{t.slice(1, -1)}</code>);
        else partes.push(<em key={i++}>{t.slice(1, -1)}</em>);
        ultimo = m.index + t.length;
    }
    if (ultimo < texto.length) partes.push(texto.slice(ultimo));
    return partes;
}

function celdas(linea: string): string[] {
    return linea.trim().replace(/^\|/, "").replace(/\|$/, "").split("|").map((c) => c.trim());
}

const esSeparador = (linea: string) => /^\s*\|?\s*:?-{2,}:?\s*(\|\s*:?-{2,}:?\s*)*\|?\s*$/.test(linea);
const pareceNumero = (c: string) => /^[-+]?[$]?\s?[\d.,]+\s?(%|días|u)?$/.test(c);

export function TextoMarkdown({ texto }: { texto: string }) {
    const lineas = texto.replace(/\r\n/g, "\n").split("\n");
    const bloques: ReactNode[] = [];
    let i = 0;
    let k = 0;

    while (i < lineas.length) {
        const linea = lineas[i];

        if (!linea.trim()) { i++; continue; }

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
                                        <td key={j} className={cn("px-2.5 py-1.5", (derecha[j] || pareceNumero(c)) && "whitespace-nowrap text-right font-mono tabular-nums")}>{enLinea(c)}</td>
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
            bloques.push(<p key={k++} className="text-sm font-semibold">{enLinea(titulo[2])}</p>);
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
                    {items.map((it, j) => <li key={j}>{enLinea(it)}</li>)}
                </Lista>,
            );
            continue;
        }

        // Párrafo: líneas seguidas hasta una vacía o un bloque distinto
        const parrafo: string[] = [];
        while (
            i < lineas.length && lineas[i].trim() &&
            !/^(#{1,4})\s+/.test(lineas[i]) &&
            !/^\s*([-*•]|\d+[.)])\s+/.test(lineas[i]) &&
            !(lineas[i].includes("|") && i + 1 < lineas.length && esSeparador(lineas[i + 1]))
        ) {
            parrafo.push(lineas[i]);
            i++;
        }
        bloques.push(
            <p key={k++} className="text-sm leading-relaxed">
                {parrafo.map((p, j) => <Fragment key={j}>{j > 0 && <br />}{enLinea(p)}</Fragment>)}
            </p>,
        );
    }

    return <div className="flex flex-col gap-2.5">{bloques}</div>;
}
