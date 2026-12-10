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



// Notificaciones: elimina las leídas hace más de 24 horas (paciente y doctora).
Schedule::command('model:prune', [
    '--model' => [
        \App\Models\Notificacion::class,
        \App\Models\NotificacionClinica::class,
    ],
])->hourlyAt(10);



// Recordatorio de cita: cada hora, avisa de las citas que empiezan en las próximas 24 horas.
// Funciona a cualquier hora: si el sistema estuvo apagado, el aviso llega igual
// mientras la cita no haya pasado.
Schedule::command('citas:recordar')->hourly()->withoutOverlapping();