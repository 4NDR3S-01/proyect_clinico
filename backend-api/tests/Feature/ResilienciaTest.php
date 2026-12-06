<?php

namespace Tests\Feature;

use Illuminate\Database\QueryException;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Facades\Route;
use Illuminate\Support\Facades\Storage;
use League\Flysystem\UnableToCheckExistence;
use PDOException;
use Tests\TestCase;

class ResilienciaTest extends TestCase
{
    protected function setUp(): void
    {
        parent::setUp();

        // Sin FTP real: cada prueba que lo necesite lo configura o lo simula.
        config(['app.instancia' => 'backend-prueba', 'filesystems.disks.ftp.host' => null]);
    }

    public function test_health_only_reports_that_the_process_is_alive(): void
    {
        $this->getJson('/api/health')
            ->assertOk()
            ->assertHeader('X-Backend-Instance', 'backend-prueba')
            ->assertJsonPath('estado', 'up')
            ->assertJsonPath('instancia', 'backend-prueba')
            ->assertJsonMissingPath('servicios');
    }

    public function test_health_stays_up_when_database_is_down(): void
    {
        $this->apagarBaseDeDatos();

        $this->getJson('/api/health')
            ->assertOk()
            ->assertJsonPath('estado', 'up');
    }

    public function test_ready_reports_instance_and_services(): void
    {
        $this->getJson('/api/ready')
            ->assertOk()
            ->assertHeader('X-Backend-Instance', 'backend-prueba')
            ->assertJsonPath('listo', true)
            ->assertJsonPath('estado', 'ok')
            ->assertJsonPath('instancia', 'backend-prueba')
            ->assertJsonPath('servicios.base_datos.estado', 'ok')
            ->assertJsonPath('servicios.archivos.estado', 'no_configurado');
    }

    public function test_ready_is_degraded_when_file_server_is_down(): void
    {
        config(['filesystems.disks.ftp.host' => '192.0.2.50']);
        Storage::shouldReceive('disk->directoryExists')
            ->andThrow(UnableToCheckExistence::forLocation('/'));

        $this->getJson('/api/ready')
            ->assertOk()
            ->assertJsonPath('listo', true)
            ->assertJsonPath('estado', 'degradado')
            ->assertJsonPath('servicios.base_datos.estado', 'ok')
            ->assertJsonPath('servicios.archivos.estado', 'caido');
    }

    public function test_ready_returns_503_without_internal_details_when_database_is_down(): void
    {
        $this->apagarBaseDeDatos();

        $respuesta = $this->getJson('/api/ready')
            ->assertStatus(503)
            ->assertJsonPath('listo', false)
            ->assertJsonPath('estado', 'error')
            ->assertJsonPath('servicios.base_datos.estado', 'caido')
            ->assertJsonMissingPath('servicios.base_datos.error');

        $this->assertStringNotContainsString('/ruta/que/no/existe', $respuesta->getContent());
    }

    public function test_request_id_is_propagated_or_generated(): void
    {
        $this->getJson('/api/health', ['X-Request-ID' => 'abc12345-nginx'])
            ->assertHeader('X-Request-ID', 'abc12345-nginx')
            ->assertHeader('X-Correlation-ID', 'abc12345-nginx');

        $generado = $this->getJson('/api/health', ['X-Request-ID' => 'no válido!'])
            ->headers->get('X-Correlation-ID');

        $this->assertMatchesRegularExpression('/^[0-9a-f-]{36}$/', $generado);
    }

    public function test_correlation_id_takes_precedence_and_is_logged_with_route_and_result(): void
    {
        Log::spy();

        $this->getJson('/api/ready', ['X-Correlation-ID' => 'prueba-ready-01', 'X-Request-ID' => 'otro-id-nginx'])
            ->assertHeader('X-Correlation-ID', 'prueba-ready-01')
            ->assertHeader('X-Request-ID', 'prueba-ready-01');

        Log::shouldHaveReceived('info')->withArgs(fn ($mensaje, $datos) => $mensaje === 'Solicitud atendida'
            && $datos['metodo'] === 'GET'
            && $datos['ruta'] === 'api/ready'
            && $datos['estado'] === 200
            && is_int($datos['duracion_ms'])
            && ! array_key_exists('cuerpo', $datos));
    }

    private function apagarBaseDeDatos(): void
    {
        config(['database.connections.sqlite.database' => '/ruta/que/no/existe/clinica.sqlite']);
        app('db')->purge('sqlite');
    }

    public function test_database_connection_errors_return_controlled_503(): void
    {
        Route::get('/api/_prueba/bd-caida', function () {
            $pdo = new PDOException('SQLSTATE[08006] [7] could not connect to server');
            // pdo_pgsql usa el SQLSTATE como código; el constructor solo acepta enteros.
            (new \ReflectionProperty(PDOException::class, 'code'))->setValue($pdo, '08006');

            throw new QueryException('pgsql', 'select 1', [], $pdo);
        });

        // Así llega realmente cuando PostgreSQL está apagado: código del driver y SQLSTATE en el mensaje.
        Route::get('/api/_prueba/bd-apagada', function () {
            $pdo = new PDOException('SQLSTATE[08006] [7] connection to server at "127.0.0.1", port 5432 failed: Connection refused', 7);

            throw new QueryException('pgsql', 'select * from personal_access_tokens', [], $pdo);
        });

        $this->getJson('/api/_prueba/bd-apagada')->assertStatus(503);

        $this->getJson('/api/_prueba/bd-caida')
            ->assertStatus(503)
            ->assertHeader('Retry-After', '30')
            ->assertJsonPath('message', 'La base de datos no está disponible en este momento. Intenta nuevamente en unos minutos.');
    }

    public function test_file_server_errors_return_controlled_503(): void
    {
        Route::get('/api/_prueba/ftp-caido', function () {
            throw UnableToCheckExistence::forLocation('clinica/foto.png');
        });

        $this->getJson('/api/_prueba/ftp-caido')
            ->assertStatus(503)
            ->assertJsonPath('message', 'El servidor de archivos no está disponible en este momento. Intenta nuevamente en unos minutos.');
    }

    public function test_client_ip_comes_from_trusted_balancer_only(): void
    {
        Route::get('/api/_prueba/ip', fn (Request $request) => ['ip' => $request->ip()]);
        config(['trustedproxy.proxies' => ['192.0.2.10']]);

        $this->withServerVariables(['REMOTE_ADDR' => '192.0.2.10'])
            ->getJson('/api/_prueba/ip', ['X-Forwarded-For' => '198.51.100.7'])
            ->assertJsonPath('ip', '198.51.100.7');

        $this->withServerVariables(['REMOTE_ADDR' => '192.0.2.99'])
            ->getJson('/api/_prueba/ip', ['X-Forwarded-For' => '198.51.100.7'])
            ->assertJsonPath('ip', '192.0.2.99');
    }
}
