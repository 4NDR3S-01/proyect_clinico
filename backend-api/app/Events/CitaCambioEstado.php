<?php

namespace App\Events;

use App\Models\Agenda;
use Illuminate\Foundation\Events\Dispatchable;
use Illuminate\Support\Carbon;
use Illuminate\Support\Str;

/**
 * Evento de dominio: "algo le pasó a una cita médica".
 *
 * Lo publica AgendaObserver después de que la transacción se confirma en la
 * base de datos. Quien lo produce no sabe quién lo consume: cada consumidor
 * se registra por su cuenta en AppServiceProvider (publicador/suscriptor).
 */
class CitaCambioEstado
{
    use Dispatchable;

    public const TIPOS = [
        'solicitada',
        'creada',
        'programada',
        'reprogramacion_solicitada',
        'reprogramada',
        'cancelada',
        'completada',
        'actualizada',
    ];

    public function __construct(
        public readonly string $eventoId,
        public readonly string $correlationId,
        public readonly string $tipo,
        public readonly string $citaId,
        public readonly string $pacienteId,
        public readonly ?string $pacienteNombre,
        public readonly string $estado,
        public readonly ?string $estadoAnterior,
        public readonly string $actor,
        public readonly ?string $fecha,
        public readonly ?string $horaInicio,
        public readonly string $instancia,
        public readonly string $ocurridoEn,
    ) {}

    /**
     * @param  string|null  $estadoAnterior  Estado antes del cambio (null si la cita es nueva).
     * @param  string  $actor  Rol de quien hizo el cambio: doctora, asistente, paciente o sistema.
     */
    public static function desdeCita(
        Agenda $cita,
        string $tipo,
        ?string $estadoAnterior = null,
        string $actor = 'sistema',
    ): self {
        return new self(
            eventoId: (string) Str::uuid(),
            // Identifica la petición que originó el evento. Si el cliente envía
            // el header X-Correlation-ID se usa ese valor; si no, se genera uno.
            correlationId: (string) (request()?->header('X-Correlation-ID') ?: Str::uuid()),
            tipo: $tipo,
            citaId: (string) $cita->id,
            pacienteId: (string) $cita->paciente_id,
            pacienteNombre: $cita->paciente?->nombres,
            estado: (string) $cita->estado,
            estadoAnterior: $estadoAnterior,
            actor: $actor,
            fecha: $cita->fecha?->format('Y-m-d'),
            horaInicio: $cita->hora_inicio ? substr((string) $cita->hora_inicio, 0, 5) : null,
            instancia: (string) config('app.instancia'),
            ocurridoEn: Carbon::now()->toIso8601String(),
        );
    }

    /** Contrato público del evento: lo que reciben los consumidores y queda en la bitácora. */
    public function aArreglo(): array
    {
        return [
            'evento_id' => $this->eventoId,
            'correlation_id' => $this->correlationId,
            'tipo' => $this->tipo,
            'cita_id' => $this->citaId,
            'paciente_id' => $this->pacienteId,
            'paciente_nombre' => $this->pacienteNombre,
            'estado_anterior' => $this->estadoAnterior,
            'estado' => $this->estado,
            'actor' => $this->actor,
            'fecha' => $this->fecha,
            'hora_inicio' => $this->horaInicio,
            'instancia' => $this->instancia,
            'ocurrido_en' => $this->ocurridoEn,
        ];
    }
}
