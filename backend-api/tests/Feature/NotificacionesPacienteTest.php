<?php

namespace Tests\Feature;

use App\Events\CitaCambioEstado;
use App\Listeners\NotificarPacienteCambioDeCita;
use App\Models\Agenda;
use App\Models\Notificacion;
use App\Models\Paciente;
use App\Models\User;
use Illuminate\Events\CallQueuedListener;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\Event;
use Illuminate\Support\Facades\Queue;
use Illuminate\Support\Str;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

/**
 * Práctica de arquitectura orientada a eventos: el consumidor que deja una
 * notificación al paciente cuando la clínica cambia su cita.
 */
class NotificacionesPacienteTest extends TestCase
{
    private Paciente $paciente;

    private User $pacienteUser;

    private User $doctora;

    protected function setUp(): void
    {
        parent::setUp();

        foreach ([
            '0001_01_01_000000_create_users_table.php',
            '0001_01_01_000002_create_jobs_table.php',
            '2026_09_25_012937_create_pacientes_table.php',
            '2026_09_25_163636_add_username_and_role_to_users_table.php',
            '2026_09_25_164339_add_paciente_id_to_users_table.php',
            '2026_09_30_034413_add_activo_to_users_table.php',
            '2026_10_02_191138_create_agendas_table.php',
            '2026_10_03_030037_add_clinical_fields_to_agenda_table.php',
            '2026_10_13_191421_create_categorias_servicios_table.php',
            '2026_10_13_191857_create_servicios_consultorio_table.php',
            '2026_12_07_000001_add_servicio_id_to_agenda_table.php',
            '2026_10_03_191429_create_accion_registradas_table.php',
            '2026_11_10_202239_add_nombre_reserva_to_agenda_table.php',
            '2026_12_02_000001_create_notificaciones_table.php',
            '2026_12_02_204748_create_notificaciones_clinica_table.php',
            '2026_12_02_231655_create_cierres_caja_table.php',
        ] as $migration) {
            (require database_path('migrations/'.$migration))->up();
        }

        config(['app.timezone' => 'America/Guayaquil', 'app.instancia' => 'backend-prueba']);
        Carbon::setTestNow(Carbon::parse('2026-10-18 09:00', 'America/Guayaquil'));

        $this->paciente = Paciente::create([
            'codigo_paciente' => '001', 'nombres' => 'Ana Pérez', 'cedula' => '1234567890',
        ]);
        $this->pacienteUser = User::create([
            'name' => 'Ana', 'email' => 'paciente@example.test', 'password' => 'password-prueba',
            'role' => 'paciente', 'paciente_id' => $this->paciente->id, 'activo' => true,
        ]);
        $this->doctora = User::create([
            'name' => 'Doctora', 'email' => 'doctora@example.test', 'password' => 'password-prueba',
            'role' => 'doctora', 'activo' => true,
        ]);
    }

    protected function tearDown(): void
    {
        Carbon::setTestNow();

        parent::tearDown();
    }

    /** Crea la cita sin publicar eventos: es el "estado anterior" de cada prueba. */
    private function cita(string $estado, ?string $fecha = '2026-10-20', ?string $hora = '10:00'): Agenda
    {
        return Agenda::withoutEvents(fn () => Agenda::create([
            'paciente_id' => $this->paciente->id, 'tipo' => 'cita_medica', 'estado' => $estado,
            'fecha' => $fecha, 'hora_inicio' => $hora, 'hora_fin' => $hora ? '11:00' : null,
            'descripcion' => 'Limpieza',
        ]));
    }

    private function notificacion(Paciente $paciente, ?string $leidaEn = null): Notificacion
    {
        return Notificacion::create([
            'paciente_id' => $paciente->id, 'evento_id' => (string) Str::uuid(), 'tipo' => 'cancelada',
            'titulo' => 'Cita cancelada', 'mensaje' => 'Tu cita fue cancelada.', 'leida_en' => $leidaEn,
        ]);
    }

    public function test_the_event_contract_carries_the_previous_state_and_the_actor(): void
    {
        $solicitud = $this->cita('pendiente', null, null);
        Event::fake([CitaCambioEstado::class]);

        Sanctum::actingAs($this->doctora);
        $this->putJson("/api/agenda/solicitud/{$solicitud->id}/programar", [
            'fecha' => '2026-10-21', 'hora_inicio' => '09:00', 'hora_fin' => '10:00',
        ])->assertOk();

        Event::assertDispatched(CitaCambioEstado::class, function (CitaCambioEstado $e) use ($solicitud) {
            $contrato = $e->aArreglo();

            return $contrato['tipo'] === 'programada'
                && $contrato['cita_id'] === $solicitud->id
                && $contrato['estado_anterior'] === 'pendiente'
                && $contrato['estado'] === 'programada'
                && $contrato['actor'] === 'doctora'
                && $contrato['fecha'] === '2026-10-21'
                && $contrato['hora_inicio'] === '09:00';
        });
    }

    public function test_the_notification_subscriber_is_registered(): void
    {
        Event::fake();

        Event::assertListening(CitaCambioEstado::class, NotificarPacienteCambioDeCita::class);
    }

    public function test_the_notification_subscriber_runs_through_the_queue(): void
    {
        Queue::fake();

        Agenda::create([
            'paciente_id' => $this->paciente->id, 'tipo' => 'cita_medica', 'estado' => 'pendiente',
            'descripcion' => 'Limpieza',
        ]);

        Queue::assertPushedOn('eventos', CallQueuedListener::class,
            fn ($job) => $job->class === NotificarPacienteCambioDeCita::class);
    }

    public function test_doctor_programming_a_request_notifies_the_patient(): void
    {
        $solicitud = $this->cita('pendiente', null, null);
        $this->assertSame(0, Notificacion::count());

        Sanctum::actingAs($this->doctora);
        $this->putJson("/api/agenda/solicitud/{$solicitud->id}/programar", [
            'fecha' => '2026-10-21', 'hora_inicio' => '09:00', 'hora_fin' => '10:00',
        ])->assertOk();

        $notificacion = Notificacion::sole();
        $this->assertSame($this->paciente->id, $notificacion->paciente_id);
        $this->assertSame($solicitud->id, $notificacion->cita_id);
        $this->assertSame('programada', $notificacion->tipo);
        $this->assertSame('Cita confirmada', $notificacion->titulo);
        $this->assertSame(
            'Tu solicitud de cita fue aceptada. Tu cita es el 21/10/2026 a las 09:00.',
            $notificacion->mensaje
        );
        $this->assertNull($notificacion->leida_en);
    }

    public function test_doctor_cancelling_an_appointment_notifies_the_patient(): void
    {
        $cita = $this->cita('programada');

        Sanctum::actingAs($this->doctora);
        $cita->update(['estado' => 'cancelada']);

        $notificacion = Notificacion::sole();
        $this->assertSame('cancelada', $notificacion->tipo);
        $this->assertSame('Tu cita del 20/10/2026 a las 10:00 fue cancelada.', $notificacion->mensaje);
    }

    public function test_the_patient_own_actions_do_not_notify_the_patient(): void
    {
        Sanctum::actingAs($this->pacienteUser);

        $this->postJson('/api/agenda/solicitar-cita')->assertCreated();

        $programada = $this->cita('programada', '2026-10-22');
        $this->putJson("/api/agenda/mis-citas/{$programada->id}/cancelar")->assertOk();

        $this->assertSame(0, Notificacion::count());
    }

    public function test_processing_the_same_event_twice_creates_a_single_notification(): void
    {
        $cita = $this->cita('cancelada')->load('paciente');
        $evento = CitaCambioEstado::desdeCita($cita, 'cancelada', 'programada', 'doctora');
        $consumidor = new NotificarPacienteCambioDeCita;

        $consumidor->handle($evento);
        $consumidor->handle($evento);

        $this->assertSame(1, Notificacion::where('evento_id', $evento->eventoId)->count());
    }

    public function test_patient_lists_only_their_own_notifications(): void
    {
        $otroPaciente = Paciente::create([
            'codigo_paciente' => '002', 'nombres' => 'Luis Mora', 'cedula' => '0987654321',
        ]);
        $propia = $this->notificacion($this->paciente);
        $this->notificacion($this->paciente, now()->toDateTimeString());
        $this->notificacion($otroPaciente);

        Sanctum::actingAs($this->pacienteUser);

        $this->getJson('/api/paciente/notificaciones')
            ->assertOk()
            ->assertJsonCount(2, 'data')
            ->assertJsonPath('no_leidas', 1)
            ->assertJsonFragment(['id' => $propia->id]);
    }

    public function test_patient_marks_only_their_own_notification_as_read(): void
    {
        $otroPaciente = Paciente::create([
            'codigo_paciente' => '002', 'nombres' => 'Luis Mora', 'cedula' => '0987654321',
        ]);
        $propia = $this->notificacion($this->paciente);
        $ajena = $this->notificacion($otroPaciente);

        Sanctum::actingAs($this->pacienteUser);

        $this->putJson("/api/paciente/notificaciones/{$ajena->id}/leida")->assertNotFound();
        $this->putJson('/api/paciente/notificaciones/no-es-un-uuid/leida')->assertNotFound();
        $this->putJson("/api/paciente/notificaciones/{$propia->id}/leida")->assertOk();

        $this->assertNotNull($propia->fresh()->leida_en);
        $this->assertNull($ajena->fresh()->leida_en);
        $this->getJson('/api/paciente/notificaciones')->assertOk()->assertJsonPath('no_leidas', 0);
    }

    public function test_staff_cannot_read_patient_notifications(): void
    {
        Sanctum::actingAs($this->doctora);

        $this->getJson('/api/paciente/notificaciones')->assertForbidden();
    }
}
