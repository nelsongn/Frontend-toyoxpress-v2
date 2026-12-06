"use client";

import { Card, CardHeader, CardTitle, CardContent, CardDescription } from "@/components/ui/card";
import { Package } from "lucide-react";
import { SyncDashboard } from "@/components/productos/SyncDashboard";
import { ActualizarTiendaBtn } from "@/components/productos/ActualizarTiendaBtn";
import { ProductsTable } from "@/components/productos/ProductsTable";
import { UltimaCargaValery } from "@/components/valery/UltimaCargaValery";
import RequirePermission from "@/components/auth/RequirePermission";
import { PERMISOS_PRODUCTOS } from "@/lib/permissions";

export default function ProductosPage() {
    return (
        <RequirePermission perm={PERMISOS_PRODUCTOS}>
            <div className="space-y-6">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                    <div>
                        <h1 className="text-3xl font-bold tracking-tight text-foreground flex items-center gap-2">
                            <Package className="h-8 w-8 text-primary" />
                            Inventario y Productos
                        </h1>
                        <p className="text-muted-foreground mt-2">
                            Productos, precios y existencias de Valery. La tienda web se actualiza sola después de cada carga.
                        </p>
                        <UltimaCargaValery className="mt-1" />
                    </div>
                    <ActualizarTiendaBtn />
                </div>

                {/* min-w-0: las tarjetas no se estiran con la tabla; la tabla se desplaza dentro */}
                <div className="grid gap-6 [&>*]:min-w-0">
                    <Card className="shadow-md border-border/40">
                        <CardHeader>
                            <CardTitle className="text-xl">Productos de Valery</CardTitle>
                            <CardDescription>
                                Existencia de la última carga de Valery, menos lo vendido en la app desde entonces.
                            </CardDescription>
                        </CardHeader>
                        <CardContent>
                            <ProductsTable />
                        </CardContent>
                    </Card>

                    {/* Sincronización con WooCommerce: solo quien puede cargar productos */}
                    <RequirePermission perm="cargarProductos">
                        <Card className="shadow-md border-border/40 overflow-hidden">
                            <CardHeader className="bg-blue-50/50 dark:bg-blue-950/20 border-b border-border/40">
                                <CardTitle className="text-xl flex items-center gap-2">
                                    Tienda web (WooCommerce)
                                    <span className="relative flex h-3 w-3 ml-2">
                                        <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-blue-400 opacity-75"></span>
                                        <span className="relative inline-flex rounded-full h-3 w-3 bg-blue-500"></span>
                                    </span>
                                </CardTitle>
                                <CardDescription>
                                    Después de cada carga de Valery, los precios y existencias pasan solos a la tienda web. Aquí se ve el avance.
                                </CardDescription>
                            </CardHeader>
                            <CardContent className="p-0">
                                <SyncDashboard />
                            </CardContent>
                        </Card>
                    </RequirePermission>
                </div>
            </div>
        </RequirePermission>
    );
}
