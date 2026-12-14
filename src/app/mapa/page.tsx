"use client";

import RequirePermission from "@/components/auth/RequirePermission";
import MapaClientes from "@/components/mapa/MapaClientes";

export default function MapaPage() {
    return (
        <RequirePermission perm="verPedidos" fallback={<p className="text-sm text-muted-foreground">No tienes acceso al mapa de clientes.</p>}>
            <MapaClientes />
        </RequirePermission>
    );
}
