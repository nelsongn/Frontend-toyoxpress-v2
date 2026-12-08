"use client";

import { useState, useEffect } from "react";
import {
    Dialog,
    DialogContent,
    DialogHeader,
    DialogTitle
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import { useAuthStore } from "@/lib/store/useAuthStore";
import { api } from "@/lib/api";
import Swal from 'sweetalert2';
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from "@/components/ui/select";
import { ArrowDownLeft, ArrowLeftRight, ArrowUpRight, Banknote, Bike, Check, Landmark, Lock, MoreHorizontal, Plus, X } from "lucide-react";
import { tienePermiso } from "@/lib/permissions";
import { textoNota } from "./reglas";

/** Palabras del concepto que suelen ser un delivery: si aparecen y no se marcó la casilla, se avisa. */
const PALABRA_DELIVERY = /\b(servicios?|motorizad[oa]s?|delivery|deliveri)\b/i;

/** "NE 09738", "ne09738", "09738" y "9738" son la nota 9738; 0 si el texto no es un número de nota. */
const normalizarNota = (texto: string): number => {
    const m = /^\s*(?:N\.?\s*E\.?)?\s*#?\s*0*(\d{1,9})\s*$/i.exec(texto);
    return m ? Number(m[1]) : 0;
};

const getVenezuelaDate = (d: Date = new Date()): string => {
    const formatter = new Intl.DateTimeFormat('es-VE', {
        timeZone: 'America/Caracas',
        year: 'numeric',
        month: '2-digit',
        day: '2-digit'
    });
    const parts = formatter.formatToParts(d);
    const year = parts.find(p => p.type === 'year')?.value;
    const month = parts.find(p => p.type === 'month')?.value;
    const day = parts.find(p => p.type === 'day')?.value;
    return `${year}-${month}-${day}`;
};

interface MoveModalProps {
    isOpen: boolean;
    onClose: () => void;
    onSuccess: () => void;
    move?: any | null;
}

export default function MoveModal({ isOpen, onClose, onSuccess, move }: MoveModalProps) {
    const user = useAuthStore((state: any) => state.name);
    const id_usuario = useAuthStore((state: any) => state.id);
    const canModifyDate = useAuthStore((state: any) => state.permissions?.modificarFechas);
    const canModifyNotas = useAuthStore((state) => state.name === "admin" || tienePermiso(state.permissions, "modificarNotasDelivery"));

    // Delivery: notas de entrega (NE). Las ya guardadas quedan fijas para quien no tenga el permiso.
    const [esDelivery, setEsDelivery] = useState(false);
    const [notas, setNotas] = useState<number[]>([]);
    const [notasGuardadas, setNotasGuardadas] = useState<number[]>([]);
    const [notaTexto, setNotaTexto] = useState("");
    const [notaError, setNotaError] = useState("");
    const [verificandoNota, setVerificandoNota] = useState(false);
    const notasBloqueadas = notasGuardadas.length > 0 && !canModifyNotas;

    const [loading, setLoading] = useState(false);
    const [cuentasDB, setCuentasDB] = useState<any[]>([]);

    const [formData, setFormData] = useState({
        movimiento: "",
        cuenta: "",
        efectivo: "",
        zelle: "",
        otro: "",
        valorEnDolares: "",
        valorDeCambio: "",
        cantidadDeBolivares: "",
        total: "0.00",
        concepto: "",
        fecha: getVenezuelaDate()
    });

    useEffect(() => {
        if (isOpen) {
            const loadCuentas = async () => {
                try {
                    const resCuentas = await api.get('/cuentas');
                    if (resCuentas.data.success) {
                        setCuentasDB(resCuentas.data.cuentas || []);
                    }
                } catch (error) {
                    console.error("Error fetching cuentas:", error);
                }
            };
            loadCuentas();

            if (move) {
                // Formatting date for HTML input type="date"
                let formattedDate = getVenezuelaDate();
                if (move.fecha) {
                    const parsed = new Date(move.fecha);
                    if (!isNaN(parsed.getTime())) {
                        formattedDate = getVenezuelaDate(parsed);
                    }
                } else if (move.fechaString && move.fechaString.includes('/')) {
                    // Try to parse DD/MM/YYYY if that's what's saved
                    const parts = move.fechaString.split('/');
                    if (parts.length === 3) {
                        formattedDate = `${parts[2]}-${parts[1]}-${parts[0]}`;
                    }
                } else if (move.fechaString) {
                    formattedDate = move.fechaString;
                }

                // Retro-compatibilidad para movimientos antiguos V1 que solo tienen 'monto' sin desglose
                let retroOtro = move.otro;
                if (!move.efectivo && !move.zelle && !move.dolares && !move.bs && !move.otro && move.monto) {
                    retroOtro = Math.abs(move.monto);
                }

                setFormData({
                    movimiento: move.movimiento || "ingreso",
                    cuenta: move.cuenta || "",
                    efectivo: move.efectivo ? move.efectivo.toString() : "",
                    zelle: move.zelle ? move.zelle.toString() : "",
                    otro: retroOtro ? retroOtro.toString() : "",
                    valorEnDolares: move.dolares ? move.dolares.toString() : (move.bs > 0 && move.change > 0 ? (move.bs / move.change).toFixed(2) : ""),
                    valorDeCambio: move.change ? move.change.toString() : "",
                    cantidadDeBolivares: move.bs ? move.bs.toString() : "",
                    total: move.monto ? Math.abs(move.monto).toString() : "0.00",
                    concepto: move.concepto || "",
                    fecha: formattedDate
                });
                const guardadas: number[] = Array.isArray(move.notasEntrega) ? move.notasEntrega.map(Number) : [];
                setEsDelivery(!!move.esDelivery || guardadas.length > 0);
                setNotas(guardadas);
                setNotasGuardadas(guardadas);
            } else {
                setFormData({
                    movimiento: "",
                    cuenta: "",
                    efectivo: "",
                    zelle: "",
                    otro: "",
                    valorEnDolares: "",
                    valorDeCambio: "",
                    cantidadDeBolivares: "",
                    total: "0.00",
                    concepto: "",
                    fecha: getVenezuelaDate()
                });
                setEsDelivery(false);
                setNotas([]);
                setNotasGuardadas([]);
            }
            setNotaTexto("");
            setNotaError("");
        }
    }, [isOpen, move]);

    const agregarNota = async () => {
        setNotaError("");
        const n = normalizarNota(notaTexto);
        if (!n) { setNotaError("Escribe un número de nota de entrega válido."); return; }
        if (notas.includes(n)) { setNotaError(`La ${textoNota(n)} ya está en la lista.`); return; }
        setVerificandoNota(true);
        try {
            const q = new URLSearchParams({ notas: String(n) });
            if (move?._id) q.set("excluir", String(move._id));
            const r = await api.get(`/movimientos/notas-entrega?${q}`);
            if (r.data?.usadas?.length) { setNotaError(r.data.message); return; }
        } catch {
            // Si no se pudo revisar ahora, igual se revisa al guardar
        } finally {
            setVerificandoNota(false);
        }
        setNotas((prev) => [...prev, n].sort((a, b) => a - b));
        setNotaTexto("");
    };


    // Calculate Bolivares when Value in Dollars or Exchange Rate changes
    useEffect(() => {
        const numValorDolares = parseFloat(formData.valorEnDolares) || 0;
        const numValorCambio = parseFloat(formData.valorDeCambio) || 0;
        if (numValorDolares > 0 && numValorCambio > 0) {
            // Round to 2 decimals to avoid floating point errors
            const bolivares = Math.round((numValorDolares * numValorCambio) * 100) / 100;
            setFormData(prev => ({ ...prev, cantidadDeBolivares: bolivares.toFixed(2) }));
        } else {
            setFormData(prev => ({ ...prev, cantidadDeBolivares: "" }));
        }
    }, [formData.valorEnDolares, formData.valorDeCambio]);


    // Calculate Total when any dollar amount changes
    useEffect(() => {
        const effectivo = parseFloat(formData.efectivo) || 0;
        const zelle = parseFloat(formData.zelle) || 0;
        const otro = parseFloat(formData.otro) || 0;
        const valorDolares = parseFloat(formData.valorEnDolares) || 0;

        // Use rounding to avoid floating point issues (e.g. 299.9999999)
        const sum = Math.round((effectivo + zelle + otro + valorDolares) * 100) / 100;
        setFormData(prev => ({ ...prev, total: sum.toFixed(2) }));
    }, [formData.efectivo, formData.zelle, formData.otro, formData.valorEnDolares]);


    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        setLoading(true);

        // Validaciones en el frontend
        if (!formData.movimiento) {
            Swal.fire({
                title: 'Falta el tipo',
                text: 'Elige si es un ingreso o un egreso.',
                icon: 'warning',
                confirmButtonColor: '#c43224',
                target: document.getElementById('move-modal-content')
            });
            setLoading(false);
            return;
        }

        if (!formData.cuenta) {
            Swal.fire({
                title: 'Campo Requerido',
                text: 'Por favor seleccione la Cuenta Afectada.',
                icon: 'warning',
                confirmButtonColor: '#c43224',
                target: document.getElementById('move-modal-content')
            });
            setLoading(false);
            return;
        }

        if (!formData.concepto || formData.concepto.trim() === '') {
            Swal.fire({
                title: 'Campo Requerido',
                text: 'Por favor ingrese el Concepto de Registro.',
                icon: 'warning',
                confirmButtonColor: '#c43224',
                target: document.getElementById('move-modal-content')
            });
            setLoading(false);
            return;
        }

        if (!formData.fecha) {
            Swal.fire({
                title: 'Campo Requerido',
                text: 'Por favor seleccione una Fecha.',
                icon: 'warning',
                confirmButtonColor: '#c43224',
                target: document.getElementById('move-modal-content')
            });
            setLoading(false);
            return;
        }

        const palabra = formData.movimiento === "egreso" && !esDelivery ? PALABRA_DELIVERY.exec(formData.concepto)?.[1] : undefined;
        if (palabra) {
            const r = await Swal.fire({
                title: '¿Es un delivery?',
                text: `El concepto dice "${palabra.toLowerCase()}". Si es el pago de un delivery, marca "Es delivery" y escribe las notas de entrega.`,
                icon: 'warning',
                showCancelButton: true,
                confirmButtonColor: '#0b5ed7',
                cancelButtonColor: '#6c757d',
                confirmButtonText: 'Sí, marcar delivery',
                cancelButtonText: 'No es delivery',
                target: document.getElementById('move-modal-content')
            });
            if (r.isConfirmed) setEsDelivery(true);
            // Solo sigue guardando si respondió "No es delivery" (cerrar el aviso no guarda)
            if (r.dismiss !== Swal.DismissReason.cancel) {
                setLoading(false);
                return;
            }
        }

        const deliveryActivo = formData.movimiento === "egreso" && esDelivery;
        if (deliveryActivo && notas.length === 0) {
            Swal.fire({
                title: 'Faltan las notas de entrega',
                text: 'Al marcar "Es delivery" debes escribir al menos una nota de entrega.',
                icon: 'warning',
                confirmButtonColor: '#c43224',
                target: document.getElementById('move-modal-content')
            });
            setLoading(false);
            return;
        }
        if (notasBloqueadas && !deliveryActivo) {
            Swal.fire({
                title: 'Notas de entrega guardadas',
                text: 'Este egreso ya tiene notas de entrega. Solo quien tenga el permiso "Modificar notas de delivery" puede quitarlas.',
                icon: 'warning',
                confirmButtonColor: '#c43224',
                target: document.getElementById('move-modal-content')
            });
            setLoading(false);
            return;
        }

        try {
            const numTotal = parseFloat(formData.total);
            const numEfectivo = parseFloat(formData.efectivo) || 0;
            const numZelle = parseFloat(formData.zelle) || 0;
            const numOtro = parseFloat(formData.otro) || 0;
            const numBolivares = parseFloat(formData.cantidadDeBolivares) || 0;
            const numCambio = parseFloat(formData.valorDeCambio) || 0;
            const numDolares = parseFloat(formData.valorEnDolares) || 0;

            const payload = {
                usuario: (move && move.usuario) ? move.usuario : (user || "Admin"),
                id_usuario: (move && move.id_usuario) ? move.id_usuario : (id_usuario || "123"),
                cuenta: formData.cuenta,
                movimiento: formData.movimiento,
                concepto: formData.concepto,
                monto: numTotal,
                dolares: numDolares,
                bs: numBolivares,
                change: numCambio,
                zelle: numZelle,
                efectivo: numEfectivo,
                otro: numOtro,
                fechaString: formData.fecha,
                esDelivery: deliveryActivo,
                notasEntrega: deliveryActivo ? notas : []
            };

            if (move && move._id) {
                const result = await Swal.fire({
                    title: '¿Confirmar Edición?',
                    text: 'Se actualizarán los datos de este movimiento.',
                    icon: 'warning',
                    showCancelButton: true,
                    confirmButtonColor: '#0b5ed7',
                    cancelButtonColor: '#6c757d',
                    confirmButtonText: 'Sí, editar',
                    cancelButtonText: 'Cancelar',
                    target: document.getElementById('move-modal-content')
                });

                if (result.isConfirmed) {
                    await api.put(`/movimientos/${move._id}`, payload);
                    Swal.fire({
                        title: '¡Editado!',
                        text: 'El movimiento ha sido actualizado.',
                        icon: 'success',
                        timer: 2000,
                        showConfirmButton: false,
                        target: document.getElementById('move-modal-content')
                    });
                } else {
                    setLoading(false);
                    return; // Abort submission
                }
            } else {
                await api.post("/movimientos", payload);
            }

            // Reset form
            setFormData({
                movimiento: "",
                cuenta: "",
                efectivo: "",
                zelle: "",
                otro: "",
                valorEnDolares: "",
                valorDeCambio: "",
                cantidadDeBolivares: "",
                total: "0.00",
                concepto: "",
                fecha: getVenezuelaDate()
            })
            setEsDelivery(false);
            setNotas([]);
            setNotasGuardadas([]);

            onSuccess();
        } catch (error: any) {
            console.error("Error saving movement", error);
            const msg = error.response?.data?.message || "Error guardando el movimiento.";
            Swal.fire({
                title: 'No se pudo guardar',
                text: msg,
                icon: 'error',
                confirmButtonColor: '#c43224',
                target: document.getElementById('move-modal-content')
            });
        } finally {
            setLoading(false);
        }
    };

    const esEgreso = formData.movimiento === "egreso";
    const esIngreso = formData.movimiento === "ingreso";
    const nombreCuenta = cuentasDB.find((c) => c.value === formData.cuenta)?.label || formData.cuenta;
    const totalNum = parseFloat(formData.total) || 0;
    const sinDolares = !formData.valorEnDolares || parseFloat(formData.valorEnDolares) <= 0;
    const fechaHora = (v?: string) => (v ? new Date(v).toLocaleString("es-VE") : "—");

    return (
        <Dialog open={isOpen} onOpenChange={(open) => !open && onClose()}>
            <DialogContent
                id="move-modal-content"
                className={`sm:max-w-[700px] p-0 overflow-hidden bg-background max-h-[90vh] flex flex-col border-t-4 ${esEgreso ? "border-t-red-500" : esIngreso ? "border-t-emerald-500" : "border-t-border"}`}
            >
                <DialogHeader className="px-6 pt-5 pb-0 text-left">
                    <DialogTitle className="text-base font-semibold">{move ? "Editar movimiento" : "Nuevo movimiento"}</DialogTitle>
                </DialogHeader>
                <form onSubmit={handleSubmit} className="flex flex-col min-h-0 flex-1">
                    <div className="px-6 pt-4 pb-5 space-y-5 overflow-y-auto flex-1">

                        {/* Tipo: dos tarjetas, ninguna marcada al crear */}
                        <div role="radiogroup" aria-label="Tipo de movimiento" className="grid grid-cols-2 gap-3">
                            <TarjetaTipo
                                titulo="Ingreso"
                                icono={<ArrowDownLeft className="h-4 w-4" aria-hidden="true" />}
                                activa={esIngreso}
                                color="ingreso"
                                onClick={() => setFormData({ ...formData, movimiento: "ingreso" })}
                            />
                            <TarjetaTipo
                                titulo="Egreso"
                                icono={<ArrowUpRight className="h-4 w-4" aria-hidden="true" />}
                                activa={esEgreso}
                                color="egreso"
                                onClick={() => setFormData({ ...formData, movimiento: "egreso" })}
                            />
                        </div>

                        {/* Cuenta y fecha */}
                        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                            <div className="space-y-1.5 sm:col-span-2">
                                <Label className="text-xs font-normal text-muted-foreground">Cuenta</Label>
                                <Select value={formData.cuenta} onValueChange={(val) => setFormData({ ...formData, cuenta: val })}>
                                    <SelectTrigger className="h-10 w-full bg-background border-input">
                                        <SelectValue placeholder="Elige una cuenta" />
                                    </SelectTrigger>
                                    <SelectContent>
                                        {cuentasDB.map((c) => (
                                            <SelectItem key={c.value} value={c.value}>{c.label}</SelectItem>
                                        ))}
                                    </SelectContent>
                                </Select>
                            </div>
                            <div className="space-y-1.5">
                                <Label htmlFor="mov-fecha" className="flex items-center gap-1 text-xs font-normal text-muted-foreground">
                                    Fecha {!canModifyDate && <Lock className="h-3 w-3" aria-label="Sin permiso para cambiar la fecha" />}
                                </Label>
                                <Input
                                    id="mov-fecha"
                                    type="date"
                                    required
                                    value={formData.fecha}
                                    onChange={(e) => setFormData({ ...formData, fecha: e.target.value })}
                                    disabled={!canModifyDate}
                                    className="h-10 w-full"
                                />
                            </div>
                        </div>

                        {esEgreso && (
                            <div className="rounded-md border border-input px-4 py-3">
                                <label className={`flex items-center gap-2.5 text-sm font-medium text-foreground ${notasBloqueadas ? "cursor-not-allowed" : "cursor-pointer"}`}>
                                    <input
                                        type="checkbox"
                                        checked={esDelivery}
                                        disabled={notasBloqueadas}
                                        onChange={(e) => { setEsDelivery(e.target.checked); setNotaError(""); }}
                                        className="h-4 w-4 accent-[#0b5ed7]"
                                    />
                                    <Bike className="h-4 w-4 text-muted-foreground" aria-hidden="true" />
                                    Es delivery
                                </label>

                                {esDelivery && (
                                    <div className="mt-3 space-y-2">
                                        <Label className="text-muted-foreground font-normal text-xs">
                                            Notas de entrega (NE) <span className="text-[#c43224]">*</span>
                                        </Label>
                                        {!notasBloqueadas && (
                                            <div className="flex gap-2">
                                                <Input
                                                    value={notaTexto}
                                                    inputMode="numeric"
                                                    placeholder="09738"
                                                    onChange={(e) => { setNotaTexto(e.target.value); setNotaError(""); }}
                                                    onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); agregarNota(); } }}
                                                    className="h-10 flex-1"
                                                    aria-label="Número de nota de entrega"
                                                />
                                                <Button type="button" variant="outline" onClick={agregarNota} disabled={verificandoNota || !notaTexto.trim()} className="h-10">
                                                    <Plus className="mr-1 h-4 w-4" aria-hidden="true" />
                                                    {verificandoNota ? "Revisando..." : "Agregar"}
                                                </Button>
                                            </div>
                                        )}
                                        <div className="flex flex-wrap gap-1.5">
                                            {notas.length === 0 ? (
                                                <span className="text-xs text-muted-foreground">Sin notas todavía</span>
                                            ) : notas.map((n) => (
                                                <span
                                                    key={n}
                                                    className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium ${notasBloqueadas ? "bg-muted text-muted-foreground" : "bg-sky-100 text-sky-800 dark:bg-sky-950 dark:text-sky-300"}`}
                                                >
                                                    {notasBloqueadas && <Lock className="h-3 w-3" aria-hidden="true" />}
                                                    {textoNota(n)}
                                                    {!notasBloqueadas && (
                                                        <button
                                                            type="button"
                                                            onClick={() => setNotas((prev) => prev.filter((x) => x !== n))}
                                                            className="rounded-full hover:text-sky-950 dark:hover:text-white"
                                                            aria-label={`Quitar ${textoNota(n)}`}
                                                        >
                                                            <X className="h-3.5 w-3.5" />
                                                        </button>
                                                    )}
                                                </span>
                                            ))}
                                        </div>
                                        {notaError && <p className="text-xs text-[#c43224]">{notaError}</p>}
                                        <p className="text-xs text-muted-foreground">
                                            {notasBloqueadas
                                                ? 'Estas notas ya se guardaron. Solo quien tenga el permiso "Modificar notas de delivery" puede cambiarlas.'
                                                : "Escribe el número y pulsa Enter. Puedes agregar varias si el motorizado lleva paquetes de distintos clientes. Una nota usada no se puede volver a usar."}
                                        </p>
                                    </div>
                                )}
                            </div>
                        )}

                        {/* Forma de pago */}
                        <div className="space-y-3 border-t pt-4">
                            <h3 className="text-sm font-medium text-muted-foreground">Forma de pago</h3>
                            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                                <CampoMonto etiqueta="Efectivo" icono={<Banknote className="h-3.5 w-3.5" aria-hidden="true" />} valor={formData.efectivo} onChange={(v) => setFormData({ ...formData, efectivo: v })} />
                                <CampoMonto etiqueta="Zelle" icono={<Landmark className="h-3.5 w-3.5" aria-hidden="true" />} valor={formData.zelle} onChange={(v) => setFormData({ ...formData, zelle: v })} />
                                <CampoMonto etiqueta="Otro" icono={<MoreHorizontal className="h-3.5 w-3.5" aria-hidden="true" />} valor={formData.otro} onChange={(v) => setFormData({ ...formData, otro: v })} />
                            </div>

                            <div className="rounded-md border px-3 py-2.5">
                                <p className="mb-2 flex items-center gap-1.5 text-xs text-muted-foreground">
                                    <ArrowLeftRight className="h-3.5 w-3.5" aria-hidden="true" /> Bolívares
                                </p>
                                <div className="grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)_auto_minmax(0,1.2fr)] items-center gap-2">
                                    <CampoNumero valor={formData.valorEnDolares} sufijo="$" etiqueta="Valor en dólares" onChange={(v) => setFormData({ ...formData, valorEnDolares: v })} />
                                    <span className="text-muted-foreground" aria-hidden="true">×</span>
                                    <CampoNumero valor={formData.valorDeCambio} sufijo="Bs" etiqueta="Tasa de cambio" placeholder="Tasa" disabled={sinDolares} onChange={(v) => setFormData({ ...formData, valorDeCambio: v })} />
                                    <span className="text-muted-foreground" aria-hidden="true">=</span>
                                    <CampoNumero valor={formData.cantidadDeBolivares} sufijo="Bs" etiqueta="Cantidad de bolívares" soloLectura />
                                </div>
                            </div>
                        </div>

                        {/* Concepto */}
                        <div className="space-y-1.5">
                            <Label htmlFor="mov-concepto" className="text-xs font-normal text-muted-foreground">Concepto</Label>
                            <textarea
                                id="mov-concepto"
                                required
                                value={formData.concepto}
                                onChange={(e) => setFormData({ ...formData, concepto: e.target.value })}
                                className="flex min-h-[70px] w-full rounded-md border border-input bg-transparent px-3 py-2 text-sm focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring resize-none"
                            />
                            {esEgreso && !esDelivery && PALABRA_DELIVERY.test(formData.concepto) && (
                                <p className="text-xs text-amber-700 dark:text-amber-400">
                                    Parece un delivery. Si lo es, marca &quot;Es delivery&quot; arriba y escribe las notas de entrega.
                                </p>
                            )}
                        </div>
                    </div>

                    {/* Total, resumen y acciones */}
                    <div className="flex-shrink-0 border-t bg-muted/30 px-6 py-3">
                        <div className="flex flex-wrap items-center justify-between gap-3">
                            <div>
                                <p className="text-xs text-muted-foreground">Total</p>
                                <p className="text-2xl font-semibold tabular-nums">$ {totalNum.toLocaleString("es-VE", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</p>
                            </div>
                            <p className="flex-1 text-right text-sm text-muted-foreground">
                                {formData.movimiento
                                    ? <>{esEgreso ? "Egreso" : "Ingreso"}{nombreCuenta ? <> de <span className="font-medium text-foreground">{nombreCuenta}</span></> : null}</>
                                    : "Elige si es ingreso o egreso"}
                            </p>
                            <div className="flex gap-2">
                                <Button type="button" variant="outline" onClick={onClose} disabled={loading}>Cerrar</Button>
                                <Button
                                    type="submit"
                                    disabled={loading || totalNum <= 0}
                                    className={`text-white ${esEgreso ? "bg-red-600 hover:bg-red-700" : esIngreso ? "bg-emerald-600 hover:bg-emerald-700" : "bg-[#0b5ed7] hover:bg-[#0a58ca]"}`}
                                >
                                    {loading ? (move ? "Guardando..." : "Creando...") : `${move ? "Guardar" : "Crear"}${formData.movimiento ? ` ${formData.movimiento}` : ""}`}
                                </Button>
                            </div>
                        </div>
                        {move && (
                            <p className="mt-1.5 text-[11px] text-muted-foreground">
                                Creado por {move.usuario || move.name || "—"} · {fechaHora(move.creado || move.createdAt)}
                                {move.usuario_modifico ? <> · Editado por {move.usuario_modifico} · {fechaHora(move.updatedAt)}</> : null}
                            </p>
                        )}
                    </div>
                </form>
            </DialogContent>
        </Dialog>
    );
}

/** Tarjeta de Ingreso o Egreso: la elegida va con su color, borde grueso y check. */
function TarjetaTipo({ titulo, icono, activa, color, onClick }: { titulo: string; icono: React.ReactNode; activa: boolean; color: "ingreso" | "egreso"; onClick: () => void }) {
    const tono = color === "ingreso"
        ? { caja: "border-emerald-500 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400", punto: "bg-emerald-600 text-white" }
        : { caja: "border-red-500 bg-red-500/10 text-red-700 dark:text-red-400", punto: "bg-red-600 text-white" };
    return (
        <button
            type="button"
            role="radio"
            aria-checked={activa}
            onClick={onClick}
            className={`flex items-center gap-3 rounded-xl px-3 py-2.5 text-left text-[15px] font-semibold transition-colors ${activa ? `border-2 ${tono.caja}` : "border border-input text-muted-foreground hover:bg-muted/50"}`}
        >
            <span className={`flex h-8 w-8 items-center justify-center rounded-full ${activa ? tono.punto : "bg-muted text-muted-foreground"}`}>{icono}</span>
            {titulo}
            <span className={`ml-auto flex h-5 w-5 items-center justify-center rounded-full ${activa ? tono.punto : "border-2 border-input"}`}>
                {activa && <Check className="h-3.5 w-3.5" aria-hidden="true" />}
            </span>
        </button>
    );
}

/** Campo numérico con su unidad a la derecha. */
function CampoNumero({ valor, sufijo, etiqueta, placeholder, disabled, soloLectura, onChange }: { valor: string; sufijo: string; etiqueta: string; placeholder?: string; disabled?: boolean; soloLectura?: boolean; onChange?: (v: string) => void }) {
    return (
        <div className="relative">
            <Input
                type="number" step="0.01" min="0"
                aria-label={etiqueta}
                placeholder={placeholder ?? "0.00"}
                value={valor}
                disabled={disabled}
                readOnly={soloLectura}
                tabIndex={soloLectura ? -1 : undefined}
                onChange={(e) => onChange?.(e.target.value)}
                onWheel={(e) => e.currentTarget.blur()}
                className={`h-9 w-full pr-8 no-spinner ${soloLectura ? "bg-muted/50 text-muted-foreground font-medium cursor-default focus-visible:ring-0" : ""} ${disabled ? "cursor-not-allowed opacity-60" : ""}`}
            />
            <span className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 text-xs font-semibold text-muted-foreground">{sufijo}</span>
        </div>
    );
}

/** Tarjeta de una forma de pago en dólares. */
function CampoMonto({ etiqueta, icono, valor, onChange }: { etiqueta: string; icono: React.ReactNode; valor: string; onChange: (v: string) => void }) {
    return (
        <div className="rounded-md border px-3 py-2.5">
            <p className="mb-1.5 flex items-center gap-1.5 text-xs text-muted-foreground">{icono}{etiqueta}</p>
            <CampoNumero valor={valor} sufijo="$" etiqueta={etiqueta} onChange={onChange} />
        </div>
    );
}
