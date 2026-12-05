<?php
$A='http://127.0.0.1:8010/api';
function req($m,$u,$b=null,$t=null){$c=curl_init($u);$h=['Content-Type: application/json','Accept: application/json'];if($t)$h[]="Authorization: Bearer $t";curl_setopt_array($c,[CURLOPT_CUSTOMREQUEST=>$m,CURLOPT_RETURNTRANSFER=>1,CURLOPT_HTTPHEADER=>$h]);if($b!==null)curl_setopt($c,CURLOPT_POSTFIELDS,json_encode($b));return json_decode(curl_exec($c),true);}
$t=req('POST',"$A/auth/login",['username'=>'doctora','password'=>getenv('QA_PASSWORD')])['access_token'];
foreach([[11,2026],[12,2026]] as [$m,$y]) foreach(req('GET',"$A/agenda?mes=$m&anio=$y",null,$t)['data'] as $e) if(in_array($e['descripcion'],['Cita E2E citas','Cita E2E otro mes','Cita E2E ficticia'])) echo $e['fecha'],' ',json_encode(req('DELETE',"$A/agenda/{$e['id']}",null,$t),JSON_UNESCAPED_UNICODE),"\n";
