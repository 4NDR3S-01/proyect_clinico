<?php

namespace App\Rules;

use Closure;
use Illuminate\Contracts\Validation\DataAwareRule;
use Illuminate\Contracts\Validation\ValidationRule;
use Illuminate\Support\Carbon;

/**
 * Horario de atención para citas médicas:
 * lunes a viernes, de 08:00 a 18:00, desde hoy hasta fin del mes actual.
 */
class HorarioDeAtencion implements ValidationRule, DataAwareRule
{
    public const APERTURA = '08:00';

    public const CIERRE = '18:00';

    protected array $data = [];

    public function setData(array $data): static
    {
        $this->data = $data;

        return $this;
    }

    /** Se aplica al campo "fecha" y lee las horas del mismo request. */
    public function validate(string $attribute, mixed $value, Closure $fail): void
    {
        $error = self::verificar(
            (string) $value,
            (string) ($this->data['hora_inicio'] ?? ''),
            (string) ($this->data['hora_fin'] ?? ''),
        );

        if ($error) {
            $fail($error);
        }
    }

    /** Devuelve el motivo del rechazo o null si el horario es válido. */
    public static function verificar(string $fecha, string $horaInicio, string $horaFin): ?string
    {
        try {
            $dia = Carbon::parse($fecha)->startOfDay();
        } catch (\Throwable) {
            return null; // La regla "date" ya informa el formato inválido.
        }

        $hoy = Carbon::today();
        $inicio = substr($horaInicio, 0, 5);
        $fin = substr($horaFin, 0, 5);

        if ($dia->lt($hoy)) {
            return 'No se pueden agendar citas en fechas pasadas.';
        }

        if ($dia->gt($hoy->copy()->endOfMonth())) {
            return 'Solo se pueden agendar citas dentro del mes actual.';
        }

        if ($dia->isWeekend()) {
            return 'Solo se pueden agendar citas de lunes a viernes.';
        }

        if (($inicio !== '' && $inicio < self::APERTURA) || ($fin !== '' && $fin > self::CIERRE)) {
            return 'El horario de atención es de '.self::APERTURA.' a '.self::CIERRE.'.';
        }

        if ($dia->isSameDay($hoy) && $inicio !== '' && $inicio <= Carbon::now()->format('H:i')) {
            return 'La hora de inicio ya pasó.';
        }

        return null;
    }
}
