<?php

namespace App\Http\Controllers\Api\Notificacion;

use App\Http\Controllers\Controller;
use App\Models\Notificacion;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Str;

/**
 * Notificaciones del paciente (app móvil). Las crea el consumidor
 * NotificarPacienteCambioDeCita a partir del evento CitaCambioEstado.
 */
class NotificacionController extends Controller
{
    public function misNotificaciones(Request $request): JsonResponse
    {
        $pacienteId = $request->user()->paciente_id;

        if (! $pacienteId) {
            return $this->sinPaciente();
        }

        $notificaciones = Notificacion::where('paciente_id', $pacienteId)
            ->orderByDesc('created_at')
            ->limit(50)
            ->get();

        return response()->json([
            'data' => $notificaciones,
            'no_leidas' => Notificacion::where('paciente_id', $pacienteId)
                ->whereNull('leida_en')
                ->count(),
        ]);
    }

    public function marcarLeida(Request $request, string $id): JsonResponse
    {
        $pacienteId = $request->user()->paciente_id;

        if (! $pacienteId) {
            return $this->sinPaciente();
        }

        // Solo puede marcar las suyas: la de otro paciente responde igual que una inexistente.
        $notificacion = Str::isUuid($id)
            ? Notificacion::where('paciente_id', $pacienteId)->whereKey($id)->first()
            : null;

        if (! $notificacion) {
            return response()->json([
                'message' => 'Notificación no encontrada.',
            ], 404);
        }

        if (! $notificacion->leida_en) {
            $notificacion->update(['leida_en' => now()]);
        }

        return response()->json([
            'data' => $notificacion,
        ]);
    }

    private function sinPaciente(): JsonResponse
    {
        return response()->json([
            'message' => 'El usuario no está vinculado a un paciente.',
        ], 422);
    }
}
