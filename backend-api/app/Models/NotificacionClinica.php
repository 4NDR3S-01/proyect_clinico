<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Concerns\HasUuids;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Prunable;

class NotificacionClinica extends Model
{
    use HasUuids, Prunable;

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

    /**
     * Limpieza automática (php artisan model:prune): se eliminan las
     * notificaciones leídas hace más de 24 horas. Las no leídas se quedan.
     */
    public function prunable(): Builder
    {
        return static::whereNotNull('leida_en')
            ->where('leida_en', '<=', now()->subDay());
    }
}