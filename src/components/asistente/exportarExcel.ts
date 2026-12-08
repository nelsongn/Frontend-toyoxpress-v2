import { celdas, esSeparador } from "./TextoMarkdown";
import { leerGrafico } from "./GraficoAsistente";

/**
 * "Pásalo a Excel": cada tabla y cada gráfico de una respuesta del asistente va a su propia hoja.
 * Las cifras ($1.234,56 · 38,5 % · 12 u.) quedan como números de verdad para poder sumar y filtrar;
 * los códigos y números de documento con ceros a la izquierda se quedan como texto.
 */

type Celda = string | number | { v: number; z: string };
export type Hoja = { nombre: string; filas: Celda[][] };

const FORMATO_USD = '"$"#,##0.00';
const FORMATO_PCT = "0.0%";

/** Texto visible de una celda markdown: sin enlaces, negritas ni código. */
function textoPlano(c: string): string {
    return c
        .replace(/\[([^\]]+)\]\([^)]*\)/g, "$1")
        .replace(/\*\*([^*]+)\*\*/g, "$1")
        .replace(/`([^`]+)`/g, "$1")
        .replace(/(^|\s)[_*]([^_*]+)[_*](?=\s|$)/g, "$1$2")
        .trim();
}

/** "1.234,56" → 1234.56 (formato venezolano: punto de miles, coma decimal). */
function numeroVe(s: string): number | null {
    if (!/^-?\d{1,3}(\.\d{3})*(,\d+)?$/.test(s) && !/^-?\d+(,\d+)?$/.test(s)) return null;
    // Ceros a la izquierda (0000008856) o muy largo: es un código, no una cifra
    if (/^-?0\d/.test(s) || s.replace(/\D/g, "").length > 15) return null;
    return Number(s.replace(/\./g, "").replace(",", "."));
}

export function valorCelda(c: string): Celda {
    const t = textoPlano(c);
    const m = t.match(/^([-+]?)\s*(\$)?\s*([\d.,]+)\s*(%|u\.?|unidades|días)?$/i);
    if (!m) return t;
    const n = numeroVe(m[3]);
    if (n == null) return t;
    const v = m[1] === "-" ? -n : n;
    if (m[2]) return { v, z: FORMATO_USD };
    if (m[4] === "%") return { v: v / 100, z: FORMATO_PCT };
    return v;
}

/** Busca las tablas y los gráficos de la respuesta, con el título más cercano como nombre de la hoja. */
export function hojasDeRespuesta(texto: string): Hoja[] {
    const lineas = texto.replace(/\r\n/g, "\n").split("\n");
    const hojas: Hoja[] = [];
    let titulo = "";
    for (let i = 0; i < lineas.length; i++) {
        const linea = lineas[i];
        const encabezado = linea.match(/^#{1,4}\s+(.*)$/) ?? linea.match(/^\s*\*\*([^*]+)\*\*:?\s*$/);
        if (encabezado) { titulo = textoPlano(encabezado[1]).replace(/:$/, ""); continue; }

        if (/^\s*```\s*grafico\s*$/i.test(linea)) {
            const contenido: string[] = [];
            i++;
            while (i < lineas.length && !/^\s*```\s*$/.test(lineas[i])) contenido.push(lineas[i++]);
            const g = leerGrafico(contenido.join("\n"));
            if (!g) continue;
            const z = g.formato === "usd" ? FORMATO_USD : g.formato === "porcentaje" ? FORMATO_PCT : null;
            const celda = (v: number | undefined): Celda => v == null ? "" : z ? { v: z === FORMATO_PCT ? v / 100 : v, z } : v;
            hojas.push({
                nombre: g.titulo || titulo,
                filas: [["", ...g.series.map((s) => s.nombre)], ...g.etiquetas.map((e, j) => [e, ...g.series.map((s) => celda(s.valores[j]))])],
            });
            continue;
        }

        if (linea.includes("|") && i + 1 < lineas.length && esSeparador(lineas[i + 1])) {
            const filas: Celda[][] = [celdas(linea).map(textoPlano)];
            i += 2;
            while (i < lineas.length && lineas[i].includes("|") && lineas[i].trim()) filas.push(celdas(lineas[i++]).map(valorCelda));
            i--;
            hojas.push({ nombre: titulo, filas });
        }
    }
    return hojas;
}

/** Nombre de hoja válido en Excel: sin []:*?/\, hasta 31 letras y sin repetir. */
function nombreHoja(nombre: string, usados: Set<string>, n: number): string {
    const base = nombre.replace(/[[\]:*?/\\]/g, " ").replace(/\s+/g, " ").trim().slice(0, 28) || `Tabla ${n}`;
    let final = base;
    for (let k = 2; usados.has(final.toLowerCase()); k++) final = `${base.slice(0, 26)} ${k}`;
    usados.add(final.toLowerCase());
    return final;
}

export async function exportarExcel(texto: string, pregunta: string) {
    const hojas = hojasDeRespuesta(texto);
    if (!hojas.length) return;
    const XLSX = await import("xlsx");
    const libro = XLSX.utils.book_new();
    const usados = new Set<string>();
    hojas.forEach((h, n) => {
        const hoja = XLSX.utils.aoa_to_sheet(h.filas.map((f) => f.map((c) => (typeof c === "object" ? c.v : c))));
        // Formato de moneda y porcentaje en las celdas que lo traían
        h.filas.forEach((f, r) => f.forEach((c, col) => {
            if (typeof c === "object") {
                const ref = XLSX.utils.encode_cell({ r, c: col });
                if (hoja[ref]) hoja[ref].z = c.z;
            }
        }));
        // Ancho de columna según el contenido más largo (con tope)
        hoja["!cols"] = h.filas[0].map((_, col) => ({
            wch: Math.min(Math.max(...h.filas.map((f) => String(typeof f[col] === "object" ? (f[col] as { v: number }).v.toFixed(2) : f[col] ?? "").length), 6) + 2, 50),
        }));
        XLSX.utils.book_append_sheet(libro, hoja, nombreHoja(h.nombre, usados, n + 1));
    });
    const d = new Date();
    const fecha = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
    const tema = pregunta.replace(/[^\p{L}\p{N} ]+/gu, " ").trim().split(/\s+/).slice(0, 6).join("_");
    XLSX.writeFile(libro, `Asistente_${tema || "respuesta"}_${fecha}.xlsx`);
}
