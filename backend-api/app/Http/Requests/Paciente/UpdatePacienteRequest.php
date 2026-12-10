<?php

namespace App\Http\Requests\Paciente;

use App\Models\Paciente;
use App\Support\DatosPersona;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class UpdatePacienteRequest extends FormRequest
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
        $paciente = Paciente::findOrFail($this->route('id'));

        return [
            'nombres' => ['sometimes', 'required', ...DatosPersona::reglasNombre()],
            'cedula' => [
                'sometimes',
                'required',
                'digits:10',
                Rule::unique('pacientes', 'cedula')->ignore($paciente),
            ],
            'telefono' => ['sometimes', 'nullable', 'digits:10'],
            'direccion' => ['sometimes', 'nullable', 'string', 'max:255'],
            'fecha_nacimiento' => ['sometimes', 'nullable', 'date', 'before_or_equal:today'],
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
