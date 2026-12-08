"use client";

import { useEffect, useState, type FormEvent } from "react";
import { ArrowLeft, BookMarked, Loader2, Pencil, Trash2 } from "lucide-react";
import axios from "axios";
import { api } from "@/lib/api";

/**
 * Memoria del negocio: lo que el equipo le enseñó al asistente y que no está en Valery
 * ("TOYOCOOL siempre paga a 45 días"). Todos los que usan el asistente la ven; agregar, corregir
 * y borrar pide el permiso "Enseñarle al asistente". El asistente la lee en cada pregunta.
 */

type Recuerdo = {
    id: number; texto: string; autor: string | null; editor: string | null;
    creado_en: string; actualizado_en: string;
};

const MAX_TEXTO = 500;

function mensajeDeError(e: unknown, porDefecto: string): string {
    return (axios.isAxiosError(e) ? (e.response?.data as { message?: string } | undefined)?.message : undefined) ?? porDefecto;
}

function fechaCorta(iso: string): string {
    const f = new Date(iso);
    return f.toLocaleDateString("es-VE", {
        day: "numeric", month: "short", ...(f.getFullYear() !== new Date().getFullYear() ? { year: "numeric" } : {}),
    });
}

function quien(r: Recuerdo): string {
    const creado = `${r.autor ?? "Alguien"} · ${fechaCorta(r.creado_en)}`;
    const editado = Math.abs(Date.parse(r.actualizado_en) - Date.parse(r.creado_en)) > 60_000;
    return editado ? `${creado} · corregido por ${r.editor ?? "alguien"} el ${fechaCorta(r.actualizado_en)}` : creado;
}

function Editor({ inicial, guardando, onGuardar, onCancelar, etiqueta }: {
    inicial: string; guardando: boolean; etiqueta: string;
    onGuardar: (texto: string) => void; onCancelar?: () => void;
}) {
    const [texto, setTexto] = useState(inicial);
    const limpio = texto.replace(/\s+/g, " ").trim();
    const alEnviar = (e: FormEvent) => {
        e.preventDefault();
        if (limpio.length >= 3 && !guardando) onGuardar(limpio);
    };
    return (
        <form onSubmit={alEnviar} className="flex flex-col gap-2">
            <textarea value={texto} onChange={(e) => setTexto(e.target.value)} maxLength={MAX_TEXTO} rows={3}
                aria-label={etiqueta} autoFocus={!!onCancelar}
                placeholder="Ej.: TOYOCOOL siempre paga a 45 días, aunque la factura diga 30."
                className="w-full resize-none rounded-lg border border-input bg-background px-3 py-2 text-sm outline-none focus:border-primary/60 focus:ring-2 focus:ring-primary/20" />
            <div className="flex items-center gap-2">
                <span className="flex-1 text-[11px] text-muted-foreground tabular-nums">{texto.length}/{MAX_TEXTO}</span>
                {onCancelar && (
                    <button type="button" onClick={onCancelar} disabled={guardando}
                        className="h-8 rounded-md px-2.5 text-sm text-muted-foreground hover:bg-muted">
                        Cancelar
                    </button>
                )}
                <button type="submit" disabled={guardando || limpio.length < 3}
                    className="flex h-8 items-center gap-1 rounded-md bg-primary px-3 text-sm font-medium text-primary-foreground hover:brightness-110 disabled:opacity-50">
                    {guardando && <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />}
                    Guardar
                </button>
            </div>
        </form>
    );
}

export function MemoriaAsistente({ onVolver }: { onVolver: () => void }) {
    const [lista, setLista] = useState<Recuerdo[] | null>(null);
    const [disponible, setDisponible] = useState(true);
    const [puedeEnsenar, setPuedeEnsenar] = useState(false);
    const [maximo, setMaximo] = useState(100);
    const [error, setError] = useState<string | null>(null);
    const [editando, setEditando] = useState<number | null>(null);
    const [confirmar, setConfirmar] = useState<number | null>(null);
    const [ocupado, setOcupado] = useState<number | "nuevo" | null>(null);
    // Al guardar uno nuevo se vacía el editor cambiándole la clave
    const [versionNuevo, setVersionNuevo] = useState(0);

    useEffect(() => {
        let vigente = true;
        api.get("/asistente/memoria")
            .then((r) => {
                if (!vigente) return;
                setLista(r.data.recuerdos ?? []);
                setDisponible(!!r.data.disponible);
                setPuedeEnsenar(!!r.data.puedeEnsenar);
                if (r.data.maximo) setMaximo(r.data.maximo);
            })
            .catch((e) => vigente && setError(mensajeDeError(e, "No se pudo cargar la memoria.")));
        return () => { vigente = false; };
    }, []);

    const agregar = async (texto: string) => {
        setOcupado("nuevo");
        setError(null);
        try {
            const r = await api.post("/asistente/memoria", { texto });
            setLista((l) => [r.data.recuerdo, ...(l ?? [])]);
            setVersionNuevo((v) => v + 1);
        } catch (e) {
            setError(mensajeDeError(e, "No se pudo guardar."));
        } finally {
            setOcupado(null);
        }
    };

    const corregir = async (id: number, texto: string) => {
        setOcupado(id);
        setError(null);
        try {
            const r = await api.put(`/asistente/memoria/${id}`, { texto });
            setLista((l) => (l ?? []).map((x) => (x.id === id ? r.data.recuerdo : x)));
            setEditando(null);
        } catch (e) {
            setError(mensajeDeError(e, "No se pudo guardar."));
        } finally {
            setOcupado(null);
        }
    };

    const borrar = async (id: number) => {
        setOcupado(id);
        setError(null);
        try {
            await api.delete(`/asistente/memoria/${id}`);
            setLista((l) => (l ?? []).filter((x) => x.id !== id));
        } catch (e) {
            setError(mensajeDeError(e, "No se pudo borrar."));
        } finally {
            setOcupado(null);
            setConfirmar(null);
        }
    };

    const lleno = (lista?.length ?? 0) >= maximo;

    return (
        <div className="flex min-h-0 flex-1 flex-col">
            <div className="flex items-center gap-1 border-b border-border bg-muted/60 px-2 py-1.5">
                <button type="button" onClick={onVolver}
                    className="flex h-9 items-center gap-1.5 rounded-md px-2 text-sm text-muted-foreground hover:bg-muted hover:text-foreground">
                    <ArrowLeft className="h-4 w-4" aria-hidden="true" />
                    Volver
                </button>
                <span className="flex-1 text-sm font-medium">Memoria del negocio</span>
            </div>

            <div className="flex flex-1 flex-col gap-2 overflow-y-auto bg-muted/30 px-3 py-3">
                <p className="text-sm text-muted-foreground">
                    Lo que el equipo le enseñó al asistente y no está en Valery. Lo tiene en cuenta al responderle a todos.
                </p>

                {error && (
                    <p className="rounded-md bg-red-50 px-3 py-2 text-sm text-red-700 dark:bg-red-950 dark:text-red-300">{error}</p>
                )}

                {!disponible && (
                    <p className="rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-sm text-amber-900 dark:border-amber-700 dark:bg-amber-950 dark:text-amber-100">
                        La memoria todavía no está activada en el servidor. Avísale al administrador.
                    </p>
                )}

                {disponible && puedeEnsenar && lista !== null && (lleno ? (
                    <p className="rounded-md bg-background px-3 py-2 text-sm text-muted-foreground">
                        La memoria llegó al máximo de {maximo}. Borra o junta algunos para agregar más.
                    </p>
                ) : (
                    <div className="rounded-lg border border-border bg-background p-3">
                        <Editor key={versionNuevo} inicial="" guardando={ocupado === "nuevo"} onGuardar={agregar}
                            etiqueta="Algo que el asistente debe recordar" />
                    </div>
                ))}

                {lista === null && !error && (
                    <div className="flex items-center gap-2 py-3 text-sm text-muted-foreground">
                        <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> Cargando…
                    </div>
                )}
                {disponible && lista?.length === 0 && (
                    <p className="py-2 text-sm text-muted-foreground">
                        Todavía no le enseñaron nada.{puedeEnsenar && " Escribe arriba un dato del negocio, por ejemplo cómo paga un cliente o qué días despacha cada sede."}
                    </p>
                )}

                {lista?.map((r) => (
                    <div key={r.id} className="rounded-lg border border-border bg-background px-3 py-2">
                        {editando === r.id ? (
                            <Editor inicial={r.texto} guardando={ocupado === r.id} etiqueta="Corregir el dato"
                                onGuardar={(t) => corregir(r.id, t)} onCancelar={() => setEditando(null)} />
                        ) : confirmar === r.id ? (
                            <div className="flex items-center gap-2">
                                <span className="flex-1 text-sm text-red-900 dark:text-red-100">¿Borrar este dato? El asistente lo olvida.</span>
                                <button type="button" onClick={() => setConfirmar(null)} disabled={ocupado !== null}
                                    className="h-8 rounded-md px-2.5 text-sm text-muted-foreground hover:bg-muted">
                                    Cancelar
                                </button>
                                <button type="button" onClick={() => borrar(r.id)} disabled={ocupado !== null}
                                    className="flex h-8 items-center gap-1 rounded-md bg-red-600 px-2.5 text-sm font-medium text-white hover:bg-red-700 disabled:opacity-60">
                                    {ocupado === r.id && <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />}
                                    Borrar
                                </button>
                            </div>
                        ) : (
                            <div className="flex items-start gap-2">
                                <BookMarked className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground" aria-hidden="true" />
                                <div className="min-w-0 flex-1">
                                    <p className="whitespace-pre-wrap break-words text-sm">{r.texto}</p>
                                    <p className="mt-0.5 text-xs text-muted-foreground">{quien(r)}</p>
                                </div>
                                {puedeEnsenar && (
                                    <span className="flex shrink-0">
                                        <button type="button" onClick={() => { setEditando(r.id); setConfirmar(null); }} disabled={ocupado !== null}
                                            aria-label="Corregir este dato" title="Corregir"
                                            className="flex h-9 w-9 items-center justify-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground">
                                            <Pencil className="h-4 w-4" />
                                        </button>
                                        <button type="button" onClick={() => { setConfirmar(r.id); setEditando(null); }} disabled={ocupado !== null}
                                            aria-label="Borrar este dato" title="Borrar"
                                            className="flex h-9 w-9 items-center justify-center rounded-md text-muted-foreground hover:bg-red-50 hover:text-red-600 dark:hover:bg-red-950">
                                            <Trash2 className="h-4 w-4" />
                                        </button>
                                    </span>
                                )}
                            </div>
                        )}
                    </div>
                ))}
            </div>

            <div className="border-t border-border bg-background px-3 py-2.5 text-[11px] text-muted-foreground">
                {puedeEnsenar
                    ? `${lista?.length ?? 0} de ${maximo} datos. Escribe uno por dato, corto y claro: el asistente los lee en cada pregunta.`
                    : "Para enseñarle algo, pide el permiso «Enseñarle al asistente» a un administrador."}
            </div>
        </div>
    );
}
