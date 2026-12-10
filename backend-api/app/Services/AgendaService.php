<?php

namespace App\Services;

use App\Models\Agenda;
use App\Models\Paciente;
use App\Models\ServicioConsultorio;
use App\Models\User;
use Carbon\Carbon;
use Closure;
use Illuminate\Database\QueryException;
use Illuminate\Support\Facades\DB;
use App\Rules\HorarioDeAtencion;

class AgendaService
{
    private function horarioOcupado(
        string $fecha,
        string $horaInicio,
        string $horaFin,
        ?string $excluirId = null
    ): bool {
        return Agenda::whereDate('fecha', $fecha)
            ->whereTime(
                'hora_inicio',
                '<',
                substr($horaFin, 0, 5) . ':00'
            )
            ->whereTime(
                'hora_fin',
                '>',
                substr($horaInicio, 0, 5) . ':00'
            )
            ->where(function ($query) {
                $query->where('tipo', 'personal')
                    ->orWhere(function ($q) {
                        $q->where('tipo', 'cita_medica')
                            ->whereIn(
                                'estado',
                                ['programada', 'completada']
                            );
                    });
            })
            ->when(
                $excluirId,
                function ($query) use ($excluirId) {
                    $query->where(
                        'id',
                        '!=',
                        $excluirId
                    );
                }
            )
            ->exists();
    }

    /**
     * Indica si la excepción es la violación de una restricción concreta.
     */
    private function violaRestriccion(
        QueryException $exception,
        string $sqlstate,
        string $restriccion
    ): bool {
        return ($exception->errorInfo[0] ?? null) === $sqlstate
            && preg_match(
                '/\b' . preg_quote($restriccion, '/') . '\b/u',
                $exception->errorInfo[2] ?? ''
            ) === 1;
    }

    private function ejecutarConControlDeHorario(
        Closure $operacion,
        ?string $registroId = null
    ): array {
        try {
            return DB::transaction($operacion);
        } catch (QueryException $exception) {
            if (
                !$this->violaRestriccion(
                    $exception,
                    '23P01',
                    'agenda_sin_solapamientos'
                )
            ) {
                throw $exception;
            }

            return [
                'estado' => 'horario_ocupado',
                'registro' => $registroId
                    ? Agenda::find($registroId)
                    : null,
            ];
        }
    }

    public function listar(array $filtros, ?User $user = null): \Illuminate\Support\Collection
    {
        $query = Agenda::query()
            ->with(['paciente', 'servicio'])
            ->orderBy('fecha')
            ->orderBy('hora_inicio');

        if (!empty($filtros['fecha'])) {
            $query->whereDate(
                'fecha',
                $filtros['fecha']
            );
        }

        if (
            !empty($filtros['mes']) &&
            !empty($filtros['anio'])
        ) {
            $query->whereMonth(
                'fecha',
                $filtros['mes']
            )
                ->whereYear(
                    'fecha',
                    $filtros['anio']
                );
        }

        // Sin filtro de fecha: el mes actual, más las solicitudes pendientes
        // (que aún no tienen fecha). Así nunca se carga todo el historial.
        if (
            empty($filtros['fecha']) &&
            (empty($filtros['mes']) || empty($filtros['anio']))
        ) {
            $hoy = Carbon::today();

            $query->where(function ($q) use ($hoy) {
                $q->where(function ($mes) use ($hoy) {
                    $mes->whereMonth('fecha', $hoy->month)
                        ->whereYear('fecha', $hoy->year);
                })
                    ->orWhereNull('fecha');
            });
        }

        if (!empty($filtros['tipo'])) {
            $query->where(
                'tipo',
                $filtros['tipo']
            );
        }

        if (!empty($filtros['estado'])) {
            $query->where(
                'estado',
                $filtros['estado']
            );
        }

        return $query->get()
            ->each(fn (Agenda $registro) => $this->presentarSegunRol($registro, $user));
    }

    /**
     * Listado paginado (20) de citas médicas con fecha, para la pantalla de citas.
     *
     * Vistas: 'por_atender' (programadas, de la más temprana a la más tarde),
     * 'completada' y 'cancelada' (de la más reciente a la más antigua). Las
     * completadas y canceladas no se borran: solo salen de la vista principal.
     * Devuelve también los contadores de cada vista y los días del mes con citas.
     */
    public function listarCitasMedicas(array $filtros, ?User $user = null): array
    {
        $vista = $filtros['vista'] ?? 'por_atender';
        $hoy = Carbon::today();
        $mes = (int) ($filtros['mes'] ?? $hoy->month);
        $anio = (int) ($filtros['anio'] ?? $hoy->year);
        $buscar = trim($filtros['buscar'] ?? '');

        $delMes = fn () => Agenda::query()
            ->where('tipo', 'cita_medica')
            ->whereNotNull('fecha')
            ->whereMonth('fecha', $mes)
            ->whereYear('fecha', $anio)
            ->when($buscar !== '', function ($query) use ($buscar) {
                $patron = '%'
                    . str_replace(['!', '%', '_'], ['!!', '!%', '!_'], mb_strtolower($buscar))
                    . '%';

                $query->where(function ($query) use ($patron) {
                    $query->whereRaw("LOWER(nombre_reserva) LIKE ? ESCAPE '!'", [$patron])
                        ->orWhereHas('paciente', function ($query) use ($patron) {
                            $query->whereRaw("LOWER(nombres) LIKE ? ESCAPE '!'", [$patron])
                                ->orWhereRaw("LOWER(codigo_paciente) LIKE ? ESCAPE '!'", [$patron]);
                        });
                });
            });

        $filtradas = fn () => $delMes()
            ->when(!empty($filtros['fecha']), fn ($query) => $query->whereDate('fecha', $filtros['fecha']));

        $estado = $vista === 'por_atender' ? 'programada' : $vista;
        $orden = $vista === 'por_atender' ? 'asc' : 'desc';

        $paginado = $filtradas()
            ->with(['paciente', 'servicio'])
            ->where('estado', $estado)
            ->orderBy('fecha', $orden)
            ->orderBy('hora_inicio', $orden)
            ->orderBy('id')
            ->paginate(20)
            ->withQueryString()
            ->through(fn (Agenda $registro) => $this->presentarSegunRol($registro, $user));

        $porEstado = $filtradas()
            ->selectRaw('estado, COUNT(*) as total')
            ->groupBy('estado')
            ->pluck('total', 'estado');

        $dias = $delMes()
            ->selectRaw('DATE(fecha) as dia')
            ->distinct()
            ->orderBy('dia')
            ->pluck('dia')
            ->map(fn ($dia) => substr((string) $dia, 0, 10))
            ->values();

        return [
            'paginado' => $paginado,
            'conteos' => [
                'por_atender' => (int) ($porEstado['programada'] ?? 0),
                'completada' => (int) ($porEstado['completada'] ?? 0),
                'cancelada' => (int) ($porEstado['cancelada'] ?? 0),
            ],
            'dias' => $dias,
        ];
    }

    public function obtenerPorId(
        string $id,
        ?User $user = null
    ): ?Agenda {
        $registro = Agenda::with(['paciente', 'servicio'])
            ->find($id);

        return $this->presentarSegunRol($registro, $user);
    }

    /**
     * Ajusta lo que se responde según el rol, sin tocar la base:
     * - La asistente ve los eventos personales de la doctora solo como
     *   "Ocupado": sabe que el horario no está libre, pero no el detalle.
     * - La asistente gestiona citas, pero los datos clínicos (diagnóstico,
     *   tratamiento y observación) son solo para la doctora. Se envían en
     *   null para mantener el mismo formato de respuesta.
     * No guardes el registro después de llamarlo.
     */
    public function presentarSegunRol(
        ?Agenda $registro,
        ?User $user
    ): ?Agenda {
        if (!$registro || $user?->role !== 'asistente') {
            return $registro;
        }

        if ($registro->tipo === 'personal') {
            $registro->setAttribute('descripcion', 'Ocupado');
        }

        foreach (['diagnostico', 'tratamiento', 'observacion'] as $campo) {
            $registro->setAttribute($campo, null);
        }

        return $registro;
    }

    public function crearPersonal(
        array $datos,
        User $user
    ): array {
        return $this->ejecutarConControlDeHorario(
            function () use ($datos, $user) {
                if (
                    $this->horarioOcupado(
                        $datos['fecha'],
                        $datos['hora_inicio'],
                        $datos['hora_fin']
                    )
                ) {
                    return [
                        'estado' => 'horario_ocupado',
                        'registro' => null,
                    ];
                }

                $registro = Agenda::create([
                    'paciente_id' => null,
                    'fecha' => $datos['fecha'],
                    'hora_inicio' => $datos['hora_inicio'],
                    'hora_fin' => $datos['hora_fin'],
                    'tipo' => 'personal',
                    'descripcion' => $datos['descripcion'],
                    'estado' => null,
                ]);

                AuditoriaService::registrarAccion(
                    $user,
                    'agenda',
                    'crear',
                    'Registraste una actividad personal en la agenda.'
                );

                return [
                    'estado' => 'creado',
                    'registro' => $registro,
                ];
            }
        );
    }

    public function crearCitaMedica(
        array $datos,
        User $user
    ): array {
        return $this->ejecutarConControlDeHorario(
            function () use ($datos, $user) {

                $paciente = null;
                $nombreReserva = null;

                if (!empty($datos['codigo_paciente'])) {
                    $paciente = Paciente::where(
                        'codigo_paciente',
                        $datos['codigo_paciente']
                    )->firstOrFail();
                } else {
                    $nombreReserva = trim(
                        $datos['nombre_reserva']
                    );
                }

                if (
                    $this->horarioOcupado(
                        $datos['fecha'],
                        $datos['hora_inicio'],
                        $datos['hora_fin']
                    )
                ) {
                    return [
                        'estado' => 'horario_ocupado',
                        'registro' => null,
                    ];
                }

                $registro = Agenda::create([
                    'paciente_id' => $paciente?->id,
                    'nombre_reserva' => $paciente
                        ? null
                        : $nombreReserva,
                    'fecha' => $datos['fecha'],
                    'hora_inicio' => $datos['hora_inicio'],
                    'hora_fin' => $datos['hora_fin'],
                    'tipo' => 'cita_medica',
                    'servicio_id' => $datos['servicio_id'] ?? null,
                    'descripcion' => $datos['descripcion'] ?? null,
                    'estado' => 'programada',
                ]);

                if ($paciente) {
                    $detalle =
                        "Programaste una cita médica para el paciente {$paciente->codigo_paciente}.";
                } else {
                    $detalle =
                        "Programaste una cita médica para {$nombreReserva}.";
                }

                AuditoriaService::registrarAccion(
                    $user,
                    'agenda',
                    'crear_cita',
                    $detalle
                );

                return [
                    'estado' => 'creado',
                    'registro' => $registro->load(['paciente', 'servicio']),
                ];
            }
        );
    }

    public function solicitarCita(
        User $user
    ): array {
        if (!$user->paciente_id) {
            return [
                'estado' => 'sin_paciente',
                'registro' => null,
            ];
        }

        $pendiente = Agenda::where(
            'paciente_id',
            $user->paciente_id
        )
            ->where(
                'tipo',
                'cita_medica'
            )
            ->where(
                'estado',
                'pendiente'
            )
            ->exists();

        if ($pendiente) {
            return [
                'estado' => 'solicitud_existente',
                'registro' => null,
            ];
        }

        try {
            $registro = DB::transaction(
                fn () => Agenda::create([
                    'paciente_id' => $user->paciente_id,
                    'fecha' => null,
                    'hora_inicio' => null,
                    'hora_fin' => null,
                    'tipo' => 'cita_medica',
                    'descripcion' => null,
                    'estado' => 'pendiente',
                ])
            );
        } catch (QueryException $exception) {
            if (
                !$this->violaRestriccion(
                    $exception,
                    '23505',
                    'agenda_paciente_pendiente_unico'
                )
            ) {
                throw $exception;
            }

            return [
                'estado' => 'solicitud_existente',
                'registro' => null,
            ];
        }

        return [
            'estado' => 'creado',
            'registro' => $registro,
        ];
    }

    public function programarSolicitud(
        string $id,
        array $datos,
        User $user
    ): array {
        return $this->ejecutarConControlDeHorario(
            function () use ($id, $datos, $user) {
                $registro = Agenda::find($id);

                if (!$registro) {
                    return [
                        'estado' => 'no_encontrado',
                        'registro' => null,
                    ];
                }

                if (
                    $registro->tipo !== 'cita_medica' ||
                    $registro->estado !== 'pendiente'
                ) {
                    return [
                        'estado' => 'no_pendiente',
                        'registro' => $registro,
                    ];
                }

                if (
                    $this->horarioOcupado(
                        $datos['fecha'],
                        $datos['hora_inicio'],
                        $datos['hora_fin']
                    )
                ) {
                    return [
                        'estado' => 'horario_ocupado',
                        'registro' => $registro,
                    ];
                }

                $registro->update([
                    'fecha' => $datos['fecha'],
                    'hora_inicio' => $datos['hora_inicio'],
                    'hora_fin' => $datos['hora_fin'],
                    'estado' => 'programada',
                    'servicio_id' => $datos['servicio_id']
                        ?? $registro->servicio_id,
                ]);

                $registro->load(['paciente', 'servicio']);

                AuditoriaService::registrarAccion(
                    $user,
                    'agenda',
                    'programar_cita',
                    "Programaste una solicitud de cita del paciente {$registro->paciente->codigo_paciente}."
                );

                return [
                    'estado' => 'programado',
                    'registro' => $registro,
                ];
            },
            $id
        );
    }

    public function actualizar(
        string $id,
        array $datos,
        User $user
    ): array {
        return $this->ejecutarConControlDeHorario(
            function () use ($id, $datos, $user) {
                $registro = Agenda::lockForUpdate()
                    ->find($id);

                if (!$registro) {
                    return [
                        'estado' => 'no_encontrado',
                        'registro' => null,
                    ];
                }

                // Los eventos personales son de la doctora: la asistente solo los
                // ve como "Ocupado" y no puede editarlos (tampoco leerlos vía PUT).
                if (
                    $registro->tipo === 'personal' &&
                    $user->role !== 'doctora'
                ) {
                    return [
                        'estado' => 'sin_permiso',
                        'registro' => null,
                    ];
                }

                // Solo cuenta como cambio de horario si el valor enviado es distinto
                // del guardado: reenviar el mismo horario (p. ej. al corregir solo la
                // descripción de una cita pasada) no debe activar sus validaciones.
                $guardado = [
                    'fecha' => $registro->fecha?->toDateString(),
                    'hora_inicio' => $registro->hora_inicio ? substr($registro->hora_inicio, 0, 5) : null,
                    'hora_fin' => $registro->hora_fin ? substr($registro->hora_fin, 0, 5) : null,
                ];

                foreach ($guardado as $campo => $valor) {
                    if (
                        array_key_exists($campo, $datos) &&
                        $datos[$campo] !== null &&
                        $valor !== null &&
                        substr((string) $datos[$campo], 0, $campo === 'fecha' ? 10 : 5) === $valor
                    ) {
                        unset($datos[$campo]);
                    }
                }

                $cambiaHorario =
                    array_key_exists('fecha', $datos) ||
                    array_key_exists('hora_inicio', $datos) ||
                    array_key_exists('hora_fin', $datos);

                if (
                    $cambiaHorario &&
                    $registro->estado === 'pendiente'
                ) {
                    return [
                        'estado' => 'solicitud_pendiente',
                        'registro' => $registro,
                    ];
                }

                $fecha = $datos['fecha']
                    ?? $registro->fecha?->toDateString();

                $horaInicio = $datos['hora_inicio']
                    ?? $registro->hora_inicio;

                $horaFin = $datos['hora_fin']
                    ?? $registro->hora_fin;

                if (
                    $cambiaHorario &&
                    (!$fecha || !$horaInicio || !$horaFin)
                ) {
                    return [
                        'estado' => 'horario_incompleto',
                        'registro' => $registro,
                    ];
                }

                if (
                    $cambiaHorario &&
                    substr($horaFin, 0, 5)
                    <= substr($horaInicio, 0, 5)
                ) {
                    return [
                        'estado' => 'hora_invalida',
                        'registro' => $registro,
                    ];
                }

                // El horario de atención solo aplica a citas por atender.
                // Una cita completada puede corregirse aunque su fecha ya pasó.
                if (
                    $cambiaHorario &&
                    $registro->tipo === 'cita_medica' &&
                    in_array($registro->estado, ['pendiente', 'programada'], true)
                ) {
                    $motivo = HorarioDeAtencion::verificar($fecha, $horaInicio, $horaFin);

                    if ($motivo) {
                        return [
                            'estado' => 'fuera_de_horario',
                            'registro' => $registro,
                            'motivo' => $motivo,
                        ];
                    }
                }

                if (
                    $cambiaHorario &&
                    $registro->estado !== 'cancelada' &&
                    $this->horarioOcupado(
                        $fecha,
                        $horaInicio,
                        $horaFin,
                        $registro->id
                    )
                ) {
                    return [
                        'estado' => 'horario_ocupado',
                        'registro' => $registro,
                    ];
                }

                // Al mover la cita a otro día, la llegada registrada deja de valer.
                if (
                    $registro->llegada_en &&
                    isset($datos['fecha']) &&
                    $registro->fecha?->format('Y-m-d') !== $datos['fecha']
                ) {
                    $datos['llegada_en'] = null;
                }

                $registro->update($datos);

                if (
                    isset($datos['fecha']) &&
                    $registro->estado === 'completada'
                ) {
                    $registro->actividad()->update([
                        'fecha' => $registro
                            ->fecha
                            ->toDateString(),
                    ]);
                }

                $registro->load(['paciente', 'servicio']);

                if ($registro->tipo === 'personal') {
                    $detalle =
                        'Actualizaste una actividad personal de la agenda.';
                } elseif ($registro->paciente) {
                    $detalle =
                        "Actualizaste una cita médica del paciente {$registro->paciente->codigo_paciente}.";
                } else {
                    $detalle =
                        "Actualizaste una cita médica de {$registro->nombre_reserva}.";
                }

                AuditoriaService::registrarAccion(
                    $user,
                    'agenda',
                    'actualizar',
                    $detalle
                );

                return [
                    'estado' => 'actualizado',
                    'registro' => $registro,
                ];
            },
            $id
        );
    }

    public function registrarDatosClinicos(
        string $id,
        array $datos,
        User $user
    ): array {
        return DB::transaction(
            function () use ($id, $datos, $user) {
                $registro = Agenda::find($id);

                if (!$registro) {
                    return [
                        'estado' => 'no_encontrado',
                        'registro' => null,
                    ];
                }

                if ($registro->tipo !== 'cita_medica') {
                    return [
                        'estado' => 'no_es_cita',
                        'registro' => $registro,
                    ];
                }

                /*
                 * Una reserva sin paciente registrado
                 * no debe almacenar datos clínicos.
                 */
                if (!$registro->paciente_id) {
                    return [
                        'estado' => 'sin_paciente_registrado',
                        'registro' => $registro,
                    ];
                }

                if ($registro->estado === 'pendiente') {
                    return [
                        'estado' => 'pendiente',
                        'registro' => $registro,
                    ];
                }

                if ($registro->estado === 'cancelada') {
                    return [
                        'estado' => 'cancelada',
                        'registro' => $registro,
                    ];
                }

                $registro->update([
                    'diagnostico' => $datos['diagnostico'],
                    'tratamiento' => $datos['tratamiento'],
                    'observacion' => $datos['observacion'] ?? null,
                ]);

                $registro->load('paciente');

                AuditoriaService::registrarAccion(
                    $user,
                    'agenda',
                    'datos_clinicos',
                    "Registraste datos clínicos de la cita del paciente {$registro->paciente->codigo_paciente}."
                );

                return [
                    'estado' => 'registrado',
                    'registro' => $registro,
                ];
            }
        );
    }

    /**
     * Atiende una cita en un solo paso: guarda los datos clínicos, la marca
     * como completada y registra la actividad cobrada.
     *
     * El nombre de la actividad y el precio salen del servicio del catálogo
     * cuando no se envían; la doctora solo los escribe si quiere cambiarlos.
     * Todo ocurre en una transacción: o queda todo registrado o nada.
     */
    public function atenderCita(
        string $id,
        array $datos,
        User $user
    ): array {
        return DB::transaction(
            function () use ($id, $datos, $user) {
                $registro = Agenda::lockForUpdate()
                    ->find($id);

                if (!$registro) {
                    return [
                        'estado' => 'no_encontrado',
                        'registro' => null,
                    ];
                }

                if (
                    $registro->tipo !== 'cita_medica' ||
                    $registro->estado !== 'programada'
                ) {
                    return [
                        'estado' => 'no_programada',
                        'registro' => $registro,
                    ];
                }

                $diagnostico = trim(
                    $datos['diagnostico'] ?? $registro->diagnostico ?? ''
                );
                $tratamiento = trim(
                    $datos['tratamiento'] ?? $registro->tratamiento ?? ''
                );

                /*
                 * Solo el paciente registrado lleva datos clínicos.
                 * La reserva sin registro solo registra actividad y precio.
                 */
                if (
                    $registro->paciente_id &&
                    ($diagnostico === '' || $tratamiento === '')
                ) {
                    return [
                        'estado' => 'sin_datos_clinicos',
                        'registro' => $registro,
                    ];
                }

                $servicioId = array_key_exists('servicio_id', $datos)
                    ? $datos['servicio_id']
                    : $registro->servicio_id;

                $servicio = $servicioId
                    ? ServicioConsultorio::find($servicioId)
                    : null;

                $precio = $datos['precio'] ?? $servicio?->precio;

                if ($precio === null) {
                    return [
                        'estado' => 'sin_precio',
                        'registro' => $registro,
                    ];
                }

                $cambios = [
                    'estado' => 'completada',
                    'servicio_id' => $servicio?->id,
                ];

                if ($registro->paciente_id) {
                    $cambios['diagnostico'] = $diagnostico;
                    $cambios['tratamiento'] = $tratamiento;

                    if (array_key_exists('observacion', $datos)) {
                        $cambios['observacion'] = $datos['observacion'];
                    }
                }

                $registro->update($cambios);

                $registro->load(['paciente', 'servicio']);

                app(
                    ActividadService::class
                )->crearDesdeCita(
                    $registro,
                    [
                        'actividad' => $datos['actividad']
                            ?? $servicio?->nombre
                            ?? 'Consulta médica',
                        'precio' => $precio,
                    ],
                    $user
                );

                $registro->load('actividad');

                $detalle = $registro->paciente
                    ? "Atendiste y completaste la cita médica del paciente {$registro->paciente->codigo_paciente}."
                    : "Atendiste y completaste la cita médica de {$registro->nombre_reserva}.";

                AuditoriaService::registrarAccion(
                    $user,
                    'agenda',
                    'completar_cita',
                    $detalle
                );

                return [
                    'estado' => 'completada',
                    'registro' => $registro,
                ];
            }
        );
    }

    public function cancelarCita(
        string $id,
        User $user
    ): array {
        return DB::transaction(
            function () use ($id, $user) {
                $registro = Agenda::find($id);

                if (!$registro) {
                    return [
                        'estado' => 'no_encontrado',
                        'registro' => null,
                    ];
                }

                if ($registro->tipo !== 'cita_medica') {
                    return [
                        'estado' => 'no_es_cita',
                        'registro' => $registro,
                    ];
                }

                if ($registro->estado === 'cancelada') {
                    return [
                        'estado' => 'ya_cancelada',
                        'registro' => $registro,
                    ];
                }

                if ($registro->estado === 'completada') {
                    return [
                        'estado' => 'completada',
                        'registro' => $registro,
                    ];
                }

                $registro->update([
                    'estado' => 'cancelada',
                ]);

                $registro->load('paciente');

                if ($registro->paciente) {
                    $detalle =
                        "Cancelaste una cita médica del paciente {$registro->paciente->codigo_paciente}.";
                } else {
                    $detalle =
                        "Cancelaste una cita médica de {$registro->nombre_reserva}.";
                }

                AuditoriaService::registrarAccion(
                    $user,
                    'agenda',
                    'cancelar_cita',
                    $detalle
                );

                return [
                    'estado' => 'cancelada',
                    'registro' => $registro,
                ];
            }
        );
    }

    /**
     * Recepción: registrar (o deshacer) la llegada del paciente al consultorio.
     */
    public function registrarLlegada(
        string $id,
        bool $presente,
        User $user
    ): array {
        return DB::transaction(
            function () use ($id, $presente, $user) {
                $registro = Agenda::query()->lockForUpdate()->find($id);

                if (!$registro) {
                    return ['estado' => 'no_encontrado', 'registro' => null];
                }

                if (
                    $registro->tipo !== 'cita_medica' ||
                    $registro->estado !== 'programada'
                ) {
                    return ['estado' => 'no_programada', 'registro' => $registro];
                }

                if (
                    $presente &&
                    $registro->fecha?->format('Y-m-d') !== now()->format('Y-m-d')
                ) {
                    return ['estado' => 'otro_dia', 'registro' => $registro];
                }

                if ($presente && $registro->llegada_en) {
                    return ['estado' => 'ya_registrada', 'registro' => $registro];
                }

                $registro->update([
                    'llegada_en' => $presente ? now() : null,
                ]);

                $registro->load(['paciente', 'servicio']);

                $quien = $registro->paciente
                    ? "del paciente {$registro->paciente->codigo_paciente}"
                    : "de {$registro->nombre_reserva}";

                AuditoriaService::registrarAccion(
                    $user,
                    'agenda',
                    $presente ? 'registrar_llegada' : 'deshacer_llegada',
                    $presente
                        ? "Registraste la llegada {$quien} a su cita."
                        : "Deshiciste el registro de llegada {$quien}."
                );

                return ['estado' => 'actualizada', 'registro' => $registro];
            }
        );
    }

    /**
     * Cerrar una cita a la que el paciente no se presentó.
     * Queda cancelada (libera el horario) con la marca de inasistencia.
     */
    public function marcarNoAsistio(
        string $id,
        User $user
    ): array {
        return DB::transaction(
            function () use ($id, $user) {
                $registro = Agenda::query()->lockForUpdate()->find($id);

                if (!$registro) {
                    return ['estado' => 'no_encontrado', 'registro' => null];
                }

                if (
                    $registro->tipo !== 'cita_medica' ||
                    $registro->estado !== 'programada'
                ) {
                    return ['estado' => 'no_programada', 'registro' => $registro];
                }

                if (!$this->yaInicio($registro)) {
                    return ['estado' => 'aun_no_inicia', 'registro' => $registro];
                }

                $registro->update([
                    'estado' => 'cancelada',
                    'no_asistio' => true,
                    'llegada_en' => null,
                ]);

                $registro->load(['paciente', 'servicio']);

                $quien = $registro->paciente
                    ? "El paciente {$registro->paciente->codigo_paciente}"
                    : $registro->nombre_reserva;

                AuditoriaService::registrarAccion(
                    $user,
                    'agenda',
                    'no_asistio',
                    "{$quien} no asistió a su cita médica."
                );

                return ['estado' => 'no_asistio', 'registro' => $registro];
            }
        );
    }

    public function completarCita(
        string $id,
        User $user,
        array $datos
    ): array {
        return DB::transaction(
            function () use ($id, $user, $datos) {
                $registro = Agenda::lockForUpdate()
                    ->find($id);

                if (!$registro) {
                    return [
                        'estado' => 'no_encontrado',
                        'registro' => null,
                    ];
                }

                if (
                    $registro->tipo !== 'cita_medica' ||
                    $registro->estado !== 'programada'
                ) {
                    return [
                        'estado' => 'no_programada',
                        'registro' => $registro,
                    ];
                }

                /*
                 * Para paciente registrado se requieren
                 * diagnóstico y tratamiento.
                 *
                 * La reserva solo registra actividad y precio.
                 */
                if (
                    $registro->paciente_id &&
                    (
                        !$registro->diagnostico ||
                        !$registro->tratamiento
                    )
                ) {
                    return [
                        'estado' => 'sin_datos_clinicos',
                        'registro' => $registro,
                    ];
                }

                $registro->update([
                    'estado' => 'completada',
                ]);

                $registro->load('paciente');

                app(
                    ActividadService::class
                )->crearDesdeCita(
                    $registro,
                    [
                        'actividad' =>
                            $datos['actividad']
                            ?? 'Consulta médica',
                        'precio' =>
                            $datos['precio'],
                    ],
                    $user
                );

                $registro->load('actividad');

                if ($registro->paciente) {
                    $detalle =
                        "Marcaste como completada la cita médica del paciente {$registro->paciente->codigo_paciente}.";
                } else {
                    $detalle =
                        "Marcaste como completada la cita médica de {$registro->nombre_reserva}.";
                }

                AuditoriaService::registrarAccion(
                    $user,
                    'agenda',
                    'completar_cita',
                    $detalle
                );

                return [
                    'estado' => 'completada',
                    'registro' => $registro,
                ];
            }
        );
    }

    public function misCitas(
        User $user
    ): array {
        if (!$user->paciente_id) {
            return [
                'estado' => 'sin_paciente',
                'citas' => [],
            ];
        }

        $citas = Agenda::where(
            'paciente_id',
            $user->paciente_id
        )
            ->where(
                'tipo',
                'cita_medica'
            )
            ->orderBy('fecha')
            ->orderBy('hora_inicio')
            ->get();

        return [
            'estado' => 'ok',
            'citas' => $citas,
        ];
    }

    private function citaDelPaciente(
        string $id,
        User $user
    ): ?Agenda {
        return Agenda::where('id', $id)
            ->where(
                'paciente_id',
                $user->paciente_id
            )
            ->where(
                'tipo',
                'cita_medica'
            )
            ->lockForUpdate()
            ->first();
    }

    private function yaInicio(
        Agenda $registro
    ): bool {
        if (
            !$registro->fecha ||
            !$registro->hora_inicio
        ) {
            return false;
        }

        $inicio = Carbon::parse(
            $registro->fecha->format('Y-m-d')
                . ' '
                . $registro->hora_inicio,
            config('app.timezone')
        );

        return $inicio->lessThanOrEqualTo(
            now()
        );
    }

    private function faltanMenosDe24Horas(
        Agenda $registro
    ): bool {
        if (
            !$registro->fecha ||
            !$registro->hora_inicio
        ) {
            return false;
        }

        $inicio = Carbon::parse(
            $registro->fecha->format('Y-m-d')
                . ' '
                . $registro->hora_inicio,
            config('app.timezone')
        );

        return now()->diffInMinutes($inicio, false) < 24 * 60;
    }

    public function cancelarMiCita(
        string $id,
        User $user
    ): array {
        if (!$user->paciente_id) {
            return [
                'estado' => 'sin_paciente',
                'registro' => null,
            ];
        }

        return DB::transaction(
            function () use ($id, $user) {
                $registro = $this->citaDelPaciente(
                    $id,
                    $user
                );

                if (!$registro) {
                    return [
                        'estado' => 'no_encontrado',
                        'registro' => null,
                    ];
                }

                if ($registro->estado === 'cancelada') {
                    return [
                        'estado' => 'ya_cancelada',
                        'registro' => $registro,
                    ];
                }

                if ($registro->estado === 'completada') {
                    return [
                        'estado' => 'completada',
                        'registro' => $registro,
                    ];
                }

                if ($this->yaInicio($registro)) {
                    return [
                        'estado' => 'ya_inicio',
                        'registro' => $registro,
                    ];
                }

                // Una cita programada solo se cancela con más de 24 horas de anticipación.
                // Una solicitud pendiente (sin fecha) se puede cancelar en cualquier momento.
                if (
                    $registro->estado === 'programada' &&
                    $this->faltanMenosDe24Horas($registro)
                ) {
                    return [
                        'estado' => 'menos_de_24_horas',
                        'registro' => $registro,
                    ];
                }

                $registro->update([
                    'estado' => 'cancelada',
                ]);

                AuditoriaService::registrarAccion(
                    $user,
                    'agenda',
                    'cancelar_cita_paciente',
                    'Cancelaste tu cita médica.'
                );

                return [
                    'estado' => 'cancelada',
                    'registro' => $registro->fresh(),
                ];
            }
        );
    }

    public function eliminar(
        string $id,
        User $user
    ): bool {
        return DB::transaction(
            function () use ($id, $user) {
                $registro = Agenda::with('paciente')
                    ->find($id);

                if (!$registro) {
                    return false;
                }

                if ($registro->tipo === 'personal') {
                    $detalle =
                        'Eliminaste una actividad personal de la agenda.';
                } elseif ($registro->paciente) {
                    $detalle =
                        "Eliminaste una cita médica del paciente {$registro->paciente->codigo_paciente}.";
                } else {
                    $detalle =
                        "Eliminaste una cita médica de {$registro->nombre_reserva}.";
                }

                $registro->delete();

                AuditoriaService::registrarAccion(
                    $user,
                    'agenda',
                    'eliminar',
                    $detalle
                );

                return true;
            }
        );
    }
}