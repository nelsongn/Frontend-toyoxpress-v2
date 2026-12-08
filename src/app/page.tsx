"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useAuthStore } from "@/lib/store/useAuthStore";
import { api } from "@/lib/api";
import { Activity, AlertCircle, ArrowRight, ArrowLeftRight, ShoppingCart, ContactRound, Package, Upload } from "lucide-react";
import { Button } from "@/components/ui/button";
import { EstadoSincronizacion } from "@/components/dashboard/EstadoSincronizacion";
import { CajaHoy } from "@/components/dashboard/CajaHoy";
import { UltimosMovimientos, UltimosPedidos } from "@/components/dashboard/ListasRecientes";
import { SaldosCuentas } from "@/components/dashboard/SaldosCuentas";
import type { DashboardStats } from "@/components/dashboard/tipos";
import type { Perfil, ResumenPerfil } from "@/components/dashboard/perfil";
import { ResumenNegocio } from "@/components/dashboard/ResumenNegocio";
import { MisVentas } from "@/components/dashboard/MisVentas";
import { LoDelDiaKpis, PendientesPorCuenta } from "@/components/dashboard/LoDelDia";
import { MiCaja } from "@/components/dashboard/MiCaja";
import { CatalogoResumen } from "@/components/dashboard/CatalogoResumen";
import { horaCaracas } from "@/lib/horario";

// Columna de tarjetas: el grid estira las columnas de una fila a la misma altura y la última
// tarjeta de cada una crece para llenarla, así los bordes inferiores quedan al mismo nivel.
// min-w-0: en celular la columna no se estira con textos largos (se cortan con "…")
const COLUMNA = "flex min-w-0 flex-col gap-4 [&>*:last-child]:flex-1";

// Título del dashboard según el perfil (ver GET /dashboard/resumen)
const TITULOS: Record<Perfil, string> = {
  negocio: "Resumen del negocio",
  oficina: "Lo del día",
  vendedor: "Mis ventas",
  caja: "Mi caja",
  catalogo: "Catálogo",
};

/** 19:05 → "7:05 p. m." */
function horaCorta(horas: number, minutos: number) {
  const h12 = horas % 12 === 0 ? 12 : horas % 12;
  return `${h12}:${String(minutos).padStart(2, "0")} ${horas < 12 ? "a. m." : "p. m."}`;
}

function saludo(hora: number) {
  if (hora < 12) return "Buenos días";
  if (hora < 19) return "Buenas tardes";
  return "Buenas noches";
}

export default function Dashboard() {
  const token = useAuthStore((state) => state.token);
  const nombre = useAuthStore((state) => state.name);
  const permisos = useAuthStore((state) => state.permissions);
  const [stats, setStats] = useState<DashboardStats | null>(null);
  // Sección según el perfil; si no carga, queda el dashboard de siempre
  const [resumen, setResumen] = useState<ResumenPerfil | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  // Hora de referencia para el saludo y la fecha (Caracas)
  const [ahora, setAhora] = useState(() => Date.now());
  // El reloj del saludo avanza solo, al cambiar cada minuto
  useEffect(() => {
    let intervalo: ReturnType<typeof setInterval> | undefined;
    const tic = () => setAhora(Date.now());
    const alinear = setTimeout(() => {
      tic();
      intervalo = setInterval(tic, 60_000);
    }, 60_000 - (Date.now() % 60_000));
    return () => {
      clearTimeout(alinear);
      if (intervalo) clearInterval(intervalo);
    };
  }, []);

  useEffect(() => {
    if (!token) return;

    const fetchStats = async () => {
      try {
        const [res, perfil] = await Promise.all([
          api.get('/dashboard/stats'),
          api.get('/dashboard/resumen').catch((err) => {
            console.error(err);
            return null;
          }),
        ]);
        setStats(res.data);
        setResumen(perfil?.data ?? null);
      } catch (err) {
        console.error(err);
        setError("No se pudo cargar la información del dashboard.");
      } finally {
        setLoading(false);
      }
    };

    fetchStats();
  }, [token]);

  if (loading) {
    return (
      <div className="flex items-center justify-center h-full min-h-[50vh] text-muted-foreground">
        <span className="flex items-center gap-2">
          <Activity className="h-5 w-5 animate-pulse" /> Cargando panel...
        </span>
      </div>
    );
  }

  if (error || !stats) {
    return (
      <div className="flex items-center justify-center h-full min-h-[50vh] text-destructive">
        <span className="flex items-center gap-2">
          <AlertCircle className="h-5 w-5" /> {error}
        </span>
      </div>
    );
  }

  const hora = horaCaracas(ahora);
  const puedeRegistrarMovimiento = permisos?.verMovimientos === true;
  const puedeVender = stats.puedeVerPedidos;
  const verSincronizacion = !!stats.sincronizacion && (stats.puedeVerPedidos || permisos?.cargarProductos === true);
  const columnaDerecha = verSincronizacion;
  // Perfil con sus datos: si el backend no los mandó, se muestra el dashboard de siempre
  const perfil: Perfil | null = (() => {
    const p = resumen?.perfil;
    if (!resumen || !p || !resumen[p]) return null;
    if ((p === "negocio" || p === "vendedor") && !resumen.fechaDatos) return null;
    return p;
  })();
  const puedeCargarLista = perfil === "catalogo" && permisos?.cargarProductos === true;

  return (
    <div className="space-y-6">
      {/* Encabezado: título, saludo con fecha de Caracas y accesos rápidos */}
      <div className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
        <div>
          <h1 className="text-3xl font-bold tracking-tight text-foreground">
            {perfil ? TITULOS[perfil] : stats.esAdmin ? "Dashboard general" : "Mi resumen diario"}
          </h1>
          <p className="mt-2 text-muted-foreground">
            {saludo(hora.horas)}{nombre ? `, ${nombre}` : ""} · {hora.dia} {hora.fecha}, {horaCorta(hora.horas, hora.minutos)} hora de Caracas
          </p>
        </div>
        {(puedeRegistrarMovimiento || puedeVender || puedeCargarLista) && (
          <div className="flex flex-wrap gap-2">
            {puedeCargarLista && (
              <Button asChild>
                <Link href="/productos">
                  <Upload className="h-4 w-4" />
                  Cargar lista de precios
                </Link>
              </Button>
            )}
            {puedeRegistrarMovimiento && (
              <Button asChild variant="outline">
                <Link href="/movimientos?nuevo=1">
                  <ArrowLeftRight className="h-4 w-4" />
                  Registrar movimiento
                </Link>
              </Button>
            )}
            {puedeVender && (
              <Button asChild>
                <Link href="/pedidos">
                  <ShoppingCart className="h-4 w-4" />
                  Nueva venta
                </Link>
              </Button>
            )}
          </div>
        )}
      </div>

      {/* Distribución de saldos: lo primero del dashboard, para todos los que ven cuentas */}
      {stats.puedeVerCuentas && (
        <SaldosCuentas
          cuentas={stats.cuentas}
          total={permisos?.verSaldoTotal === true ? stats.financiero.saldoTotal : null}
        />
      )}

      {perfil === "negocio" && resumen?.negocio && resumen.fechaDatos && (
        <ResumenNegocio datos={resumen.negocio} fechaDatos={resumen.fechaDatos} ultimaCargaValery={resumen.ultimaCargaValery ?? null} hoy={resumen.hoy} />
      )}
      {perfil === "vendedor" && resumen?.vendedor && resumen.fechaDatos && (
        <MisVentas datos={resumen.vendedor} fechaDatos={resumen.fechaDatos} hoy={resumen.hoy} pedidos={stats.recientes.pedidos} />
      )}
      {perfil === "caja" && resumen?.caja && <MiCaja datos={resumen.caja} hoy={resumen.hoy} />}
      {perfil === "catalogo" && resumen?.catalogo && <CatalogoResumen datos={resumen.catalogo} />}

      {perfil === "oficina" && resumen?.oficina && (
        <>
          <LoDelDiaKpis datos={resumen.oficina} />
          <div className="grid gap-4 md:grid-cols-2">
            <div className={COLUMNA}>
              <PendientesPorCuenta datos={resumen.oficina} />
            </div>
            {verSincronizacion && stats.sincronizacion && (
              <div className={COLUMNA}>
                <EstadoSincronizacion
                  datos={stats.sincronizacion}
                  verPedidos={stats.puedeVerPedidos}
                  verProductos={permisos?.cargarProductos === true}
                />
              </div>
            )}
          </div>
          {(stats.puedeVerPedidos || stats.puedeVerMovimientos) && (
            <div className="grid gap-4 lg:grid-cols-2">
              {stats.puedeVerPedidos && <UltimosPedidos pedidos={stats.recientes.pedidos} />}
              {stats.puedeVerMovimientos && <UltimosMovimientos movimientos={stats.recientes.movimientos} />}
            </div>
          )}
        </>
      )}

      {/* El dashboard de siempre: sin perfil, y debajo del resumen del negocio como "Hoy" */}
      {(perfil === null || perfil === "negocio") && (
        <>
          {perfil === "negocio" && (
            <h2 className="pt-2 text-lg font-semibold tracking-tight text-foreground">Hoy</h2>
          )}
          {/* Fila superior: caja de hoy, pendientes + catálogo */}
          <div className="grid gap-4 md:grid-cols-2">
            {stats.puedeVerMovimientos && (
              <CajaHoy ingresos={stats.financiero.ingresosHoy} egresos={stats.financiero.egresosHoy} />
            )}

            <div className={COLUMNA}>
              {stats.esAdmin && (
                <section aria-label="Pendientes por aprobar" className="rounded-lg border border-border border-l-4 border-l-amber-500 bg-card p-5 shadow-sm">
                  <p className="font-mono text-3xl font-semibold tabular-nums text-foreground">{stats.pendientesAprobar}</p>
                  <div className="mt-1 flex items-center justify-between gap-3">
                    <p className="text-sm text-muted-foreground">
                      {stats.pendientesAprobar === 1 ? "Movimiento pendiente por aprobar" : "Movimientos pendientes por aprobar"}
                    </p>
                    {puedeRegistrarMovimiento && stats.pendientesAprobar > 0 && (
                      <Link href="/movimientos" className="inline-flex shrink-0 items-center gap-1 text-sm font-medium text-amber-600 hover:underline dark:text-amber-400">
                        Revisar
                        <ArrowRight className="h-4 w-4" aria-hidden="true" />
                      </Link>
                    )}
                  </div>
                </section>
              )}

              <section aria-label="Catálogo" className="rounded-lg border border-border bg-card px-5 py-4 shadow-sm">
                <dl className="space-y-2 text-sm">
                  <div className="flex items-center justify-between gap-3">
                    <dt className="flex items-center gap-2 text-muted-foreground">
                      <ContactRound className="h-4 w-4" aria-hidden="true" /> Clientes
                    </dt>
                    <dd className="font-mono font-semibold tabular-nums text-foreground">{stats.catalogo.totalClientes.toLocaleString("es-VE")}</dd>
                  </div>
                  <div className="flex items-center justify-between gap-3">
                    <dt className="flex items-center gap-2 text-muted-foreground">
                      <Package className="h-4 w-4" aria-hidden="true" /> Productos
                    </dt>
                    <dd className="font-mono font-semibold tabular-nums text-foreground">{stats.catalogo.totalProductos.toLocaleString("es-VE")}</dd>
                  </div>
                </dl>
              </section>
            </div>

          </div>

          {/* Actividad reciente (izquierda) y sincronización a todo el alto (derecha) */}
          <div className="grid gap-4 lg:grid-cols-3">
            {(stats.puedeVerPedidos || stats.puedeVerMovimientos) && (
              <div className={`${COLUMNA} ${columnaDerecha ? "lg:col-span-2" : "lg:col-span-3"}`}>
                {stats.puedeVerPedidos && <UltimosPedidos pedidos={stats.recientes.pedidos} />}
                {stats.puedeVerMovimientos && <UltimosMovimientos movimientos={stats.recientes.movimientos} />}
              </div>
            )}

            {columnaDerecha && (
              <div className={`${COLUMNA} ${stats.puedeVerPedidos || stats.puedeVerMovimientos ? "" : "lg:col-span-3"}`}>
                {verSincronizacion && stats.sincronizacion && (
                  <EstadoSincronizacion
                    datos={stats.sincronizacion}
                    verPedidos={stats.puedeVerPedidos}
                    verProductos={permisos?.cargarProductos === true}
                  />
                )}
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
}
