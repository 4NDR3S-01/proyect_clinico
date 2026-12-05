<?php

namespace App\Http\Controllers;

use Illuminate\Http\Request;

abstract class Controller
{
    /**
     * Cantidad de registros por página: ?per_page=50
     * Por defecto 20, mínimo 1 y máximo 100.
     */
    protected function porPagina(
        Request $request,
        int $defecto = 20,
        int $maximo = 100
    ): int {
        return max(1, min($maximo, (int) $request->query('per_page', $defecto)));
    }
}