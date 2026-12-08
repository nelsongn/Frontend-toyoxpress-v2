import { FileSpreadsheet } from "lucide-react";
import type { DatosCatalogo } from "./perfil";
import { Fila, FilaKpis, Kpi, Pastilla, Tarjeta, Vacio, entero, porcentaje } from "./piezas";

const ESTADO: Record<string, { texto: string; tono: "ok" | "aviso" | "error" }> = {
    completed: { texto: "Completada", tono: "ok" },
    processing: { texto: "En proceso", tono: "aviso" },
    pending: { texto: "En cola", tono: "aviso" },
    failed: { texto: "Falló", tono: "error" },
};

const fechaHora = (iso: string) =>
    new Date(iso).toLocaleString("es-VE", {
        day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit", timeZone: "America/Caracas",
    });

function resultado(c: DatosCatalogo["cargas"][number]) {
    const partes = [];
    if (c.creados) partes.push(`${entero(c.creados)} nuevos`);
    partes.push(`${entero(c.actualizados)} actualizados`);
    return partes.join(" · ");
}

/** Catálogo (quien solo maneja productos): productos activos, con stock y las últimas cargas de la lista de precios. */
export function CatalogoResumen({ datos }: { datos: DatosCatalogo }) {
    const ultima = datos.cargas[0];
    return (
        <div className="space-y-4">
            <FilaKpis>
                <Kpi etiqueta="Productos activos" valor={entero(datos.activos)} />
                <Kpi
                    etiqueta="Con stock"
                    valor={entero(datos.conStock)}
                    detalle={datos.activos ? `${porcentaje((datos.conStock / datos.activos) * 100, 0)} del catálogo` : undefined}
                />
                <Kpi
                    etiqueta="Última carga"
                    valor={ultima ? fechaHora(ultima.iniciadaEn).slice(0, 5) : "—"}
                    detalle={
                        ultima ? (
                            ultima.fallidos > 0 ? (
                                <span className="text-red-600 dark:text-red-400">{entero(ultima.fallidos)} con error · {resultado(ultima)}</span>
                            ) : (
                                <span className="text-emerald-600 dark:text-emerald-400">{resultado(ultima)}, 0 errores</span>
                            )
                        ) : (
                            "sin cargas registradas"
                        )
                    }
                />
            </FilaKpis>

            <Tarjeta titulo="Cargas recientes de la lista de precios" icono={FileSpreadsheet} enlace={{ href: "/productos", texto: "Productos" }}>
                {datos.cargas.length === 0 ? (
                    <Vacio>Todavía no se ha cargado una lista de precios.</Vacio>
                ) : (
                    datos.cargas.map((c) => (
                        <Fila
                            key={c._id}
                            izquierda={
                                <>
                                    <span className="block truncate" title={c.archivo}>{c.archivo}</span>
                                    <span className="text-xs text-muted-foreground">{fechaHora(c.iniciadaEn)}</span>
                                </>
                            }
                            derecha={
                                <span className="flex flex-col items-end gap-0.5 text-xs">
                                    <span>{resultado(c)}{c.fallidos > 0 && <span className="text-red-600 dark:text-red-400"> · {entero(c.fallidos)} con error</span>}</span>
                                    <Pastilla tono={ESTADO[c.estado]?.tono ?? "aviso"}>{ESTADO[c.estado]?.texto ?? c.estado}</Pastilla>
                                </span>
                            }
                        />
                    ))
                )}
            </Tarjeta>
        </div>
    );
}
