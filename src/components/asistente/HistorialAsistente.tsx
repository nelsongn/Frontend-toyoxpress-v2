"use client";

import { useEffect, useState } from "react";
import { ArrowLeft, Loader2, MessageSquare, Trash2 } from "lucide-react";
import axios from "axios";
import { api } from "@/lib/api";
import { cn } from "@/lib/utils";

/**
 * Historial de conversaciones del asistente: cada usuario ve las suyas, puede abrir una para seguirla
 * y borrar una o todas (con confirmación en la misma fila, sin ventanas emergentes).
 */

type Conversacion = { id: number; titulo: string; actualizada: string; mensajes: number };

function fechaCorta(iso: string): string {
    const f = new Date(iso);
    const hoy = new Date();
    const ayer = new Date(hoy);
    ayer.setDate(hoy.getDate() - 1);
    const hora = f.toLocaleTimeString("es-VE", { hour: "numeric", minute: "2-digit" });
    if (f.toDateString() === hoy.toDateString()) return `Hoy, ${hora}`;
    if (f.toDateString() === ayer.toDateString()) return `Ayer, ${hora}`;
    return f.toLocaleDateString("es-VE", {
        day: "numeric", month: "short", ...(f.getFullYear() !== hoy.getFullYear() ? { year: "numeric" } : {}),
    });
}

function mensajeDeError(e: unknown, porDefecto: string): string {
    return (axios.isAxiosError(e) ? (e.response?.data as { message?: string } | undefined)?.message : undefined) ?? porDefecto;
}

type Props = {
    actual: number | null;
    onAbrir: (id: number) => Promise<void>;
    onBorradas: (ids: number[] | "todas") => void;
    onVolver: () => void;
};

export function HistorialAsistente({ actual, onAbrir, onBorradas, onVolver }: Props) {
    const [lista, setLista] = useState<Conversacion[] | null>(null);
    const [dias, setDias] = useState(90);
    const [error, setError] = useState<string | null>(null);
    const [confirmar, setConfirmar] = useState<number | "todas" | null>(null);
    const [ocupado, setOcupado] = useState<number | "todas" | null>(null);

    useEffect(() => {
        let vigente = true;
        api.get("/asistente/conversaciones")
            .then((r) => {
                if (!vigente) return;
                setLista(r.data.conversaciones ?? []);
                if (r.data.diasGuardado) setDias(r.data.diasGuardado);
            })
            .catch((e) => vigente && setError(mensajeDeError(e, "No se pudo cargar el historial.")));
        return () => { vigente = false; };
    }, []);

    const borrar = async (id: number | "todas") => {
        setOcupado(id);
        setError(null);
        try {
            await api.delete(id === "todas" ? "/asistente/conversaciones" : `/asistente/conversaciones/${id}`);
            setLista((l) => (id === "todas" ? [] : (l ?? []).filter((c) => c.id !== id)));
            onBorradas(id === "todas" ? "todas" : [id]);
        } catch (e) {
            setError(mensajeDeError(e, "No se pudo borrar."));
        } finally {
            setOcupado(null);
            setConfirmar(null);
        }
    };

    const abrir = async (id: number) => {
        setOcupado(id);
        setError(null);
        try {
            await onAbrir(id);
        } catch (e) {
            setError(mensajeDeError(e, "No se pudo abrir la conversación."));
            setOcupado(null);
        }
    };

    return (
        <div className="flex min-h-0 flex-1 flex-col">
            <div className="flex items-center gap-1 border-b border-border bg-muted/60 px-2 py-1.5">
                <button type="button" onClick={onVolver}
                    className="flex h-9 items-center gap-1.5 rounded-md px-2 text-sm text-muted-foreground hover:bg-muted hover:text-foreground">
                    <ArrowLeft className="h-4 w-4" aria-hidden="true" />
                    Volver
                </button>
                <span className="flex-1 text-sm font-medium">Historial</span>
            </div>

            <div className="flex flex-1 flex-col gap-1 overflow-y-auto bg-muted/30 px-2 py-2">
                {error && (
                    <p className="mx-2 my-1 rounded-md bg-red-50 px-3 py-2 text-sm text-red-700 dark:bg-red-950 dark:text-red-300">{error}</p>
                )}
                {lista === null && !error && (
                    <div className="flex items-center gap-2 px-2 py-3 text-sm text-muted-foreground">
                        <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> Cargando…
                    </div>
                )}
                {lista?.length === 0 && (
                    <p className="px-2 py-3 text-sm text-muted-foreground">
                        Todavía no hay conversaciones guardadas. Cada pregunta que hagas queda aquí.
                    </p>
                )}
                {lista?.map((c) => confirmar === c.id ? (
                    <div key={c.id} className="flex items-center gap-2 rounded-lg border border-red-300 bg-red-50 px-3 py-2 dark:border-red-800 dark:bg-red-950">
                        <span className="flex-1 text-sm text-red-900 dark:text-red-100">¿Borrar esta conversación?</span>
                        <button type="button" onClick={() => setConfirmar(null)} disabled={ocupado !== null}
                            className="h-8 rounded-md px-2.5 text-sm text-muted-foreground hover:bg-background">
                            Cancelar
                        </button>
                        <button type="button" onClick={() => borrar(c.id)} disabled={ocupado !== null}
                            className="flex h-8 items-center gap-1 rounded-md bg-red-600 px-2.5 text-sm font-medium text-white hover:bg-red-700 disabled:opacity-60">
                            {ocupado === c.id && <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />}
                            Borrar
                        </button>
                    </div>
                ) : (
                    <div key={c.id} className={cn("group flex items-center rounded-lg hover:bg-background",
                        c.id === actual && "bg-background ring-1 ring-primary/30")}>
                        <button type="button" onClick={() => abrir(c.id)} disabled={ocupado !== null}
                            className="flex min-w-0 flex-1 items-start gap-2.5 px-3 py-2 text-left disabled:opacity-60">
                            {ocupado === c.id
                                ? <Loader2 className="mt-0.5 h-4 w-4 shrink-0 animate-spin text-muted-foreground" aria-hidden="true" />
                                : <MessageSquare className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground" aria-hidden="true" />}
                            <span className="min-w-0">
                                <span className="block truncate text-sm">{c.titulo}</span>
                                <span className="block text-xs text-muted-foreground">
                                    {fechaCorta(c.actualizada)} · {Math.ceil(c.mensajes / 2)} {Math.ceil(c.mensajes / 2) === 1 ? "pregunta" : "preguntas"}
                                    {c.id === actual && " · abierta"}
                                </span>
                            </span>
                        </button>
                        <button type="button" onClick={() => setConfirmar(c.id)} disabled={ocupado !== null}
                            aria-label={`Borrar la conversación «${c.titulo}»`} title="Borrar"
                            className="mr-1 flex h-10 w-10 shrink-0 items-center justify-center rounded-md text-muted-foreground hover:bg-red-50 hover:text-red-600 dark:hover:bg-red-950">
                            <Trash2 className="h-4 w-4" />
                        </button>
                    </div>
                ))}
            </div>

            <div className="flex items-center gap-2 border-t border-border bg-background px-3 py-2.5">
                <p className="flex-1 text-[11px] text-muted-foreground">
                    Solo tú ves tus conversaciones. Se borran solas a los {dias} días sin uso.
                </p>
                {!!lista?.length && (confirmar === "todas" ? (
                    <span className="flex items-center gap-1">
                        <button type="button" onClick={() => setConfirmar(null)} disabled={ocupado !== null}
                            className="h-8 rounded-md px-2 text-xs text-muted-foreground hover:bg-muted">
                            Cancelar
                        </button>
                        <button type="button" onClick={() => borrar("todas")} disabled={ocupado !== null}
                            className="flex h-8 items-center gap-1 rounded-md bg-red-600 px-2.5 text-xs font-medium text-white hover:bg-red-700 disabled:opacity-60">
                            {ocupado === "todas" && <Loader2 className="h-3 w-3 animate-spin" aria-hidden="true" />}
                            Sí, borrar todo
                        </button>
                    </span>
                ) : (
                    <button type="button" onClick={() => setConfirmar("todas")} disabled={ocupado !== null}
                        className="h-8 shrink-0 rounded-md px-2 text-xs text-muted-foreground hover:bg-red-50 hover:text-red-600 dark:hover:bg-red-950">
                        Borrar todo
                    </button>
                ))}
            </div>
        </div>
    );
}
