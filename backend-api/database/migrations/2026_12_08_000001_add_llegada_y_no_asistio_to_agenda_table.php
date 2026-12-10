<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * Recepción: hora en que el paciente llegó al consultorio y marca de inasistencia.
 * La inasistencia cierra la cita como cancelada (libera el horario) y conserva el motivo.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('agenda', function (Blueprint $table) {
            $table->timestamp('llegada_en')->nullable();
            $table->boolean('no_asistio')->default(false);
        });
    }

    public function down(): void
    {
        Schema::table('agenda', function (Blueprint $table) {
            $table->dropColumn(['llegada_en', 'no_asistio']);
        });
    }
};
