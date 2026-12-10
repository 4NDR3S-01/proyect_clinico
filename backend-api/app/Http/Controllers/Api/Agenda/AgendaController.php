<?php

namespace App\Http\Controllers\Api\Agenda;

use App\Http\Controllers\Controller;
use App\Services\AgendaService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use App\Rules\HorarioDeAtencion;
use App\Support\DatosPersona;

class AgendaController extends Controller
{
    public function __construct(
        private AgendaService $agendaService
    ) {
    }

    public function index(Request $request): JsonResponse
    {
        // Un filtro mal formado debe dar 422, no un error de SQL (500).
        $filtros = $request->validate([
            'fecha' => ['nullable', 'date_format:Y-m-d'],
            'mes' => ['nullable', 'integer', 'between:1,12'],
            'anio' => ['nullable', 'integer', 'between:2000,2100'],
            'tipo' => ['nullable', 'in:personal,cita_medica'],
            'estado' => ['nullable', 'in:pendiente,programada,completada,cancelada'],
        ], [
            'fecha.date_format' => 'La fecha debe tener el formato AAAA-MM-DD.',
            'mes.integer' => 'El mes debe ser un número entre 1 y 12.',
            'mes.between' => 'El mes debe ser un número entre 1 y 12.',
            'anio.integer' => 'El año no es válido.',
            'anio.between' => 'El año no es válido.',
            'tipo.in' => 'El tipo debe ser personal o cita_medica.',
            'estado.in' => 'El estado no es válido.',
        ]);

        $registros = $this->agendaService->listar(
            $filtros,
            $request->user()
        );

        return response()->json([
            'data' => $registros,
        ]);
    }

    /**
     * Citas médicas paginadas (20 por página) por vista: por atender,
     * completadas o canceladas, con sus contadores.
     */
    public function citasMedicas(Request $request): JsonResponse
    {
        $filtros = $request->validate([
            'vista' => ['nullable', 'in:por_atender,completada,cancelada'],
            'mes' => ['nullable', 'integer', 'between:1,12', 'required_with:anio'],
            'anio' => ['nullable', 'integer', 'between:2000,2100', 'required_with:mes'],
            'fecha' => ['nullable', 'date_format:Y-m-d'],
            'buscar' => ['nullable', 'string', 'max:255'],
            'page' => ['nullable', 'integer', 'min:1'],
        ], [
            'vista.in' => 'La vista debe ser por_atender, completada o cancelada.',
            'mes.integer' => 'El mes debe ser un número entre 1 y 12.',
            'mes.between' => 'El mes debe ser un número entre 1 y 12.',
            'mes.required_with' => 'Indica el mes junto con el año.',
            'anio.integer' => 'El año no es válido.',
            'anio.between' => 'El año no es válido.',
            'anio.required_with' => 'Indica el año junto con el mes.',
            'fecha.date_format' => 'La fecha debe tener el formato AAAA-MM-DD.',
        ]);

        $resultado = $this->agendaService->listarCitasMedicas(
            $filtros,
            $request->user()
        );

        return response()->json(array_merge(
            $resultado['paginado']->toArray(),
            [
                'conteos' => $resultado['conteos'],
                'dias' => $resultado['dias'],
            ]
        ));
    }

    public function show(Request $request, string $id): JsonResponse
    {
        $registro = $this
            ->agendaService
            ->obtenerPorId($id, $request->user());

        if (!$registro) {
            return response()->json([
                'message' => 'Registro de agenda no encontrado.',
            ], 404);
        }

        return response()->json([
            'data' => $registro,
        ]);
    }

    public function crearPersonal(
        Request $request
    ): JsonResponse {
        $datos = $request->validate([
            'fecha' => [
                'required',
                'date',
            ],
            'hora_inicio' => [
                'required',
                'date_format:H:i',
            ],
            'hora_fin' => [
                'required',
                'date_format:H:i',
                'after:hora_inicio',
            ],
            'descripcion' => [
                'required',
                'string',
            ],
        ]);

        $resultado = $this
            ->agendaService
            ->crearPersonal(
                $datos,
                $request->user()
            );

        if ($resultado['estado'] === 'horario_ocupado') {
            return response()->json([
                'message' => 'Ese horario ya se encuentra ocupado.',
            ], 409);
        }

        return response()->json([
            'message' => 'Actividad personal registrada correctamente.',
            'data' => $resultado['registro'],
        ], 201);
    }

    public function crearCitaMedica(
        Request $request
    ): JsonResponse {
        // Reserva sin registro: el nombre se guarda como "Juan Mero".
        if ($request->has('nombre_reserva')) {
            $request->merge(['nombre_reserva' => DatosPersona::formatearNombre($request->input('nombre_reserva'))]);
        }

        $datos = $request->validate([
            'codigo_paciente' => [
                'nullable',
                'string',
                'exists:pacientes,codigo_paciente',
                'required_without:nombre_reserva',
                'prohibits:nombre_reserva',
            ],
            'nombre_reserva' => [
                'nullable',
                ...DatosPersona::reglasNombre(),
                'required_without:codigo_paciente',
                'prohibits:codigo_paciente',
            ],
            'fecha' => [
                'required',
                'date',
                new HorarioDeAtencion(),
            ],
            'hora_inicio' => [
                'required',
                'date_format:H:i',
            ],
            'hora_fin' => [
                'required',
                'date_format:H:i',
                'after:hora_inicio',
            ],
            'descripcion' => [
                'nullable',
                'string',
            ],
            'servicio_id' => [
                'nullable',
                'uuid',
                'exists:servicios_consultorio,id',
            ],
        ], DatosPersona::mensajesNombre('nombre_reserva', 'El nombre de la reserva debe'));

        $resultado = $this
            ->agendaService
            ->crearCitaMedica(
                $datos,
                $request->user()
            );

        if ($resultado['estado'] === 'horario_ocupado') {
            return response()->json([
                'message' => 'Ese horario ya se encuentra ocupado.',
            ], 409);
        }

        return response()->json([
            'message' => 'Cita médica registrada correctamente.',
            'data' => $this->agendaService->presentarSegunRol($resultado['registro'], $request->user()),
        ], 201);
    }

    public function solicitarCita(
        Request $request
    ): JsonResponse {
        $resultado = $this
            ->agendaService
            ->solicitarCita(
                $request->user()
            );

        if ($resultado['estado'] === 'sin_paciente') {
            return response()->json([
                'message' => 'El usuario no está vinculado a un paciente.',
            ], 422);
        }

        if ($resultado['estado'] === 'solicitud_existente') {
            return response()->json([
                'message' => 'Ya tienes una solicitud de cita pendiente.',
            ], 409);
        }

        return response()->json([
            'message' => 'Solicitud de cita enviada correctamente.',
            'data' => $resultado['registro'],
        ], 201);
    }

    public function programarSolicitud(
        Request $request,
        string $id
    ): JsonResponse {
        $datos = $request->validate([
            'fecha' => [
                'required',
                'date',
                new HorarioDeAtencion(),
            ],
            'hora_inicio' => [
                'required',
                'date_format:H:i',
            ],
            'hora_fin' => [
                'required',
                'date_format:H:i',
                'after:hora_inicio',
            ],
            'servicio_id' => [
                'nullable',
                'uuid',
                'exists:servicios_consultorio,id',
            ],
        ]);

        $resultado = $this
            ->agendaService
            ->programarSolicitud(
                $id,
                $datos,
                $request->user()
            );

        if ($resultado['estado'] === 'no_encontrado') {
            return response()->json([
                'message' => 'Solicitud no encontrada.',
            ], 404);
        }

        if ($resultado['estado'] === 'no_pendiente') {
            return response()->json([
                'message' => 'El registro no corresponde a una solicitud pendiente.',
            ], 409);
        }

        if ($resultado['estado'] === 'horario_ocupado') {
            return response()->json([
                'message' => 'Ese horario ya se encuentra ocupado.',
            ], 409);
        }

        return response()->json([
            'message' => 'Solicitud programada correctamente.',
            'data' => $this->agendaService->presentarSegunRol($resultado['registro'], $request->user()),
        ]);
    }

    public function update(
        Request $request,
        string $id
    ): JsonResponse {
        $datos = $request->validate([
            'fecha' => [
                'sometimes',
                'required',
                'date',
            ],
            'hora_inicio' => [
                'sometimes',
                'required',
                'date_format:H:i',
            ],
            'hora_fin' => [
                'sometimes',
                'required',
                'date_format:H:i',
            ],
            'descripcion' => [
                'sometimes',
                'nullable',
                'string',
            ],
            'servicio_id' => [
                'sometimes',
                'nullable',
                'uuid',
                'exists:servicios_consultorio,id',
            ],
        ]);

        $resultado = $this
            ->agendaService
            ->actualizar(
                $id,
                $datos,
                $request->user()
            );

        if ($resultado['estado'] === 'no_encontrado') {
            return response()->json([
                'message' => 'Registro de agenda no encontrado.',
            ], 404);
        }

        if ($resultado['estado'] === 'sin_permiso') {
            return response()->json([
                'message' => 'Solo la doctora puede editar sus actividades personales.',
            ], 403);
        }

        if ($resultado['estado'] === 'solicitud_pendiente') {
            return response()->json([
                'message' => 'Programa la solicitud pendiente desde su ruta específica.',
            ], 409);
        }

        if ($resultado['estado'] === 'horario_incompleto') {
            return response()->json([
                'message' => 'La fecha y ambas horas son obligatorias para editar el horario.',
            ], 422);
        }

        if ($resultado['estado'] === 'hora_invalida') {
            return response()->json([
                'message' => 'La hora final debe ser posterior a la hora de inicio.',
            ], 422);
        }

        if ($resultado['estado'] === 'horario_ocupado') {
            return response()->json([
                'message' => 'Ese horario ya se encuentra ocupado.',
            ], 409);
        }
        
        if ($resultado['estado'] === 'fuera_de_horario') {
            return response()->json([
                'message' => $resultado['motivo'],
            ], 422);
        }

        return response()->json([
            'message' => 'Registro actualizado correctamente.',
            'data' => $this->agendaService->presentarSegunRol($resultado['registro'], $request->user()),
        ]);
    }

    public function registrarDatosClinicos(
        Request $request,
        string $id
    ): JsonResponse {
        $datos = $request->validate([
            'diagnostico' => [
                'required',
                'string',
            ],
            'tratamiento' => [
                'required',
                'string',
            ],
            'observacion' => [
                'nullable',
                'string',
            ],
        ]);

        $resultado = $this
            ->agendaService
            ->registrarDatosClinicos(
                $id,
                $datos,
                $request->user()
            );

        if ($resultado['estado'] === 'no_encontrado') {
            return response()->json([
                'message' => 'Cita no encontrada.',
            ], 404);
        }

        if ($resultado['estado'] === 'no_es_cita') {
            return response()->json([
                'message' => 'El registro no corresponde a una cita médica.',
            ], 409);
        }

        if ($resultado['estado'] === 'sin_paciente_registrado') {
            return response()->json([
                'message' => 'No se pueden registrar datos clínicos en una reserva sin paciente registrado.',
            ], 409);
        }

        if ($resultado['estado'] === 'pendiente') {
            return response()->json([
                'message' => 'La cita todavía no ha sido programada.',
            ], 409);
        }

        if ($resultado['estado'] === 'cancelada') {
            return response()->json([
                'message' => 'No se pueden registrar datos clínicos en una cita cancelada.',
            ], 409);
        }

        return response()->json([
            'message' => 'Datos clínicos registrados correctamente.',
            'data' => $resultado['registro'],
        ]);
    }

    public function cancelarCita(
        Request $request,
        string $id
    ): JsonResponse {
        $resultado = $this
            ->agendaService
            ->cancelarCita(
                $id,
                $request->user()
            );

        if ($resultado['estado'] === 'no_encontrado') {
            return response()->json([
                'message' => 'Cita no encontrada.',
            ], 404);
        }

        if ($resultado['estado'] === 'no_es_cita') {
            return response()->json([
                'message' => 'El registro no corresponde a una cita médica.',
            ], 409);
        }

        if ($resultado['estado'] === 'ya_cancelada') {
            return response()->json([
                'message' => 'La cita ya se encuentra cancelada.',
            ], 409);
        }

        if ($resultado['estado'] === 'completada') {
            return response()->json([
                'message' => 'Una cita completada no puede cancelarse.',
            ], 409);
        }

        return response()->json([
            'message' => 'Cita cancelada correctamente.',
            'data' => $this->agendaService->presentarSegunRol($resultado['registro'], $request->user()),
        ]);
    }

    /**
     * Recepción: registrar o deshacer la llegada del paciente.
     */
    public function registrarLlegada(
        Request $request,
        string $id
    ): JsonResponse {
        $datos = $request->validate([
            'presente' => ['sometimes', 'boolean'],
        ]);

        $presente = (bool) ($datos['presente'] ?? true);

        $resultado = $this
            ->agendaService
            ->registrarLlegada(
                $id,
                $presente,
                $request->user()
            );

        return match ($resultado['estado']) {
            'no_encontrado' => response()->json([
                'message' => 'Cita no encontrada.',
            ], 404),
            'no_programada' => response()->json([
                'message' => 'Solo se registra la llegada en citas médicas programadas.',
            ], 409),
            'otro_dia' => response()->json([
                'message' => 'La llegada solo se registra el día de la cita.',
            ], 409),
            'ya_registrada' => response()->json([
                'message' => 'La llegada del paciente ya estaba registrada.',
            ], 409),
            default => response()->json([
                'message' => $presente
                    ? 'Llegada del paciente registrada.'
                    : 'Se deshizo el registro de llegada.',
                'data' => $this->agendaService->presentarSegunRol($resultado['registro'], $request->user()),
            ]),
        };
    }

    /**
     * Cerrar una cita a la que el paciente no se presentó.
     */
    public function marcarNoAsistio(
        Request $request,
        string $id
    ): JsonResponse {
        $resultado = $this
            ->agendaService
            ->marcarNoAsistio(
                $id,
                $request->user()
            );

        return match ($resultado['estado']) {
            'no_encontrado' => response()->json([
                'message' => 'Cita no encontrada.',
            ], 404),
            'no_programada' => response()->json([
                'message' => 'Solo una cita médica programada puede marcarse como inasistencia.',
            ], 409),
            'aun_no_inicia' => response()->json([
                'message' => 'La cita aún no empieza. Si el paciente avisó que no vendrá, cancélala.',
            ], 409),
            default => response()->json([
                'message' => 'Cita cerrada por inasistencia del paciente.',
                'data' => $this->agendaService->presentarSegunRol($resultado['registro'], $request->user()),
            ]),
        };
    }

    /**
     * Atender la cita en un solo paso: datos clínicos, completar y cobro.
     */
    public function atenderCita(
        Request $request,
        string $id
    ): JsonResponse {
        $datos = $request->validate([
            'diagnostico' => ['sometimes', 'nullable', 'string'],
            'tratamiento' => ['sometimes', 'nullable', 'string'],
            'observacion' => ['sometimes', 'nullable', 'string'],
            'servicio_id' => ['sometimes', 'nullable', 'uuid', 'exists:servicios_consultorio,id'],
            'actividad' => ['sometimes', 'required', 'string', 'max:255'],
            'precio' => ['sometimes', 'required', 'numeric', 'decimal:0,2', 'min:0', 'max:99999999.99'],
        ]);

        $resultado = $this
            ->agendaService
            ->atenderCita(
                $id,
                $datos,
                $request->user()
            );

        return match ($resultado['estado']) {
            'no_encontrado' => response()->json([
                'message' => 'Cita no encontrada.',
            ], 404),
            'no_programada' => response()->json([
                'message' => 'La cita no se encuentra programada.',
            ], 409),
            'sin_datos_clinicos' => response()->json([
                'message' => 'El diagnóstico y el tratamiento son obligatorios para atender la cita.',
            ], 422),
            'sin_precio' => response()->json([
                'message' => 'Indica el precio: el servicio elegido no tiene un precio en el catálogo.',
            ], 422),
            default => response()->json([
                'message' => 'Cita atendida y completada correctamente.',
                'data' => $resultado['registro'],
            ]),
        };
    }

    public function completarCita(
        Request $request,
        string $id
    ): JsonResponse {
        $datos = $request->validate([
            'actividad' => ['sometimes', 'required', 'string', 'max:255'],
            'precio' => ['required', 'numeric', 'decimal:0,2', 'min:0', 'max:99999999.99'],
        ]);

        $resultado = $this
            ->agendaService
            ->completarCita(
                $id,
                $request->user(),
                $datos
            );

        if ($resultado['estado'] === 'no_encontrado') {
            return response()->json([
                'message' => 'Cita no encontrada.',
            ], 404);
        }

        if ($resultado['estado'] === 'no_programada') {
            return response()->json([
                'message' => 'La cita no se encuentra programada.',
            ], 409);
        }

        if ($resultado['estado'] === 'sin_datos_clinicos') {
            return response()->json([
                'message' => 'Debes registrar el diagnóstico y tratamiento antes de completar la cita.',
            ], 409);
        }

        return response()->json([
            'message' => 'Cita marcada como completada.',
            'data' => $resultado['registro'],
        ]);
    }

    public function misCitas(
        Request $request
    ): JsonResponse {
        $resultado = $this
            ->agendaService
            ->misCitas(
                $request->user()
            );

        if ($resultado['estado'] === 'sin_paciente') {
            return response()->json([
                'message' => 'El usuario no está vinculado a un paciente.',
            ], 422);
        }

        return response()->json([
            'data' => $resultado['citas'],
        ]);
    }

    public function cancelarMiCita(
        Request $request,
        string $id
    ): JsonResponse {
        $resultado = $this
            ->agendaService
            ->cancelarMiCita(
                $id,
                $request->user()
            );

        return match ($resultado['estado']) {
            'sin_paciente' => response()->json([
                'message' => 'El usuario no está vinculado a un paciente.',
            ], 422),
            'no_encontrado' => response()->json([
                'message' => 'Cita no encontrada.',
            ], 404),
            'ya_cancelada' => response()->json([
                'message' => 'La cita ya se encuentra cancelada.',
            ], 409),
            'completada' => response()->json([
                'message' => 'Una cita completada no puede cancelarse.',
            ], 409),
            'ya_inicio' => response()->json([
                'message' => 'La cita ya comenzó o ya pasó; comunícate con el consultorio.',
            ], 409),
            'menos_de_24_horas' => response()->json([
                'message' => 'Solo puedes cancelar tu cita con más de 24 horas de anticipación; comunícate con el consultorio.',
            ], 409),
            default => response()->json([
                'message' => 'Cita cancelada correctamente.',
                'data' => $resultado['registro'],
            ]),
        };
    }

    public function destroy(
        Request $request,
        string $id
    ): JsonResponse {
        $eliminado = $this
            ->agendaService
            ->eliminar(
                $id,
                $request->user()
            );

        if (!$eliminado) {
            return response()->json([
                'message' => 'Registro de agenda no encontrado.',
            ], 404);
        }

        return response()->json([
            'message' => 'Registro eliminado correctamente.',
        ]);
    }
}
