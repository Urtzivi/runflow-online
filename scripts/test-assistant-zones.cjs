// Zonas de carrera del asistente (get_run_zones / set_run_zones): validación y formato Intervals.
const {test}=require('node:test');
const assert=require('node:assert/strict');
const z=require('../assistant-zones');

test('zonas de una prueba de esfuerzo pasan al formato de Intervals',()=>{
  const {patch,errors}=z.buildZonesPatch({lthr:169,max_hr:175,hr_zones:[123,150,157,169,175],threshold_pace:'5:21',pace_zones:['7:35','6:49','6:12','5:21']});
  assert.deepEqual(errors,[]);
  assert.equal(patch.lthr,169);
  assert.equal(patch.max_hr,175);
  assert.deepEqual(patch.hr_zones,[123,150,157,169,175]);
  assert.equal(patch.threshold_pace,3.1153);
  assert.deepEqual(patch.pace_zones,[70.5,78.5,86.3,100,999]);
});

test('solo pulso: no toca el ritmo',()=>{
  const {patch,errors}=z.buildZonesPatch({lthr:169,max_hr:175,hr_zones:[123,150,157,169,175]});
  assert.deepEqual(errors,[]);
  assert.equal('threshold_pace' in patch,false);
  assert.equal('pace_zones' in patch,false);
});

test('rechaza zonas desordenadas, por encima del máximo o vacías',()=>{
  assert.ok(z.buildZonesPatch({hr_zones:[150,123,157]}).errors.length);
  assert.ok(z.buildZonesPatch({max_hr:170,hr_zones:[120,140,160,180]}).errors.length);
  assert.ok(z.buildZonesPatch({lthr:180,max_hr:170}).errors.length);
  assert.ok(z.buildZonesPatch({pace_zones:['6:00','5:00']}).errors.length);
  assert.ok(z.buildZonesPatch({}).errors.length);
});

test('lectura sencilla de un perfil Run de Intervals',()=>{
  const r=z.readable({types:['Run'],lthr:169,max_hr:175,threshold_pace:3.1153,hr_zones:[123,150,157,169,175],pace_zones:[70.5,78.5,86.3,100,999]});
  assert.equal(r.ritmo_umbral,'5:21/km');
  assert.deepEqual(r.zonas_pulso[1],{zona:'Z2',desde:124,hasta:150});
  assert.equal(r.zonas_ritmo[0].hasta,'7:35');
  assert.equal(r.zonas_ritmo[4].hasta,'más rápido');
});

test('si cambia el número de zonas de pulso, manda nombres (Intervals los exige)',()=>{
  const p=z.withZoneNames({hr_zones:[123,150,157,169,175]},{hr_zone_names:['a','b','c','d','e','f','g']});
  assert.equal(p.hr_zone_names.length,5);
  const same=z.withZoneNames({hr_zones:[1,2,3]},{hr_zone_names:['a','b','c']});
  assert.equal('hr_zone_names' in same,false);
});

// Saioa (prueba de esfuerzo 30-03-2026): Z2 hasta 150. El Planificador le pedía "pulso < 140".
const SAIOA={fuente:'Intervals.icu · perfil Run',pulso_umbral:169,pulso_max:175,ritmo_umbral:null,zonas_pulso:[{zona:'Z1',desde:0,hasta:123},{zona:'Z2',desde:124,hasta:150},{zona:'Z3',desde:151,hasta:157},{zona:'Z4',desde:158,hasta:169},{zona:'Z5',desde:170,hasta:175}],zonas_ritmo:[]};
const P=require('../public/js/running-guided-plan.js');
const opts={isHard:P.isHardWorkout};

test('guía de zonas: rodaje suave hasta el techo de Z2',()=>{
  const g=z.intensityGuide(SAIOA);
  assert.equal(g.disponible,true);
  assert.equal(g.rodaje_suave.techo_ppm,150);
  assert.match(g.rodaje_suave.texto,/hasta 150 ppm/);
  assert.equal(g.tempo.texto,'151-157 ppm');
  assert.equal(z.intensityGuide(null).disponible,false);
});

test('Verificador: rechaza un tope inventado en mitad de Z2 en un rodaje suave',()=>{
  const w={workout_date:'2026-12-15',sport:'Run',title:'Trote/andar suave',priority:'C',summary:'6×(3\' trote + 2\' andar), alarma de pulso a 140.',blocks:[{type:'steady',duration_min:40,target:'Z2 HR'}]};
  const f=z.easyPulseFailures([w],SAIOA,opts);
  assert.equal(f.length,1);
  assert.equal(f[0].rule,'zonas_pulso');
  assert.match(f[0].text,/150/);
  assert.equal(z.easyPulseFailures([{...w,summary:'Pulso medio por debajo de 140'}],SAIOA,opts).length,1);
});

test('Verificador: acepta el techo de Z2, Z1 o rodajes sin pulso; ignora sesiones duras y atletas sin zonas',()=>{
  const base={workout_date:'2026-12-15',sport:'Run',title:'Rodaje suave',priority:'C',blocks:[{type:'steady',duration_min:40,target:'Z2 HR'}]};
  assert.equal(z.easyPulseFailures([{...base,summary:'Alarma a 150: si salta, andar.'}],SAIOA,opts).length,0);
  assert.equal(z.easyPulseFailures([{...base,summary:'Recuperación por debajo de 123.'}],SAIOA,opts).length,0);
  assert.equal(z.easyPulseFailures([{...base,summary:'RPE 3-4, que puedas hablar.'}],SAIOA,opts).length,0);
  assert.equal(z.easyPulseFailures([{...base,priority:'B',title:'Tempo 3×5\'',summary:'Recuperaciones por debajo de 140'}],SAIOA,opts).length,0);
  assert.equal(z.easyPulseFailures([{...base,summary:'tope 140'}],null,opts).length,0);
});
