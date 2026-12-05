<?php

namespace App\Console\Commands;

use App\Services\CierreCajaService;
use Illuminate\Console\Command;

class CerrarCaja extends Command
{
    protected $signature = 'caja:cerrar';

    protected $description = 'Guarda los cierres de caja de los días, semanas, meses y años terminados.';

    public function handle(CierreCajaService $cierres): int
    {
        $creados = $cierres->cerrarPendientes();

        $this->info("Cierres de caja guardados: {$creados}.");

        return self::SUCCESS;
    }
}
