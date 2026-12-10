<?php

namespace App\Http\Controllers\Api\Notificacion;

use App\Http\Controllers\Controller;
use App\Models\NotificacionClinica;
use Illuminate\Http\JsonResponse;
use Illuminate\Support\Str;

/**
 * Notificaciones de la doctora. Las crea el consumidor
 * NotificarDoctoraSolicitudDeCita a partir del evento CitaCambioEstado.
 */
class NotificacionClinicaController extends Controller
{
    public function index(): JsonResponse
    {
        return response()->json([
            'data' => NotificacionClinica::orderByDesc('created_at')
                ->limit(50)
                ->get(),
            'no_leidas' => NotificacionClinica::whereNull('leida_en')->count(),
        ]);
    }

    public function marcarLeida(string $id): JsonResponse
    {
        $notificacion = Str::isUuid($id)
            ? NotificacionClinica::find($id)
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
}
