<?php

namespace Tests\Feature;

use Tests\TestCase;

/**
 * Práctica 4.2: contrato de GET /api/health, que usan el balanceador NGINX y
 * el pipeline de CI para saber si una instancia del backend está sana.
 */
class HealthTest extends TestCase
{
    protected function setUp(): void
    {
        parent::setUp();

        config([
            'app.instancia' => 'backend-ci',
            'filesystems.disks.ftp.host' => null,
        ]);
    }

    public function test_health_responde_200_sin_autenticacion(): void
    {
        $this->getJson('/api/health')
            ->assertOk()
            ->assertHeader('Content-Type', 'application/json')
            ->assertHeader('X-Backend-Instance', 'backend-ci');
    }

    public function test_health_devuelve_el_estado_de_la_instancia_y_sus_servicios(): void
    {
        $this->getJson('/api/health')
            ->assertOk()
            ->assertJsonStructure([
                'estado',
                'instancia',
                'fecha',
                'servicios' => ['base_datos' => ['estado'], 'archivos' => ['estado']],
            ])
            ->assertJsonPath('estado', 'ok')
            ->assertJsonPath('instancia', 'backend-ci')
            ->assertJsonPath('servicios.base_datos.estado', 'ok')
            ->assertJsonPath('servicios.archivos.estado', 'no_configurado');
    }
}
