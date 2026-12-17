"use client";

import { useCallback, useEffect, useState, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { Loader2, RefreshCw, Store } from "lucide-react";
import Swal from "sweetalert2";
import { api } from "@/lib/api";
import RequirePermission from "@/components/auth/RequirePermission";
import { UploadProductsBtn } from "./UploadProductsBtn";
import { haceCuanto } from "@/components/valery/UltimaCargaValery";

/** Último envío a WooCommerce (tabla sync_jobs, vía /productos/last-sync). */
interface UltimoEnvio {
    fileName: string;
    status: string;
    totalChunks: number;
    chunksProcessed: number;
    metrics?: { failed?: number };
    updatedAt: string;
}

const fechaHora = (fecha: string) =>
    new Date(fecha).toLocaleString("es-VE", {
        day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZone: "America/Caracas",
    });

/** Línea "Tienda web · última actualización hace X (fecha) · origen". */
function UltimaActualizacionTienda({ envio }: { envio: UltimoEnvio | null }) {
    const [ahora] = useState(() => Date.now());
    if (!envio) return null;

    const enCurso = envio.status === "processing" || envio.status === "pending";
    const fallidos = Number(envio.metrics?.failed) || 0;

    return (
        <p className="text-xs text-muted-foreground flex items-start gap-1.5 max-w-sm sm:text-right">
            <Store className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span>
                {enCurso ? (
                    <>Tienda web · actualizando ahora ({envio.chunksProcessed} de {envio.totalChunks} paquetes)</>
                ) : (
                    <>
                        Tienda web · última actualización{" "}
                        <span className="font-medium text-foreground">{haceCuanto(envio.updatedAt, ahora)}</span>
                        {" "}({fechaHora(envio.updatedAt)})
                    </>
                )}
                {envio.fileName && <> · {envio.fileName}</>}
                {!enCurso && fallidos > 0 && <span className="text-red-600 dark:text-red-400"> · {fallidos} fallidos</span>}
            </span>
        </p>
    );
}

/**
 * Botón para actualizar la tienda web. Con el catálogo de Valery (Postgres) manda a WooCommerce los
 * datos de la última carga, sin Excel; la tienda además se actualiza sola al terminar cada carga.
 * Si el catálogo se volvió a leer de Mongo (sin última carga de Valery), queda el botón del Excel.
 */
export function ActualizarTiendaBtn() {
    // null: aún no se sabe; true: datos de Valery; false: se sigue usando el Excel
    const [desdeValery, setDesdeValery] = useState<boolean | null>(null);
    const [enviando, setEnviando] = useState(false);
    const [ultimoEnvio, setUltimoEnvio] = useState<UltimoEnvio | null>(null);

    const leerUltimoEnvio = useCallback(() => {
        return api.get("/productos/last-sync")
            .then((r) => r.data?.data ?? null)
            .catch(() => null); // sin envíos todavía: no se muestra la línea
    }, []);

    useEffect(() => {
        let activo = true;
        api.get("/productos/ultima-carga-valery")
            .then((r) => { if (activo) setDesdeValery(!!r.data?.ultimaCarga); })
            .catch(() => { if (activo) setDesdeValery(false); });
        leerUltimoEnvio().then((e) => { if (activo) setUltimoEnvio(e); });
        return () => { activo = false; };
    }, [leerUltimoEnvio]);

    if (desdeValery === null) return null;

    const conAnotacion = (boton: ReactNode) => (
        <RequirePermission perm="cargarProductos">
            <div className="flex flex-col items-start gap-1.5 sm:items-end">
                {boton}
                <UltimaActualizacionTienda envio={ultimoEnvio} />
            </div>
        </RequirePermission>
    );

    if (!desdeValery) return conAnotacion(<UploadProductsBtn />);

    const actualizar = async () => {
        const { isConfirmed } = await Swal.fire({
            icon: "question",
            title: "¿Actualizar la tienda web?",
            text: "Se envían a WooCommerce los precios y existencias de la última carga de Valery. La tienda ya se actualiza sola después de cada carga; usa esto solo si hace falta repetirlo.",
            showCancelButton: true,
            confirmButtonText: "Actualizar",
            cancelButtonText: "Cancelar",
        });
        if (!isConfirmed) return;

        setEnviando(true);
        try {
            const r = await api.post("/productos/sincronizar-tienda");
            Swal.fire({
                icon: "success",
                title: "Actualización en marcha",
                text: `${r.data?.productos ?? "Los"} productos van camino a la tienda web. Sigue el avance en el panel de abajo.`,
                timer: 4000,
            });
            setUltimoEnvio(await leerUltimoEnvio());
        } catch (error: any) {
            Swal.fire({
                icon: "error",
                title: "No se pudo actualizar",
                text: error.response?.data?.message || error.message || "Intenta de nuevo en unos minutos.",
            });
        } finally {
            setEnviando(false);
        }
    };

    return conAnotacion(
        <Button onClick={actualizar} disabled={enviando} className="shadow-md">
            {enviando
                ? <><Loader2 className="mr-2 h-4 w-4 animate-spin" />Enviando…</>
                : <><RefreshCw className="mr-2 h-4 w-4" />Actualizar tienda web</>}
        </Button>
    );
}
