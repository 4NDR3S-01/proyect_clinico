<?php

namespace App\Services;

use App\Models\Actividad;
use App\Models\CierreCaja;
use App\Models\Egreso;
use Carbon\CarbonInterface;
use Illuminate\Contracts\Pagination\LengthAwarePaginator;
use Illuminate\Support\Carbon;

/**
 * Cierres de caja: guarda el total de cada periodo terminado
 * (día, semana, mes y año) en la tabla cierres_caja.
 */
class CierreCajaService
{
    public const PERIODOS = ['dia', 'semana', 'mes', 'anio'];

    /**
     * Guarda los cierres de todos los periodos que ya terminaron y aún no
     * tienen cierre. Si la PC estuvo apagada, completa los que faltan.
     *
     * @return int Cantidad de cierres creados.
     */
    public function cerrarPendientes(): int
    {
        $primeraFecha = $this->primeraFechaConMovimientos();

        if (!$primeraFecha) {
            return 0;
        }

        $hoy = Carbon::today();
        $creados = 0;

        foreach (self::PERIODOS as $periodo) {
            // Cierres que ya existen de este periodo (una sola consulta).
            $existentes = CierreCaja::where('periodo', $periodo)
                ->pluck('desde')
                ->map(fn ($desde) => Carbon::parse($desde)->toDateString())
                ->flip();

            $inicio = $this->rango($periodo, $primeraFecha)[0];

            while (true) {
                [$desde, $hasta] = $this->rango($periodo, $inicio);

                // Solo periodos ya terminados.
                if ($hasta->gte($hoy)) {
                    break;
                }

                if (!$existentes->has($desde->toDateString())) {
                    $this->guardar($periodo, $desde, $hasta);
                    $creados++;
                }

                $inicio = $hasta->copy()->addDay();
            }
        }

        return $creados;
    }

    /**
     * Recalcula (o crea) los cierres de los periodos terminados que incluyen
     * esa fecha. Se usa cuando se registra, corrige o elimina una actividad
     * o un egreso con fecha pasada.
     */
    public function recalcularFecha(CarbonInterface|string|null $fecha): void
    {
        if (!$fecha) {
            return;
        }

        $fecha = Carbon::parse($fecha)->startOfDay();
        $hoy = Carbon::today();

        foreach (self::PERIODOS as $periodo) {
            [$desde, $hasta] = $this->rango($periodo, $fecha);

            // Un periodo en curso no tiene cierre todavía.
            if ($hasta->lt($hoy)) {
                $this->guardar($periodo, $desde, $hasta);
            }
        }
    }

    public function listar(
        ?string $periodo,
        int $porPagina = 20
    ): LengthAwarePaginator {
        return CierreCaja::query()
            ->when($periodo, fn ($q) => $q->where('periodo', $periodo))
            ->orderByDesc('desde')
            ->orderBy('periodo')
            ->paginate($porPagina);
    }

    private function guardar(string $periodo, Carbon $desde, Carbon $hasta): CierreCaja
    {
        $actividades = Actividad::whereDate('fecha', '>=', $desde)
            ->whereDate('fecha', '<=', $hasta);

        $ingresos = (float) (clone $actividades)->sum('precio');
        $cantidad = (clone $actividades)->count();

        $egresos = (float) Egreso::whereDate('fecha', '>=', $desde)
            ->whereDate('fecha', '<=', $hasta)
            ->sum('monto');

        return CierreCaja::updateOrCreate(
            ['periodo' => $periodo, 'desde' => $desde->toDateString()],
            [
                'hasta' => $hasta->toDateString(),
                'ingresos' => $ingresos,
                'egresos' => $egresos,
                'saldo' => $ingresos - $egresos,
                'cantidad_actividades' => $cantidad,
                'cerrado_en' => now(),
            ],
        );
    }

    /** @return array{0: Carbon, 1: Carbon} Inicio y fin del periodo que contiene la fecha. */
    private function rango(string $periodo, Carbon $fecha): array
    {
        return match ($periodo) {
            'dia' => [$fecha->copy()->startOfDay(), $fecha->copy()->startOfDay()],
            'semana' => [$fecha->copy()->startOfWeek()->startOfDay(), $fecha->copy()->endOfWeek()->startOfDay()],
            'mes' => [$fecha->copy()->startOfMonth()->startOfDay(), $fecha->copy()->endOfMonth()->startOfDay()],
            'anio' => [$fecha->copy()->startOfYear()->startOfDay(), $fecha->copy()->endOfYear()->startOfDay()],
        };
    }

    private function primeraFechaConMovimientos(): ?Carbon
    {
        $fechas = array_filter([
            Actividad::min('fecha'),
            Egreso::min('fecha'),
        ]);

        return $fechas ? Carbon::parse(min($fechas))->startOfDay() : null;
    }
}
