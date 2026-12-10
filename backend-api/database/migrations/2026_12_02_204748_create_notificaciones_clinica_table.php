<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * Notificaciones para la doctora. Las escribe el consumidor
     * NotificarDoctoraSolicitudDeCita al recibir el evento CitaCambioEstado.
     */
    public function up(): void
    {
        Schema::create('notificaciones_clinica', function (Blueprint $table) {
            $table->uuid('id')->primary();

            $table->foreignUuid('paciente_id')
                ->nullable()
                ->constrained('pacientes')
                ->nullOnDelete();

            $table->foreignUuid('cita_id')
                ->nullable()
                ->constrained('agenda')
                ->nullOnDelete();

            // Idempotencia: si la cola reintenta el evento, no se duplica.
            $table->uuid('evento_id')->unique();

            $table->string('tipo');
            $table->string('titulo');
            $table->text('mensaje');
            $table->timestamp('leida_en')->nullable();
            $table->timestamps();

            $table->index(['leida_en', 'created_at']);
        });

        // Misma convención del proyecto: mover la tabla al esquema "citas".
        if (DB::getDriverName() === 'pgsql') {
            $enPublic = DB::selectOne(
                "SELECT 1 FROM pg_tables WHERE schemaname = 'public' AND tablename = 'notificaciones_clinica'"
            );
            $esquemaCitas = DB::selectOne("SELECT 1 FROM pg_namespace WHERE nspname = 'citas'");

            if ($enPublic && $esquemaCitas) {
                DB::statement('ALTER TABLE public.notificaciones_clinica SET SCHEMA citas');
            }
        }
    }

    public function down(): void
    {
        Schema::dropIfExists('notificaciones_clinica');
    }
};
