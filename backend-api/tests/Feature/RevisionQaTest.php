<?php

namespace Tests\Feature;

use App\Models\Agenda;
use App\Models\Paciente;
use App\Models\User;
use Database\Seeders\UserSeeder;
use Illuminate\Support\Facades\DB;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

/**
 * Pruebas de la revisión QA (diciembre 2026): cada caso reproduce un fallo
 * encontrado en el backend y comprueba su corrección.
 */
class RevisionQaTest extends TestCase
{
    private User $doctora;

    private User $asistente;

    private Paciente $paciente;

    protected function setUp(): void
    {
        parent::setUp();

        config(['database.default' => 'sqlite', 'database.connections.sqlite.database' => ':memory:']);
        DB::purge('sqlite');

        // Reloj fijo: las citas de prueba quedan en el futuro dentro del horario de atención.
        $this->travelTo(now(config('app.timezone'))->setDate(2026, 10, 1)->setTime(8, 0));

        foreach ([
            '0001_01_01_000000_create_users_table.php',
            '2026_09_19_182046_create_personal_access_tokens_table.php',
            '2026_09_25_012937_create_pacientes_table.php',
            '2026_09_25_163636_add_username_and_role_to_users_table.php',
            '2026_09_25_164339_add_paciente_id_to_users_table.php',
            '2026_09_30_034413_add_activo_to_users_table.php',
            '2026_10_02_043042_create_actividads_table.php',
            '2026_10_02_191138_create_agendas_table.php',
            '2026_10_03_030037_add_clinical_fields_to_agenda_table.php',
            '2026_10_03_050424_create_egresos_table.php',
            '2026_10_03_191429_create_accion_registradas_table.php',
            '2026_10_03_191440_create_sesion_registradas_table.php',
            '2026_10_29_000001_add_agenda_id_to_actividades_table.php',
            '2026_11_06_010731_create_email_verification_codes_table.php',
            '2026_11_10_202239_add_nombre_reserva_to_agenda_table.php',
            '2026_12_02_000001_create_notificaciones_table.php',
            '2026_12_02_204748_create_notificaciones_clinica_table.php',
            '2026_12_02_231655_create_cierres_caja_table.php',
        ] as $migration) {
            (require database_path('migrations/'.$migration))->up();
        }

        $this->doctora = User::create([
            'name' => 'Doctora', 'email' => 'doctora@example.test', 'username' => 'doctora',
            'password' => 'password-doctora', 'role' => 'doctora', 'activo' => true,
        ]);
        $this->asistente = User::create([
            'name' => 'Asistente', 'email' => 'asistente@example.test', 'username' => 'asistente',
            'password' => 'password-asistente', 'role' => 'asistente', 'activo' => true,
        ]);
        $this->paciente = Paciente::create([
            'codigo_paciente' => '001', 'nombres' => 'Paciente Real', 'cedula' => '1312345678',
            'fecha_nacimiento' => '1990-05-01',
        ]);
    }

    // --- Login del personal --------------------------------------------------

    public function test_staff_accounts_log_in_without_the_patient_email_verification(): void
    {
        // Ni la doctora ni la asistente tienen email_verified_at (como en un despliegue nuevo).
        $this->postJson('/api/auth/login', ['username' => 'doctora', 'password' => 'password-doctora'])
            ->assertOk()->assertJsonPath('user.role', 'doctora');

        $this->postJson('/api/auth/login', ['username' => 'asistente', 'password' => 'password-asistente'])
            ->assertOk()->assertJsonPath('user.role', 'asistente');
    }

    public function test_unverified_patient_is_still_asked_to_verify_the_email(): void
    {
        User::create([
            'name' => 'Paciente', 'email' => 'paciente@example.test', 'username' => '1312345678',
            'password' => 'password-paciente', 'role' => 'paciente', 'activo' => true,
            'paciente_id' => $this->paciente->id,
        ]);

        $this->postJson('/api/auth/login', ['username' => '1312345678', 'password' => 'password-paciente'])
            ->assertUnprocessable()
            ->assertJsonPath('errors.requires_verification.0', true);
    }

    public function test_login_returns_the_token_expiry(): void
    {
        config(['sanctum.expiration' => 720]);

        $respuesta = $this->postJson('/api/auth/login', ['username' => 'doctora', 'password' => 'password-doctora'])
            ->assertOk();

        $this->assertSame(
            now()->addMinutes(720)->toIso8601String(),
            $respuesta->json('expires_at')
        );
    }

    public function test_seeder_creates_a_doctora_that_can_log_in(): void
    {
        $this->doctora->delete();
        $anterior = $_SERVER['DOCTORA_PASSWORD'] ?? null;
        $_SERVER['DOCTORA_PASSWORD'] = 'password-sembrada';

        try {
            (new UserSeeder())->run();
        } finally {
            if ($anterior === null) {
                unset($_SERVER['DOCTORA_PASSWORD']);
            } else {
                $_SERVER['DOCTORA_PASSWORD'] = $anterior;
            }
        }

        $this->assertNotNull(User::where('username', 'doctora')->value('email_verified_at'));
        $this->postJson('/api/auth/login', ['username' => 'doctora', 'password' => 'password-sembrada'])
            ->assertOk();
    }

    public function test_assistant_created_by_the_doctora_can_log_in(): void
    {
        Sanctum::actingAs($this->doctora);

        $this->postJson('/api/usuarios/asistentes', [
            'name' => 'Nueva asistente', 'email' => 'nueva@example.test',
            'username' => 'nueva', 'password' => 'password-nueva',
        ])->assertCreated();

        $this->assertNotNull(User::where('username', 'nueva')->value('email_verified_at'));
    }

    // --- Agenda: eventos personales y datos clínicos (H-1 y H-2) -------------

    private function personal(): Agenda
    {
        return Agenda::create([
            'tipo' => 'personal', 'fecha' => '2026-10-05', 'hora_inicio' => '09:00',
            'hora_fin' => '10:00', 'descripcion' => 'Cita privada de la doctora',
        ]);
    }

    private function cita(array $datos = []): Agenda
    {
        return Agenda::create(array_merge([
            'paciente_id' => $this->paciente->id, 'tipo' => 'cita_medica', 'estado' => 'programada',
            'fecha' => '2026-10-06', 'hora_inicio' => '10:00', 'hora_fin' => '11:00',
            'diagnostico' => 'Caries', 'tratamiento' => 'Resina', 'observacion' => 'Sensibilidad',
        ], $datos));
    }

    public function test_assistant_cannot_edit_or_read_personal_events_through_put(): void
    {
        $evento = $this->personal();
        Sanctum::actingAs($this->asistente);

        // Antes devolvía 200 con la descripción real.
        $this->putJson("/api/agenda/{$evento->id}", [])
            ->assertForbidden()
            ->assertJsonMissing(['descripcion' => 'Cita privada de la doctora']);

        $this->putJson("/api/agenda/{$evento->id}", ['descripcion' => 'Cambiado', 'hora_inicio' => '08:00'])
            ->assertForbidden();

        $evento->refresh();
        $this->assertSame('Cita privada de la doctora', $evento->descripcion);
        $this->assertSame('09:00', substr($evento->hora_inicio, 0, 5));
    }

    public function test_doctora_still_edits_her_personal_events(): void
    {
        $evento = $this->personal();
        Sanctum::actingAs($this->doctora);

        $this->putJson("/api/agenda/{$evento->id}", ['descripcion' => 'Congreso'])
            ->assertOk()->assertJsonPath('data.descripcion', 'Congreso');
    }

    public function test_assistant_receives_appointments_without_clinical_data(): void
    {
        $cita = $this->cita();
        $evento = $this->personal();
        Sanctum::actingAs($this->asistente);

        $lista = $this->getJson('/api/agenda?mes=10&anio=2026')->assertOk()->json('data');
        $porId = collect($lista)->keyBy('id');

        foreach (['diagnostico', 'tratamiento', 'observacion'] as $campo) {
            // La clave sigue presente (mismo contrato) pero sin contenido.
            $this->assertArrayHasKey($campo, $porId[$cita->id]);
            $this->assertNull($porId[$cita->id][$campo]);
        }
        $this->assertSame('Ocupado', $porId[$evento->id]['descripcion']);

        $this->getJson("/api/agenda/{$cita->id}")->assertOk()
            ->assertJsonPath('data.diagnostico', null)
            ->assertJsonPath('data.tratamiento', null);

        // Reprogramar tampoco devuelve los datos clínicos.
        $this->putJson("/api/agenda/{$cita->id}", ['hora_inicio' => '11:00', 'hora_fin' => '12:00'])
            ->assertOk()->assertJsonPath('data.diagnostico', null);

        // Nada se borró en la base.
        $this->assertSame('Caries', $cita->fresh()->diagnostico);
    }

    public function test_doctora_receives_appointments_with_clinical_data(): void
    {
        $cita = $this->cita();
        Sanctum::actingAs($this->doctora);

        $this->getJson("/api/agenda/{$cita->id}")->assertOk()
            ->assertJsonPath('data.diagnostico', 'Caries')
            ->assertJsonPath('data.observacion', 'Sensibilidad');
    }

    // --- Agenda: filtros y reenvío del mismo horario --------------------------

    public function test_invalid_agenda_filters_return_422_instead_of_a_sql_error(): void
    {
        Sanctum::actingAs($this->doctora);

        foreach ([
            'fecha=no-es-fecha' => 'fecha',
            'mes=13&anio=2026' => 'mes',
            'mes=10&anio=abc' => 'anio',
            'tipo=otro' => 'tipo',
            'estado=borrada' => 'estado',
        ] as $query => $campo) {
            $this->getJson("/api/agenda?{$query}")
                ->assertUnprocessable()
                ->assertJsonValidationErrors($campo);
        }

        $this->getJson('/api/agenda?fecha=2026-10-06&tipo=cita_medica&estado=programada')->assertOk();
    }

    public function test_resending_the_same_schedule_of_a_past_appointment_only_updates_the_description(): void
    {
        $cita = $this->cita(['estado' => 'completada', 'fecha' => '2026-09-01']);
        Sanctum::actingAs($this->doctora);

        // Mismo horario guardado (un 1 de septiembre ya pasado) y nueva descripción.
        $this->putJson("/api/agenda/{$cita->id}", [
            'fecha' => '2026-09-01', 'hora_inicio' => '10:00', 'hora_fin' => '11:00',
            'descripcion' => 'Control anual',
        ])->assertOk()->assertJsonPath('data.descripcion', 'Control anual');
    }

    // --- Registro de pacientes con un expediente existente -------------------

    private function registro(array $datos = []): array
    {
        return array_merge([
            'nombres' => 'Quien se registra', 'cedula' => '1312345678',
            'email' => 'registro@example.test', 'telefono' => '0999999999',
            'direccion' => 'Manta', 'fecha_nacimiento' => '1990-05-01',
            'password' => 'password-registro', 'password_confirmation' => 'password-registro',
        ], $datos);
    }

    public function test_someone_with_another_persons_id_cannot_take_over_the_clinical_record(): void
    {
        $this->postJson('/api/auth/register-paciente', $this->registro(['fecha_nacimiento' => '2000-01-01']))
            ->assertUnprocessable()
            ->assertJsonValidationErrors('fecha_nacimiento');

        $this->assertDatabaseMissing('users', ['email' => 'registro@example.test']);
    }

    public function test_the_real_patient_links_the_existing_record_with_the_matching_birth_date(): void
    {
        $this->postJson('/api/auth/register-paciente', $this->registro())
            ->assertCreated()
            ->assertJsonPath('user.paciente_id', $this->paciente->id)
            ->assertJsonPath('user.codigo_paciente', '001');
    }

    public function test_a_record_without_birth_date_is_not_linked_automatically(): void
    {
        $this->paciente->update(['fecha_nacimiento' => null]);

        $this->postJson('/api/auth/register-paciente', $this->registro())
            ->assertUnprocessable()
            ->assertJsonValidationErrors('fecha_nacimiento');

        $this->assertSame(0, User::where('role', 'paciente')->count());
    }
}
