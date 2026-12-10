<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Concerns\HasUuids;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasOne;

class Agenda extends Model
{
    use HasFactory, HasUuids;

    protected $table = 'agenda';

    protected $fillable = [
        'paciente_id',
        'servicio_id',
        'nombre_reserva',
        'fecha',
        'hora_inicio',
        'hora_fin',
        'tipo',
        'descripcion',
        'estado',
        'diagnostico',
        'tratamiento',
        'observacion',
        'llegada_en',
        'no_asistio',
    ];

    protected function casts(): array
    {
        return [
            'fecha' => 'date:Y-m-d',
            'llegada_en' => 'datetime',
            'no_asistio' => 'boolean',
        ];
    }

    public function paciente(): BelongsTo
    {
        return $this->belongsTo(Paciente::class);
    }

    public function servicio(): BelongsTo
    {
        return $this->belongsTo(ServicioConsultorio::class, 'servicio_id');
    }

    public function actividad(): HasOne
    {
        return $this->hasOne(Actividad::class);
    }
}
