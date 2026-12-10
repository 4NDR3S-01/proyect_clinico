<?php

namespace App\Observers;

use App\Services\CierreCajaService;
use Illuminate\Contracts\Events\ShouldHandleEventsAfterCommit;
use Illuminate\Database\Eloquent\Model;

/**
 * Si se crea, corrige o elimina una actividad o un egreso de un periodo
 * ya cerrado, recalcula esos cierres para que no queden desactualizados.
 * Se registra para los modelos Actividad y Egreso.
 */
class CajaObserver implements ShouldHandleEventsAfterCommit
{
    public function __construct(
        private CierreCajaService $cierres
    ) {
    }

    public function saved(Model $registro): void
    {
        $this->cierres->recalcularFecha($registro->fecha);

        // Si cambió la fecha, también el periodo de la fecha anterior.
        if ($registro->wasChanged('fecha')) {
            $this->cierres->recalcularFecha($registro->getPrevious()['fecha'] ?? null);
        }
    }

    public function deleted(Model $registro): void
    {
        $this->cierres->recalcularFecha($registro->fecha);
    }
}