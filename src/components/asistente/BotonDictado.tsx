"use client";

import { useEffect, useRef, useState, useSyncExternalStore, type Dispatch, type SetStateAction } from "react";
import { Mic } from "lucide-react";
import { cn } from "@/lib/utils";

// Dictado con el reconocimiento de voz del navegador (Chrome, Edge y Safari; Firefox no lo trae).
// Escribe en la caja lo que va entendiendo y no envía solo: la persona revisa antes de mandar.

type Reconocedor = {
    lang: string;
    continuous: boolean;
    interimResults: boolean;
    onresult: ((e: { results: ArrayLike<{ 0: { transcript: string } }> }) => void) | null;
    onerror: ((e: { error: string }) => void) | null;
    onend: (() => void) | null;
    start(): void;
    stop(): void;
    abort(): void;
};
type ClaseReconocedor = new () => Reconocedor;

function claseReconocedor(): ClaseReconocedor | null {
    if (typeof window === "undefined") return null;
    const w = window as unknown as { SpeechRecognition?: ClaseReconocedor; webkitSpeechRecognition?: ClaseReconocedor };
    return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
}

/**
 * En iPhone y iPad solo Safari deja dictar a las páginas web. Chrome, Edge, Firefox y los navegadores
 * dentro de apps traen el reconocedor pero falla con "service-not-allowed" (WebKit, bug 239816).
 */
export function navegadorPermiteDictar(ua: string, puntosTactiles: number): boolean {
    const ios = /iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && puntosTactiles > 1);
    if (!ios) return true;
    return /Version\/[\d.]+.*Safari\//.test(ua) && !/CriOS|FxiOS|EdgiOS|OPiOS|GSA\//.test(ua);
}

function puedeDictar(): boolean {
    return claseReconocedor() !== null && navegadorPermiteDictar(navigator.userAgent, navigator.maxTouchPoints ?? 0);
}

const sinCambios = () => () => {};

export const ESCUCHANDO = "Escuchando… habla y toca el micrófono para terminar. Revisa el texto antes de enviar.";

const PERMISO = "El navegador no dejó usar el micrófono. Permítelo en el candado junto a la dirección de la página.";
const ERRORES: Record<string, string> = {
    "not-allowed": PERMISO,
    "service-not-allowed": "Este navegador no permite dictar en páginas web. Usa el micrófono del teclado o abre la app en Safari.",
    "no-speech": "No te escuché. Toca el micrófono y vuelve a intentarlo.",
    "audio-capture": "No encontré un micrófono en este equipo.",
    network: "El dictado necesita internet y no pudo conectarse.",
    "language-not-supported": "Este navegador no reconoce el español para dictar.",
};

type Props = {
    texto: string;
    alCambiar: (texto: string) => void;
    // Al enviar o si el asistente no está disponible, se corta el dictado y se descarta lo que falte
    detener: boolean;
    alAviso: Dispatch<SetStateAction<string | null>>;
    maximo: number;
};

export function BotonDictado({ texto, alCambiar, detener, alAviso, maximo }: Props) {
    const soportado = useSyncExternalStore(sinCambios, puedeDictar, () => false);
    const [escuchando, setEscuchando] = useState(false);
    const reconocedorRef = useRef<Reconocedor | null>(null);

    const cortar = () => {
        // También borra un aviso de error que haya quedado de un intento anterior
        alAviso(null);
        const r = reconocedorRef.current;
        if (!r) return;
        reconocedorRef.current = null;
        r.onresult = null;
        r.onerror = null;
        r.onend = null;
        r.abort();
        setEscuchando(false);
        alAviso(null);
    };

    useEffect(() => {
        if (detener) cortar();
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [detener]);

    // Al cerrar el asistente o cambiar de vista no queda el micrófono abierto
    useEffect(() => () => reconocedorRef.current?.abort(), []);

    if (!soportado) return null;

    const empezar = () => {
        const Clase = claseReconocedor();
        if (!Clase) return;
        const r = new Clase();
        r.lang = "es-VE";
        r.interimResults = true;
        // En Android el modo continuo repite frases: ahí se dicta de a una
        r.continuous = !/Android/i.test(navigator.userAgent);
        const base = texto.trim();
        r.onresult = (e) => {
            let dicho = "";
            for (let i = 0; i < e.results.length; i++) dicho += e.results[i][0].transcript;
            dicho = dicho.trim();
            if (!dicho) return;
            alCambiar((base ? `${base} ${dicho}` : dicho).slice(0, maximo));
        };
        r.onerror = (e) => {
            if (e.error === "aborted") return;
            alAviso(ERRORES[e.error] ?? "No se pudo dictar. Vuelve a intentarlo.");
        };
        r.onend = () => {
            if (reconocedorRef.current !== r) return;
            reconocedorRef.current = null;
            setEscuchando(false);
            alAviso((a) => (a === ESCUCHANDO ? null : a));
        };
        reconocedorRef.current = r;
        try {
            r.start();
            setEscuchando(true);
            alAviso(ESCUCHANDO);
        } catch {
            reconocedorRef.current = null;
            alAviso("No se pudo abrir el micrófono. Vuelve a intentarlo.");
        }
    };

    const terminar = () => {
        // stop() entrega lo último que entendió antes de cerrar
        reconocedorRef.current?.stop();
    };

    return (
        <button
            type="button"
            onClick={escuchando ? terminar : empezar}
            disabled={detener}
            aria-pressed={escuchando}
            aria-label={escuchando ? "Terminar de dictar" : "Dictar la pregunta"}
            title={escuchando ? "Terminar de dictar" : "Dictar con la voz"}
            className={cn(
                "flex h-10 w-10 shrink-0 items-center justify-center rounded-lg text-muted-foreground hover:bg-muted hover:text-foreground disabled:opacity-40",
                escuchando && "bg-primary/15 text-primary ring-1 ring-primary/40 hover:bg-primary/20 hover:text-primary",
            )}
        >
            <Mic className={cn("h-[18px] w-[18px]", escuchando && "motion-safe:animate-pulse")} />
        </button>
    );
}

