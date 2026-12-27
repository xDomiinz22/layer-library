const {_electron}=require('playwright');const fs=require('fs');const path=require('path'),S=path.join(require('os').tmpdir(),'ll-smoke');let bad=0;fs.mkdirSync(S,{recursive:true})
fs.rmSync(S+'/home',{recursive:true,force:true});fs.rmSync(S+'/m',{recursive:true,force:true});fs.mkdirSync(S+'/shots',{recursive:true})
fs.mkdirSync(S+'/m');require('child_process').execFileSync('node',[__dirname+'/fx.cjs',path.join(S,'m','Modelos')])
const ok=(n,c)=>{if(!c)bad++;console.log(c?'::notice::ok '+n:'::error::FAIL '+n)}
;(async()=>{
 const app=await _electron.launch({executablePath:process.argv[2],args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--user-data-dir='+path.join(S,'home')]})
 const p=await app.firstWindow();p.setDefaultTimeout(15000)
 p.on('console',m=>{if(['error','warning'].includes(m.type()))console.log('CONSOLE',m.text().slice(0,300))});p.on('pageerror',e=>{bad++;console.log('::error::PAGEERROR '+e.message)})
 await app.evaluate(({BrowserWindow})=>BrowserWindow.getAllWindows()[0].setContentSize(1400,900))
 const shot=async n=>{await p.waitForTimeout(450);await p.screenshot({path:S+`/shots/${n}.png`})}
 const names=()=>p.$$eval('.card-hit',e=>e.map(x=>x.getAttribute('aria-label')))
 try{
 await p.waitForSelector('.blank.first');await shot('0-vacio')
 await app.evaluate(({dialog},d)=>{dialog.showOpenDialog=async()=>({canceled:false,filePaths:[d]});dialog.showMessageBox=async()=>({response:1})},path.join(S,'m','Modelos'))
 await p.click('text=Añadir carpeta')
 await p.waitForSelector('.card')
 await p.evaluate(d=>window.api.addRootPath(d),path.join(S,'m','Modelos_copia'))
 for(let i=0;i<120;i++){if(await p.evaluate(async()=>{const s=await window.api.getStats(null);return s.totalFiles===26&&!s.pendingHash&&!s.pendingThumb&&!s.pendingMeta}))break;await p.waitForTimeout(250)}
 await p.waitForTimeout(900);await p.click('.roots >> text=Todas')
 await p.waitForFunction(()=>document.querySelectorAll('.card').length>10)
 await p.waitForTimeout(600);ok('26 indexados',/^26 modelos/.test(await p.textContent('.page-head p')))
 for(const [t,n] of [['light','1-claro'],['dark','1-oscuro']]){while(await p.evaluate(()=>document.documentElement.dataset.theme)!==t||await p.evaluate(()=>localStorage.theme)!==t)await p.click('[aria-label^="Tema"]');await shot(n)}
 // clic y doble clic
 await p.evaluate(()=>0);await app.evaluate(({shell})=>{globalThis.opened=[];shell.openPath=async x=>{globalThis.opened.push(x);return ''}})
 await p.locator('.card-hit').nth(3).dblclick();const nm=(await names())[3]
 ok('doble clic abre el correcto',(await app.evaluate(()=>globalThis.opened.join())).endsWith(nm))
 await p.waitForSelector('.detail.open');await shot('2-detalle')
 ok('detalle coincide',await p.textContent('.detail-head h2')===nm)
 // teclas
 await p.keyboard.press('ArrowRight');await p.waitForTimeout(500);ok('flecha',await p.textContent('.detail-head h2')===(await names())[4])
 await p.keyboard.press('f');await p.waitForTimeout(900);ok('favorito F',await p.evaluate(async()=>(await window.api.getStats()).favorites)===1)
 ok('panel al día',await p.getAttribute('.fav-lg','aria-pressed')==='true')
 await p.fill('.note','boquilla especial 0.6');await p.keyboard.press('Escape');await p.keyboard.press('ArrowRight');await p.waitForTimeout(400)
 ok('nota nueva vacía en otro',await p.inputValue('.note')==='')
 await p.keyboard.press('/');await p.keyboard.type('boquilla especial');await p.waitForTimeout(700);ok('busca por nota',(await names()).length===1)
 await p.fill('.search input','jarron esp');await p.waitForTimeout(700);ok('busca FTS',(await names()).join()==='jarron_espiral.3mf')
 await p.keyboard.press('Escape');await p.keyboard.press('Escape');await p.waitForTimeout(500)
 await p.keyboard.press('Escape');await p.waitForTimeout(600);ok('Esc cierra panel',!await p.$('.detail.open'))
 // visor de cada formato
 for(const q of ['nudo','muelle','engranaje_z18','roto']){await p.fill('.search input',q);await p.waitForTimeout(600);await p.locator('.card-hit').first().click();await p.keyboard.press(' ');await p.waitForSelector('dialog.viewer');await p.waitForTimeout(1300);console.log('visor',q,await p.$('.viewer canvas')?'canvas':await p.textContent('.viewer-msg'))
  if(q==='nudo'){await p.locator('.swatch-btn').nth(1).click();await p.waitForTimeout(400);await p.screenshot({path:S+'/shots/3-visor.png'});await p.click('.viewer-bar >> text=Malla');await p.screenshot({path:S+'/shots/3-malla.png'})}
  await p.keyboard.press('Escape');await p.waitForSelector('dialog.viewer',{state:'detached'});ok('Esc solo cierra visor',!!await p.$('.detail.open'))}
 await p.fill('.search input','');await p.locator('.search input').blur();await p.keyboard.press('Escape');await p.waitForTimeout(700)
 // selección
 await p.locator('.card-hit').nth(0).click({modifiers:['Control']});await p.locator('.card-hit').nth(4).click({modifiers:['Shift']});ok('rango 5',(await p.textContent('.bulk-sum b'))==='5 seleccionados');await shot('4-seleccion')
 await p.keyboard.press('q');await p.waitForTimeout(500);ok('cola 5',await p.evaluate(async()=>(await window.api.listQueue()).length)===5)
 await p.keyboard.press('c');await p.waitForSelector('.pick-list');await p.keyboard.type('Para regalar');await p.waitForTimeout(150);await shot('5-coleccion');await p.keyboard.press('Enter');await p.waitForTimeout(700)
 ok('colección 5',await p.evaluate(async()=>(await window.api.listCollections())[0]?.fileCount)===5)
 await p.keyboard.press('Escape');ok('Esc limpia selección',!await p.$('.bulk'))
 await p.locator('.card-hit').nth(6).click({button:'right'});await p.waitForSelector('.menu');await shot('6-menu');await p.keyboard.press('Escape');ok('menú cerrado',!await p.$('.menu'))
 await p.click('[aria-label=Lista]');await shot('7-lista');await p.click('.row-head >> text=Nombre');await p.waitForTimeout(700);const a=await names();ok('orden nombre',a[0].startsWith('anillo'));await p.click('.row-head >> text=Nombre');await p.waitForTimeout(700);ok('orden inverso',(await names())[0].startsWith('vase'))
 await p.click('[aria-label=Rejilla]')
 // cola
 await p.evaluate(async()=>{await window.api.createPrinter('Bambu A1');await window.api.createPrinter('Ender 3')});await p.keyboard.press('Control+4');await p.waitForSelector('.lane');await p.waitForTimeout(400)
 const lane=n=>p.locator('.lane').filter({has:p.locator('h2',{hasText:n})}),jobs=async n=>lane(n).locator('.job-name').allTextContents()
 const before=await jobs('Sin asignar')
 for(const i of [0,0,0])await lane('Sin asignar').locator('.job').nth(i).dragTo(lane('Bambu A1').locator('.lane-body'),{targetPosition:{x:100,y:400}}).then(()=>p.waitForTimeout(500))
 ok('arrastre conserva orden',(await jobs('Bambu A1')).join()===before.slice(0,3).join());
 await lane('Bambu A1').locator('.job').nth(2).dragTo(lane('Bambu A1').locator('.job').nth(0),{targetPosition:{x:100,y:6}});await p.waitForTimeout(500);ok('reordenar',(await jobs('Bambu A1')).join()===[before[2],before[0],before[1]].join())
 await lane('Bambu A1').locator('.job').nth(1).locator('[aria-label=Subir]').click();await p.waitForTimeout(500);ok('subir',(await jobs('Bambu A1'))[0]===before[0])
 await lane('Sin asignar').locator('[aria-label="Marcar como impreso"]').first().click();await p.waitForTimeout(500);ok('impresos',(await jobs('Impresos')).length===1);await shot('8-cola')
 await p.keyboard.press('Control+5');await p.waitForSelector('.dupe');ok('2 grupos',(await p.$$('.dupe')).length===2);await shot('9-duplicados')
 await p.click('text=Limpiar todos');await p.waitForTimeout(1500);console.log('dup tras limpiar:',await p.textContent('.page-head p'))
 await p.keyboard.press('Control+3');await p.waitForSelector('.coll-side');await shot('10-colecciones')
 await p.keyboard.press('Control+2');await shot('11-favoritos')
 await p.keyboard.press('Control+1');await p.keyboard.type('?');await p.waitForSelector('.keys');await shot('12-atajos');await p.keyboard.press('Escape')
 await p.click('[aria-label="Reducir barra lateral"]');await app.evaluate(({BrowserWindow})=>BrowserWindow.getAllWindows()[0].setContentSize(940,600));await p.locator('.card-hit').first().click();await p.waitForTimeout(700);await shot('13-estrecho')
 ok('preload webUtils',await p.evaluate(()=>window.api.pathForFile(new File([],'x'))==='' ))
 }catch(e){bad++;console.log('::error::ERR '+e.message.slice(0,900).replace(/\n/g,' '));await p.screenshot({path:S+'/shots/err.png'})}
 await app.close();process.exit(bad?1:0)
})()
