<?php

namespace App\Listeners;

use App\Events\CitaCambioEstado;
use App\Models\Agenda;
use App\Models\NotificacionClinica;
use App\Models\Paciente;
use Illuminate\Contracts\Queue\ShouldQueue;

/**
 * Consumidor 3 (asíncrono, por cola): avisa a la doctora de las solicitudes de cita.
 *
 * - Paciente solicita una cita       → crea la notificación.
 * - Paciente cancela esa solicitud   → elimina la notificación (ya no sirve).
 *
 * Es idempotente: evento_id es único, un reintento no duplica la notificación.
 */
class NotificarDoctoraSolicitudDeCita implements ShouldQueue
{
    public string $queue = 'eventos';

    public int $tries = 3;

    public function handle(CitaCambioEstado $evento): void
    {
        if ($evento->actor !== 'paciente') {
            return;
        }

        if ($evento->tipo === 'solicitada') {
            $this->crear($evento);

            return;
        }

        if ($evento->tipo === 'cancelada' && $evento->estadoAnterior === 'pendiente') {
            NotificacionClinica::where('cita_id', $evento->citaId)
                ->where('tipo', 'solicitada')
                ->delete();
        }
    }

    private function crear(CitaCambioEstado $evento): void
    {
        $nombre = $evento->pacienteNombre ?: 'Un paciente';

        NotificacionClinica::createOrFirst(
            ['evento_id' => $evento->eventoId],
            [
                'paciente_id' => Paciente::whereKey($evento->pacienteId)->exists() ? $evento->pacienteId : null,
                'cita_id' => Agenda::whereKey($evento->citaId)->exists() ? $evento->citaId : null,
                'tipo' => $evento->tipo,
                'titulo' => 'Nueva solicitud de cita',
                'mensaje' => "{$nombre} solicitó una cita. Asígnale fecha y hora.",
            ],
        );
    }
}
