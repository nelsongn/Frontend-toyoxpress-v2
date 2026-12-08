import { useEffect } from "react";
import { create } from "zustand";

/**
 * Lo que el usuario tiene en pantalla, para el asistente: cada vista anota lo suyo (la pestaña,
 * el cliente abierto, la factura, el repuesto…) y lo quita al cerrarse. El asistente lo muestra en
 * "Viendo:" y lo manda con cada pregunta, así "¿cuánto debe?" o "¿cuándo repongo esto?" se entienden.
 */

export type EntradaContexto = {
    /** Texto corto que ve el usuario, p. ej. "Cliente TOYOCOOL C.A." */
    etiqueta: string;
    /** Datos extra solo para el asistente (ids, filtros), p. ej. "cliente_id 92" */
    detalle?: string;
    /** 1 pestaña o filtros, 2 algo abierto (cliente, repuesto), 3 algo abierto dentro de eso */
    nivel: number;
};

type Estado = {
    entradas: Record<string, EntradaContexto>;
    poner: (clave: string, entrada: EntradaContexto | null) => void;
};

export const useContexto = create<Estado>((set) => ({
    entradas: {},
    poner: (clave, entrada) => set((s) => {
        const actual = s.entradas[clave];
        if (!entrada) {
            if (!actual) return s;
            const resto = { ...s.entradas };
            delete resto[clave];
            return { entradas: resto };
        }
        if (actual && actual.etiqueta === entrada.etiqueta && actual.detalle === entrada.detalle && actual.nivel === entrada.nivel) return s;
        return { entradas: { ...s.entradas, [clave]: entrada } };
    }),
}));

/** Anota algo de la pantalla mientras el componente esté montado (null = nada que anotar). */
export function useContextoAsistente(clave: string, etiqueta: string | null | undefined, nivel: number, detalle?: string) {
    const poner = useContexto((s) => s.poner);
    useEffect(() => {
        poner(clave, etiqueta ? { etiqueta, detalle, nivel } : null);
    }, [clave, etiqueta, detalle, nivel, poner]);
    useEffect(() => () => poner(clave, null), [clave, poner]);
}

/** Entradas ordenadas de lo general a lo particular. */
export function ordenarContexto(entradas: Record<string, EntradaContexto>): (EntradaContexto & { clave: string })[] {
    return Object.entries(entradas).map(([clave, e]) => ({ ...e, clave })).sort((a, b) => a.nivel - b.nivel);
}
