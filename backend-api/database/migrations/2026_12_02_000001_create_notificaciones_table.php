<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * Notificaciones que el paciente ve en la app móvil. Las escribe el consumidor
     * NotificarPacienteCambioDeCita al recibir el evento CitaCambioEstado.
     */
    public function up(): void
    {
        Schema::create('notificaciones', function (Blueprint $table) {
            $table->uuid('id')->primary();

            $table->foreignUuid('paciente_id')
                ->constrained('pacientes')
                ->cascadeOnDelete();

            $table->foreignUuid('cita_id')
                ->nullable()
                ->constrained('agenda')
                ->nullOnDelete();

            // Un evento produce como máximo una notificación: si la cola reintenta
            // el mismo evento, no se duplica (consumidor idempotente).
            $table->uuid('evento_id')->unique();

            $table->string('tipo');
            $table->string('titulo');
            $table->text('mensaje');
            $table->timestamp('leida_en')->nullable();
            $table->timestamps();

            $table->index(['paciente_id', 'created_at']);
        });

        // Convención del proyecto: la tabla nueva se crea en "public" y se mueve a su
        // esquema (el de las citas). Solo si quedó en "public" y el esquema existe.
        if (DB::getDriverName() === 'pgsql') {
            $enPublic = DB::selectOne(
                "SELECT 1 FROM pg_tables WHERE schemaname = 'public' AND tablename = 'notificaciones'"
            );
            $esquemaCitas = DB::selectOne("SELECT 1 FROM pg_namespace WHERE nspname = 'citas'");

            if ($enPublic && $esquemaCitas) {
                DB::statement('ALTER TABLE public.notificaciones SET SCHEMA citas');
            }
        }
    }

    public function down(): void
    {
        Schema::dropIfExists('notificaciones');
    }
};
