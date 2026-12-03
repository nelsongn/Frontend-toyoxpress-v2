"use client";

import { useEffect, useState } from "react";
import { Database } from "lucide-react";
import { api } from "@/lib/api";

/** "hace 3 horas", "ayer", "hace 2 días" */
export function haceCuanto(fecha: string, ahora: number): string {
    const minutos = Math.max(0, Math.round((ahora - new Date(fecha).getTime()) / 60000));
    const rtf = new Intl.RelativeTimeFormat("es", { numeric: "auto" });
    if (minutos < 60) return rtf.format(-minutos, "minute");
    if (minutos < 60 * 24) return rtf.format(-Math.round(minutos / 60), "hour");
    return rtf.format(-Math.round(minutos / (60 * 24)), "day");
}

const formatoFechaHora = (fecha: string) =>
    new Date(fecha).toLocaleString("es-VE", {
        day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZone: "America/Caracas",
    });

/**
 * Línea "Datos de Valery · última carga hace X". La carga la hace Javier a mano con
 * actualizar-valery.exe; hasta la próxima carga la app muestra lo de esa hora.
 */
export function UltimaCargaValery({ className = "" }: { className?: string }) {
    const [ultimaCarga, setUltimaCarga] = useState<string | null>(null);
    const [ahora] = useState(() => Date.now());

    useEffect(() => {
        let activo = true;
        api.get("/productos/ultima-carga-valery")
            .then((r) => { if (activo) setUltimaCarga(r.data?.ultimaCarga ?? null); })
            .catch(() => { /* sin dato: no se muestra la hora */ });
        return () => { activo = false; };
    }, []);

    return (
        <p className={`text-xs text-muted-foreground flex items-center gap-1.5 ${className}`}>
            <Database className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span>
                Datos de Valery
                {ultimaCarga && (
                    <>
                        {" · "}
                        <span title={formatoFechaHora(ultimaCarga)}>última carga {haceCuanto(ultimaCarga, ahora)}</span>
                    </>
                )}
            </span>
        </p>
    );
}
