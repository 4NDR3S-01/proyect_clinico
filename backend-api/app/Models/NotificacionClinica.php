<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Concerns\HasUuids;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class NotificacionClinica extends Model
{
    use HasUuids;

    protected $table = 'notificaciones_clinica';

    protected $fillable = [
        'paciente_id',
        'cita_id',
        'evento_id',
        'tipo',
        'titulo',
        'mensaje',
        'leida_en',
    ];

    protected function casts(): array
    {
        return [
            'leida_en' => 'datetime',
        ];
    }

    public function paciente(): BelongsTo
    {
        return $this->belongsTo(Paciente::class);
    }

    public function cita(): BelongsTo
    {
        return $this->belongsTo(Agenda::class, 'cita_id');
    }
}