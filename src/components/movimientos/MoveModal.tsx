"use client";

import { useState, useEffect } from "react";
import {
    Dialog,
    DialogContent,
    DialogHeader,
    DialogTitle,
    DialogFooter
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
import { Bike, Lock, Plus, X } from "lucide-react";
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
        movimiento: "ingreso",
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
                    movimiento: "ingreso",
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
                movimiento: "ingreso",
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

    return (
        <Dialog open={isOpen} onOpenChange={(open) => !open && onClose()}>
            <DialogContent id="move-modal-content" className="sm:max-w-[700px] p-0 overflow-hidden bg-background max-h-[90vh] flex flex-col">
                <DialogHeader className="sr-only">
                    <DialogTitle>{move ? 'Editar Movimiento' : 'Nuevo Movimiento'}</DialogTitle>
                </DialogHeader>
                <form onSubmit={handleSubmit} className="flex flex-col min-h-0 flex-1">

                    {/* V1 Layout Match */}
                    <div className="p-8 space-y-6 overflow-y-auto flex-1">

                        {/* Header Inputs */}
                        <div className="space-y-4">
                            <div className="space-y-1 text-sm">
                                <Label className="text-foreground font-normal">Tipo de Movimiento:</Label>
                                <Select
                                    value={formData.movimiento}
                                    onValueChange={(val) => setFormData({ ...formData, movimiento: val })}
                                >
                                    <SelectTrigger className="h-10 w-full bg-background border-input">
                                        <SelectValue placeholder="Select..." />
                                    </SelectTrigger>
                                    <SelectContent>
                                        <SelectItem value="ingreso">Ingreso</SelectItem>
                                        <SelectItem value="egreso">Egreso</SelectItem>
                                    </SelectContent>
                                </Select>
                            </div>

                            <div className="space-y-1 text-sm">
                                <Label className="text-foreground font-normal">Cuenta Afectada:</Label>
                                <Select
                                    value={formData.cuenta}
                                    onValueChange={(val) => setFormData({ ...formData, cuenta: val })}
                                >
                                    <SelectTrigger className="h-10 w-full bg-background border-input">
                                        <SelectValue placeholder="Select..." />
                                    </SelectTrigger>
                                    <SelectContent>
                                        {cuentasDB.map((c) => (
                                            <SelectItem key={c.value} value={c.value}>{c.label}</SelectItem>
                                        ))}
                                    </SelectContent>
                                </Select>
                            </div>

                            {formData.movimiento === "egreso" && (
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
                        </div>

                        {/* Forma de Pago/Cobro Section */}
                        <div className="space-y-4 pt-2">
                            <h3 className="text-2xl font-medium tracking-tight text-foreground border-none">Forma de Pago/Cobro</h3>

                            {/* Top row payments */}
                            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3 sm:gap-6">
                                <div className="space-y-1">
                                    <Label className="text-muted-foreground font-normal text-xs">Efectivo:</Label>
                                    <div className="relative">
                                        <Input
                                            type="number" step="0.01" min="0"
                                            value={formData.efectivo}
                                            onChange={(e) => setFormData({ ...formData, efectivo: e.target.value })}
                                            onWheel={(e) => e.currentTarget.blur()}
                                            className="w-full pr-8 h-10 no-spinner"
                                        />
                                        <span className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground font-semibold">$</span>
                                    </div>
                                </div>
                                <div className="space-y-1">
                                    <Label className="text-muted-foreground font-normal text-xs">Zelle:</Label>
                                    <div className="relative">
                                        <Input
                                            type="number" step="0.01" min="0"
                                            value={formData.zelle}
                                            onChange={(e) => setFormData({ ...formData, zelle: e.target.value })}
                                            onWheel={(e) => e.currentTarget.blur()}
                                            className="w-full pr-8 h-10 no-spinner"
                                        />
                                        <span className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground font-semibold">$</span>
                                    </div>
                                </div>
                                <div className="space-y-1">
                                    <Label className="text-muted-foreground font-normal text-xs">Otro:</Label>
                                    <div className="relative">
                                        <Input
                                            type="number" step="0.01" min="0"
                                            value={formData.otro}
                                            onChange={(e) => setFormData({ ...formData, otro: e.target.value })}
                                            onWheel={(e) => e.currentTarget.blur()}
                                            className="w-full pr-8 h-10 no-spinner"
                                        />
                                        <span className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground font-semibold">$</span>
                                    </div>
                                </div>
                            </div>

                            {/* Bolivares row */}
                            <div className="space-y-1 pt-2">
                                <Label className="text-muted-foreground font-normal text-xs">Bolivares:</Label>
                                <div className="grid grid-cols-1 gap-4 sm:grid-cols-3 sm:gap-6">
                                    <div className="space-y-1">
                                        <Label className="text-foreground font-normal text-xs">Valor en dolares:</Label>
                                        <div className="relative">
                                            <Input
                                                type="number" step="0.01" min="0"
                                                value={formData.valorEnDolares}
                                                onChange={(e) => setFormData({ ...formData, valorEnDolares: e.target.value })}
                                                onWheel={(e) => e.currentTarget.blur()}
                                                className="w-full pr-8 h-10 no-spinner"
                                            />
                                            <span className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground font-semibold">$</span>
                                        </div>
                                    </div>
                                    <div className="space-y-1">
                                        <Label className="text-foreground font-normal text-xs">Valor de cambio:</Label>
                                        <div className="relative">
                                            <Input
                                                type="number" step="0.01" min="0"
                                                disabled={!formData.valorEnDolares || parseFloat(formData.valorEnDolares) <= 0}
                                                value={formData.valorDeCambio}
                                                onChange={(e) => setFormData({ ...formData, valorDeCambio: e.target.value })}
                                                onWheel={(e) => e.currentTarget.blur()}
                                                className={`w-full pr-8 h-10 no-spinner ${(!formData.valorEnDolares || parseFloat(formData.valorEnDolares) <= 0) ? 'bg-gray-100 cursor-not-allowed opacity-70' : ''}`}
                                            />
                                            <span className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground font-semibold">Bs</span>
                                        </div>
                                    </div>
                                    <div className="space-y-1">
                                        <Label className="text-foreground font-normal text-xs leading-tight">Cantidad de bolivares:</Label>
                                        <div className="relative">
                                            <Input
                                                type="number" step="0.01" min="0"
                                                readOnly
                                                value={formData.cantidadDeBolivares}
                                                onWheel={(e) => e.currentTarget.blur()}
                                                className="w-full pr-8 h-10 bg-gray-50 text-gray-600 font-medium cursor-default focus-visible:ring-0 no-spinner"
                                            />
                                            <span className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground font-semibold">Bs</span>
                                        </div>
                                    </div>
                                </div>
                            </div>

                            {/* Total Row */}
                            <div className="pt-4 pb-2">
                                <div className="grid grid-cols-1 gap-4 sm:grid-cols-3 sm:gap-6 items-end">
                                    <div className="space-y-1">
                                        <Label className="text-muted-foreground font-normal text-xs">Total:</Label>
                                        <div className="relative">
                                            <Input
                                                disabled
                                                value={formData.total}
                                                className="w-full pr-8 h-12 text-lg font-bold bg-muted/20 border-none no-spinner"
                                            />
                                            <span className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground font-bold text-lg">$</span>
                                        </div>
                                    </div>

                                    {move && (
                                        <>
                                            <div className="space-y-1">
                                                <Label className="text-muted-foreground font-normal text-xs">Creado por:</Label>
                                                <div className="text-[10px] leading-tight text-foreground/80 bg-muted/30 p-2 rounded-md border border-border/50 h-12 flex flex-col justify-center">
                                                    <p className="font-semibold truncate">{move.usuario || move.name || '—'}</p>
                                                    <p className="opacity-70">{move.creado ? new Date(move.creado).toLocaleString() : (move.createdAt ? new Date(move.createdAt).toLocaleString() : '—')}</p>
                                                </div>
                                            </div>
                                            <div className="space-y-1">
                                                <Label className="text-muted-foreground font-normal text-xs">Editado por:</Label>
                                                <div className="text-[10px] leading-tight text-foreground/80 bg-muted/30 p-2 rounded-md border border-border/50 h-12 flex flex-col justify-center">
                                                    <p className="font-semibold truncate">{move.usuario_modifico || '—'}</p>
                                                    <p className="opacity-70">{move.usuario_modifico ? new Date(move.updatedAt).toLocaleString() : '—'}</p>
                                                </div>
                                            </div>
                                        </>
                                    )}
                                </div>
                            </div>
                        </div>

                        {/* Concepto y Fecha */}
                        <div className="space-y-4">
                            <div className="space-y-1">
                                <Label className="text-foreground font-normal text-sm">Concepto de Registro:</Label>
                                <textarea
                                    required
                                    value={formData.concepto}
                                    onChange={(e) => setFormData({ ...formData, concepto: e.target.value })}
                                    className="flex min-h-[80px] w-full rounded-md border border-input bg-transparent px-3 py-2 text-sm focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring resize-none"
                                />
                                {formData.movimiento === "egreso" && !esDelivery && PALABRA_DELIVERY.test(formData.concepto) && (
                                    <p className="text-xs text-amber-700 dark:text-amber-400">
                                        Parece un delivery. Si lo es, marca &quot;Es delivery&quot; arriba y escribe las notas de entrega.
                                    </p>
                                )}
                            </div>

                            <div className="space-y-1 w-32">
                                <Label className="text-foreground font-normal text-sm block mb-1">Fecha:</Label>
                                <input
                                    type="date"
                                    required
                                    value={formData.fecha}
                                    onChange={(e) => setFormData({ ...formData, fecha: e.target.value })}
                                    disabled={!canModifyDate}
                                    className={`text-white px-3 py-2 rounded-md text-sm outline-none w-full ${!canModifyDate ? 'bg-gray-400 cursor-not-allowed' : 'bg-[#c43224] cursor-pointer'}`}
                                />
                            </div>
                        </div>

                    </div>

                    <div className="flex-shrink-0 px-8 py-4 bg-muted/30 border-t flex justify-end gap-3">
                        <Button
                            type="button"
                            variant="secondary"
                            onClick={onClose}
                            disabled={loading}
                            className="bg-gray-500 hover:bg-gray-600 text-white"
                        >
                            Cerrar
                        </Button>
                        <Button
                            type="submit"
                            disabled={loading || parseFloat(formData.total) <= 0}
                            className="bg-[#0b5ed7] hover:bg-[#0a58ca] text-white"
                        >
                            {loading ? (move ? "Editando..." : "Creando...") : (move ? "Editar" : "Crear")}
                        </Button>
                    </div>

                </form>
            </DialogContent>
        </Dialog>
    );
}
