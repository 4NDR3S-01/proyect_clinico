<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * Totales guardados de cada periodo terminado (día, semana, mes y año).
     * Los escribe el comando caja:cerrar y se recalculan si se corrige una
     * actividad o un egreso de un periodo ya cerrado.
     */
    public function up(): void
    {
        Schema::create('cierres_caja', function (Blueprint $table) {
            $table->uuid('id')->primary();
            $table->string('periodo', 10); // dia, semana, mes, anio
            $table->date('desde');
            $table->date('hasta');
            $table->decimal('ingresos', 12, 2)->default(0);
            $table->decimal('egresos', 12, 2)->default(0);
            $table->decimal('saldo', 12, 2)->default(0);
            $table->unsignedInteger('cantidad_actividades')->default(0);
            $table->timestamp('cerrado_en');
            $table->timestamps();

            // Un solo cierre por periodo.
            $table->unique(['periodo', 'desde']);
            $table->index(['periodo', 'hasta']);
        });

        // Convención del proyecto: mover la tabla al esquema de finanzas.
        if (DB::getDriverName() === 'pgsql') {
            $enPublic = DB::selectOne(
                "SELECT 1 FROM pg_tables WHERE schemaname = 'public' AND tablename = 'cierres_caja'"
            );
            $esquema = DB::selectOne("SELECT 1 FROM pg_namespace WHERE nspname = 'finanzas'");

            if ($enPublic && $esquema) {
                DB::statement('ALTER TABLE public.cierres_caja SET SCHEMA finanzas');
            }
        }
    }

    public function down(): void
    {
        Schema::dropIfExists('cierres_caja');
    }
};
