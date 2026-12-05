<#
  Laptop 3: abre los procesos en segundo plano del backend, cada uno en su ventana.
    - Worker de la cola "eventos": consumidores asíncronos de CitaCambioEstado
      (bitácora storage\logs\eventos.log y notificaciones).
    - Programador de tareas: ejecuta caja:cerrar (cierres de caja de días,
      semanas, meses y años terminados).
  Deben correr en UNA sola laptop, no en cada instancia del backend.
  Uso: .\eventos.ps1
#>
$backend = (Resolve-Path "$PSScriptRoot\..").Path
$shell = (Get-Process -Id $PID).Path

$worker = "Set-Location '$backend'; `$Host.UI.RawUI.WindowTitle = 'Eventos - worker de la cola'; php artisan queue:work --queue=eventos,default --sleep=1"
$programador = "Set-Location '$backend'; `$Host.UI.RawUI.WindowTitle = 'Tareas programadas - cierres de caja'; php artisan schedule:work"

foreach ($comando in $worker, $programador) {
    Start-Process $shell -ArgumentList '-NoExit', '-NoProfile', '-ExecutionPolicy', 'Bypass', '-Command', $comando
}
Write-Host 'Se abrieron dos ventanas: el worker de eventos y el programador de tareas.'
Write-Host 'Para la prueba de resiliencia, cierra la ventana del worker: las citas se siguen guardando.'