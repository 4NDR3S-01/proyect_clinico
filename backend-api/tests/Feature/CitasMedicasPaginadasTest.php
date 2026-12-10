<?php

namespace Tests\Feature;

use App\Models\Agenda;
use App\Models\Paciente;
use App\Models\User;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

/**
 * Pantalla de citas médicas: listado paginado por vista (por atender,
 * completadas y canceladas), ordenado por horario y con contadores.
 */
class CitasMedicasPaginadasTest extends TestCase
{
    private Paciente $paciente;

    private const URL = '/api/agenda/citas-medicas?mes=10&anio=2026';

    protected function setUp(): void
    {
        parent::setUp();

        foreach ([
            '0001_01_01_000000_create_users_table.php',
            '2026_09_25_012937_create_pacientes_table.php',
            '2026_09_25_163636_add_username_and_role_to_users_table.php',
            '2026_09_25_164339_add_paciente_id_to_users_table.php',
            '2026_10_02_191138_create_agendas_table.php',
            '2026_10_03_030037_add_clinical_fields_to_agenda_table.php',
            '2026_10_13_191421_create_categorias_servicios_table.php',
            '2026_10_13_191857_create_servicios_consultorio_table.php',
            '2026_11_10_202239_add_nombre_reserva_to_agenda_table.php',
            '2026_12_02_000001_create_notificaciones_table.php',
            '2026_12_02_204748_create_notificaciones_clinica_table.php',
            '2026_12_07_000001_add_servicio_id_to_agenda_table.php',
            '2026_12_08_000001_add_llegada_y_no_asistio_to_agenda_table.php',
        ] as $migration) {
            (require database_path('migrations/'.$migration))->up();
        }

        $this->paciente = Paciente::create([
            'codigo_paciente' => '001', 'nombres' => 'Ana López', 'cedula' => '1234567890',
        ]);

        $this->actuarComo('doctora');
    }

    private function actuarComo(string $rol): void
    {
        Sanctum::actingAs(User::create([
            'name' => ucfirst($rol), 'email' => "{$rol}".uniqid().'@example.test',
            'password' => 'password-prueba', 'role' => $rol,
        ]));
    }

    private function cita(string $fecha, string $inicio, string $fin, string $estado = 'programada', array $extra = []): Agenda
    {
        return Agenda::create(array_merge([
            'paciente_id' => $this->paciente->id,
            'fecha' => $fecha, 'hora_inicio' => $inicio, 'hora_fin' => $fin,
            'tipo' => 'cita_medica', 'estado' => $estado,
        ], $extra));
    }

    public function test_por_atender_ordena_por_fecha_y_hora_sin_importar_el_registro(): void
    {
        // Se registran en desorden: primero la de 11:30, luego la de 9:00 y una del día siguiente.
        $this->cita('2026-10-05', '11:30', '12:00');
        $this->cita('2026-10-06', '08:00', '08:30');
        $this->cita('2026-10-05', '09:00', '11:00');

        $data = $this->getJson(self::URL)->assertOk()->json('data');

        $this->assertSame(
            ['2026-10-05 09:00', '2026-10-05 11:30', '2026-10-06 08:00'],
            array_map(fn ($cita) => substr($cita['fecha'], 0, 10).' '.substr($cita['hora_inicio'], 0, 5), $data)
        );
    }

    public function test_las_completadas_y_canceladas_salen_de_por_atender_y_tienen_su_vista(): void
    {
        $this->cita('2026-10-05', '09:00', '10:00');
        $this->cita('2026-10-05', '10:00', '11:00', 'completada');
        $this->cita('2026-10-07', '10:00', '11:00', 'completada');
        $this->cita('2026-10-06', '10:00', '11:00', 'cancelada');
        // Solicitud pendiente (sin fecha) y evento personal: no forman parte de esta lista.
        Agenda::create(['paciente_id' => $this->paciente->id, 'tipo' => 'cita_medica', 'estado' => 'pendiente']);
        Agenda::create(['fecha' => '2026-10-05', 'hora_inicio' => '13:00', 'hora_fin' => '14:00', 'tipo' => 'personal', 'descripcion' => 'Reunión']);

        $this->getJson(self::URL)
            ->assertOk()
            ->assertJsonCount(1, 'data')
            ->assertJsonPath('data.0.estado', 'programada')
            ->assertJsonPath('conteos', ['por_atender' => 1, 'completada' => 2, 'cancelada' => 1])
            ->assertJsonPath('dias', ['2026-10-05', '2026-10-06', '2026-10-07']);

        // Completadas: de la más reciente a la más antigua.
        $completadas = $this->getJson(self::URL.'&vista=completada')->assertOk()->json('data');
        $this->assertSame(['2026-10-07', '2026-10-05'], array_map(fn ($cita) => substr($cita['fecha'], 0, 10), $completadas));

        $this->getJson(self::URL.'&vista=cancelada')
            ->assertOk()
            ->assertJsonCount(1, 'data')
            ->assertJsonPath('data.0.estado', 'cancelada');

        // No se borra nada de la base.
        $this->assertSame(6, Agenda::count());
    }

    public function test_pagina_de_veinte_en_veinte(): void
    {
        for ($i = 0; $i < 25; $i++) {
            $dia = str_pad((string) (1 + intdiv($i, 8)), 2, '0', STR_PAD_LEFT);
            $hora = str_pad((string) (8 + $i % 8), 2, '0', STR_PAD_LEFT);
            $this->cita("2026-10-{$dia}", "{$hora}:00", "{$hora}:30");
        }

        $this->getJson(self::URL)
            ->assertOk()
            ->assertJsonCount(20, 'data')
            ->assertJsonPath('current_page', 1)
            ->assertJsonPath('last_page', 2)
            ->assertJsonPath('per_page', 20)
            ->assertJsonPath('total', 25);

        $this->getJson(self::URL.'&page=2')
            ->assertOk()
            ->assertJsonCount(5, 'data')
            ->assertJsonPath('current_page', 2);
    }

    public function test_filtra_por_dia_y_por_paciente_o_reserva(): void
    {
        $this->cita('2026-10-05', '09:00', '10:00');
        $this->cita('2026-10-06', '09:00', '10:00', 'programada', ['paciente_id' => null, 'nombre_reserva' => 'María Pérez']);

        $this->getJson(self::URL.'&fecha=2026-10-06')
            ->assertOk()
            ->assertJsonCount(1, 'data')
            ->assertJsonPath('data.0.nombre_reserva', 'María Pérez')
            ->assertJsonPath('conteos.por_atender', 1);

        $this->getJson(self::URL.'&buscar=001')
            ->assertOk()
            ->assertJsonCount(1, 'data')
            ->assertJsonPath('data.0.paciente.nombres', 'Ana López');

        $this->getJson(self::URL.'&buscar=maría')
            ->assertOk()
            ->assertJsonCount(1, 'data')
            ->assertJsonPath('data.0.nombre_reserva', 'María Pérez');
    }

    public function test_la_asistente_no_recibe_datos_clinicos(): void
    {
        $this->cita('2026-10-05', '09:00', '10:00', 'completada', ['diagnostico' => 'Caries', 'tratamiento' => 'Resina']);
        $this->actuarComo('asistente');

        $this->getJson(self::URL.'&vista=completada')
            ->assertOk()
            ->assertJsonPath('data.0.diagnostico', null)
            ->assertJsonPath('data.0.tratamiento', null);
    }

    public function test_el_paciente_no_puede_usar_el_listado(): void
    {
        $this->actuarComo('paciente');

        $this->getJson(self::URL)->assertForbidden();
    }

    public function test_una_vista_invalida_responde_422(): void
    {
        $this->getJson(self::URL.'&vista=todas')
            ->assertStatus(422)
            ->assertJsonValidationErrors('vista');
    }
}
