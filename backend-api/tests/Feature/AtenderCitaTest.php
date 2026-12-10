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
 * Atender una cita en un solo paso: datos clínicos, completar y cobro,
 * tomando la actividad y el precio del catálogo de servicios.
 */
class AtenderCitaTest extends TestCase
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
            'name' => 'Doctora', 'email' => 'doctora@example.test',
            'password' => 'password-prueba', 'role' => 'doctora',
        ]));
    }

    private function cita(array $extra = []): Agenda
    {
        return Agenda::create(array_merge([
            'paciente_id' => $this->paciente->id,
            'fecha' => '2026-10-20', 'hora_inicio' => '10:00', 'hora_fin' => '10:45',
            'tipo' => 'cita_medica', 'estado' => 'programada',
        ], $extra));
    }

    public function test_atiende_la_cita_en_un_paso_con_el_precio_del_catalogo(): void
    {
        $cita = $this->cita(['servicio_id' => $this->servicio->id]);

        $this->putJson("/api/agenda/{$cita->id}/atender", [
            'diagnostico' => 'Placa bacteriana', 'tratamiento' => 'Profilaxis completa',
        ])->assertOk()->assertJsonPath('data.estado', 'completada');

        $cita->refresh();
        $this->assertSame('Placa bacteriana', $cita->diagnostico);
        $this->assertSame('Profilaxis completa', $cita->tratamiento);

        $actividad = Actividad::where('agenda_id', $cita->id)->firstOrFail();
        $this->assertSame('Limpieza dental', $actividad->actividad);
        $this->assertSame('35.00', $actividad->precio);
        $this->assertSame($this->paciente->id, $actividad->paciente_id);
    }

    public function test_la_doctora_puede_cambiar_servicio_actividad_y_precio_al_atender(): void
    {
        $cita = $this->cita();

        $this->putJson("/api/agenda/{$cita->id}/atender", [
            'diagnostico' => 'Caries', 'tratamiento' => 'Resina',
            'servicio_id' => $this->servicio->id, 'actividad' => 'Resina simple', 'precio' => 50.5,
        ])->assertOk();

        $actividad = Actividad::where('agenda_id', $cita->id)->firstOrFail();
        $this->assertSame('Resina simple', $actividad->actividad);
        $this->assertSame('50.50', $actividad->precio);
        $this->assertSame($this->servicio->id, $cita->refresh()->servicio_id);
    }

    public function test_sin_diagnostico_no_completa_ni_cobra(): void
    {
        $cita = $this->cita(['servicio_id' => $this->servicio->id]);

        $this->putJson("/api/agenda/{$cita->id}/atender", ['tratamiento' => 'Resina'])
            ->assertStatus(422);

        $this->assertSame('programada', $cita->refresh()->estado);
        $this->assertSame(0, Actividad::count());
    }

    public function test_sin_servicio_ni_precio_pide_el_precio(): void
    {
        $cita = $this->cita();

        $this->putJson("/api/agenda/{$cita->id}/atender", [
            'diagnostico' => 'Caries', 'tratamiento' => 'Resina',
        ])->assertStatus(422);

        $this->assertSame('programada', $cita->refresh()->estado);
        $this->assertSame(0, Actividad::count());
    }

    public function test_la_reserva_sin_paciente_solo_registra_actividad_y_precio(): void
    {
        $cita = $this->cita([
            'paciente_id' => null, 'nombre_reserva' => 'Visitante',
            'servicio_id' => $this->servicio->id,
        ]);

        $this->putJson("/api/agenda/{$cita->id}/atender", ['diagnostico' => 'No aplica'])
            ->assertOk();

        $cita->refresh();
        $this->assertSame('completada', $cita->estado);
        $this->assertNull($cita->diagnostico);
        $this->assertSame('35.00', Actividad::where('agenda_id', $cita->id)->value('precio'));
    }

    public function test_una_cita_ya_completada_no_se_atiende_dos_veces(): void
    {
        $cita = $this->cita(['servicio_id' => $this->servicio->id]);
        $datos = ['diagnostico' => 'Caries', 'tratamiento' => 'Resina'];

        $this->putJson("/api/agenda/{$cita->id}/atender", $datos)->assertOk();
        $this->putJson("/api/agenda/{$cita->id}/atender", $datos)->assertStatus(409);

        $this->assertSame(1, Actividad::count());
    }

    public function test_la_asistente_no_puede_atender_pero_si_ver_el_catalogo_activo(): void
    {
        $cita = $this->cita(['servicio_id' => $this->servicio->id]);

        Sanctum::actingAs(User::create([
            'name' => 'Asistente', 'email' => 'asistente@example.test',
            'password' => 'password-prueba', 'role' => 'asistente',
        ]));

        $this->putJson("/api/agenda/{$cita->id}/atender", [
            'diagnostico' => 'Caries', 'tratamiento' => 'Resina',
        ])->assertForbidden();

        $this->getJson('/api/servicios-consultorio/activos')
            ->assertOk()->assertJsonPath('data.0.nombre', 'Limpieza dental');
    }

    public function test_la_cita_se_agenda_con_un_servicio_del_catalogo(): void
    {
        $this->travelTo('2026-10-19 09:00');

        $this->postJson('/api/agenda/cita-medica', [
            'codigo_paciente' => '001', 'fecha' => '2026-10-20',
            'hora_inicio' => '11:00', 'hora_fin' => '11:45',
            'servicio_id' => $this->servicio->id,
        ])->assertCreated()->assertJsonPath('data.servicio.nombre', 'Limpieza dental');
    }
}
