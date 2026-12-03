<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Concerns\HasUuids;
use Illuminate\Database\Eloquent\Model;

class CierreCaja extends Model
{
    use HasUuids;

    protected $table = 'cierres_caja';

    protected $fillable = [
        'periodo',
        'desde',
        'hasta',
        'ingresos',
        'egresos',
        'saldo',
        'cantidad_actividades',
        'cerrado_en',
    ];

    protected function casts(): array
    {
        return [
            'desde' => 'date:Y-m-d',
            'hasta' => 'date:Y-m-d',
            'ingresos' => 'decimal:2',
            'egresos' => 'decimal:2',
            'saldo' => 'decimal:2',
            'cantidad_actividades' => 'integer',
            'cerrado_en' => 'datetime',
        ];
    }
}
