<?php

namespace App\Http\Controllers\Api\Clinica;

use App\Http\Controllers\Controller;
use App\Services\EvidenciaClinicaService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\StreamedResponse;

class EvidenciaClinicaController extends Controller
{
    // Imágenes y PDF hasta 20 MB (límite también configurado en NGINX y PHP-FPM).
    private const REGLAS_ARCHIVO = [
        'required',
        'file',
        'mimes:jpg,jpeg,png,webp,pdf',
        'max:20480',
    ];

    public function __construct(
        private EvidenciaClinicaService $evidenciaClinicaService
    ) {
    }

    public function index(
        Request $request
    ): JsonResponse {
        $filtros = $request->validate([
            'paciente_id' => ['nullable', 'uuid'],
            'tipo' => ['nullable', 'in:caso_clinico,rx,documento'],
            'page' => ['nullable', 'integer', 'min:1'],
            'per_page' => ['nullable', 'integer', 'min:1', 'max:100'],
        ]);

        return response()->json(
            $this
                ->evidenciaClinicaService
                ->listar(
                    $filtros,
                    $this->porPagina($request)
                )
        );
    }

    public function porPaciente(
        string $pacienteId
    ): JsonResponse {
        $resultado = $this
            ->evidenciaClinicaService
            ->obtenerPorPaciente($pacienteId);

        if (!$resultado['paciente']) {
            return response()->json([
                'message' => 'Paciente no encontrado.',
            ], 404);
        }

        return response()->json([
            'paciente' => [
                'id' => $resultado['paciente']->id,
                'codigo_paciente' =>
                    $resultado['paciente']->codigo_paciente,
                'nombres' =>
                    $resultado['paciente']->nombres,
            ],
            'data' => $resultado['evidencias'],
        ]);
    }

    public function show(
        string $id
    ): JsonResponse {
        $evidencia = $this
            ->evidenciaClinicaService
            ->obtenerPorId($id);

        if (!$evidencia) {
            return response()->json([
                'message' => 'Evidencia clínica no encontrada.',
            ], 404);
        }

        return response()->json([
            'data' => $evidencia,
        ]);
    }

    public function store(
        Request $request
    ): JsonResponse {
        $datos = $request->validate([
            'paciente_id' => [
                'required',
                'uuid',
                'exists:pacientes,id',
            ],
            'tipo' => [
                'required',
                'in:caso_clinico,rx,documento',
            ],
            'archivo' => self::REGLAS_ARCHIVO,
            'descripcion' => [
                'nullable',
                'string',
                'max:1000',
            ],
            'fecha' => [
                'nullable',
                'date',
            ],
        ]);

        $evidencia = $this
            ->evidenciaClinicaService
            ->crear(
                $datos,
                $request->file('archivo'),
                $request->user()
            );

        return response()->json([
            'message' => 'Evidencia clínica registrada correctamente.',
            'data' => $evidencia,
        ], 201);
    }

    public function archivo(
        string $id
    ): StreamedResponse|JsonResponse {
        $evidencia = $this
            ->evidenciaClinicaService
            ->obtenerPorId($id);

        if (!$evidencia) {
            return response()->json([
                'message' => 'Evidencia clínica no encontrada.',
            ], 404);
        }

        return $this
            ->evidenciaClinicaService
            ->descargar($evidencia);
    }

    public function misEvidencias(
        Request $request
    ): JsonResponse {
        if (!$request->user()->paciente_id) {
            return response()->json([
                'message' => 'La cuenta no está vinculada a un paciente.',
            ], 422);
        }

        return response()->json([
            'data' => $this
                ->evidenciaClinicaService
                ->listarDelPaciente($request->user()),
        ]);
    }

    public function subirMia(
        Request $request
    ): JsonResponse {
        $user = $request->user();

        if (!$user->paciente_id) {
            return response()->json([
                'message' => 'La cuenta no está vinculada a un paciente.',
            ], 422);
        }

        $datos = $request->validate([
            'tipo' => [
                'required',
                // El caso clínico (fotos de la consulta) lo registra solo la doctora.
                'in:rx,documento',
            ],
            'archivo' => self::REGLAS_ARCHIVO,
            'descripcion' => [
                'nullable',
                'string',
                'max:1000',
            ],
        ]);

        $evidencia = $this
            ->evidenciaClinicaService
            ->crear(
                [...$datos, 'paciente_id' => $user->paciente_id],
                $request->file('archivo'),
                $user
            );

        return response()->json([
            'message' => 'Archivo subido correctamente.',
            'data' => $evidencia,
        ], 201);
    }

    public function archivoMio(
        Request $request,
        string $id
    ): StreamedResponse|JsonResponse {
        $evidencia = $this
            ->evidenciaClinicaService
            ->obtenerDelPaciente(
                $id,
                $request->user()
            );

        if (!$evidencia) {
            return response()->json([
                'message' => 'Archivo no encontrado.',
            ], 404);
        }

        return $this
            ->evidenciaClinicaService
            ->descargar($evidencia);
    }

    public function update(
        Request $request,
        string $id
    ): JsonResponse {
        $datos = $request->validate([
            'tipo' => [
                'sometimes',
                'required',
                'in:caso_clinico,rx,documento',
            ],
            'descripcion' => [
                'sometimes',
                'nullable',
                'string',
            ],
            'fecha' => [
                'sometimes',
                'required',
                'date',
            ],
        ]);

        $evidencia = $this
            ->evidenciaClinicaService
            ->actualizar(
                $id,
                $datos,
                $request->user()
            );

        if (!$evidencia) {
            return response()->json([
                'message' => 'Evidencia clínica no encontrada.',
            ], 404);
        }

        return response()->json([
            'message' => 'Evidencia clínica actualizada correctamente.',
            'data' => $evidencia,
        ]);
    }

    public function destroy(
        Request $request,
        string $id
    ): JsonResponse {
        $eliminada = $this
            ->evidenciaClinicaService
            ->eliminar(
                $id,
                $request->user()
            );

        if (!$eliminada) {
            return response()->json([
                'message' => 'Evidencia clínica no encontrada.',
            ], 404);
        }

        return response()->json([
            'message' => 'Evidencia clínica eliminada correctamente.',
        ]);
    }
}