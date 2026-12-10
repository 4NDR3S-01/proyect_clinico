<?php

namespace Tests\Feature;

use App\Models\Agenda;
use App\Models\Paciente;
use App\Models\User;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

/**
 * Buscador al agendar una cita médica: pacientes registrados y reservas por separado.
 */
class BusquedaPacientesAgendaTest extends TestCase
{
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
            '2026_12_07_000001_add_servicio_id_to_agenda_table.php',
            '2026_12_08_000001_add_llegada_y_no_asistio_to_agenda_table.php',
        ] as $migration) {
            (require database_path('migrations/'.$migration))->up();
        }

        Paciente::create(['codigo_paciente' => '001', 'nombres' => 'Ana López', 'cedula' => '1234567890']);
        Paciente::create(['codigo_paciente' => '002', 'nombres' => 'Luis Mora', 'cedula' => '0987654321']);

        $this->reserva('María Pérez');
        $this->reserva('María Pérez');
        $this->reserva('Andrés Vera');
        // Nombre igual al de un paciente registrado: no se ofrece como reserva.
        $this->reserva('ana lópez');

        Sanctum::actingAs(User::create([
            'name' => 'Asistente', 'email' => 'asistente@example.test',
            'password' => 'password-prueba', 'role' => 'asistente',
        ]));
    }

    private function reserva(string $nombre): void
    {
        Agenda::create([
            'nombre_reserva' => $nombre,
            'fecha' => '2026-10-01', 'hora_inicio' => '09:00', 'hora_fin' => '09:30',
            'tipo' => 'cita_medica', 'estado' => 'programada',
        ]);
    }

    public function test_tipo_paciente_devuelve_solo_pacientes_registrados(): void
    {
        $data = $this->getJson('/api/pacientes?agenda=1&tipo=paciente')
            ->assertOk()
            ->json('data');

        $this->assertSame(['001', '002'], array_column($data, 'codigo_paciente'));
        $this->assertSame([true, true], array_column($data, 'registrado'));
    }

    public function test_tipo_paciente_busca_por_nombre_codigo_o_cedula(): void
    {
        $this->getJson('/api/pacientes?agenda=1&tipo=paciente&buscar=002')
            ->assertOk()
            ->assertJsonCount(1, 'data')
            ->assertJsonPath('data.0.nombres', 'Luis Mora');
    }

    public function test_tipo_reserva_devuelve_solo_nombres_de_reservas_sin_repetir(): void
    {
        $data = $this->getJson('/api/pacientes?agenda=1&tipo=reserva')
            ->assertOk()
            ->json('data');

        $this->assertSame(['Andrés Vera', 'María Pérez'], array_column($data, 'nombre_reserva'));
        $this->assertSame([false, false], array_column($data, 'registrado'));
    }

    public function test_tipo_reserva_filtra_por_nombre(): void
    {
        $this->getJson('/api/pacientes?agenda=1&tipo=reserva&buscar=mar')
            ->assertOk()
            ->assertJsonCount(1, 'data')
            ->assertJsonPath('data.0.nombre_reserva', 'María Pérez');
    }

    public function test_sin_tipo_devuelve_ambos_como_antes(): void
    {
        $this->getJson('/api/pacientes?agenda=1')
            ->assertOk()
            ->assertJsonCount(4, 'data');
    }

    public function test_tipo_invalido_responde_422(): void
    {
        $this->getJson('/api/pacientes?agenda=1&tipo=otro')
            ->assertStatus(422)
            ->assertJsonValidationErrors('tipo');
    }
}
