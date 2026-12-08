"use client";

import { useState, type FormEvent } from "react";
import { BookMarked, Check, Loader2, Pencil } from "lucide-react";
import axios from "axios";
import { api } from "@/lib/api";

/**
 * Lo que el asistente propone guardar en la memoria del negocio cuando alguien le cuenta un dato en el
 * chat (bloque ```recordar). Nada se guarda solo: el usuario lo confirma con el botón, y puede corregir
 * la redacción antes. Si el bloque empieza con "reemplaza: N", corrige ese dato en vez de agregar otro.
 */

const MAX_TEXTO = 500;

export function leerPropuesta(contenido: string): { texto: string; reemplaza: number | null } | null {
    const lineas = contenido.split("\n").map((l) => l.trim()).filter(Boolean);
    let reemplaza: number | null = null;
    const m = lineas[0]?.match(/^reemplaza:\s*(\d{1,15})$/i);
    if (m) {
        reemplaza = Number(m[1]);
        lineas.shift();
    }
    const texto = lineas.join(" ").replace(/\s+/g, " ").trim().slice(0, MAX_TEXTO);
    return texto.length >= 3 ? { texto, reemplaza } : null;
}

export function PropuestaRecuerdo({ contenido }: { contenido: string }) {
    const propuesta = leerPropuesta(contenido);
    const [texto, setTexto] = useState(propuesta?.texto ?? "");
    const [editando, setEditando] = useState(false);
    const [estado, setEstado] = useState<"pendiente" | "guardando" | "guardado" | "yaEstaba">("pendiente");
    const [error, setError] = useState<string | null>(null);
    if (!propuesta) return null;

    const corrige = propuesta.reemplaza !== null;
    const guardar = async (e?: FormEvent) => {
        e?.preventDefault();
        const limpio = texto.replace(/\s+/g, " ").trim();
        if (limpio.length < 3) return;
        setEstado("guardando");
        setError(null);
        try {
            const r = corrige
                ? await api.put(`/asistente/memoria/${propuesta.reemplaza}`, { texto: limpio })
                : await api.post("/asistente/memoria", { texto: limpio });
            setTexto(limpio);
            setEditando(false);
            setEstado(r.data?.yaExistia ? "yaEstaba" : "guardado");
        } catch (err) {
            const msg = axios.isAxiosError(err) ? (err.response?.data as { message?: string } | undefined)?.message : undefined;
            setError(msg ?? "No se pudo guardar.");
            setEstado("pendiente");
        }
    };

    const listo = estado === "guardado" || estado === "yaEstaba";
    return (
        <div className="flex max-w-[560px] flex-col gap-2 rounded-lg border border-primary/30 bg-primary/5 px-3 py-2.5">
            <span className="flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
                <BookMarked className="h-3.5 w-3.5" aria-hidden="true" />
                {corrige ? "¿Corrijo este dato en la memoria del negocio?" : "¿Lo guardo en la memoria del negocio?"}
            </span>

            {editando ? (
                <form onSubmit={guardar} className="flex flex-col gap-2">
                    <textarea value={texto} onChange={(e) => setTexto(e.target.value)} maxLength={MAX_TEXTO} rows={3} autoFocus
                        aria-label="Corregir la redacción del dato"
                        className="w-full resize-none rounded-md border border-input bg-background px-2.5 py-1.5 text-sm outline-none focus:border-primary/60 focus:ring-2 focus:ring-primary/20" />
                    <div className="flex justify-end gap-2">
                        <button type="button" onClick={() => { setTexto(propuesta.texto); setEditando(false); }}
                            className="h-8 rounded-md px-2.5 text-sm text-muted-foreground hover:bg-muted">
                            Cancelar
                        </button>
                        <button type="submit" disabled={estado === "guardando" || texto.trim().length < 3}
                            className="flex h-8 items-center gap-1 rounded-md bg-primary px-3 text-sm font-medium text-primary-foreground hover:brightness-110 disabled:opacity-50">
                            {estado === "guardando" && <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />}
                            Guardar
                        </button>
                    </div>
                </form>
            ) : (
                <>
                    <p className="text-sm">{texto}</p>
                    {listo ? (
                        <span className="flex items-center gap-1 text-xs font-medium text-emerald-700 dark:text-emerald-400">
                            <Check className="h-3.5 w-3.5" aria-hidden="true" />
                            {estado === "yaEstaba" ? "Ya estaba en la memoria." : corrige ? "Corregido en la memoria." : "Guardado. Lo tendrá en cuenta al responderle a todos."}
                        </span>
                    ) : (
                        <div className="flex flex-wrap items-center gap-2">
                            <button type="button" onClick={() => guardar()} disabled={estado === "guardando"}
                                className="flex h-8 items-center gap-1.5 rounded-md bg-primary px-3 text-sm font-medium text-primary-foreground hover:brightness-110 disabled:opacity-60">
                                {estado === "guardando"
                                    ? <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                                    : <BookMarked className="h-3.5 w-3.5" aria-hidden="true" />}
                                {corrige ? "Corregir en la memoria" : "Guardar en la memoria"}
                            </button>
                            <button type="button" onClick={() => setEditando(true)} disabled={estado === "guardando"}
                                className="flex h-8 items-center gap-1 rounded-md px-2.5 text-sm text-muted-foreground hover:bg-muted hover:text-foreground">
                                <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                                Cambiar la redacción
                            </button>
                        </div>
                    )}
                </>
            )}
            {error && <p className="text-xs text-red-700 dark:text-red-400">{error}</p>}
        </div>
    );
}
