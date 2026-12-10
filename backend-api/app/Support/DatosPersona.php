<?php

namespace App\Support;

/**
 * Reglas y formato comunes para los datos de personas (pacientes, reservas y usuarios).
 *
 * - Nombres: entre 3 y 100 caracteres, guardados con cada palabra en mayúscula inicial
 *   ("juan  MERO" → "Juan Mero").
 * - Cédula y teléfono: exactamente 10 dígitos.
 */
class DatosPersona
{
    public const NOMBRE_MIN = 3;

    public const NOMBRE_MAX = 100;

    /** Quita espacios sobrantes y pone cada palabra con mayúscula inicial. */
    public static function formatearNombre(mixed $valor): mixed
    {
        if (!is_string($valor)) {
            return $valor;
        }

        $limpio = trim(preg_replace('/\s+/u', ' ', $valor) ?? $valor);

        return mb_convert_case(mb_strtolower($limpio, 'UTF-8'), MB_CASE_TITLE, 'UTF-8');
    }

    /** Quita espacios al inicio y al final (cédula, teléfono). */
    public static function recortar(mixed $valor): mixed
    {
        return is_string($valor) ? trim($valor) : $valor;
    }

    /** Reglas de longitud para un nombre. */
    public static function reglasNombre(): array
    {
        return ['string', 'min:'.self::NOMBRE_MIN, 'max:'.self::NOMBRE_MAX];
    }

    /** Mensajes de validación de un campo de nombre. */
    public static function mensajesNombre(string $campo, string $sujeto = 'El nombre debe'): array
    {
        return [
            "{$campo}.min" => "{$sujeto} tener al menos ".self::NOMBRE_MIN.' caracteres.',
            "{$campo}.max" => "{$sujeto} tener como máximo ".self::NOMBRE_MAX.' caracteres.',
        ];
    }

    /** Mensajes de validación de cédula y teléfono. */
    public static function mensajesDocumento(): array
    {
        return [
            'cedula.digits' => 'La cédula debe tener exactamente 10 dígitos numéricos.',
            'telefono.digits' => 'El teléfono debe tener exactamente 10 dígitos numéricos.',
        ];
    }
}
