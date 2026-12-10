<?php

namespace App\Http\Requests\Paciente;

use App\Support\DatosPersona;
use Illuminate\Foundation\Http\FormRequest;

class StorePacienteRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    protected function prepareForValidation(): void
    {
        // "juan  MERO" se guarda como "Juan Mero"; cédula y teléfono sin espacios a los lados.
        foreach (['nombres' => 'formatearNombre', 'cedula' => 'recortar', 'telefono' => 'recortar'] as $campo => $formato) {
            if ($this->has($campo)) {
                $this->merge([$campo => DatosPersona::$formato($this->input($campo))]);
            }
        }
    }

    public function rules(): array
    {
        return [
            'nombres' => ['required', ...DatosPersona::reglasNombre()],
            'cedula' => ['required', 'digits:10', 'unique:pacientes,cedula'],
            'telefono' => ['nullable', 'digits:10'],
            'direccion' => ['nullable', 'string', 'max:255'],
            'fecha_nacimiento' => ['nullable', 'date', 'before_or_equal:today'],
        ];
    }

    public function messages(): array
    {
        return [
            'nombres.required' => 'Los nombres del paciente son obligatorios.',
            'cedula.required' => 'La cédula del paciente es obligatoria.',
            'cedula.unique' => 'Ya existe un paciente registrado con esta cédula.',
            'fecha_nacimiento.date' => 'La fecha de nacimiento no es válida.',
            'fecha_nacimiento.before_or_equal' => 'La fecha de nacimiento no puede ser futura.',
            ...DatosPersona::mensajesNombre('nombres', 'Los nombres deben'),
            ...DatosPersona::mensajesDocumento(),
        ];
    }
}
