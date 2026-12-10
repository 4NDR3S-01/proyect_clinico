<?php

namespace App\Http\Requests\Auth;

use App\Support\DatosPersona;
use Illuminate\Foundation\Http\FormRequest;

class RegisterPacienteRequest extends FormRequest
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
            'cedula' => ['required', 'digits:10'],
            'email' => [
                'required',
                'email',
                'max:255',
                'unique:users,email',
            ],
            'telefono' => ['required', 'digits:10'],
            'direccion' => ['required', 'string', 'max:255'],
            'fecha_nacimiento' => [
                'required',
                'date',
                'before_or_equal:today',
            ],
            'password' => [
                'required',
                'string',
                'min:8',
                'confirmed',
            ],
        ];
    }

    public function messages(): array
    {
        return [
            'nombres.required' => 'Los nombres son obligatorios.',
            'cedula.required' => 'La cédula es obligatoria.',
            'email.required' => 'El correo electrónico es obligatorio.',
            'email.email' => 'El correo electrónico no es válido.',
            'email.unique' => 'El correo electrónico ya está en uso.',
            'telefono.required' => 'El teléfono es obligatorio.',
            'direccion.required' => 'La dirección es obligatoria.',
            'fecha_nacimiento.required' => 'La fecha de nacimiento es obligatoria.',
            'fecha_nacimiento.date' => 'La fecha de nacimiento no es válida.',
            'fecha_nacimiento.before_or_equal' => 'La fecha de nacimiento no puede ser futura.',
            'password.required' => 'La contraseña es obligatoria.',
            'password.min' => 'La contraseña debe tener al menos 8 caracteres.',
            'password.confirmed' => 'Las contraseñas no coinciden.',
            ...DatosPersona::mensajesNombre('nombres', 'Los nombres deben'),
            ...DatosPersona::mensajesDocumento(),
        ];
    }
}
