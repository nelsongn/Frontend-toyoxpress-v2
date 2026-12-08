/** Respuesta de GET /dashboard/resumen: la sección principal del dashboard según el perfil del usuario. */

export type Perfil = "negocio" | "oficina" | "vendedor" | "caja" | "catalogo";

export interface VentaMes { mes: string; venta: number; costo: number; facturas: number }
export interface CobroMes { mes: string; cobrado: number; cobros: number }

export interface Antiguedad {
    total: number;
    alDia: number;
    d1a30: number;
    d31a60: number;
    mas60: number;
    vencido: number;
    clientes: number;
}

/** dias: días de vencido del cargo más viejo (negativo: faltan días para vencer) */
export interface ClienteDeuda { clienteId: string; nombre: string; saldo: number; vencido: number; dias: number }

export interface PendienteCuenta { cuenta: string; cantidad: number; monto: number; desde: string }

export interface ResumenMovimientos { cantidad: number; ingresos: number; egresos: number }

export interface DatosNegocio {
    ventas: VentaMes[];
    cobrado: CobroMes[];
    vendedores: { mes: string; nombre: string; venta: number; costo: number }[];
    delivery: { mes: string; gasto: number; envios: number }[];
    cxc: Antiguedad;
    morosos: ClienteDeuda[];
    quiebres: {
        agotados: number;
        bajos: number;
        lista: { codigo: string; descripcion: string; vendidas: number; stock: number }[];
    };
    inventario: number;
    pendientes: PendienteCuenta[];
}

export interface DatosVendedor {
    nombre: string;
    ventas: VentaMes[];
    cobrado: CobroMes[];
    comisionPct: number | null;
    cxc: Antiguedad;
    cobrarPrimero: ClienteDeuda[];
    inactivos: {
        total: number;
        clientes: { clienteId: string; nombre: string; ultima: string; dias: number; historico: number }[];
    };
}

export interface DatosOficina {
    pendientes: PendienteCuenta[];
    hoy: ResumenMovimientos;
    ayer: ResumenMovimientos;
    /** Pedidos de los últimos 7 días por estado */
    pedidosSemana: Record<string, number>;
}

export interface MovimientoPropio {
    _id: string;
    tipo: "ingreso" | "egreso";
    monto: number;
    referencia: string;
    cuenta: string;
    fecha: string;
    aprobado: boolean;
}

export interface DatosCaja {
    /** null si el usuario no ve la caja chica */
    saldoCajaChica: number | null;
    hoy: ResumenMovimientos;
    mesCajaChica: ResumenMovimientos;
    pendientes: PendienteCuenta[];
    ultimos: MovimientoPropio[];
}

export interface DatosCatalogo {
    activos: number;
    conStock: number;
    cargas: {
        _id: string;
        archivo: string;
        estado: "pending" | "processing" | "completed" | "failed";
        creados: number;
        actualizados: number;
        fallidos: number;
        iniciadaEn: string;
    }[];
}

export interface ResumenPerfil {
    ok: boolean;
    perfil: Perfil | null;
    /** Hoy en Caracas, AAAA-MM-DD */
    hoy: string;
    /** Última factura cargada de Valery (AAAA-MM-DD): el "hoy" de los datos de ventas */
    fechaDatos?: string;
    ultimaCargaValery?: string | null;
    negocio?: DatosNegocio;
    vendedor?: DatosVendedor;
    oficina?: DatosOficina;
    caja?: DatosCaja;
    catalogo?: DatosCatalogo;
}

/** Mes "cerrado" por defecto: el mes de los datos si ya terminó; si no, el anterior. */
export function mesCerrado(fechaDatos: string): string {
    const d = new Date(`${fechaDatos}T12:00:00Z`);
    d.setUTCDate(d.getUTCDate() + 1);
    const mesDatos = fechaDatos.slice(0, 7);
    if (d.toISOString().slice(0, 7) !== mesDatos) return mesDatos;
    const total = Number(mesDatos.slice(0, 4)) * 12 + Number(mesDatos.slice(5, 7)) - 2;
    return `${Math.floor(total / 12)}-${String((total % 12) + 1).padStart(2, "0")}`;
}
