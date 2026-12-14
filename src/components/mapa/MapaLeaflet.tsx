"use client";

// Mapa Leaflet del mapa de clientes. Se carga solo en el navegador (ver app/mapa/page.tsx).
import { useEffect, useRef } from "react";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import { RADIO_KM, type Lugar, type Punto } from "./datos";

export interface Vuelo { lat: number; lng: number; zoom: number; n: number }

interface Props {
    puntos: Punto[];
    colorDe: (p: Punto) => string;
    etiquetaDe: (p: Punto) => string;
    seleccion: string | null;
    onElegir: (id: string) => void;
    zona: Lugar | null;
    /** Pin del punto que se está ubicando (arrastrable) o de un punto por confirmar (fijo). */
    pin: { lat: number; lng: number; arrastrable: boolean } | null;
    /** true mientras se ubica un punto: tocar el mapa pone el pin. */
    ubicando: boolean;
    onPonerPin: (lat: number, lng: number, comoArrastre: boolean) => void;
    vuelo: Vuelo | null;
    /** Cambia para encuadrar todos los puntos. */
    encuadre: number;
}

// Fondo de Esri: OpenStreetMap rechaza las solicitudes sin página de origen.
const TESELAS = "https://server.arcgisonline.com/ArcGIS/rest/services/World_Street_Map/MapServer/tile/{z}/{y}/{x}";
const ICONO_PIN = L.divIcon({
    className: "border-0 bg-transparent",
    html: '<span style="display:block;width:26px;height:26px;border-radius:50% 50% 50% 0;transform:rotate(-45deg);background:#a32240;border:3px solid #fff;box-shadow:0 2px 6px rgba(0,0,0,.45)"></span>',
    iconSize: [26, 26],
    iconAnchor: [13, 30],
});

export default function MapaLeaflet(props: Props) {
    const { puntos, colorDe, etiquetaDe, seleccion, zona, pin, ubicando, vuelo, encuadre } = props;
    const caja = useRef<HTMLDivElement>(null);
    const mapa = useRef<L.Map | null>(null);
    const capaPuntos = useRef<L.LayerGroup | null>(null);
    const capaZona = useRef<L.LayerGroup | null>(null);
    const marcaPin = useRef<L.Marker | null>(null);
    // Las funciones cambian en cada render: los eventos de Leaflet leen siempre la última
    const avisos = useRef(props);
    useEffect(() => { avisos.current = props; });

    // Crear el mapa una vez
    useEffect(() => {
        if (!caja.current) return;
        const m = L.map(caja.current, { zoomControl: true }).setView([10.49, -66.9], 11);
        L.tileLayer(TESELAS, { maxZoom: 19, attribution: "Mapa © Esri, HERE, Garmin, © colaboradores de OpenStreetMap" }).addTo(m);
        capaZona.current = L.layerGroup().addTo(m);
        capaPuntos.current = L.layerGroup().addTo(m);
        m.on("click", (e: L.LeafletMouseEvent) => {
            if (avisos.current.ubicando) avisos.current.onPonerPin(e.latlng.lat, e.latlng.lng, false);
        });
        mapa.current = m;
        const ro = new ResizeObserver(() => m.invalidateSize());
        ro.observe(caja.current);
        return () => { ro.disconnect(); m.remove(); mapa.current = null; marcaPin.current = null; };
    }, []);

    // Puntos: se redibujan completos (son unos cientos); el elegido va encima y más grande
    useEffect(() => {
        const capa = capaPuntos.current;
        if (!capa) return;
        capa.clearLayers();
        const orden = [...puntos].sort((a, b) => Number(a.id === seleccion) - Number(b.id === seleccion));
        for (const p of orden) {
            const color = colorDe(p);
            const elegido = p.id === seleccion;
            const marca = L.circleMarker([p.lat, p.lng], {
                radius: elegido ? 13 : 8,
                ...(p.tipo === "potencial"
                    ? { color, weight: 3, fillColor: color, fillOpacity: 0 }
                    : { color: "#fff", weight: 2, fillColor: color, fillOpacity: 1 }),
            }).bindTooltip(etiquetaDe(p), { direction: "top", offset: [0, -8] });
            marca.on("click", () => { if (!avisos.current.ubicando) avisos.current.onElegir(p.id); });
            capa.addLayer(marca);
        }
    }, [puntos, colorDe, etiquetaDe, seleccion]);

    // Círculo de la zona buscada
    useEffect(() => {
        const capa = capaZona.current;
        if (!capa) return;
        capa.clearLayers();
        if (zona) {
            L.circle([zona.lat, zona.lng], { radius: RADIO_KM * 1000, color: "#a32240", weight: 2, fillOpacity: 0.06, dashArray: "6 6" }).addTo(capa);
            mapa.current?.flyToBounds(L.latLng(zona.lat, zona.lng).toBounds(RADIO_KM * 2400), { duration: 0.6 });
        }
    }, [zona]);

    // Pin del punto que se ubica
    useEffect(() => {
        const m = mapa.current;
        if (!m) return;
        if (!pin) {
            marcaPin.current?.remove();
            marcaPin.current = null;
            return;
        }
        if (!marcaPin.current) {
            const marca = L.marker([pin.lat, pin.lng], { draggable: pin.arrastrable, icon: ICONO_PIN, zIndexOffset: 1000 }).addTo(m);
            marca.on("dragend", () => {
                const p = marca.getLatLng();
                avisos.current.onPonerPin(p.lat, p.lng, true);
            });
            marcaPin.current = marca;
        } else {
            marcaPin.current.setLatLng([pin.lat, pin.lng]);
            if (pin.arrastrable) marcaPin.current.dragging?.enable(); else marcaPin.current.dragging?.disable();
        }
    }, [pin]);

    // Cursor en cruz mientras se ubica
    useEffect(() => {
        if (caja.current) caja.current.style.cursor = ubicando ? "crosshair" : "";
    }, [ubicando]);

    useEffect(() => {
        if (vuelo && mapa.current) mapa.current.flyTo([vuelo.lat, vuelo.lng], Math.max(mapa.current.getZoom(), vuelo.zoom), { duration: 0.6 });
    }, [vuelo]);

    useEffect(() => {
        const m = mapa.current;
        const todos = avisos.current.puntos;
        if (!m || !encuadre || !todos.length) return;
        m.fitBounds(L.latLngBounds(todos.map((p) => [p.lat, p.lng] as [number, number])).pad(0.05));
    }, [encuadre]);

    // isolate: las capas de Leaflet (z-index 400 a 1000) no deben tapar el menú lateral ni los diálogos
    return <div ref={caja} role="application" aria-label="Mapa de clientes" className="isolate h-full w-full bg-muted" />;
}
