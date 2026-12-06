"use client";

import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Loader2, RefreshCw } from "lucide-react";
import Swal from "sweetalert2";
import { api } from "@/lib/api";
import RequirePermission from "@/components/auth/RequirePermission";
import { UploadProductsBtn } from "./UploadProductsBtn";

/**
 * Botón para actualizar la tienda web. Con el catálogo de Valery (Postgres) manda a WooCommerce los
 * datos de la última carga, sin Excel; la tienda además se actualiza sola al terminar cada carga.
 * Si el catálogo se volvió a leer de Mongo (sin última carga de Valery), queda el botón del Excel.
 */
export function ActualizarTiendaBtn() {
    // null: aún no se sabe; true: datos de Valery; false: se sigue usando el Excel
    const [desdeValery, setDesdeValery] = useState<boolean | null>(null);
    const [enviando, setEnviando] = useState(false);

    useEffect(() => {
        let activo = true;
        api.get("/productos/ultima-carga-valery")
            .then((r) => { if (activo) setDesdeValery(!!r.data?.ultimaCarga); })
            .catch(() => { if (activo) setDesdeValery(false); });
        return () => { activo = false; };
    }, []);

    if (desdeValery === null) return null;
    if (!desdeValery) return <UploadProductsBtn />;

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

    return (
        <RequirePermission perm="cargarProductos">
            <Button onClick={actualizar} disabled={enviando} className="shadow-md">
                {enviando
                    ? <><Loader2 className="mr-2 h-4 w-4 animate-spin" />Enviando…</>
                    : <><RefreshCw className="mr-2 h-4 w-4" />Actualizar tienda web</>}
            </Button>
        </RequirePermission>
    );
}
