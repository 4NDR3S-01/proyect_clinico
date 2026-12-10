<?php

namespace Tests\Feature;

use App\Models\Actividad;
use App\Models\Agenda;
use App\Models\CategoriaServicio;
use App\Models\Paciente;
use App\Models\ServicioConsultorio;
use App\Models\User;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

/**
 * Recepción: la asistente registra la llegada del paciente y las inasistencias.
 */
class RecepcionCitaTest extends TestCase
{
    private Paciente $paciente;

    private ServicioConsultorio $servicio;

    protected function setUp(): void
    {
        parent::setUp();

        foreach ([
            '0001_01_01_000000_create_users_table.php',
            '2026_09_25_012937_create_pacientes_table.php',
            '2026_09_25_163636_add_username_and_role_to_users_table.php',
            '2026_09_25_164339_add_paciente_id_to_users_table.php',
            '2026_10_02_043042_create_actividads_table.php',
            '2026_10_02_191138_create_agendas_table.php',
            '2026_10_03_030037_add_clinical_fields_to_agenda_table.php',
            '2026_10_03_191429_create_accion_registradas_table.php',
            '2026_10_03_050424_create_egresos_table.php',
            '2026_10_13_191421_create_categorias_servicios_table.php',
            '2026_10_13_191857_create_servicios_consultorio_table.php',
            '2026_10_29_000001_add_agenda_id_to_actividades_table.php',
            '2026_11_10_202239_add_nombre_reserva_to_agenda_table.php',
            '2026_11_10_205241_make_paciente_id_nullable_in_actividades_table.php',
            '2026_12_02_000001_create_notificaciones_table.php',
            '2026_12_02_204748_create_notificaciones_clinica_table.php',
            '2026_12_02_231655_create_cierres_caja_table.php',
            '2026_12_07_000001_add_servicio_id_to_agenda_table.php',
            '2026_12_08_000001_add_llegada_y_no_asistio_to_agenda_table.php',
        ] as $migration) {
            (require database_path('migrations/'.$migration))->up();
        }

        $this->paciente = Paciente::create([
            'codigo_paciente' => '001', 'nombres' => 'Paciente', 'cedula' => '1234567890',
        ]);

        $categoria = CategoriaServicio::create(['nombre' => 'Preventiva', 'activo' => true]);
        $this->servicio = ServicioConsultorio::create([
            'categoria_id' => $categoria->id, 'nombre' => 'Limpieza dental',
            'descripcion' => 'Profilaxis', 'precio' => 35, 'duracion_minutos' => 45, 'activo' => true,
        ]);

        Sanctum::actingAs(User::create([
            'name' => 'Asistente', 'email' => 'asistente@example.test',
            'password' => 'password-prueba', 'role' => 'asistente',
        ]));
    }

    private function cita(array $extra = []): Agenda
    {
        return Agenda::create(array_merge([
            'paciente_id' => $this->paciente->id,
            'fecha' => now()->format('Y-m-d'), 'hora_inicio' => '00:00', 'hora_fin' => '00:30',
            'tipo' => 'cita_medica', 'estado' => 'programada',
        ], $extra));
    }

    public function test_la_asistente_registra_la_llegada_del_paciente(): void
    {
        $cita = $this->cita();

        $this->putJson("/api/agenda/{$cita->id}/llegada")
            ->assertOk()
            ->assertJsonPath('data.estado', 'programada');

        $this->assertNotNull($cita->fresh()->llegada_en);

        $this->putJson("/api/agenda/{$cita->id}/llegada")->assertStatus(409);
    }

    public function test_la_recepcion_no_devuelve_datos_clinicos_a_la_asistente(): void
    {
        $cita = $this->cita(['observacion' => 'Nota de la doctora', 'diagnostico' => 'Caries']);

        $this->putJson("/api/agenda/{$cita->id}/llegada")
            ->assertOk()
            ->assertJsonPath('data.observacion', null)
            ->assertJsonPath('data.diagnostico', null);

        $this->assertSame('Caries', $cita->fresh()->diagnostico);
    }

    public function test_la_llegada_se_puede_deshacer(): void
    {
        $cita = $this->cita(['llegada_en' => now()]);

        $this->putJson("/api/agenda/{$cita->id}/llegada", ['presente' => false])->assertOk();

        $this->assertNull($cita->fresh()->llegada_en);
    }

    public function test_la_llegada_solo_se_registra_el_dia_de_la_cita(): void
    {
        $cita = $this->cita(['fecha' => now()->addDay()->format('Y-m-d')]);

        $this->putJson("/api/agenda/{$cita->id}/llegada")->assertStatus(409);

        $this->assertNull($cita->fresh()->llegada_en);
    }

    public function test_no_se_registra_llegada_en_una_cita_cancelada_o_completada(): void
    {
        foreach (['cancelada', 'completada'] as $estado) {
            $cita = $this->cita(['estado' => $estado, 'hora_inicio' => $estado === 'cancelada' ? '01:00' : '02:00', 'hora_fin' => $estado === 'cancelada' ? '01:30' : '02:30']);

            $this->putJson("/api/agenda/{$cita->id}/llegada")->assertStatus(409);
        }
    }

    public function test_la_inasistencia_cierra_la_cita_y_libera_el_horario(): void
    {
        $cita = $this->cita(['llegada_en' => null]);

        $this->putJson("/api/agenda/{$cita->id}/no-asistio")
            ->assertOk()
            ->assertJsonPath('data.estado', 'cancelada')
            ->assertJsonPath('data.no_asistio', true);

        $this->assertSame(0, Actividad::count());

        $this->putJson("/api/agenda/{$cita->id}/no-asistio")->assertStatus(409);
    }

    public function test_no_se_marca_inasistencia_antes_de_la_hora_de_la_cita(): void
    {
        $cita = $this->cita(['fecha' => now()->addDay()->format('Y-m-d')]);

        $this->putJson("/api/agenda/{$cita->id}/no-asistio")->assertStatus(409);

        $this->assertSame('programada', $cita->fresh()->estado);
    }

    public function test_reprogramar_a_otro_dia_borra_la_llegada(): void
    {
        $cita = $this->cita(['llegada_en' => now()]);
        $otroDia = now()->addWeekdays(3)->format('Y-m-d');

        $this->putJson("/api/agenda/{$cita->id}", [
            'fecha' => $otroDia, 'hora_inicio' => '10:00', 'hora_fin' => '10:30',
        ])->assertOk();

        $this->assertNull($cita->fresh()->llegada_en);
    }

    public function test_un_paciente_no_puede_usar_la_recepcion(): void
    {
        $cita = $this->cita();

        Sanctum::actingAs(User::create([
            'name' => 'Paciente', 'email' => 'paciente@example.test',
            'password' => 'password-prueba', 'role' => 'paciente',
        ]));

        $this->putJson("/api/agenda/{$cita->id}/llegada")->assertForbidden();
        $this->putJson("/api/agenda/{$cita->id}/no-asistio")->assertForbidden();
    }
}
