<?php

namespace App\Listeners;

use App\Events\CitaCambioEstado;
use App\Models\Agenda;
use App\Models\Notificacion;
use App\Models\Paciente;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Support\Carbon;

/**
 * Consumidor 2 (asíncrono, por cola): cuando la clínica cambia una cita, deja
 * una notificación para el paciente en la tabla notificaciones, que la app
 * móvil consulta en GET /api/paciente/notificaciones.
 *
 * No avisa los cambios que hizo el propio paciente (solicitar, pedir
 * reprogramación o cancelar su cita): eso ya lo sabe.
 *
 * Es idempotente: evento_id es único en la tabla, así que si la cola reintenta
 * el mismo evento no se crea una segunda notificación.
 */
class NotificarPacienteCambioDeCita implements ShouldQueue
{
    public string $queue = 'eventos';

    public int $tries = 3;

    /** Tipos de evento que generan una notificación. */
    public const TIPOS_NOTIFICADOS = [
        'creada',
        'programada',
        'reprogramada',
        'cancelada',
        'completada',
        'actualizada',
    ];

    public function handle(CitaCambioEstado $evento): void
    {
        if (! $this->debeNotificar($evento)) {
            return;
        }

        // El paciente pudo eliminarse mientras el evento esperaba en la cola.
        if (! Paciente::whereKey($evento->pacienteId)->exists()) {
            return;
        }

        [$titulo, $mensaje] = $this->contenido($evento);

        Notificacion::createOrFirst(
            ['evento_id' => $evento->eventoId],
            [
                'paciente_id' => $evento->pacienteId,
                'cita_id' => Agenda::whereKey($evento->citaId)->exists() ? $evento->citaId : null,
                'tipo' => $evento->tipo,
                'titulo' => $titulo,
                'mensaje' => $mensaje,
            ],
        );
    }

    public function debeNotificar(CitaCambioEstado $evento): bool
    {
        return $evento->actor !== 'paciente'
            && in_array($evento->tipo, self::TIPOS_NOTIFICADOS, true);
    }

    /**
     * @return array{0: string, 1: string} Título y mensaje.
     */
    private function contenido(CitaCambioEstado $evento): array
    {
        $fechaHora = $this->fechaHora($evento);
        $en = fn (string $prefijo): string => $fechaHora ? " {$prefijo} {$fechaHora}" : '';

        return match ($evento->tipo) {
            'creada' => ['Nueva cita agendada', 'La clínica agendó una cita para ti'.$en('el').'.'],
            'programada' => ['Cita confirmada', 'Tu solicitud de cita fue aceptada'.($fechaHora ? ". Tu cita es el {$fechaHora}" : '').'.'],
            'reprogramada' => ['Cita reprogramada', 'Tu cita fue reprogramada'.$en('para el').'.'],
            'cancelada' => ['Cita cancelada', 'Tu cita'.$en('del').' fue cancelada.'],
            'completada' => ['Cita atendida', 'Tu cita'.$en('del').' fue registrada como atendida.'],
            default => ['Cita actualizada', 'Tu cita'.$en('del')." fue actualizada. Estado actual: {$evento->estado}."],
        };
    }

    private function fechaHora(CitaCambioEstado $evento): ?string
    {
        if (! $evento->fecha) {
            return null;
        }

        $fecha = Carbon::createFromFormat('Y-m-d', $evento->fecha)->format('d/m/Y');

        return $evento->horaInicio ? "{$fecha} a las {$evento->horaInicio}" : $fecha;
    }
}
