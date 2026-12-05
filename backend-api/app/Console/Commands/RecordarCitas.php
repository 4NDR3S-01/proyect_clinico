<?php

namespace App\Console\Commands;

use App\Models\Agenda;
use App\Models\Notificacion;
use Illuminate\Console\Command;
use Illuminate\Support\Carbon;
use Ramsey\Uuid\Uuid;

/**
 * Recordatorio de cita: avisa al paciente cuando faltan 24 horas o menos
 * para su cita programada. Corre cada hora, a cualquier hora del día.
 * Si el sistema estuvo apagado, el aviso llega igual mientras la cita no haya pasado.
 */
class RecordarCitas extends Command
{
    protected $signature = 'citas:recordar';

    protected $description = 'Notifica a los pacientes las citas que empiezan en las próximas 24 horas.';

    public function handle(): int
    {
        $ahora = Carbon::now();
        $limite = $ahora->copy()->addDay();
        $enviados = 0;

        $citas = Agenda::query()
            ->where('tipo', 'cita_medica')
            ->where('estado', 'programada')
            ->whereNotNull('paciente_id')
            ->whereNotNull('hora_inicio')
            ->whereDate('fecha', '>=', $ahora->toDateString())
            ->whereDate('fecha', '<=', $limite->toDateString())
            ->get();

        foreach ($citas as $cita) {
            $hora = substr((string) $cita->hora_inicio, 0, 5);

            $inicio = Carbon::parse(
                $cita->fecha->format('Y-m-d').' '.$hora,
                config('app.timezone')
            );

            // Solo citas que todavía no empiezan y faltan 24 horas o menos.
            if ($inicio->lte($ahora) || $inicio->gt($limite)) {
                continue;
            }

            // Un solo recordatorio por cita, fecha y hora, aunque el comando corra varias veces.
            // Si la cita se reprograma, recibe un recordatorio nuevo.
            $eventoId = Uuid::uuid5(
                Uuid::NAMESPACE_URL,
                "recordatorio:{$cita->id}:{$inicio->format('Y-m-d H:i')}"
            )->toString();

            $cuando = $inicio->isSameDay($ahora)
                ? 'Hoy'
                : 'Mañana '.$inicio->format('d/m/Y');

            $notificacion = Notificacion::firstOrCreate(
                ['evento_id' => $eventoId],
                [
                    'paciente_id' => $cita->paciente_id,
                    'cita_id' => $cita->id,
                    'tipo' => 'recordatorio',
                    'titulo' => 'Recordatorio de cita',
                    'mensaje' => "{$cuando} a las {$hora} tienes tu cita en el consultorio.",
                ]
            );

            if ($notificacion->wasRecentlyCreated) {
                $enviados++;
            }
        }

        $this->info("Recordatorios enviados: {$enviados}.");

        return self::SUCCESS;
    }
}