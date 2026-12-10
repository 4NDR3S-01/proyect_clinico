<?php
// Etapa 4.1: datos 100 % ficticios en el backend aislado (127.0.0.1:8010).
$A = 'http://127.0.0.1:8010/api';
function req($m, $url, $body = null, $tok = null) {
  $c = curl_init($url); $h = ['Content-Type: application/json', 'Accept: application/json']; if ($tok) $h[] = "Authorization: Bearer $tok";
  curl_setopt_array($c, [CURLOPT_CUSTOMREQUEST => $m, CURLOPT_RETURNTRANSFER => 1, CURLOPT_HTTPHEADER => $h]);
  if ($body !== null) curl_setopt($c, CURLOPT_POSTFIELDS, json_encode($body));
  return json_decode(curl_exec($c), true);
}
$t = req('POST', "$A/auth/login", ['username' => 'doctora', 'password' => getenv('QA_PASSWORD')])['access_token'];
$out = fn($l, $r) => print($l . ' => ' . mb_substr(json_encode($r, JSON_UNESCAPED_UNICODE), 0, 90) . "\n");
foreach ([
  ['Lucía Ficticia Mora', '0900000011', '0990000011'], ['Andrés Prueba Salazar', '0900000012', '0990000012'],
  ['Valentina Demo Ríos', '0900000013', '0990000013'], ['Mateo Ejemplar Castro', '0900000014', '0990000014'],
  ['Sofía Simulada Paredes', '0900000015', '0990000015'],
] as [$n, $c, $tel]) $out('paciente', req('POST', "$A/pacientes", ['nombres' => $n, 'cedula' => $c, 'telefono' => $tel, 'direccion' => 'Calle Ficticia', 'fecha_nacimiento' => '1990-01-15'], $t));
$Y = date('Y-m'); $N = date('Y-m', strtotime('first day of next month'));
$citas = [
  ['002', "$Y-03", '09:00', '09:45', 'Control de ortodoncia ficticio'], ['003', "$Y-10", '10:00', '10:30', 'Limpieza dental ficticia'],
  ['004', "$Y-18", '11:00', '11:40', 'Valoración de caries ficticia'], ['005', "$Y-24", '16:00', '16:30', 'Revisión posoperatoria ficticia'],
  ['003', date('Y-m-d'), '11:00', '11:30', 'Blanqueamiento ficticio'], ['006', date('Y-m-d'), '17:00', '17:45', 'Endodoncia ficticia (sesión 1)'],
  ['002', "$Y-27", '08:30', '09:00', 'Ajuste de brackets ficticio'], ['004', "$Y-27", '12:00', '12:30', null],
  ['005', "$Y-30", '15:00', '15:30', 'Profilaxis ficticia'], ['006', "$N-02", '09:00', '09:30', 'Control ficticio de diciembre'],
];
$ids = [];
foreach ($citas as [$cod, $f, $i, $e, $d]) { $r = req('POST', "$A/agenda/cita-medica", ['codigo_paciente' => $cod, 'fecha' => $f, 'hora_inicio' => $i, 'hora_fin' => $e, 'descripcion' => $d], $t); $out("cita $cod $f", $r); }
$out('reserva', req('POST', "$A/agenda/cita-medica", ['nombre_reserva' => 'Reserva Telefónica Ficticia', 'fecha' => "$Y-26", 'hora_inicio' => '10:00', 'hora_fin' => '10:30', 'descripcion' => 'Primera consulta ficticia'], $t));
$out('personal', req('POST', "$A/agenda/personal", ['fecha' => "$Y-26", 'hora_inicio' => '13:00', 'hora_fin' => '14:00', 'descripcion' => 'Reunión ficticia con proveedor'], $t));
$out('personal', req('POST', "$A/agenda/personal", ['fecha' => "$Y-12", 'hora_inicio' => '08:00', 'hora_fin' => '08:30', 'descripcion' => 'Inventario ficticio de insumos'], $t));
// Estados: completar las dos primeras con datos clínicos y cancelar la tercera.
$list = req('GET', "$A/agenda?mes=" . date('n') . '&anio=' . date('Y'), null, $t)['data'];
$find = fn($f, $i) => array_values(array_filter($list, fn($x) => $x['fecha'] && str_starts_with($x['fecha'], $f) && str_starts_with($x['hora_inicio'] ?? '', $i)))[0]['id'] ?? null;
foreach ([["$Y-03", '09:00', 'Maloclusión clase II ficticia', 'Ajuste de arco ficticio', 35], ["$Y-10", '10:00', 'Gingivitis leve ficticia', 'Profilaxis ficticia', 25]] as [$f, $i, $dg, $tr, $p]) {
  $id = $find($f, $i);
  $out('clinico', req('PUT', "$A/agenda/$id/datos-clinicos", ['diagnostico' => $dg, 'tratamiento' => $tr, 'observacion' => 'Observación ficticia'], $t));
  $out('completar', req('PUT', "$A/agenda/$id/completar", ['actividad' => $tr, 'precio' => $p], $t));
}
$out('cancelar', req('PUT', "$A/agenda/" . $find("$Y-18", '11:00') . '/cancelar', null, $t));
