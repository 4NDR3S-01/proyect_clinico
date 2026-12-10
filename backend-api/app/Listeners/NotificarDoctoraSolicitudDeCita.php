<?php

namespace App\Listeners;

use App\Events\CitaCambioEstado;
use App\Models\Agenda;
use App\Models\NotificacionClinica;
use App\Models\Paciente;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Support\Carbon;

/**
 * Consumidor 3 (asíncrono, por cola): avisa a la doctora de lo que hace el paciente.
 *
 * - Paciente solicita una cita                  → "Nueva solicitud de cita".
 * - Paciente cancela una solicitud pendiente    → se elimina ese aviso, sin notificar.
 * - Paciente cancela una cita programada        → "Cita cancelada por el paciente".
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

        $nombre = $evento->pacienteNombre ?: 'Un paciente';

        if ($evento->tipo === 'solicitada') {
            $this->crear(
                $evento,
                'Nueva solicitud de cita',
                "{$nombre} solicitó una cita. Asígnale fecha y hora."
            );

            return;
        }

        if ($evento->tipo !== 'cancelada') {
            return;
        }

        if ($evento->estadoAnterior === 'pendiente') {
            NotificacionClinica::where('cita_id', $evento->citaId)
                ->where('tipo', 'solicitada')
                ->delete();

            return;
        }

        if ($evento->estadoAnterior === 'programada') {
            $this->crear(
                $evento,
                'Cita cancelada por el paciente',
                "{$nombre} canceló su cita{$this->cuando($evento)}."
            );
        }
    }

    private function crear(CitaCambioEstado $evento, string $titulo, string $mensaje): void
    {
        NotificacionClinica::createOrFirst(
            ['evento_id' => $evento->eventoId],
            [
                'paciente_id' => Paciente::whereKey($evento->pacienteId)->exists() ? $evento->pacienteId : null,
                'cita_id' => Agenda::whereKey($evento->citaId)->exists() ? $evento->citaId : null,
                'tipo' => $evento->tipo,
                'titulo' => $titulo,
                'mensaje' => $mensaje,
            ],
        );
    }

    private function cuando(CitaCambioEstado $evento): string
    {
        if (!$evento->fecha) {
            return '';
        }

        $texto = ' del '.Carbon::parse($evento->fecha)->format('d/m/Y');

        return $evento->horaInicio ? "{$texto} a las {$evento->horaInicio}" : $texto;
    }
}
