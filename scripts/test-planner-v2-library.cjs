// Planificador V2 · entrega 5: importador de biblioteca. Filas sintéticas (no el Excel privado).
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('fs');const os=require('os');const path=require('path');
const L=require('../public/js/planner-v2-library.js');
const I=require('./planner-v2-library-import.cjs');

const row=(extra={})=>({ID:'TEST-FR-01',Nombre:'Prueba fatiga',Disciplina:'Running',Familia:'Durability',Nivel_1_5:'2',Tiempo_total_min:'55',
  Calentamiento:'10',Bloque_principal:"30' easy + 6x1' rápido / 1' easy",Vuelta_calma:'10',No_usar_si:'Dolor',Carga_sRPE_est:'',...extra});

test('el texto suma 62 (61 sin la última pausa) y declara 55: se rechaza sin tocar la sesión',()=>{
  const r=L.validateRows([row()],[]);
  assert.equal(r.report[0].status,'conflicto');
  assert.deepEqual(r.report[0].duration,{declared:55,withLastRest:62,withoutLastRest:61});
  assert.equal(r.rows[0].main,"30' easy + 6x1' rápido / 1' easy");
});

test('fila correcta: nueva válida en espera, nunca activa, bloqueada en iniciación y sin ceros inventados',()=>{
  const r=L.validateRows([row({Tiempo_total_min:'62'})],[]);
  assert.equal(r.report[0].status,'nuevo_valido_en_espera');
  assert.equal(r.rows[0].eligible,false);assert.equal(r.rows[0].blockedInInitiation,true);
  assert.equal(r.rows[0].loadSrpe,null,'celda vacía no es cero');
});

test('IDs repetidos, nivel fuera de rango, progresión que no existe y ciclos',()=>{
  const r=L.validateRows([row({Tiempo_total_min:'62'}),row({Tiempo_total_min:'62'}),row({ID:'TEST-FR-02',Nivel_1_5:'7',Tiempo_total_min:'62'}),
    row({ID:'TEST-FR-03',Tiempo_total_min:'62',Progresion_siguiente_ID:'TEST-NOPE'}),
    row({ID:'TEST-A-01',Tiempo_total_min:'62',Progresion_siguiente_ID:'TEST-A-02'}),row({ID:'TEST-A-02',Tiempo_total_min:'62',Progresion_siguiente_ID:'TEST-A-01'})],[]);
  const by=id=>r.report.filter(x=>x.id===id);
  assert.ok(by('TEST-FR-01').every(x=>x.status==='invalido'));
  assert.equal(by('TEST-FR-02')[0].status,'invalido');
  assert.match(by('TEST-FR-03')[0].issues.join(' '),/no existe/);
  assert.match(by('TEST-A-01')[0].issues.join(' '),/Ciclo/);
});

test('una ID que ya está en la biblioteca: existente si coincide, conflicto si no',()=>{
  const current=[{id:'RUN-THR-01',family:'Threshold',level:2,minutes:46}];
  assert.equal(L.validateRows([row({ID:'RUN-THR-01',Familia:'Threshold',Tiempo_total_min:'46',Bloque_principal:"3x6' umbral / 2'",Calentamiento:'15',Vuelta_calma:'10',Nivel_1_5:'2'})],current).report[0].status,'existente');
  assert.equal(L.validateRows([row({ID:'RUN-THR-01',Familia:'Threshold',Tiempo_total_min:'50',Bloque_principal:"3x6' umbral / 2'",Calentamiento:'15',Vuelta_calma:'14',Nivel_1_5:'2'})],current).report[0].status,'conflicto');
});

test('texto que no se puede sumar queda con aviso para revisar a mano',()=>{
  const r=L.validateRows([row({Bloque_principal:"Tras 60min easy: 3 rondas de step-up",Tiempo_total_min:'90'})],[]);
  assert.ok(r.report[0].warnings.some(w=>/revisar a mano/.test(w)));
  assert.equal(L.mainMinutes("40' easy + 6x2' / 90'' easy").withLast,61);
});

test('el importador simula por defecto, no escribe dentro del repo y al importar dos veces no duplica',()=>{
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'rf-lib-'));
  const input=path.join(dir,'in.json');fs.writeFileSync(input,JSON.stringify({sesiones:[row({Tiempo_total_min:'62'}),row({ID:'TEST-FR-09'})]}));
  const dry=I.run([input]);assert.equal(dry.simulacion,true);assert.equal(fs.readdirSync(dir).length,1);
  assert.throws(()=>I.run([input,'--out',path.join(__dirname,'catalogo.json')]),/repositorio/);
  const out=path.join(dir,'catalogo.json');
  I.run([input,'--out',out]);I.run([input,'--out',out]);
  const saved=JSON.parse(fs.readFileSync(out,'utf8'));
  assert.equal(saved.sesiones.length,2);assert.ok(saved.sesiones.every(s=>s.eligible===false));assert.equal(saved.activacionAutomatica,false);
  assert.ok(I.packagedLibrary().length>=300);
});
