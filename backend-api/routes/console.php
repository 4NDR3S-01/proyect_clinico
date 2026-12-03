<?php

use Illuminate\Foundation\Inspiring;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\Schedule;

Artisan::command('inspire', function () {
    $this->comment(Inspiring::quote());
})->purpose('Display an inspiring quote');

// Cierres de caja: guarda los periodos terminados. Corre cada hora y solo crea
// los que faltan, así se recupera aunque la PC haya estado apagada a medianoche.
Schedule::command('caja:cerrar')->hourlyAt(5)->withoutOverlapping();