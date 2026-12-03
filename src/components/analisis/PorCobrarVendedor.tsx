"use client";

import { useEffect, useRef, useState } from "react";
import { X } from "lucide-react";
import { cn } from "@/lib/utils";
import { BarraCelda, EstadoCarga, Panel, Tabla, td, tdNum, th, thNum, useAnalitica } from "./Bloques";
import { num, usd } from "./formato";

interface ClientePorCobrar {
    id: number;
    nombre: string;
    rif: string;
    telefonos: string;
    diasCredito: number;
    saldo: number;
    vencido: number;
    porVencer: number;
    aFavor: number;
    maxAtraso: number;
    documentos: number;
}
interface VendedorPorCobrar {
    nombre: string;
    saldo: number;
    vencido: number;
    porVencer: number;
    maxAtraso: number;
    clientes: ClientePorCobrar[];
}
interface Datos {
    hoy: string;
    diasPorVencer: number;
    vendedores: VendedorPorCobrar[];
}

const rojo = "text-red-600 dark:text-red-400";
const ambar = "text-amber-700 dark:text-amber-400";

/** "45 días vencida", "vence hoy", "vence en 6 días" */
function textoAtraso(dias: number): string {
    if (dias > 0) return `${num(dias)} ${dias === 1 ? "día" : "días"} vencida`;
    if (dias === 0) return "vence hoy";
    return `vence en ${num(-dias)} ${dias === -1 ? "día" : "días"}`;
}

/**
 * Lo que cada vendedor tiene por cobrar (vencido, por vencer y saldo). Al elegir un vendedor se
 * ven sus clientes; al elegir un cliente, su estado de cuenta (lo arma quien usa este panel).
 * Vencimiento = emisión + días de crédito de la ficha, igual que el correo diario de cobranza.
 */
export function PorCobrarVendedor({
    clienteSeleccionado, onElegirCliente, estadoCuenta,
}: { clienteSeleccionado: number | null; onElegirCliente: (id: number) => void; estadoCuenta?: React.ReactNode }) {
    const { datos, error, cargando } = useAnalitica<Datos>("cobranza/vendedores");
    const [vendedor, setVendedor] = useState<string | null>(null);
    const detalleRef = useRef<HTMLDivElement>(null);

    // Al elegir un cliente, su estado de cuenta aparece debajo: se lleva la vista hasta allí
    useEffect(() => {
        if (clienteSeleccionado) detalleRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
    }, [clienteSeleccionado]);

    const detalle = `Vencido según los días de crédito de la ficha de cada cliente, igual que el correo diario. Haz clic en un vendedor para ver sus clientes.`;
    if (!datos) {
        return (
            <Panel titulo="Por cobrar por vendedor" detalle={detalle}>
                <EstadoCarga cargando={cargando} error={error} />
            </Panel>
        );
    }

    const elegido = datos.vendedores.find((v) => v.nombre === vendedor) ?? null;
    const maxVencido = Math.max(...datos.vendedores.map((v) => v.vencido), 0);
    const dias = datos.diasPorVencer;

    return (
        <div className="space-y-4">
            <Panel titulo="Por cobrar por vendedor" detalle={detalle}>
                <Tabla>
                    <thead>
                        <tr>
                            <th className={th}>Vendedor</th>
                            <th className={thNum}>Clientes</th>
                            <th className={thNum}>Vencido</th>
                            <th className={thNum}>Vence en {dias} días</th>
                            <th className={thNum}>Por cobrar</th>
                            <th className={thNum}>Más atrasada</th>
                        </tr>
                    </thead>
                    <tbody>
                        {datos.vendedores.map((v) => {
                            const activo = v.nombre === vendedor;
                            return (
                                <tr
                                    key={v.nombre}
                                    onClick={() => setVendedor(activo ? null : v.nombre)}
                                    className={cn("cursor-pointer hover:bg-muted", activo && "bg-muted")}
                                >
                                    <td className={td}>
                                        <button
                                            type="button"
                                            aria-pressed={activo}
                                            className={cn("text-left font-medium hover:underline", activo && "text-primary")}
                                        >
                                            {v.nombre}
                                        </button>
                                    </td>
                                    <td className={tdNum}>{num(v.clientes.length)}</td>
                                    <td className={tdNum}>
                                        {v.vencido > 0.005
                                            ? <BarraCelda valor={v.vencido} maximo={maxVencido} texto={usd(v.vencido)} tono="rojo" />
                                            : <span className="text-muted-foreground">—</span>}
                                    </td>
                                    <td className={cn(tdNum, v.porVencer > 0.005 ? ambar : "text-muted-foreground")}>
                                        {v.porVencer > 0.005 ? usd(v.porVencer) : "—"}
                                    </td>
                                    <td className={cn(tdNum, "font-semibold")}>{usd(v.saldo)}</td>
                                    <td className={cn(tdNum, "whitespace-nowrap text-xs", v.maxAtraso > 0 ? rojo : "text-muted-foreground")}>
                                        {textoAtraso(v.maxAtraso)}
                                    </td>
                                </tr>
                            );
                        })}
                    </tbody>
                </Tabla>
            </Panel>

            {elegido && (
                <Panel
                    titulo={`Clientes de ${elegido.nombre}`}
                    detalle={`${num(elegido.clientes.length)} ${elegido.clientes.length === 1 ? "cliente" : "clientes"} con saldo · vencido ${usd(elegido.vencido)} · por cobrar ${usd(elegido.saldo)}. Haz clic en un cliente para ver su estado de cuenta.`}
                    accion={
                        <button
                            type="button"
                            onClick={() => setVendedor(null)}
                            className="inline-flex items-center gap-1 rounded-md border border-border px-2 py-1 text-xs font-medium text-muted-foreground hover:text-foreground"
                        >
                            <X className="h-3.5 w-3.5" /> Cerrar
                        </button>
                    }
                >
                    <Tabla>
                        <thead>
                            <tr>
                                <th className={th}>Cliente</th>
                                <th className={thNum}>Crédito</th>
                                <th className={thNum}>Vencido</th>
                                <th className={thNum}>Vence en {dias} días</th>
                                <th className={thNum}>Saldo</th>
                                <th className={thNum}>Más atrasada</th>
                            </tr>
                        </thead>
                        <tbody>
                            {elegido.clientes.map((c) => {
                                const activo = c.id === clienteSeleccionado;
                                return (
                                    <tr
                                        key={c.id}
                                        onClick={() => onElegirCliente(c.id)}
                                        className={cn("cursor-pointer hover:bg-muted", activo && "bg-muted")}
                                    >
                                        <td className={td}>
                                            <button type="button" aria-pressed={activo} className={cn("text-left font-medium hover:underline", activo && "text-primary")}>
                                                {c.nombre}
                                            </button>
                                            <span className="block text-xs text-muted-foreground">
                                                <span className="font-mono">{c.rif}</span>
                                                {c.telefonos && <> · {c.telefonos}</>}
                                            </span>
                                            {c.aFavor > 0.005 && <span className="block text-xs text-muted-foreground">A favor {usd(c.aFavor)} sin aplicar</span>}
                                        </td>
                                        <td className={cn(tdNum, "whitespace-nowrap text-xs text-muted-foreground")}>{num(c.diasCredito)} días</td>
                                        <td className={cn(tdNum, c.vencido > 0.005 ? cn(rojo, "font-semibold") : "text-muted-foreground")}>
                                            {c.vencido > 0.005 ? usd(c.vencido) : "—"}
                                        </td>
                                        <td className={cn(tdNum, c.porVencer > 0.005 ? ambar : "text-muted-foreground")}>
                                            {c.porVencer > 0.005 ? usd(c.porVencer) : "—"}
                                        </td>
                                        <td className={tdNum}>{usd(c.saldo)}</td>
                                        <td className={cn(tdNum, "whitespace-nowrap text-xs", c.maxAtraso > 0 ? rojo : "text-muted-foreground")}>
                                            {textoAtraso(c.maxAtraso)}
                                        </td>
                                    </tr>
                                );
                            })}
                        </tbody>
                    </Tabla>
                </Panel>
            )}

            <div ref={detalleRef} className="scroll-mt-4">{estadoCuenta}</div>
        </div>
    );
}
