<?php

namespace Tests\Feature;

use App\Http\Requests\Auth\RegisterPacienteRequest;
use App\Http\Requests\Paciente\StorePacienteRequest;
use App\Models\Paciente;
use App\Models\User;
use App\Support\DatosPersona;
use Illuminate\Support\Facades\Validator;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

/**
 * Cédula y teléfono de 10 dígitos; nombres de 3 a 100 caracteres guardados como "Juan Mero".
 */
class ValidacionDatosPersonaTest extends TestCase
{
    protected function setUp(): void
    {
        parent::setUp();

        foreach ([
            '0001_01_01_000000_create_users_table.php',
            '2026_09_25_012937_create_pacientes_table.php',
            '2026_09_25_163636_add_username_and_role_to_users_table.php',
            '2026_09_25_164339_add_paciente_id_to_users_table.php',
            '2026_09_30_034413_add_activo_to_users_table.php',
            '2026_10_03_191429_create_accion_registradas_table.php',
        ] as $migration) {
            (require database_path('migrations/'.$migration))->up();
        }

        Sanctum::actingAs(User::factory()->create(['role' => 'doctora']));
    }

    private function paciente(): Paciente
    {
        return Paciente::create([
            'codigo_paciente' => '001', 'nombres' => 'Ana López', 'cedula' => '1234567890', 'telefono' => '0999999999',
        ]);
    }

    public function test_formatea_los_nombres_con_mayuscula_inicial_en_cada_palabra(): void
    {
        $this->assertSame('Juan Mero', DatosPersona::formatearNombre('  juan    MERO '));
        $this->assertSame('María José Núñez', DatosPersona::formatearNombre('maría josé NÚÑEZ'));
        $this->assertNull(DatosPersona::formatearNombre(null));
    }

    public function test_al_editar_un_paciente_guarda_el_nombre_formateado(): void
    {
        $paciente = $this->paciente();

        $this->putJson('/api/pacientes/'.$paciente->id, ['nombres' => 'juan   mero', 'telefono' => ' 0987654321 '])
            ->assertOk()
            ->assertJsonPath('data.nombres', 'Juan Mero')
            ->assertJsonPath('data.telefono', '0987654321');
    }

    public static function datosInvalidos(): array
    {
        return [
            'cédula corta' => ['cedula', '123456789'],
            'cédula larga' => ['cedula', '12345678901'],
            'cédula con letras' => ['cedula', '12345678ab'],
            'teléfono corto' => ['telefono', '099999999'],
            'teléfono con signos' => ['telefono', '099-999-99'],
            'nombre muy corto' => ['nombres', 'Al'],
            'nombre muy largo' => ['nombres', str_repeat('a', 101)],
        ];
    }

    /** @dataProvider datosInvalidos */
    public function test_rechaza_datos_fuera_de_formato_al_editar(string $campo, string $valor): void
    {
        $paciente = $this->paciente();

        $this->putJson('/api/pacientes/'.$paciente->id, [$campo => $valor])
            ->assertStatus(422)
            ->assertJsonValidationErrors($campo);

        $this->assertDatabaseHas('pacientes', ['id' => $paciente->id, 'cedula' => '1234567890', 'telefono' => '0999999999']);
    }

    public function test_los_mensajes_explican_la_regla(): void
    {
        $paciente = $this->paciente();

        $this->putJson('/api/pacientes/'.$paciente->id, ['cedula' => '123', 'telefono' => '12', 'nombres' => 'Al'])
            ->assertStatus(422)
            ->assertJsonPath('errors.cedula.0', 'La cédula debe tener exactamente 10 dígitos numéricos.')
            ->assertJsonPath('errors.telefono.0', 'El teléfono debe tener exactamente 10 dígitos numéricos.')
            ->assertJsonPath('errors.nombres.0', 'Los nombres deben tener al menos 3 caracteres.');
    }

    public function test_el_registro_y_el_alta_de_paciente_usan_las_mismas_reglas(): void
    {
        foreach ([new RegisterPacienteRequest(), new StorePacienteRequest()] as $request) {
            $errores = Validator::make(
                ['nombres' => 'Al', 'cedula' => '12345', 'telefono' => 'abcdefghij'],
                $request->rules(),
            )->errors();

            $this->assertTrue($errores->has('nombres'), $request::class);
            $this->assertTrue($errores->has('cedula'), $request::class);
            $this->assertTrue($errores->has('telefono'), $request::class);

            $validos = Validator::make(
                ['nombres' => 'Juan Mero', 'cedula' => '0912345678', 'telefono' => '0987654321'],
                $request->rules(),
            )->errors();

            $this->assertFalse($validos->has('nombres') || $validos->has('cedula') || $validos->has('telefono'), $request::class);
        }
    }

    public function test_el_nombre_de_la_asistente_respeta_el_rango(): void
    {
        $this->postJson('/api/usuarios/asistentes', [
            'name' => 'Al', 'email' => 'asistente@example.test', 'username' => 'asistente', 'password' => 'password-segura',
        ])->assertStatus(422)->assertJsonValidationErrors('name');
    }
}
