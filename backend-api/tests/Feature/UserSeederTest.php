<?php

namespace Tests\Feature;

use Database\Seeders\UserSeeder;
use Tests\TestCase;

class UserSeederTest extends TestCase
{
    protected function setUp(): void
    {
        parent::setUp();

        foreach ([
            '0001_01_01_000000_create_users_table.php',
            '2026_09_19_182046_create_personal_access_tokens_table.php',
            '2026_09_25_012937_create_pacientes_table.php',
            '2026_09_25_163636_add_username_and_role_to_users_table.php',
            '2026_09_25_164339_add_paciente_id_to_users_table.php',
            '2026_09_30_034413_add_activo_to_users_table.php',
            '2026_10_03_191440_create_sesion_registradas_table.php',
        ] as $migration) {
            (require database_path('migrations/'.$migration))->up();
        }

        putenv('DOCTORA_PASSWORD=clave-de-prueba-123');
        $_ENV['DOCTORA_PASSWORD'] = 'clave-de-prueba-123';
        $_SERVER['DOCTORA_PASSWORD'] = 'clave-de-prueba-123';
    }

    protected function tearDown(): void
    {
        putenv('DOCTORA_PASSWORD');
        unset($_ENV['DOCTORA_PASSWORD'], $_SERVER['DOCTORA_PASSWORD']);

        parent::tearDown();
    }

    /**
     * La cuenta inicial la crea quien instala el sistema, no un registro público:
     * debe poder iniciar sesión sin pasar por la verificación de correo.
     */
    public function test_seeded_doctor_account_can_log_in_on_a_fresh_install(): void
    {
        $this->seed(UserSeeder::class);

        $this->postJson('/api/auth/login', [
            'username' => 'doctora',
            'password' => 'clave-de-prueba-123',
        ])
            ->assertOk()
            ->assertJsonPath('token_type', 'Bearer')
            ->assertJsonStructure(['access_token']);
    }
}
