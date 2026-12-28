// Browser smoke test for the Coach GPX control, including DOMParser and server-side summarisation.
const {test} = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const fs = require('node:fs/promises');
const {execFile} = require('node:child_process');
const {promisify} = require('node:util');
const {saveCourse} = require('../assistant-coaching');
const exec = promisify(execFile);

test('Coach importa un GPX con espacio de nombres y guarda el perfil de la edición', async () => {
  const script=await fs.readFile(require.resolve('../public/js/coach-assistant.js'),'utf8');
  let saved;
  const db=async (table,query,opts)=>{
    if(table==='goals')return [{id:'g',name:'Trail'}];
    saved=opts.body.template_data;
    return [];
  };
  const page=`<select id="athleteSelect"><option value="a">Atleta</option></select>
    <div id="connectionsView"><div class="stack"></div></div><script src="/coach.js"></script>
    <script>
    const timer=setInterval(()=>{
      const panel=document.querySelector('#assistantCourse');
      if(!panel)return;
      if(!panel.open){panel.open=true;return;}
      if(!document.querySelector('#courseGoal').value)return;
      clearInterval(timer);
      document.querySelector('#courseEdition').value='2027';
      const dt=new DataTransfer();
      dt.items.add(new File(['<gpx xmlns="http://www.topografix.com/GPX/1/1"><trk><trkseg><trkpt lat="43" lon="-2"><ele>100</ele></trkpt><trkpt lat="43.01" lon="-2"><ele>145</ele></trkpt></trkseg></trk></gpx>'],'ruta.gpx'));
      document.querySelector('#courseFile').files=dt.files;
      document.querySelector('#courseSave').click();
    },30);
    </script>`;
  const server=http.createServer(async(req,res)=>{
    try{
      if(req.url==='/'){res.setHeader('Content-Type','text/html;charset=utf-8');return res.end(page);}
      if(req.url==='/coach.js'){res.setHeader('Content-Type','text/javascript;charset=utf-8');return res.end(script);}
      res.setHeader('Content-Type','application/json');
      if(req.url.endsWith('/assistant-course/a'))return res.end(JSON.stringify({goals:[{id:'g',name:'Trail'}]}));
      if(req.url.endsWith('/assistant-course/a/g')){
        let body='';for await(const chunk of req)body+=chunk;
        return res.end(JSON.stringify(await saveCourse(db,'coach','a','g',JSON.parse(body))));
      }
      res.end(JSON.stringify({credentials:[],proposals:[]}));
    }catch(error){res.writeHead(400);res.end(JSON.stringify({error:error.message}));}
  });
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  try{
    const url='http://127.0.0.1:'+server.address().port;
    const {stdout}=await exec(process.env.CHROME_BIN || 'google-chrome',['--headless','--disable-gpu','--no-sandbox','--disable-dev-shm-usage','--virtual-time-budget=10000','--dump-dom',url],{timeout:30000,maxBuffer:2**20});
    assert.match(stdout,/id="courseStatus" role="status">Perfil guardado/);
    assert.equal(saved.edicion,'2027');assert.equal(saved.desnivel_observado_m,45);
  }finally{server.closeAllConnections();await new Promise(resolve=>server.close(resolve));}
});
