<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * Vincula la cita médica con un servicio del catálogo. Así la duración, el
 * nombre de la actividad y el precio se toman del catálogo en lugar de
 * escribirse a mano. Es opcional: las citas anteriores quedan sin servicio.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('agenda', function (Blueprint $table) {
            $table->foreignUuid('servicio_id')->nullable()
                ->constrained('servicios_consultorio')->nullOnDelete();
        });
    }

    public function down(): void
    {
        Schema::table('agenda', function (Blueprint $table) {
            $table->dropForeign(['servicio_id']);
            $table->dropColumn('servicio_id');
        });
    }
};
