// Tipos, constantes y ayudas del mapa de clientes (sin React ni Leaflet).

export type TipoPunto = "cliente" | "potencial";
export type Metodo = "gps" | "enlace" | "mapa" | "direccion";

export interface Punto {
    id: string;
    tipo: TipoPunto;
    nombre: string;
    lat: number;
    lng: number;
    clienteId: string | null;
    razonSocial: string | null;
    rif: string | null;
    telefono: string | null;
    direccion: string | null;
    lugar: string | null;
    zona: string | null;
    vendedorCodigo: string | null;
    vendedor: string | null;
    ultimaCompra: string | null;
    diasSinComprar: number | null;
    compras12: number;
    saldo: number;
    vencido: number;
    nota: string | null;
    ubicacion: { metodo: string; precision: number | null; ajustado: boolean; por: string | null; fecha: string };
}

export interface Vendedor { codigo: string; nombre: string }

export interface DatosMapa {
    fechaDatos: string;
    puntos: Punto[];
    vendedores: Vendedor[];
    puedeUbicar: boolean;
    veTodos: boolean;
    pendientes: { porConfirmar: number; sinUbicar: number } | null;
}

export interface Candidato { id: string; nombre: string; rif: string; vendedor: string | null; ultima?: string | null; ubicadoComo: string | null }

export interface PorConfirmar { id: string; nombre: string; lat: number; lng: number; nota: string | null; candidatos: Candidato[] }

export interface SinUbicar {
    clienteId: string;
    nombre: string;
    rif: string;
    telefono: string | null;
    direccion: string | null;
    lugar: string | null;
    zona: string | null;
    vendedorCodigo: string | null;
    vendedor: string | null;
    ultimaCompra: string | null;
    compras12: number;
}

// ── Estado de compra ─────────────────────────────────────────────────────────
export type Estado = "activo" | "riesgo" | "inactivo" | "potencial";

export const ESTADOS: Record<Estado, { nombre: string; detalle: string; color: string }> = {
    activo: { nombre: "Activo", detalle: "Compró en los últimos 30 días", color: "#1f8a5b" },
    riesgo: { nombre: "En riesgo", detalle: "31 a 90 días sin comprar", color: "#d98a00" },
    inactivo: { nombre: "Inactivo", detalle: "Más de 90 días sin comprar", color: "#c4302b" },
    potencial: { nombre: "Potencial", detalle: "Aún no compra", color: "#2f6fd6" },
};

export function estadoDe(p: Punto): Estado {
    if (p.tipo === "potencial") return "potencial";
    const d = p.diasSinComprar;
    if (d === null) return "inactivo";
    return d <= 30 ? "activo" : d <= 90 ? "riesgo" : "inactivo";
}

// ── Vendedores ───────────────────────────────────────────────────────────────
/** Clave del filtro para los puntos sin vendedor. */
export const SIN_VENDEDOR = "";
const PALETA = ["#2f6fd6", "#0f8b8d", "#7b3fbf", "#c2185b", "#ef6c00", "#558b2f", "#3949ab", "#6d4c41", "#00838f", "#ad1457"];
export const COLOR_SIN_VENDEDOR = "#8a8a8a";

export function coloresVendedores(vendedores: Vendedor[]): Record<string, string> {
    const r: Record<string, string> = { [SIN_VENDEDOR]: COLOR_SIN_VENDEDOR };
    vendedores.forEach((v, i) => { r[v.codigo] = PALETA[i % PALETA.length]; });
    return r;
}

// ── Formato ──────────────────────────────────────────────────────────────────
export const usd = (n: number) => "$" + Math.round(n).toLocaleString("es-VE");

export function fechaCorta(iso: string | null): string {
    if (!iso) return "Nunca";
    const [a, m, d] = iso.slice(0, 10).split("-").map(Number);
    return new Date(a, m - 1, d).toLocaleDateString("es-VE", { day: "numeric", month: "short", year: "numeric" });
}

export const fechaHora = (iso: string) =>
    new Date(iso).toLocaleString("es-VE", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" });

export const METODO_TEXTO: Record<string, string> = {
    mapa_google: "Mapa de Google (carga inicial)",
    gps: "GPS del teléfono",
    enlace: "Enlace de Google Maps",
    mapa: "Tocando el mapa",
    direccion: "Aproximado por la dirección de Valery",
};

/** Texto sin acentos, en minúsculas y con espacios simples, para comparar. */
export const normalizar = (s: string | null | undefined) =>
    String(s ?? "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();

// ── Distancias y lugares ─────────────────────────────────────────────────────
export function km(a: { lat: number; lng: number }, b: { lat: number; lng: number }): number {
    const r = Math.PI / 180;
    const dl = (b.lat - a.lat) * r;
    const dg = (b.lng - a.lng) * r;
    const s = Math.sin(dl / 2) ** 2 + Math.cos(a.lat * r) * Math.cos(b.lat * r) * Math.sin(dg / 2) ** 2;
    return 2 * 6371 * Math.asin(Math.sqrt(s));
}

export const RADIO_KM = 4;

export interface Lugar { nombre: string; lat: number; lng: number }

// Centros aproximados: sirven para buscar por zona y para el punto aproximado por dirección.
export const LUGARES: Lugar[] = ([
    // Gran Caracas y La Guaira
    ["Caracas", 10.4806, -66.9036], ["La Guaira", 10.601, -66.933], ["Maiquetía", 10.597, -66.97], ["Catia La Mar", 10.604, -67.03],
    ["Macuto", 10.606, -66.89], ["Caraballeda", 10.612, -66.845], ["Catia", 10.512, -66.945], ["La Candelaria", 10.505, -66.903],
    ["San Martín", 10.496, -66.93], ["El Paraíso", 10.488, -66.93], ["Av. Roosevelt", 10.481, -66.904], ["Santa Mónica", 10.478, -66.888],
    ["Los Chaguaramos", 10.487, -66.887], ["Sabana Grande", 10.493, -66.875], ["Chacao", 10.496, -66.853], ["Altamira", 10.496, -66.849],
    ["Los Ruices", 10.495, -66.83], ["La California", 10.49, -66.822], ["Petare", 10.477, -66.807], ["El Valle", 10.461, -66.912],
    ["Baruta", 10.433, -66.875], ["El Hatillo", 10.424, -66.826], ["La Vega", 10.474, -66.945], ["Los Teques", 10.344, -67.042],
    ["San Antonio de los Altos", 10.372, -66.97], ["Carrizal", 10.349, -66.993], ["Guarenas", 10.467, -66.61], ["Guatire", 10.474, -66.542],
    ["Charallave", 10.243, -66.857], ["Cúa", 10.163, -66.885], ["Ocumare del Tuy", 10.118, -66.775], ["Santa Teresa del Tuy", 10.232, -66.663],
    ["Higuerote", 10.483, -66.098],
    // Centro
    ["Valencia", 10.162, -68.007], ["Naguanagua", 10.252, -68.012], ["San Diego", 10.254, -67.953], ["Guacara", 10.226, -67.877],
    ["Los Guayos", 10.189, -67.937], ["Puerto Cabello", 10.473, -68.012], ["Maracay", 10.247, -67.596], ["Turmero", 10.228, -67.474],
    ["Cagua", 10.187, -67.459], ["La Victoria", 10.227, -67.333], ["San Juan de los Morros", 9.911, -67.354], ["Calabozo", 8.924, -67.429],
    ["Valle de la Pascua", 9.215, -66.007], ["San Carlos", 9.661, -68.583], ["San Felipe", 10.34, -68.742],
    // Occidente y Andes
    ["Barquisimeto", 10.067, -69.347], ["Acarigua", 9.555, -69.195], ["Guanare", 9.042, -69.742], ["Barinas", 8.623, -70.207],
    ["Coro", 11.404, -69.674], ["Punto Fijo", 11.692, -70.2], ["Maracaibo", 10.654, -71.64], ["Cabimas", 10.399, -71.454],
    ["Ciudad Ojeda", 10.2, -71.315], ["Valera", 9.318, -70.604], ["Mérida", 8.589, -71.156], ["San Cristóbal", 7.767, -72.225],
    // Oriente y sur
    ["Barcelona", 10.136, -64.686], ["Puerto La Cruz", 10.213, -64.632], ["Lechería", 10.188, -64.693], ["Anaco", 9.43, -64.464],
    ["El Tigre", 8.887, -64.245], ["Cumaná", 10.456, -64.167], ["Carúpano", 10.668, -63.256], ["Maturín", 9.746, -63.183],
    ["Porlamar", 10.957, -63.849], ["Pampatar", 11.0, -63.795], ["Puerto Ordaz", 8.297, -62.711], ["San Félix", 8.354, -62.64],
    ["Ciudad Bolívar", 8.122, -63.549], ["Tucupita", 9.059, -62.051],
] as [string, number, number][]).map(([nombre, lat, lng]) => ({ nombre, lat, lng }));

/** Lugar conocido que aparece en un texto (dirección y ubicación de Valery); gana el nombre más largo. */
export function lugarEnTexto(...textos: (string | null | undefined)[]): Lugar | null {
    const t = " " + normalizar(textos.filter(Boolean).join(" ")) + " ";
    return LUGARES.filter((l) => t.includes(" " + normalizar(l.nombre) + " "))
        .sort((a, b) => b.nombre.length - a.nombre.length)[0] ?? null;
}

// ── Enlaces de Google Maps ───────────────────────────────────────────────────
export const esEnlaceCorto = (t: string) => /(^|\/\/)(maps\.app\.goo\.gl|goo\.gl\/maps)\//i.test(t.trim());

/** Coordenadas de un enlace largo de Google Maps o de un texto "lat, lng". */
export function coordsDeTexto(texto: string): { lat: number; lng: number } | null {
    const t = decodeURIComponent(texto.trim().replace(/\+/g, " "));
    const patrones = [
        /!3d(-?\d+(?:\.\d+)?)!4d(-?\d+(?:\.\d+)?)/, // el pin del lugar
        /[?&](?:q|ll|query|destination|center)=(-?\d+(?:\.\d+)?)\s*,\s*(-?\d+(?:\.\d+)?)/i,
        /@(-?\d+(?:\.\d+)?),\s*(-?\d+(?:\.\d+)?)/, // el centro de la vista
        /^(-?\d+(?:\.\d+)?)\s*,\s*(-?\d+(?:\.\d+)?)$/,
    ];
    for (const p of patrones) {
        const m = t.match(p);
        if (m) {
            const lat = Number(m[1]);
            const lng = Number(m[2]);
            if (Math.abs(lat) <= 90 && Math.abs(lng) <= 180) return { lat, lng };
        }
    }
    return null;
}

/** Igual que el backend: el punto tiene que caer en Venezuela. */
export const enVenezuela = (lat: number, lng: number) => lat >= 0.5 && lat <= 12.6 && lng >= -73.5 && lng <= -59.5;

/** Mensaje de error de una respuesta del backend. */
export function mensajeError(e: unknown, porDefecto = "No se pudo completar. Intenta de nuevo."): string {
    const r = (e as { response?: { data?: { message?: string; error?: string } } })?.response?.data;
    return r?.message || r?.error || porDefecto;
}
