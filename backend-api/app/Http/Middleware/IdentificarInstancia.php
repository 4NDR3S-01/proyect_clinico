<?php

namespace App\Http\Middleware;

use Closure;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Context;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Str;
use Symfony\Component\HttpFoundation\Response;

class IdentificarInstancia
{
    /**
     * Marca cada petición con la instancia del backend que la atendió y un
     * identificador de correlación, para seguirla en los logs de NGINX y Laravel.
     *
     * El identificador se toma de X-Correlation-ID; si no viene, de X-Request-ID
     * (lo envía el balanceador NGINX); si ninguno es válido se genera uno.
     */
    public function handle(Request $request, Closure $next): Response
    {
        $inicio = microtime(true);
        $instancia = (string) config('app.instancia');
        $correlacion = $this->identificador($request);

        // Context agrega estos datos a cada línea de log de la petición.
        Context::add([
            'instancia' => $instancia,
            'correlation_id' => $correlacion,
        ]);

        $response = $next($request);

        $response->headers->set('X-Backend-Instance', $instancia);
        $response->headers->set('X-Correlation-ID', $correlacion);
        $response->headers->set('X-Request-ID', $correlacion);

        // Solo método, ruta, código y duración: nunca cuerpo, consulta ni cabeceras,
        // para no dejar contraseñas o tokens en los logs.
        Log::info('Solicitud atendida', [
            'metodo' => $request->method(),
            'ruta' => $request->path(),
            'estado' => $response->getStatusCode(),
            'duracion_ms' => (int) round((microtime(true) - $inicio) * 1000),
        ]);

        return $response;
    }

    private function identificador(Request $request): string
    {
        foreach (['X-Correlation-ID', 'X-Request-ID'] as $cabecera) {
            $valor = $request->headers->get($cabecera);

            if (is_string($valor) && preg_match('/^[A-Za-z0-9-]{8,64}$/', $valor)) {
                return $valor;
            }
        }

        return (string) Str::uuid();
    }
}
