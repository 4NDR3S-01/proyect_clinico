<?php

namespace App\Http\Controllers\Api\Configuracion;

use App\Http\Controllers\Controller;
use App\Services\AuditoriaService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class AuditoriaController extends Controller
{
    private const REGLAS_PAGINACION = [
        'fecha' => ['nullable', 'date'],
        'page' => ['nullable', 'integer', 'min:1'],
        'per_page' => ['nullable', 'integer', 'min:1', 'max:100'],
    ];

    public function __construct(
        private AuditoriaService $auditoriaService
    ) {
    }

    public function acciones(
        Request $request
    ): JsonResponse {
        $filtros = $request->validate(self::REGLAS_PAGINACION);

        return response()->json(
            $this
                ->auditoriaService
                ->listarAcciones(
                    $filtros,
                    $this->porPagina($request)
                )
        );
    }

    public function sesiones(
        Request $request
    ): JsonResponse {
        $filtros = $request->validate(self::REGLAS_PAGINACION);

        return response()->json(
            $this
                ->auditoriaService
                ->listarSesiones(
                    $filtros,
                    $this->porPagina($request)
                )
        );
    }

    public function cambios(
        Request $request
    ): JsonResponse {
        $filtros = $request->validate([
            'tabla' => ['nullable', 'string', 'max:100'],
            'registro_id' => ['nullable', 'string', 'max:100'],
            'usuario_id' => ['nullable', 'uuid'],
            'fecha' => ['nullable', 'date'],
        ]);

        return response()->json([
            'cambios' => $this
                ->auditoriaService
                ->listarCambios($filtros),
        ]);
    }

    public function ocultarAccion(
        string $id
    ): JsonResponse {
        $ocultada = $this
            ->auditoriaService
            ->ocultarAccion($id);

        if (!$ocultada) {
            return response()->json([
                'message' => 'Acción no encontrada.',
            ], 404);
        }

        return response()->json([
            'message' => 'Acción eliminada de la vista correctamente.',
        ]);
    }
}