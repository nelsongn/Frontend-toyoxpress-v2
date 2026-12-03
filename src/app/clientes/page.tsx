"use client";

import { ContactRound } from "lucide-react";
import { UltimaCargaValery } from "@/components/valery/UltimaCargaValery";
import { ClientesTable } from "@/components/clientes/ClientesTable";
import RequirePermission from "@/components/auth/RequirePermission";

export default function ClientesPage() {
    return (
        <RequirePermission perm="verPedidos">
            <div className="flex flex-col h-full p-6 gap-4">
                {/* Header */}
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                    <div className="flex items-center gap-3">
                        <ContactRound className="h-6 w-6 text-primary" />
                        <div>
                            <h1 className="text-xl font-bold tracking-tight leading-tight">Clientes</h1>
                            <UltimaCargaValery />
                        </div>
                    </div>
                </div>

                {/* Table card — fills remaining space */}
                <div className="flex-1 bg-card rounded-xl border border-border shadow-sm p-4 min-h-0 overflow-auto">
                    <ClientesTable />
                </div>
            </div>
        </RequirePermission>
    );
}
