import './fish/museum-fish.js'
import * as H from './hydro.js'
import * as W from './waterpanel.js'
import {seatView,ready as photoReady} from './marine.js'
import * as L from './layout.js'
import { $, $$,icon,button,ib,esc,toolset } from './ui.js'
import { Museum } from './build.js'
import * as World from './fish/world.js'
import * as Fun from './fish/fun.js'

const viewport=$('#viewport'),box=$('#inspector'),app=$('#app'),mini=$('#mini'),modal=$('#modal')
const slot='shiosai.studio.layout.1',clone=structuredClone
// 視点の向き：上下と左右をそれぞれ反転できる（この端末に保存）
let lookFlip=false,lookFlipX=false;try{lookFlip=!!localStorage.getItem('shiosai.lookFlip');lookFlipX=!!localStorage.getItem('shiosai.lookFlipX')}catch{}
let serviceId=null,approachId=null,linkStep='',running=false,lastHour=0,seePipes=false,lastDeck=null,lastFrame=0
let m=H.design('world'),H0=m,scene,check,dirty=true,when=0,noticeTimer,undo=[],redo=[],keys={},pristine=true
let roomCell=null,swimHint=false
let focusId=null,tool='select',panel='',floor='stone',wall='wall',planned=L.newItem('tank',0,0),decor='bench',moving=null
// スマホ・タブレット（指で操作する端末）
const touchUI=matchMedia('(pointer:coarse)').matches
let glide=null,stickId=null,stickAt=null,sprint=false,pinchTurn=0,pinchFree=false,flyUp=false,flyDown=false,lastSpace=0
let walking=false,player=null,showRoute=false,drag=null,pinch=null,points=new Map(),cursor=null,shifted=0,joystick=[0,0],mapTransform=null,strafe=0,touch=false,autopilot=[],putAt=null
const tankOptions=[['卓上型',1,1,1.2],['小型',2,1,1.6],['標準',3,2,2.1],['ワイド',5,2,2.5],['大型',6,3,3],['大観覧窓',8,3,3.7],['パノラマ',16,6,6],['巨大水槽',28,10,10],['超巨大水槽',200,30,20]]
const surfaces=[['stone','白御影石','#ccd4dc'],['sand','砂岩','#e2dbc4'],['slate','青灰石','#657c91']]
const tint=['#43cddd','#44daba','#78b5f9','#c9e4e7','#9aa36a']
const byId=id=>m.items.find(o=>o.id===id)
const item=()=>byId(focusId)
let aim=null
const editTarget=()=>focusId?item():planned
const counts=()=>H.basins(m).length
const info=s=>`<p>${s}</p>`
const head=(name,i,action='cancel')=>`<div class="head"><h2>${icon(i)}${name}</h2>${ib(action,'x','閉じる')}</div>`
const row=(...list)=>`<div class="row">${list.join('')}</div>`
// 俯瞰で引ける最大の幅：館全体が収まる幅より少し広く（大きな館で「縮小」が拡大にならないように）
const maxSpan=()=>Math.max(185,scene.spanFor(m)*1.25)
function note(msg,warn=false,ms=2700){clearTimeout(noticeTimer);let n=$('#notice');n.textContent=msg;n.classList.toggle('warn',warn);noticeTimer=setTimeout(()=>n.textContent='',ms)}
// 設計の保存形式（床は行ごとにまとめる）。古い形のデータもそのまま読める
const encode=v=>JSON.stringify(L.pack(v)),decode=s=>L.unpack(JSON.parse(s))
// 今のルール（水槽は壁付け）に合わない古い設計は、水槽の後ろに壁を補ったコピーで開く
function repair(d){
 if(L.validateProject(d))return {plan:d}
 try{const c=L.backWalls(clone(d));if(L.validateProject(c))return {plan:c,fixed:true}}catch{}
 return null
}
// holdSave：開けなかった元の設計を守るため、自動保存を止めている
let holdSave=false,startNote=''
{
 let raw=null;try{raw=localStorage.getItem(slot)}catch{holdSave=true}
 if(raw){
  let r=null;try{r=repair(decode(raw))}catch{}
  const fresh=(()=>{try{return !localStorage.getItem(slot+'.campus37')}catch{return false}})()
  const auto=(()=>{try{return localStorage.getItem(slot+'.auto')==='1'}catch{return false}})()
  if(!r){
   // 今の版では開けない：元のデータを別の枠に残す。残せなければ自動保存を止める
   try{if(!localStorage.getItem(slot+'.legacy'))localStorage.setItem(slot+'.legacy',raw);startNote='保存してあった設計を開けませんでした。元のデータはメニューから書き出せます'}
   catch{holdSave=true;startNote='保存してあった設計を開けませんでした。元のデータを守るため、自動保存を止めています'}
  }else if(!fresh){m=r.plan;if(r.fixed)startNote='今のルールに合わせて、水槽の後ろに壁を補いました'}
  // 新しい全館を一度だけ開く。前の設計は「直前の設計を開く」に残す
  // （前の設計が、手を付けていない全館なら残さない：その前に残した自分の設計を消さないため）
  else if(!auto){try{localStorage.setItem(slot+'.backup',encode(r.plan))}catch{}}
 }
 // 自動で開いた全館（まだ手を付けていない）印。手を加えると消える
 if(!raw||m===H0)try{localStorage.setItem(slot+'.auto','1')}catch{}
 try{localStorage.setItem(slot+'.campus37','1')}catch{}
}
function save(){
 if(holdSave){pristine=false;return}
 try{localStorage.setItem(slot,encode(m));pristine=true}
 catch{pristine=false;note('自動保存できません。メニューから設計図を書き出せます',true)}
}
function download(href,name){let a=document.createElement('a');a.href=href;a.download=name;a.click()}
function entrancePose(route=check){
 if(!route.first)return null
 let [x,z]=L.cellPoint(route.first),a=Math.floor(x),b=Math.floor(z),yaw=0
 if(L.getEdge(m,'h',a,b)==='door')yaw=Math.PI
 else if(L.getEdge(m,'v',a,b)==='door')yaw=Math.PI/2
 else if(L.getEdge(m,'v',a+1,b)==='door')yaw=-Math.PI/2
 return {x,z,pitch:0,yaw}
}
function recalc(home=false){
 let old=check
 check=L.pathCheck(m)
 if(!home&&old&&check.doors.length&&check.doors[0]!==old.doors[0])player=entrancePose()
 if(!player||(!player.seated&&!L.canWalk(m,player.x,player.z))){
  const cell=L.key(...m.spawn.map(Math.floor))
  if(check.reached.has(cell)&&L.canWalk(m,...m.spawn))player={x:m.spawn[0],z:m.spawn[1],pitch:0,yaw:0}
  else player=entrancePose()
 }
 scene.rebuild(m);scene.route(check,showRoute)
 if(home)scene.fit(m)
 if(focusId&&!item())focusId=null
 save();refresh();dirty=true
}
function change(mutator,home=false){
 try{localStorage.removeItem(slot+'.auto')}catch{}
 let d=clone(m),reason=mutator(d)
 if(typeof reason==='string'&&reason){note(reason,true);return false}
 if(JSON.stringify(d)===JSON.stringify(m))return false
 if(!L.validateProject(d)){note('寸法または配置を確認してください',true);return false}
 undo.push(m);if(undo.length>70)undo.shift();redo=[];m=d
 if(home)player=null
 recalc(home);return true
}
function revise(which){
 let a=which?redo:undo,b=which?undo:redo
 if(!a.length)return
 let prev=m;cancel();running=false;b.push(m);m=a.pop();recalc(m.wing!==prev.wing||m.name!==prev.name||L.floorKeys(m).length!==L.floorKeys(prev).length)
}
function titleWidth(o){
 return o.id?H.name(m,o):L.itemNames[o.kind]
}
// 寸法は数字を打ち込んで決める（入力を終えると反映。範囲外は近い値にそろえる）
function dimension(o,k,n,min,max,unit='m',step=1){
 const mx=Math.round(max*10)/10
 return `<label class="dimension"><span>${n}</span><input class="dimIn" type="number" inputmode="decimal" enterkeyhint="done" data-dim="${k}" data-min="${min}" data-max="${mx}" data-step="${step}" min="${min}" max="${mx}" step="${step}" value="${o[k]}" aria-label="${n}（${min}〜${mx} ${unit}）"><b>${unit}</b><small>${min}〜${mx}</small></label>`
}
function tankPanel(o){
 let choices=!o.id?`<div class="grid">${tankOptions.map(([n,w,d,h],i)=>button('preset:'+i,`${n}<small>${w} × ${d} m</small>`,'',o.w===w&&o.d===d&&o.h===h?'on':'')).join('')}</div>`:''
 return choices+dimension(o,'w','幅',1,200)+dimension(o,'d','奥行き',1,200)+dimension(o,'h','高さ',.8,L.ceilFor(m,o)-.3,'m',.1)+`
 <div class="label">泡の装置</div><div class="grid">${[['0','なし'],['1','エアストーン'],['2','バブルカーテン']].map(([k,n])=>button('air:'+k,n,'',String(o.air||0)===k?'on':'')).join('')}</div>
 <div class="label">ガラスの色</div><div class="palette">${tint.map((color,i)=>`<button class="swatch ${i===o.tone?'on':''}" data-do="tone:${i}" aria-label="${['アクア','ヒスイ','ブルー','クリア','水路'][i]}" style="--color:${color}">${o.tone===i?icon('check',17):''}</button>`).join('')}</div>`+(globalThis.shiosaiFish&&o.id?`<div class="label">展示する魚</div><div class="grid">${[['auto','おまかせ'],...shiosaiFish.list(o)].map(([k,n])=>button('fish:'+k,k==='auto'?n+'<small>'+esc(shiosaiFish.autoName(o))+'</small>':n,'',(k==='auto'?shiosaiFish.isAuto(o):!shiosaiFish.isAuto(o)&&o.fish===k)?'on':'')).join('')}</div>`+info(esc(shiosaiFish.describe(o)))+(shiosaiFish.tankPage(o)?`<p><a class="tankLink" href="${esc(shiosaiFish.tankPage(o))}" target="_blank" rel="noopener">近いテーマの見本水槽を3D水槽ページで見る ↗</a></p>`:''):'')
}
// プールの生き物を選ぶ
function poolLife(o){
 let f=globalThis.shiosaiFish
 if(!f||!o.id)return ''
 return `<div class="label">プールの生き物</div><div class="grid">${[['auto','おまかせ'],...f.list(o)].map(([k,n])=>button('fish:'+k,k==='auto'?n+'<small>'+esc(f.autoName(o))+'</small>':n,'',(k==='auto'?f.isAuto(o):!f.isAuto(o)&&o.fish===k)?'on':'')).join('')}</div>`+info(esc(f.describe(o)))
}
function inspector(){
 let h=''
 if(tool==='plant'&&!moving){
  h=head('ろ過機を設置','plant')+W.machineMenu(planned)+row(button('turn','90° 回転','rotation'),button('tech:0','配管へ','pipe','primary'))
 }else if(tool==='tech'&&!moving){
  h=head(item()?H.name(m,item()):'水処理・配管','pipe')+W.operation(m,scene.net,focusId,linkStep,running)
 }else if(tool==='pool'&&!moving){
  h=head('プールを設置','pool')+W.poolTools(planned,dimension)+row(button('turn','90° 回転','rotation'),button('done','完了','check','primary'))
 }else if(tool==='tank'&&!moving){
  h=head('水槽を設置','tank')+tankPanel(planned)+row(button('turn','90° 回転','rotation'),button('done','完了','check','primary'))+info('床をクリックして連続で置けます。水槽は空の状態です。')
 }else if(moving){
  h=head('移動先を選ぶ','move')+info('空いている床をクリックします。')+row(button('turn','回転','rotation'),button('cancel','中止'))
 }else if(tool==='bench'){
  h=head('設備を置く','bench')+`<div class="grid">${['bench','tree','counter','sign','stand'].map(k=>button('decor:'+k,L.itemNames[k],k,k===decor?'on':'')).join('')}</div>`+row(button('turn','90° 回転','rotation'),button('done','完了','check','primary'))+info('床をクリックして配置します。')
 }else if(tool==='floor'){
  h=head('床を敷く','floor')+`<div class="grid">${surfaces.map(([k,n,col])=>button('surface:'+k,n,'',floor===k?'on':'')).join('')}</div>`+info('1マスは1 mです。対角の2点をドラッグして範囲を決めます。外壁と天井は自動で付きます。既存の床に重ねると床材を変更できます。')+button('done','完了','check','primary')
 }else if(tool==='wall'||tool==='door'){
  h=head(tool==='wall'?'間仕切り壁':'出入口',tool)
  h+=tool==='wall'?row(button('wall:wall','パネル壁','',wall==='wall'?'on':''),button('wall:oak','木の格子','',wall==='oak'?'on':''))+info('床の境界に沿ってドラッグします。壁の途中は「出入口」で開けられます。'):info('壁の上をクリック、またはドラッグで開口します。外壁に設けると来館者の入口になります。')
  h+=button('done','完了','check','primary')
 }else if(tool==='erase'){
  h=head('消去','erase')+info('水槽や設備をクリックして撤去します。壁は床との境界を選択し、床は中央から範囲をドラッグします。外壁は床の形に沿って再生成されます。')+button('done','完了','check','primary')
 }else if(item()){
  let o=item()
  h=head(titleWidth(o),o.kind)+(o.kind==='tank'?tankPanel(o):o.kind==='pool'?W.poolTools(o,dimension)+poolLife(o):info(`幅 ${o.w} m　奥行き ${o.d} m`))
  if(L.isWater(o))h+=W.linkSummary(m,scene.net.links.get(o.id))+info(check.goals.get(o.id)?'通路から観覧できます':'観覧できる通路がありません')
  if(o.kind==='stand')h+=button('sit','観客席から眺める','stand','inlineBtn primary')
  h+=row(button('move','移動','move'),button('turn','90° 回転','rotation'))+row(button('copy','複製','copy'),button('delete','撤去','erase','danger'))
  if(L.isWater(o))h+=button('visit',o.kind==='pool'?'プールサイドに立つ':'この水槽の前に立つ','walk','primary',!check.goals.get(o.id))
 }else if(panel==='mood'&&roomCell&&m.tiles[roomCell]){
  const r=World.roomsOf(m),room=r.list[r.id.get(roomCell)]
  h=head('部屋の照明','sun')+`<div class="grid">${Object.entries(World.MOODS).map(([k,[n,s]])=>button('mood:'+k,n+'<small>'+s+'</small>','',k===room.mood?'on':'')).join('')}</div>`+info(`この部屋の広さ ${room.cells.length} m²。壁と出入口で区切られた範囲が1つの部屋です。一人称で部屋に入ると、明るさが切り替わります。`)
 }else if(panel==='room'){
  h=head('建物の設定','settings')+`<label>施設名<input id="name" type="text" maxlength="14" value="${esc(m.name)}"></label>`+dimension(m,'ceiling','天井高',4,18)+`<div class="label">外壁の内装</div>`+row(...[['navy','紺'],['stone','石'],['oak','木']].map(([k,n])=>button('style:'+k,n,'',m.style===k?'on':'')))+`<label>照明　<output>${Math.round(m.light*100)}%</output><input id="lighting" type="range" min="50" max="150" value="${m.light*100}"></label>`+button('done','完了','check','primary')
 }else if(panel==='paths'){
  let n=check.goals.size
  h=head('動線を確認','path')+`<b>観覧可能　${n-check.blocked} / ${n} 基</b>`+info(check.doors.length?'外壁の最初の出入口を起点に調べました。':'外壁に入口がないため、開始位置を起点に調べました。')+info('濃い緑は各水槽・プールへの最短経路、薄緑は歩ける床、赤はつながっていない床です。')+
  [...check.goals].filter(([id,k])=>!k).map(([id])=>button('find:'+id,titleWidth(byId(id))+' を確認','pin')).join('')+button('done','確認を終える','check','primary')
 }else if(tool==='pin')h=head('ここから歩く','pin')+info('床の上をクリックすると、その場所から一人称視点に切り替わります。')
 const track=tool+'-'+focusId+'-'+panel+'-'+!!moving+'-'+linkStep
 if(box.dataset.track!==track){box.scrollTop=0;box.dataset.track=track}
 box.hidden=!h;box.innerHTML=h
 $('#readout').hidden=!!h
 let shift=h&&innerWidth>670?Math.min(288,innerWidth*.27):0
 if(shift!==shifted){scene.shift((shift-shifted)*.44,innerWidth<=670?0:0);shifted=shift}
 if(innerWidth<=670){
  let up=h?Math.min(180,box.offsetHeight)*.42:0
  scene.shift(0,up-(box._up||0));box._up=up
 }
}
// 指で操作するとき：設備を選ぶと、下に操作のボタンが並ぶ（設定の画面は「詳細」で開く）
function actionBar(){
 const o=!walking&&!moving?item():null,bar=$('#actions')
 app.classList.toggle('picked',!!o)
 if(!o){app.classList.remove('sheet');bar.innerHTML='';return}
 const water=L.isWater(o)
 bar.innerHTML=`<b>${esc(H.name(m,o))}</b>`+[button('info','詳細','settings'),button('move','移動','move'),button('turn','回転','rotation'),button('copy','複製','copy'),water?button('visit','前に立つ','walk','',!check.goals.get(o.id)):'',button('delete','撤去','erase','danger')].join('')+ib('done','x','選ぶのをやめる')
}
function fieldPanel(){
 const b=$('#service'),node=scene.net.nodes.get(serviceId)
 b.hidden=!(node&&walking)
 if(b.hidden){b.innerHTML='';return}
 let a=node.a
 b.innerHTML=head('ろ過機 '+H.serial(m,a),'plant','leave')+
 '<div class="readline">'+(node.out?'運転中':a.speed?'待機中':'停止中')+'<span>'+H.fmt(node.out)+' m³/h</span></div>'+
 info('ポンプ出力 '+a.speed+' %　ろ材の汚れ '+H.fmt(a.dirt)+' %')+
 row(button('fieldPower',a.speed?'停止':'再開','',a.speed?'danger':'primary'),button('fieldClean','逆洗','','',a.dirt<=0))+
 button('fieldEdit','水処理パネルへ','pipe','inlineBtn')
}
function refresh(){
 scene.showPipes=walking?seePipes:tool==='tech'||tool==='plant'
 $('#brandTitle').textContent=m.name
 $('[data-do=editor]').classList.toggle('active',!walking)
 $('[data-do=walk]').classList.toggle('active',walking)
 $('#topActions').innerHTML=(!walking?ib('undo','undo','元に戻す','',''+undo.length==='0')+ib('redo','redo','やり直す','',!redo.length)+'<div class="split"></div>':'')+
 `<button class="autosave" data-do="save" aria-label="保存">${icon(pristine?'check':'save',18)}<span>${pristine?'保存済み':'保存'}</span></button>`+ib('help','help','操作ガイド')+ib('menu','menu','メニュー')
 $('#stats').innerHTML=`<div class="stat">${icon('floor',19)}<b>${L.floorKeys(m).length} <em>m²</em></b></div><div class="split"></div>
 <div class="stat">${icon('tank',20)}<b>${counts()} <em>基</em></b></div><div class="split"></div>
 <button class="stat ${showRoute?'on':''} ${!check.doors.length||check.blocked?'bad':'good'}" data-do="route" title="入口からの動線を表示">${icon('path',19)}${!check.doors.length?'入口なし':check.blocked?check.blocked+' 基に未接続':'動線良好'}</button>${scene.net.nodes.size?'<div class="split"></div><button class="stat '+(scene.net.ok===counts()?'good':'bad')+'" data-do="tech:0" title="水処理と配管">'+icon('pipe',18)+(running?'運転 ':'循環 ')+scene.net.running+'/'+counts()+'</button>':''}`
 $('#readout').innerHTML='<button class="glass quickhall" data-do="menu">'+icon('hall',18)+'大型施設</button>'+ib('pin','pin','指定した位置から歩く','glass')+ib('room','settings','建物の設定','glass')
 $('#dock').innerHTML=toolset.map(([k,n],i)=>`${i===1||i===8?'<div class="split"></div>':''}<button data-do="tool:${k}" class="${tool===k||tool==='plant'&&k==='tech'?'active':''}" title="${n}　${i+1}">${icon(k,24)}${n}</button>`).join('')
 $('#viewOps').innerHTML=`<div class="glass stack">${ib('zin','plus','拡大')}${ib('zout','minus','縮小')}</div><div class="glass">${ib('grid','plan','真上と立体を切替')}${ib('spin','rotation','視点を90°回転')}${ib('home','target','全体を表示')}</div>`
 $('#tip').textContent=m.items.length===0&&!L.floorKeys(m).length?'「床」を選び、ドラッグで建物を作りましょう':tool==='tech'?(linkStep?'対象を選択して配管　 Esc で終了':'水槽・プール・ろ過機を選択　 Esc で終了'):moving?'床をクリックして移動　 R で回転':focusId?'ドラッグで移動　 R で回転　 Delete で撤去':({
  pool:'床に配置　 R で回転　 上陸場の向きも変更',plant:'空き床に設置　 R で回転',select:'ドラッグで移動　 右ドラッグで回転　 ホイールで拡大',tank:'床に配置　 R で回転　 Esc で完了',bench:'床に配置　 R で回転',wall:'マスの境界に沿ってドラッグ',floor:'ドラッグで床を作成　 1 マス ＝ 1 m',door:'壁をなぞって開口',erase:'対象をクリック　 床は中央からドラッグ',pin:'床を選択して一人称へ'
 })[tool]
 if(!walking)inspector()
 viewport.style.cursor=walking?'grab':tool==='select'&&!moving?'grab':'crosshair'
 $('#walkUI').hidden=!walking;app.classList.toggle('walking',walking)
 actionBar()
 $('#steps').textContent=touchUI?'左側を押して移動（前へ倒し込むと走る）　右側をなぞって見回す　タップで調べる':innerWidth<=680?'左のパッドで移動　画面をドラッグで見回す':'WASD で歩く　 ドラッグで見回す　 Shift で早歩き　 Esc で俯瞰'
 if(walking&&player?.swimY!=null)$('#steps').textContent=touchUI?'海の中：左側で見ている向きに泳ぐ　ジャンプで浮かぶ':'海の中：見ている向きに泳ぐ　Space で浮かぶ'
 if(player?.seated)$('#steps').textContent='観客席　 ドラッグで見回す　 移動で通路に戻る'
 if(player?.couple)$('#steps').textContent='ふたりの席　 ドラッグで見回す　 動くと立ち上がる'
 if(walking&&player?.fly)$('#steps').textContent=touchUI?'飛行中：左側で水平に移動（前へ倒し込むと高速）　上昇・下降は長押し':'飛行中：WASD で水平移動　 Space 上昇　 Shift 下降　 R 高速　 Q ゆっくり　 N 貫通　 F 着地'
 app.classList.toggle('flying',!!(walking&&player?.fly));$('#ghost').classList.toggle('on',!!player?.ghost);$('#fly').textContent=player?.fly?'着地':'飛ぶ'
 $('#walkOps').innerHTML=`<div class="glass">${m.items.some(o=>o.kind==='stand')?ib('stands','stand',player?.seated?'通路に戻る':'観客席へ',player?.seated?'on':''):''}${scene.net.nodes.size?ib('overlay','pipe','配管表示を切り替え',seePipes?'on':''):''}${ib('fly','fly',player?.fly?'着地する（F）':'飛ぶ（F・Space を2回）',player?.fly?'on':'')}${ib('entrance','home','入口に戻る')}${ib('snap','camera','館内を撮影')}${ib('hide','focus','表示を隠す')}</div>`
 fieldPanel();paintSelection();dirty=true
}
function cancel(){
 linkStep='';showRoute=false;scene.route(check,false);focusId=null;moving=null;tool='select';panel='';drag=null;cursor=null;refresh()
}
function toolChange(k){
 if(walking)mode(false)
 cancel()
 if(k==='tank'&&planned.kind!=='tank')planned=L.newItem('tank',0,0)
 if(k==='pool'&&planned.kind!=='pool')planned=H.pool(L.floorKeys(m).length<600?0:1)
 if(k==='plant'&&planned.kind!=='plant')planned=H.plant(1)
 if(k==='bench')planned=L.newItem(decor,0,0)
 tool=k;refresh()
}
function mutateItem(fn){
 if(moving){fn(moving);refresh();return}
 if(!item()){fn(planned);refresh();return}
 change(d=>{let o=d.items.find(v=>v.id===focusId);fn(o);return L.verify(d,o)})
}
// 俯瞰でタップした床：その場所に「ここへ移動」の小さなボタンを出す（押すと、そこから一人称で歩く）
let goAt=null
function walkSpot(x,z,base=0,maxR=10){
 const ok=(a,b)=>L.canWalk(m,a,b,.225,base)
 if(ok(x,z))return {x,z,base}
 // 水槽や岩の上をタップしたら、いちばん近い通路へ（最大 10 m）。館内をタップしたら館内の通路を優先（外へ出さない）
 const inside=!!m.tiles[L.key(Math.floor(x),Math.floor(z))]
 for(const same of inside?[true,false]:[false])
  for(let r=.4;r<=maxR;r+=.4)for(let a=0,n=Math.max(12,Math.round(r*8));a<n;a++){const q={x:x+Math.cos(a/n*2*Math.PI)*r,z:z+Math.sin(a/n*2*Math.PI)*r,base};if(ok(q.x,q.z)&&(!same||m.tiles[L.key(Math.floor(q.x),Math.floor(q.z))]))return q}
 return null
}
// 着いたときの向き：近くの水槽のほうへ。なければ、いちばん先まで開けている方向へ（壁に顔をつけて立たない）
function faceFrom(x,z,base=0){
 let best=0,score=-1
 const tanks=m.items.filter(o=>L.isWater(o)&&Math.hypot(o.x+o.w/2-x,o.z+o.d/2-z)<Math.max(16,(o.w+o.d)*.6))
 for(let k=0;k<24;k++){
  const yaw=k/24*2*Math.PI,dx=Math.sin(yaw),dz=-Math.cos(yaw)
  let free=0;for(let s=.3;s<=10;s+=.3){if(!L.canWalk(m,x+dx*s,z+dz*s,.1,base))break;free=s}
  let sc=Math.min(free,8)
  for(const o of tanks){const cx=o.x+o.w/2-x,cz=o.z+o.d/2-z,d=Math.hypot(cx,cz)||1,c=(cx*dx+cz*dz)/d;if(c>.85)sc+=10*c/Math.max(1,d/8)}
  if(sc>score){score=sc;best=yaw}
 }
 return best
}
// 水槽の正面に立つ位置（見学の場所から、水槽のほうを向く）
function tankPose(o){
 const cell=check?.goals?.get(o.id)
 if(!cell){const cx=o.x+o.w/2,cz=o.z+o.d/2,q=walkSpot(cx,cz,0,Math.max(o.w,o.d)/2+10);return q?{x:q.x,z:q.z,yaw:Math.atan2(cx-q.x,q.z-cz),pitch:0}:null}
 const v=L.viewFrom(m,o,cell);return {x:v.x,z:v.z,yaw:v.yaw,pitch:L.clamp(v.pitch,-.3,.35)}
}
function hideGo(){goAt=null;$('#goChip').hidden=true}
function placeChip(c,cx,cy){
 c.hidden=false
 const r=c.getBoundingClientRect(),W=innerWidth,Hh=innerHeight
 c.style.left=Math.min(Math.max(8,cx-r.width/2),W-r.width-8)+'px'
 c.style.top=Math.min(Math.max(60,cy-r.height-18),Hh-r.height-8)+'px'
}
// 水槽をタップ：その水槽の正面へ行くボタン（編集はとなりのボタンから）
function showTankGo(o,cx,cy){
 const q=tankPose(o);if(!q){selectItem(o.id);return}
 goAt={...q,ok:true,tank:o.id}
 const c=$('#goChip')
 c.innerHTML=`<button data-do="goHere" class="primary">${icon('walk',18)}この水槽の前へ</button><button data-do="editTank">編集</button>`
 placeChip(c,cx,cy)
}
function showGo(p,cx,cy){
 // 水槽の水面をタップ：その水槽の正面へ
 {const o=m.items.find(o=>L.isWater(o)&&p.x>o.x&&p.x<o.x+o.w&&p.z>o.z&&p.z<o.z+o.d);if(o&&tankPose(o)){showTankGo(o,cx,cy);return}}
 // デッキ（2 階・屋上テラス）の上をタップしたら、その高さへ
 let base=0
 if(p.y>3){const d=L.deckLevel?.(m,p.x,p.z,p.y);if(d!=null&&Math.abs(d-p.y)<1.5)base=d}
 let q=walkSpot(p.x,p.z,base);if(!q&&base){base=0;q=walkSpot(p.x,p.z,0)}
 const k=L.key(Math.floor(p.x),Math.floor(p.z)),room=!!m.tiles[k]
 if(!q&&!room){hideGo();return}
 goAt={...(q||{}),ok:!!q,k}
 if(q)goAt.yaw=faceFrom(q.x,q.z,base)
 const c=$('#goChip')
 c.innerHTML=(q?`<button data-do="goHere" class="primary">${icon('walk',18)}ここへ移動</button>`:`<span class="muted">ここは歩けません</span>`)+(room?`<button data-do="goRoom">部屋の照明</button>`:'')
 c.hidden=false
 const r=c.getBoundingClientRect(),W=innerWidth,Hh=innerHeight
 c.style.left=Math.min(Math.max(8,cx-r.width/2),W-r.width-8)+'px'
 c.style.top=Math.min(Math.max(60,cy-r.height-18),Hh-r.height-8)+'px'
}
function goHere(){
 if(!goAt?.ok)return
 const {x,z,yaw,pitch,base}=goAt;hideGo()
 player={x,z,yaw:yaw??scene.bearing*-1,pitch:pitch??0};if(base){player.base=base;player.eye=base+1.62}
 serviceId=null;approachId=null;autopilot=[];mode(true)
}
function pickRoom(p){
 const k=L.key(Math.floor(p.x),Math.floor(p.z))
 cancel();if(!m.tiles[k])return
 roomCell=k;panel='mood';refresh()
}
function selectItem(id){
 if(byId(id)?.kind==='plant'){inspectTech(id);return}
 cancel();focusId=id;refresh()
}
function rotate(o){
 ;[o.w,o.d]=[o.d,o.w];o.rot=(o.rot+1)%4
}
function deleteItem(id){
 if(!id)return
 change(d=>{d.items=d.items.filter(o=>o.id!==id);for(let o of d.items)if(o.filter===id)H.detach(o)})
 cancel()
}
function cursorPoint(x,y){
 if(!walking&&(tool==='door'||tool==='erase')){
  let p=scene.wallHit(x,y)
  if(p&&!(tool==='erase'&&scene.pick(x,y)))return p
 }
 return scene.locate(x,y)
}
function nearest(d,e){
 let t=d??e,x=Math.floor(t.x),z=Math.floor(t.z)
 const a=Math.round(t.x),b=Math.round(t.z)
 let distX=Math.abs(a-t.x),distZ=Math.abs(b-t.z)
 return distX<distZ?{d:'v',x:a,z,dist:distX}:{d:'h',x,z:b,dist:distZ}
}
function areaRect(a,b){
 let x=Math.floor(Math.min(a.x,b.x)),z=Math.floor(Math.min(a.z,b.z))
 return {x,z,w:1+Math.floor(Math.max(a.x,b.x))-x,d:1+Math.floor(Math.max(a.z,b.z))-z,h:.045}
}
function edgeList(a,b){
 let e=nearest(a),dx=Math.abs(b.x-a.x),dz=Math.abs(b.z-a.z),list=[]
 if(!a.wall&&Math.max(dx,dz)>.48)e.d=dx>=dz?'h':'v'
 let across=e.d==='h',b1=Math.floor(across?a.x:a.z),b2=Math.floor(across?b.x:b.z)
 for(let t=Math.min(b1,b2);t<=Math.max(b1,b2);t++){
  if(Math.abs(t)>L.LIM)continue
  let x=across?t:Math.round(a.x),z=across?Math.round(a.z):t
  let n=L.neighbors(e.d,x,z).map(p=>L.at(m,...p))
  if(tool==='door'&&!L.getEdge(m,e.d,x,z))continue
  if(n.every(Boolean)||(n.some(Boolean)&&(tool!=='wall'||L.getEdge(m,e.d,x,z)==='door')))list.push(L.edge(e.d,x,z))
 }
 return list
}
function candidate(pt){
 if(!pt)return null
 if(drag?.item){
  let q=drag.item
  return {...q,x:q.x+Math.round(pt.x-drag.at.x),z:q.z+Math.round(pt.z-drag.at.z)}
 }
 let o=moving||planned
 return {...o,x:Math.floor(pt.x)-Math.floor(o.w/2),z:Math.floor(pt.z)-Math.floor(o.d/2)}
}
function paintSelection(){
 if(!scene||walking)return
 dirty=true;scene.eraseGuide()
 if(item()&&!moving&&!drag?.item)scene.highlight(item(),0x00ffda,.14)
 let p=cursor
 if(!p||panel)return
 if(tool==='tech'&&linkStep==='via')scene.highlight(areaRect(p,p),0xffbd62,.65)
 let a=drag?.at||p
 if(moving||['tank','pool','plant','bench'].includes(tool)||drag?.item){
  let o=candidate(p);scene.highlight(o,L.verify(m,o)?0xff6548:0x50ffe0,.48);return
 }
 if(['wall','door'].includes(tool)||tool==='erase'&&nearest(a).dist<.18){
  for(let k of edgeList(a,p)){
   let {x,z,d}=L.parseEdge(k),h=d==='h'
   scene.highlight({x:x-(h?0:.095),z:z-(h?.095:0),w:h?1:.19,d:h?.19:1,h:tool==='door'?1.52:1.5},tool==='erase'?0xff7652:0x67ffcf,.56)
  }
 }else if(tool==='erase'||tool==='floor'||tool==='pin')scene.highlight(areaRect(a,p),tool==='erase'?0xff5650:0x50ffe0,.49)
}
function applyAt(a,p,id,wasDragged){
 if(moving||['tank','pool','plant','bench'].includes(tool)||drag?.item){
  let o=candidate(p),reason=L.verify(m,o)
  if(reason){note(reason,true);return}
  let changed=change(d=>{
   if(o.id)Object.assign(d.items.find(q=>q.id===o.id),o)
   else partCopy(d,o)
  })
  if(changed&&moving)cancel()
  return
 }
 if(tool==='tech'){if(!wasDragged)pickCircuit(id,p);return}
 if(tool==='select'){if(!wasDragged){if(id||!p)selectItem(id)}return}
 if(tool==='pin'){
  if(!L.canWalk(m,p.x,p.z)){note('壁や水槽から少し離れた通路を選んでください',true);return}
  player={x:p.x,z:p.z,yaw:scene.bearing*-1,pitch:0};mode(true);return
 }
 if(tool==='erase'&&id&&!wasDragged){deleteItem(id);return}
 if(['wall','door'].includes(tool)||tool==='erase'&&nearest(a).dist<.18){
  let arr=edgeList(a,p)
  if(!arr.length){note(tool==='door'?'出入口を設ける壁を選んでください':'床の境界を選んでください',true);return}
  change(d=>{
   for(let k of arr){
    if(tool==='erase')delete d.walls[k];else d.walls[k]=tool==='door'?'door':wall
   }
   for(let o of d.items){let reason=L.verify(d,o);if(reason)return reason}
  })
  return
 }
 let q=areaRect(a,p)
 if(Math.max(Math.abs(q.x),Math.abs(q.z),Math.abs(q.x+q.w),Math.abs(q.z+q.d))>L.LIM){note(`敷地の上限は${L.LIM*2} × ${L.LIM*2} mです`,true);return}
 change(d=>{
  if(tool==='floor')L.rect(d,q.x,q.z,q.w,q.d,floor)
  else if(tool==='erase'){
   for(let x=q.x;x<q.x+q.w;x++)for(let z=q.z;z<q.z+q.d;z++)delete d.tiles[L.key(x,z)]
   for(let o of d.items)if(L.verify(d,o))return '先に水槽や設備を移動してください'
   for(let k of Object.keys(d.walls)){
    let {d:axis,x,z}=L.parseEdge(k)
    if(L.neighbors(axis,x,z).some(p=>L.at(m,...p)&&!L.at(d,...p)))delete d.walls[k]
   }
  }
 })
}
function partCopy(d,o){let v=clone(o);delete v.id;L.part(d,v)}


function mode(v){
 if(v&&!player){note('歩ける床を作ってから一人称に切り替えます',true);toolChange('floor');return}
 if(walking===v)return
 if(!v){if(player?.fly||player?.fall!=null)backHome();returnToDeck();serviceId=null;approachId=null}
 hideGo();cancel();walking=v;app.classList.remove('hiddenUI');keys={};autopilot=[];joystick=[0,0];drag=null;points.clear()
 scene.resize();refresh();scene.renderer.shadowMap.needsUpdate=true
}
function showMenu(page='menu'){
 drag=null;keys={};modal.hidden=false;let text=head('設計プロジェクト','cube','close')
 if(page==='help'){
  text=head('操作ガイド','help','close')+`
  <h3>建物を作る</h3><p>メニューから「更地」を開き、「床」で四角くドラッグして敷地に床を敷きます。重ねると変形した建物も作れます。外周の壁と天井は自動で付きます。</p>
  <h3>展示室を区切る</h3><p>「壁」でマスの境界をなぞり、「出入口」で壁を開けます。外壁の出入口は館内の開始地点、室内の出入口は通り抜け用です。俯瞰では壁の上部と天井を省略します。</p>
  <h3>海獣用プール・観客席</h3><p>「プール」から大きさ、水深、上陸場を選びます。「設備」で観客席を置き、一人称で右下の階段を押すと席から見渡せます。天井高は建物の設定で18 mまで変えられます。</p>
  <h3>水処理・配管</h3><p>「水処理」でろ過機を設置し、「配管へ」から自動配管、または「配管する」で水槽とろ過機を順に選びます。橙は取水、緑は戻り、灰色は停止中の管です。配管は床下にあり、壁を横切れます。プールの掘り込みは避けます。</p>
  <p>一巡の目安は水量を流量で割った時間です。目標を下回る流量のときは、管径を広げるか別のろ過機に分けます。時間を進めてろ材が汚れたら逆洗します。数値はゲーム用の仮定です。</p>
  <h3>水槽と設備</h3><p>大きさを選んで床をクリック。設置後も「選択」でドラッグして動かせます。水槽の高さは台座込みです。R で回転、Delete で撤去、Ctrl ＋ Z で戻します。</p>
  <h3>機械室を見学する</h3><p>「水処理」でろ過機を選び「ろ過機の前に立つ」を押します。一人称でオレンジ色の機械を地図上で選ぶと、自動で歩いて点検に向かいます。</p>
  <h3>実際に歩いて確認</h3><p>俯瞰では右ドラッグで回転し、左ドラッグで平行移動します。ピンで開始位置を選べます。一人称では WASD または左下のパッドで移動、ドラッグで視線を動かします。地図の床を押すと、そこまで自動で歩きます。</p>
  <h3>自由に飛ぶ</h3><p>一人称で F（または Space を2回）で飛び立ちます。WASD で水平に移動、Space で上昇、Shift で下降、R で高速、Q でゆっくり。キーを離すとその場にとどまります。N で「貫通」にすると、壁やガラスを抜けて水槽の中にも入れます。もう一度 F で真下の床に着地します（屋根の上や水槽の中なら、飛び立った場所に戻ります）。スマホは「飛ぶ」ボタンと、長押しの「上昇」「下降」です。</p>
  <p>V で視点の切替、H で操作表示の切替、Esc で戻ります。設計はこのブラウザに自動保存されます。</p>`
 }else if(page==='replace'){
  text=head('この間取りで始めますか','home','close')+info('現在の設計は「直前の設計を開く」に残ります。2つ以上の設計を残すときは先に書き出してください。')+row(button('export','書き出す','download'),button('replace','開く','check','primary'))
 }else{
  if(storageBackup())text+=button('backup','直前の設計を開く','undo','inlineBtn')
  if(legacyRaw())text+=button('legacy','開けなかった元の設計を書き出す','download','inlineBtn')
  {const t=touchUI?'指':'マウス',up=(touchUI?!lookFlip:lookFlip)?'上を向く':'下を向く',right=(touchUI?!lookFlipX:lookFlipX)?'右を向く':'左を向く'
   text+='<div class="label">一人称の操作</div>'+button('lookflip',(lookFlip?'視点の上下：反転中':'視点の上下：標準')+'<small>'+t+'を上に動かすと'+up+'</small>','rotate','',false)+button('lookflipx',(lookFlipX?'視点の左右：反転中':'視点の左右：標準')+'<small>'+t+'を右に動かすと'+right+'</small>','rotate','',false)}
  text+='<div class="label">大型施設</div><div class="grid bigPlans">'+[['arena','海獣スタジアム','32 m プール・観客席'],['rescue','海獣ケア館','上陸場・隔離プール'],['abyss','大回遊ホール','48 m プール・天井高 18 m'],['atrium','空の大ホール','64 × 50 m']].map(([k,n,s])=>button('new:'+k,n+'<small>'+s+'</small>')).join('')+'</div>'
  text+='<div class="label">展示室の試作</div><div class="grid bigPlans">'+[
   ['nightGlass','夜の大窓','青い連窓と紫の水紋'],
   ['sunArena','光のアリーナ','直径24 m・天井リング'],
   ['rockWalk','岩礁の回廊','曲線の手すりと青い床'],
   ['jellyArc','クラゲの光廊','せり出す4面の展示窓']
  ].map(([k,n,s])=>button('new:'+k,n+'<small>'+s+'</small>')).join('')+'</div>'
  text+=`<div class="label">間取りを選択</div><div class="grid">${[['world','しおさい全館','5 棟を廊下でつなぐ・浜辺と海'],['land','更地','自由に建築'],['empty','空の建物','20 × 14 m'],['trial','試作の展示室','水槽 2 基'],['compact','小さな展示室','水槽 5 基'],['gallery','中央ホール','水槽 11 基'],['loop','回遊ホール','水槽 25 基']].map(([k,n,s])=>button('new:'+k,n+`<small>${s}</small>`)).join('')}</div>`+
  row(button('export','設計図の書き出し','download'),button('import','読み込み','upload'))+button('snap','現在の景色を画像で保存','camera')+button('fullscreen','全画面表示を切り替える','focus')+button('help','操作ガイド','help')+info('このブラウザに自動保存します。ほかの端末に移すときは、設計図のファイルをお使いください。')
 }
 $('#dialog').innerHTML=text
}
function inspectTech(id=0,cmd=''){
 if(tool!=='tech'){cancel();tool='tech'}
 focusId=id||null;linkStep=cmd;cursor=null;drag=null;box.scrollTop=0;refresh()
}
function pickCircuit(id,p){
 let o=byId(id),a=item()
 if(linkStep==='via'){
  let x=Math.floor(p.x),z=Math.floor(p.z)
  if(!L.at(m,x,z)||m.items.some(g=>g.kind==='pool'&&L.occupied(g,x+.5,z+.5))){note('プールの外にある床を指定してください',true);return}
  const saved=change(d=>{
   const q=d.items.find(u=>u.id===a.id);q.via=[x,z]
   if(!H.report(d).links.get(q.id)?.path)return 'この位置から配管を通せません'
  })
  if(saved)inspectTech(a.id)
  return
 }
 if(!o||(!L.isWater(o)&&o.kind!=='plant')){
  if(linkStep)note('水槽、プール、ろ過機から選んでください',true)
  else if(item())inspectTech()
  return
 }
 if(!linkStep||!a){inspectTech(id,linkStep?'pair':'');return}
 if((a.kind==='plant')===(o.kind==='plant')){
  note(a.kind==='plant'?'水槽かプールを選んでください':'ろ過機を選んでください',true);return
 }
 let plant=a.kind==='plant'?a:o,other=plant===a?o:a
 let changed=change(d=>{
  let target=d.items.find(k=>k.id===other.id)
  target.filter=plant.id;delete target.via
  if(!H.report(d).links.get(other.id)?.path)return '配管が届きません。床をつないでください'
 })
 if(changed||other.filter===plant.id){
  note(H.serial(m,other)+' と '+H.serial(m,plant)+' を接続しました')
  inspectTech(other.id)
 }
}
// お楽しみスポット：近くに立つと画面の下にボタン（座る・ガチャを回す・記念撮影）
let funNear=null,funTimer=0,funKey=''
// エレベーター：かごの中ならその階から動かす。外で近くにいて、かごが別の階なら呼ぶ
let ride=null
function liftNear(){
 const p=player,base=p.base||0
 for(const g of m.decks||[]){
  if(!g.lift)continue
  const top=base>g.h-1.5;if(!top&&base>1)continue
  const lvl=top?'top':'bottom',at=L.liftAt.get(g)||'bottom',inside=p.x>g.x&&p.x<g.x+g.w&&p.z>g.z&&p.z<g.z+g.d
  if(inside&&at===lvl)return {g,kind:'go',lvl}
  if(!inside&&at!==lvl&&Math.hypot(g.x+g.w/2-p.x,g.z+g.d/2-p.z)<4.8)return {g,kind:'call',lvl}
 }
 return null
}
function startRide(g,to,carry){
 const y0=(L.liftAt.get(g)||'bottom')==='top'?g.h:0,y1=to==='top'?g.h:0
 ride={g,to,y0,y1,t:0,dur:2.2+Math.abs(y1-y0)/3.2,carry};autopilot=[]
 $('#funChip').hidden=true;funKey='ride'
}
function rideStep(dt){
 const r=ride;r.t+=dt
 const k=Math.min(1,r.t/r.dur),e=k*k*(3-2*k),y=r.y0+(r.y1-r.y0)*e
 scene.decks?.lift(r.g,y,null)
 if(r.carry){player.base=y;player.lastBase=y;player.eye=y+1.62}
 dirty=true
 if(k>=1){L.liftAt.set(r.g,r.to);scene.decks?.lift(r.g,y,r.to);ride=null;funKey='';refresh()}
}
function funScan(){
 const p=player,el=$('#funChip')
 let key='',html='',near=null
 if(walking&&p&&!p.fly&&p.swimY==null&&!ride&&!p.couple){
  const lf=liftNear()
  if(lf){
   near=lf;key='lift:'+lf.kind+lf.lvl
   const label=lf.kind==='call'?'エレベーターを呼ぶ':lf.lvl==='bottom'?'屋上テラスへ上がる':'1階へ下りる'
   html=`<span class="muted">エレベーター</span><button data-do="fun:lift">${icon('floor',18)}${label}</button>`
  }else if(!(p.base>.5)){
   let bd=2.2
   for(const o of m.items){
    if(o.kind!=='couple'&&o.kind!=='photo'&&o.kind!=='gacha')continue
    const [fx,fz]=L.FRONT[o.rot],d=Math.hypot(o.x+o.w/2+fx*1.3-p.x,o.z+o.d/2+fz*1.3-p.z)
    if(d<bd){bd=d;near=o}
   }
   if(near){
    const [label,cmd,i]=near.kind==='couple'?['ふたりで座る','fun:sit','couple']:near.kind==='gacha'?['ガチャを回す（300円）','fun:gacha','gacha']:['記念撮影','fun:photo','photo']
    key='item:'+near.id;html=`<span class="muted">${esc(L.itemNames[near.kind])}</span><button data-do="${cmd}">${icon(i,18)}${label}</button>`
   }
  }
 }
 funNear=near
 // 再設計などで描き直したかごを、今いる階へ合わせる
 if(!ride)for(const g of m.decks||[])if(g.lift){const at=L.liftAt.get(g)||'bottom';scene.decks?.lift(g,at==='top'?g.h:0,at)}
 if(key===funKey)return
 funKey=key;el.hidden=!key;el.innerHTML=html
}
function funAct(k){
 const o=funNear;if(!o)return
 if(k==='lift'){
  if(o.kind==='call')startRide(o.g,o.lvl,false)
  else{const to=o.lvl==='bottom'?'top':'bottom';player.couple=false;startRide(o.g,to,true)}
  return
 }
 const [fx,fz]=L.FRONT[o.rot],cx=o.x+o.w/2,cz=o.z+o.d/2
 if(k==='sit'){
  // 貝の席に腰かけて、正面（水槽の方）を見る。動くと立ち上がる
  if(!player.seated)lastDeck=player
  player={x:cx+fx*.12,z:cz+fz*.12,yaw:Math.atan2(-fx,-fz),pitch:-.06,eye:1.12,base:0,seated:true,couple:true}
  funNear=null;funKey='';$('#funChip').hidden=true;dirty=true;refresh();return
 }
 if(k==='photo'){
  // 撮る人の位置へ下がって、額を正面から写す
  player={x:cx+fx*3.4,z:cz+fz*3.4,yaw:Math.atan2(fx,fz),pitch:.04,eye:1.5,base:0}
  dirty=true;$('#funChip').hidden=true;funNear=null;funKey=''
  requestAnimationFrame(()=>requestAnimationFrame(()=>act('snap')));return
 }
 if(k==='gacha')showGacha()
}
function showGacha(){
 const p=Fun.draw()
 let got=[];try{got=JSON.parse(localStorage.getItem('shiosai.gacha')||'[]')}catch{}
 const fresh=!got.includes(p.key);if(fresh)got.push(p.key)
 try{localStorage.setItem('shiosai.gacha',JSON.stringify(got))}catch{}
 drag=null;keys={};modal.hidden=false;$('#funChip').hidden=true;funKey=''
 $('#dialog').innerHTML=head('ガチャガチャ','gacha','close')+`<div class="gachaCard"><img src="${Fun.photoOf(p.key)}" alt="">
  <div class="stars">${'★'.repeat(p.star)}${'☆'.repeat(3-p.star)}</div>
  <div class="name">${esc(p.name)}のフィギュア ${fresh?'<span class="new">NEW</span>':''}</div>
  <div class="count">集めたフィギュア ${got.length} / ${Fun.PRIZES.length}</div></div>`+row(button('fun:gacha','もう1回','gacha','primary'),button('close','閉じる','check'))
}
function returnToDeck(){
 if(!player?.seated)return
 player=lastDeck||entrancePose()
 lastDeck=null;dirty=true
}
function takeSeat(o){
 if(!o)return
 if(!player?.seated)lastDeck=player
 serviceId=null;approachId=null;player=seatView(o);autopilot=[];mode(true);refresh()
}
function storageBackup(){
 try{return repair(decode(localStorage.getItem(slot+'.backup')))?.plan||null}catch{return null}
}
function legacyRaw(){try{return localStorage.getItem(slot+'.legacy')}catch{return null}}
function switchPlan(v){
 running=false
 modal.hidden=true;mode(false);cancel()
 if(JSON.stringify(m)!==JSON.stringify(v))try{localStorage.setItem(slot+'.backup',encode(m))}catch{}
 change(d=>{
  for(let key in d)delete d[key]
  Object.assign(d,clone(v))
 },true)
 scene.bearing=.42;scene.lift=.86;scene.fit(m)
 if(!L.floorKeys(m).length)toolChange('floor')
 refresh()
}
function stepPlant(n){
 if(m.items.some(o=>o.kind==='plant'))change(d=>{H.simulate(d,n)})
 else note('先にろ過機を設置してください',true)
}
function circuitLabels(){
 let tags=$('#labels')
 if(walking||!scene.showPipes){tags.replaceChildren();return}
 let nodes=[]
 let rect=viewport.getBoundingClientRect()
 for(let o of m.items){
  if(!L.isWater(o)&&o.kind!=='plant')continue
  let pt=scene.screen.set(o.x+o.w/2,o.h+.06,o.z+o.d/2).project(scene.camera)
  if(Math.abs(pt.x)>1||Math.abs(pt.y)>1)continue
  let link=scene.net.links.get(o.id),a=link?link.state==='正常':scene.net.nodes.get(o.id).out>0
  let tag=document.createElement('div')
  tag.textContent=H.serial(m,o)
  tag.className=(o.kind==='plant'?'pump':'')+(a?'':' idle')+(focusId===o.id?' selected':'')
  tag.style.left=((pt.x+1)*rect.width*.5)+'px';tag.style.top=(rect.top+(1-pt.y)*rect.height*.5)+'px'
  nodes.push(tag)
 }
 tags.replaceChildren(...nodes)
}

function act(name){
 let [cmd,k,arg]=name.split(':')
 switch(cmd){
  case 'menu':case 'help':showMenu(cmd);return
  case 'close':modal.hidden=true;funNear=null;funKey='';return
  case 'fun':funAct(k);return
  case 'new':putAt=H.design(k);showMenu('replace');return
  case 'replace':switchPlan(putAt);return
  case 'onsite':{
   const o=byId(+k),p=H.servicePoint(m,check,o)
   if(!p){note('ろ過機の周りに通路を確保してください',true);return}
   player=L.viewFrom(m,o,p);serviceId=o.id;seePipes=true;mode(true);return
  }
  case 'fieldEdit':{let id=serviceId;mode(false);inspectTech(id);return}
  case 'fieldPower':case 'fieldClean':{
   if(!serviceId)return
   change(d=>{let a=d.items.find(o=>o.id===serviceId);if(cmd==='fieldClean')a.dirt=0;else a.speed=a.speed?0:100})
   return
  }
  case 'leave':serviceId=null;fieldPanel();return
  case 'tech':inspectTech(+k);return
  case 'units':toolChange('plant');return
  case 'level':planned=H.plant(+k);break
  case 'pool':planned=H.pool(+k);break
  case 'pick':inspectTech(focusId,focusId?'pair':'both');return
  case 'auto':{
   let prior=scene.net.connected
   change(d=>H.connectAll(d))
   note((scene.net.connected-prior)+' 基を接続しました。残り '+(counts()-scene.net.connected)+' 基')
   return
  }
  case 'cycle':case 'bore':case 'speed':mutateItem(o=>{o[cmd]=+k});return
  case 'clean':mutateItem(o=>{o.dirt=0});note('逆洗完了。ろ材の汚れを取り除きました');return
  case 'via':inspectTech(focusId,'via');return
  case 'direct':mutateItem(o=>{delete o.via});return
  case 'detach':mutateItem(o=>H.detach(o));return
  case 'edit':selectItem(+k);return
  case 'advance':stepPlant(+k);return
  case 'run':
   if(!scene.net.nodes.size){note('先にろ過機を設置してください',true);return}
   running=!running;lastHour=performance.now();break
  case 'sit':takeSeat(item());return
  case 'stands':{
   let seats=m.items.filter(o=>o.kind==='stand')
   if(!seats.length)return
   if(player?.seated){returnToDeck();refresh()}else takeSeat(seats.sort((a,b)=>Math.hypot(a.x+a.w/2-player.x,a.z+a.d/2-player.z)-Math.hypot(b.x+b.w/2-player.x,b.z+b.d/2-player.z))[0])
   return
  }
  case 'overlay':seePipes=!seePipes;break
  case 'lookflip':lookFlip=!lookFlip;try{localStorage.setItem('shiosai.lookFlip',lookFlip?'1':'')}catch{};showMenu();return
  case 'lookflipx':lookFlipX=!lookFlipX;try{localStorage.setItem('shiosai.lookFlipX',lookFlipX?'1':'')}catch{};showMenu();return
  case 'backup':putAt=storageBackup();if(putAt)showMenu('replace');return
  case 'legacy':{const raw=legacyRaw();if(raw){const url=URL.createObjectURL(new Blob([raw],{type:'application/json'}));download(url,'shiosai-floor-old.json');setTimeout(()=>URL.revokeObjectURL(url),1000)}return}
  case 'save':save();if(pristine)note('このブラウザに保存しました');return
  case 'export':{
   const url=URL.createObjectURL(new Blob([encode(m)],{type:'application/json'}));download(url,'shiosai-floor.json');setTimeout(()=>URL.revokeObjectURL(url),1000);return
  }
  case 'import':$('#import').click();return
  case 'snap':scene.renderer.quick=false;scene.draw(walking,player);download(viewport.toDataURL('image/png'),'shiosai-'+(walking?'walk':'plan')+'.png');modal.hidden=true;return
  case 'fullscreen':{let p=document.fullscreenElement?document.exitFullscreen?.():app.requestFullscreen?.();if(!p)note('全画面に対応していない環境です',true);else p.catch(()=>note('ブラウザで全画面が許可されていません',true));modal.hidden=true;return}
  case 'hide':app.classList.toggle('hiddenUI');scene.resize();dirty=true;return
  case 'undo':case 'redo':revise(cmd==='redo');return
  case 'editor':mode(false);return
  case 'walk':mode(true);return
  case 'cancel':case 'done':cancel();return
  case 'pin':toolChange('pin');return
  case 'goHere':goHere();return
  case 'editTank':{const id=goAt?.tank;hideGo();if(id)selectItem(id);return}
  case 'goRoom':{const k=goAt?.k;hideGo();if(k){const [x,z]=k.split(',').map(Number);pickRoom({x:x+.5,z:z+.5})}return}
  case 'room':cancel();panel='room';break
  case 'route':{
   let active=showRoute;cancel()
   if(active)return
   showRoute=true;scene.route(check,true);panel='paths';break
  }
  case 'find':selectItem(+k);scene.focus.set(item().x+item().w/2,0,item().z+item().d/2);break
  case 'tool':toolChange(k);return
  case 'surface':floor=k;break
  case 'wall':wall=k;break
  case 'decor':decor=k;planned=L.newItem(k,0,0);break
  case 'outline':mutateItem(o=>{
   if(o.kind!=='pool'||o.show)return
   if(k==='rect')delete o.round
   else if(k==='circle'&&o.w===o.d&&!o.shelf&&!o.beach)o.round=1
  });return
  case 'turn':mutateItem(rotate);return
  case 'tone':mutateItem(o=>o.tone=+k);return
  case 'air':mutateItem(o=>{if(+k)o.air=+k;else delete o.air});return
  case 'info':app.classList.toggle('sheet');return
  case 'peekClose':peek(null);return
  case 'mood':{
   const cell=roomCell
   change(d=>{
    const r=World.roomsOf(d),room=r.list[r.id.get(cell)];if(!room)return
    const moods={...(d.moods||{})};for(const c of room.cells)delete moods[c]
    // 消えた床に残った記録も片付ける
    for(const c of Object.keys(moods))if(!d.tiles[c])delete moods[c]
    if(k!=='normal')moods[cell]=k
    if(Object.keys(moods).length)d.moods=moods;else delete d.moods
   })
   roomCell=cell;panel='mood';refresh();return
  }
  case 'fly':toggleFly();return
  case 'ghost':toggleGhost();return
  case 'jump':if(walking&&player?.fly)return;if(walking&&player&&player.swimY!=null){player.rise=.7;return}if(walking&&player&&!player.seated&&player.jump==null){player.jump=0;player.leap=(keys.ShiftLeft||keys.ShiftRight||sprint)?1.3:1}return
  case 'fish':mutateItem(o=>{if(k==='auto')delete o.fish;else o.fish=k});return
  case 'delta':
   if(k==='ceiling'){
    change(d=>{if(d.items.some(o=>o.h>d.ceiling+Number(arg)-.3))return '高い水槽があるため天井を下げられません';d.ceiling+=Number(arg)})
   }else mutateItem(o=>o[k]=Math.round((o[k]+Number(arg))*10)/10)
   return
  case 'preset':{
   let [,w,d,h]=tankOptions[+k];planned=L.newItem('tank',0,0,{w,d,h:Math.min(h,m.ceiling-.3),tone:planned.tone});break
  }
  case 'style':change(d=>{d.style=k});return
  case 'delete':deleteItem(focusId);return
  case 'copy':case 'move':moving=clone(item());if(cmd==='copy'){delete moving.id;H.detach(moving);if(moving.kind==='plant')moving.dirt=0}break
  case 'visit':{
   let o=item(),p=check.goals.get(o.id);if(!p)return
   player=L.viewFrom(m,o,p);mode(true);return
  }
  case 'entrance':{
   player=entrancePose();autopilot=[];lastDeck=null;serviceId=null;approachId=null;refresh();return
  }
  case 'home':scene.bearing=.42;scene.lift=.86;scene.fit(m,shifted);break
  case 'grid':scene.lift=scene.lift>1.56?.86:1.5707;scene.bearing=scene.lift>1.56?0:.42;scene.fit(m,shifted);break
  case 'spin':scene.bearing+=Math.PI/2;scene.fit(m,shifted);break
  case 'zin':case 'zout':scene.span=L.clamp(scene.span*(cmd==='zin'?.82:1.22),4,maxSpan());break
 }
 refresh()
}
document.addEventListener('click',e=>{
 const b=e.target.closest('[data-do]')
 if(b&&!b.disabled)act(b.dataset.do)
 else if(e.target===modal)modal.hidden=true
})
$('#import').onchange=async e=>{
 let f=e.target.files[0];e.target.value=''
 if(!f)return
 try{
  if(f.size>8*1024*1024){note('ファイルが大きすぎます（8 MB まで）',true);return}
  let v;try{v=decode(await f.text())}catch{note('JSON として読めません。書き出した設計図（.json）を選んでください',true);return}
  const r=v&&typeof v==='object'?repair(v):null
  if(!r){note('この設計図は、今の版の形式や配置のルールに合わないため開けません',true);return}
  putAt=r.plan;showMenu('replace');if(r.fixed)note('今のルールに合わせて、水槽の後ろに壁を補います')
 }catch{note('この設計図は読み込めません',true)}
}
box.addEventListener('change',e=>{
 const t=e.target
 if(t.dataset&&t.dataset.dim){
  const k=t.dataset.dim,min=+t.dataset.min,max=+t.dataset.max,st=+t.dataset.step,raw=parseFloat(String(t.value).replace(/[０-９．]/g,c=>String.fromCharCode(c.charCodeAt(0)-0xFEE0)))
  if(!isFinite(raw)){refresh();return}
  let v=Math.min(max,Math.max(min,Math.round(raw/st)*st));v=Math.round(v*10)/10
  if(v!==raw)note(`${min}〜${max} の範囲で ${v} にしました`)
  if(k==='ceiling'){
   change(d=>{const old=d.ceiling;d.ceiling=v;for(const o of d.items){const r=L.verify(d,o);if(r){d.ceiling=old;return `天井 ${v} m では ${H.name(d,o)} が入りません`}}})
   refresh();return
  }
  mutateItem(o=>{o[k]=v;if(o.round&&k==='w')o.d=v});return
 }
 if(t.id==='name')change(d=>{d.name=e.target.value.trim()||'しおさい水族館'})
 if(e.target.id==='lighting')change(d=>{d.light=Number(e.target.value)/100})
})
box.addEventListener('input',e=>{
 if(e.target.id==='lighting'){$('#inspector output').textContent=e.target.value+'%';scene.model={...m,light:Number(e.target.value)/100};dirty=true}
})
function pinchMetrics(){
 let [[x1,y1],[x2,y2]]=[...points.values()]
 return [Math.hypot(x2-x1,y2-y1),Math.atan2(y2-y1,x2-x1),(x1+x2)*.5,(y1+y2)*.5]
}
viewport.oncontextmenu=e=>e.preventDefault()
viewport.onpointerdown=e=>{
 if(!walking)hideGo()
 e.preventDefault();viewport.setPointerCapture(e.pointerId);glide=null
 // 一人称：画面の左側に指を置くと、そこが移動のスティックになる（右側は見回す）
 if(walking&&e.pointerType==='touch'&&stickId===null&&e.clientX<innerWidth*.42){stickId=e.pointerId;stickAt=[e.clientX,e.clientY];floatStick(e.clientX,e.clientY);autopilot=[];return}
 points.set(e.pointerId,[e.clientX,e.clientY])
 if(points.size>=2){drag=null;pinch=pinchMetrics();pinchTurn=0;pinchFree=false;return}
 if(walking&&app.classList.contains('hiddenUI')){act('hide');return}
 let x=e.clientX,y=e.clientY,p=cursorPoint(x,y),id=!walking&&!p?.wall&&['select','erase','tech'].includes(tool)?scene.pick(x,y):null
 touch=e.pointerType==='touch'
 let a={x,y,lastX:x,lastY:y,at:p,id,moved:false,btn:e.button,which:e.pointerId,t0:performance.now(),vx:0,vy:0}
 // 指で操作するときは、選んである設備だけをドラッグで動かせる（ほかは画面のスクロール）
 if(!walking&&e.button===0&&tool==='select'&&!moving&&id&&!panel&&(!touch||id===focusId))a.item=clone(byId(id))
 drag=a;cursor=p
 if(walking){autopilot=[];return}
 paintSelection()
}
viewport.onpointermove=e=>{
 let x=e.clientX,y=e.clientY
 if(e.pointerId===stickId){moveStick(x,y);return}
 if(points.has(e.pointerId))points.set(e.pointerId,[x,y])
 if(points.size>=2&&pinch){
  if(walking)return
  let a=pinchMetrics()
  scene.shift(pinch[2]-a[2],pinch[3]-a[3])
  // 2本指の中心を動かさずに拡大・縮小する
  let q=scene.locate(a[2],a[3]);scene.span=L.clamp(scene.span*pinch[0]/Math.max(2,a[0]),4,maxSpan())
  scene.setupCamera(false,player);let r=scene.locate(a[2],a[3]);if(q&&r){scene.focus.x+=q.x-r.x;scene.focus.z+=q.z-r.z}
  // 回転は、はっきりひねったときだけ（拡大のつもりで回ってしまわないように）
  let turn=Math.atan2(Math.sin(a[1]-pinch[1]),Math.cos(a[1]-pinch[1]));pinchTurn+=turn
  if(!pinchFree&&Math.abs(pinchTurn)>.3)pinchFree=true
  if(pinchFree)scene.bearing-=turn
  pinch=a;dirty=true;return
 }
 if(!drag){
  if(!walking&&(tool!=='select'||moving)&&(tool!=='tech'||linkStep==='via'||moving)){let c=cursorPoint(x,y);if(c!==cursor){cursor=c;paintSelection()}}
  return
 }
 if(e.pointerId!==drag.which)return
 let dx=x-drag.lastX,dy=y-drag.lastY
 drag.lastX=x;drag.lastY=y
 if(Math.hypot(x-drag.x,y-drag.y)>(touch?8:4))drag.moved=true
 if(walking){
  // 指：指を動かした向きに視点が向く（ゲームの操作と同じ）。マウス：画面をつかんで回す
  // 視点の上下は設定で反転できる（メニューの「視点の上下を反転」）
  const flip=lookFlip?-1:1,flipX=lookFlipX?-1:1
  if(touch){player.yaw+=dx*.0058*flipX;player.pitch=L.clamp(player.pitch-dy*.0052*flip,-1.38,1.38)}
  else{player.yaw-=dx*.0042*flipX;player.pitch=L.clamp(player.pitch+dy*.0038*flip,-1.38,1.38)}
 }else if(drag.btn===2){
  scene.bearing-=dx*.007;scene.lift=L.clamp(scene.lift+dy*.006,.24,1.5707)
 }else if(drag.btn===1||(!drag.item&&!moving&&['select','tech'].includes(tool))){
  if(drag.moved){scene.shift(-dx,-dy);let k=.35,ms=Math.max(1,e.timeStamp-(drag.ts||e.timeStamp-16));drag.vx=drag.vx*(1-k)+dx/ms*16*k;drag.vy=drag.vy*(1-k)+dy/ms*16*k;drag.ts=e.timeStamp}
 }else{
  cursor=cursorPoint(x,y)
  paintSelection()
 }
 dirty=true
}
viewport.onpointerup=e=>{
 if(e.pointerId===stickId){releaseStick();return}
 points.delete(e.pointerId)
 if(pinch){if(points.size===0)pinch=null;return}
 let a=drag;if(!a||a.which!==e.pointerId)return
 // 一人称で、指で軽くタップ：その先にある水槽や観客席を調べる
 if(walking&&(touch||a.btn===0)&&!a.moved&&performance.now()-a.t0<500){drag=null;interact(e.clientX,e.clientY);return}
 // 俯瞰で、指を払ったあとは少しのあいだ滑る
 if(!walking&&touch&&a.moved&&!a.item&&!moving&&Math.hypot(a.vx,a.vy)>1.5)glide=[a.vx,a.vy]
 if(!walking&&a.btn===0){
  let p=cursorPoint(e.clientX,e.clientY)
  const tankTap=a.item&&!a.moved&&tool==='select'&&!moving&&L.isWater(byId(a.id))
  if(tankTap)showTankGo(byId(a.id),e.clientX,e.clientY)
  else if(a.item&&!a.moved)selectItem(a.id)
  else if(a.at&&p)applyAt(a.at,p,a.id,a.moved)
  if(!tankTap){if(tool==='select'&&!a.moved&&p&&!moving)showGo(scene.surfaceAt(e.clientX,e.clientY)||p,e.clientX,e.clientY);else hideGo()}
 }
 drag=null;cursor=null;paintSelection()
}
viewport.onpointercancel=e=>{if(e.pointerId===stickId)releaseStick();drag=null;cursor=null;pinch=null;points.clear();paintSelection()}
viewport.onpointerleave=()=>{if(!drag&&cursor){cursor=null;paintSelection()}}
viewport.onwheel=e=>{
 e.preventDefault()
 if(walking){
  scene.eye.fov=L.clamp(scene.eye.fov+e.deltaY*.043,42,90);scene.eye.updateProjectionMatrix()
 }else{
  let q=scene.locate(e.clientX,e.clientY);scene.span=L.clamp(scene.span*Math.exp(e.deltaY*.0012),4,maxSpan())
  scene.setupCamera(false,player);let p=scene.locate(e.clientX,e.clientY)
  if(q&&p){scene.focus.x+=q.x-p.x;scene.focus.z+=q.z-p.z}
 }
 dirty=true
}
let pad=$('#touchPad')
function stick(e){
 let r=pad.getBoundingClientRect(),a=(e.clientX-r.x-r.width/2)/32,b=(e.clientY-r.y-r.height/2)/32,n=Math.max(1,Math.hypot(a,b))
 // 前へ大きく倒し込むと走る（浮かぶスティックと同じ）
 sprint=Math.hypot(a,b)>1.3&&b<-.5
 joystick=[a/n,b/n];pad.firstElementChild.style.transform=`translate(${32*a/n}px,${32*b/n}px)`;pad.classList.toggle('run',sprint)
}
pad.onpointerdown=e=>{pad.setPointerCapture(e.pointerId);autopilot=[];stick(e)}
pad.onpointermove=e=>{if(pad.hasPointerCapture(e.pointerId))stick(e)}
pad.onpointerup=pad.onpointercancel=pad.onlostpointercapture=()=>{joystick=[0,0];sprint=false;pad.classList.remove('run');pad.firstElementChild.style.transform=''}
// 浮かぶスティック：触れたところが中心。前へ大きく倒し込むと走る
function floatStick(x,y){pad.classList.add('floating');pad.style.left=(x-52)+'px';pad.style.top=(y-52)+'px'}
function moveStick(x,y){
 let a=(x-stickAt[0])/46,b=(y-stickAt[1])/46,n=Math.hypot(a,b)
 sprint=n>1.35&&b<-.5
 if(n>1){a/=n;b/=n}
 joystick=[a,b];pad.firstElementChild.style.transform=`translate(${32*a}px,${32*b}px)`;pad.classList.toggle('run',sprint)
}
function releaseStick(){stickId=null;stickAt=null;joystick=[0,0];sprint=false;pad.classList.remove('floating','run');pad.style.left=pad.style.top='';pad.firstElementChild.style.transform=''}
function interact(x,y){
 scene.locate(x,y);const id=scene.pick(x,y),o=byId(id)
 if(!o){peek(null);return}
 if(o.kind==='stand'){takeSeat(o);return}
 if(o.kind==='plant'){serviceId=o.id;fieldPanel();return}
 if(L.isWater(o))peek(o)
}
// 一人称で調べた水槽の札
function peek(o){
 const b=$('#peek');if(!o){b.hidden=true;return}
 const f=globalThis.shiosaiFish,isTank=o.kind==='tank'
 b.innerHTML=head(H.name(m,o),isTank?'tank':'pool','peekClose')+(isTank&&f?info(esc(f.themes.find(t=>t[0]===f.current(o))?.[1]||''))+info(esc(f.describe(o)))+(f.tankPage(o)?`<p><a class="tankLink" href="${esc(f.tankPage(o))}" target="_blank" rel="noopener">近いテーマの見本水槽を見る ↗</a></p>`:''):f?info(esc(f.describe(o)))+info(`幅 ${o.w} m　奥行き ${o.d} m　水深 ${o.depth} m`):info(`幅 ${o.w} m　奥行き ${o.d} m`))
 b.hidden=false
}
// ミニマップ：床・壁・水槽の絵は、設計が変わったときだけ描き直して取っておく（毎コマ全館を描くと重い）
let radarBase=null,radarSig=''
function radarSignature(){
 let k=0;for(const o of m.items)k+=o.x*3+o.z*7+o.w*11+o.d*13+o.id
 return [m.seed,m.items.length,k,Object.keys(m.walls).length,Object.keys(m.tiles).length].join(',')
}
function radar(){
 let c=mini.getContext('2d'),w=424,h=272
 if(mini.width!==w)mini.width=w;if(mini.height!==h)mini.height=h
 const sig=radarSignature()
 if(sig!==radarSig||!radarBase){
  radarSig=sig;radarBase??=document.createElement('canvas');radarBase.width=w;radarBase.height=h
  const g=radarBase.getContext('2d')
  let {l,r,t,b}=L.floorBounds(m),s=Math.min((w-12)/(r-l),(h-12)/(b-t)),dx=w*.5-(l+r)*.5*s,dz=h*.5-(t+b)*.5*s
  mapTransform={s,dx,dz}
  g.setTransform(1,0,0,1,0,0);g.clearRect(0,0,w,h);g.setTransform(s,0,0,s,dx,dz)
  g.fillStyle='#496276'
  for(let id of L.floorKeys(m))g.fillRect(...id.split(',').map(Number),1.025,1.025)
  for(let o of L.wallMap(m).values()){
   g.fillStyle=o.type==='door'?'#95ecd5':'#fafefe'
   if(o.d==='h')g.fillRect(o.x,o.z-.072,1,.144);else g.fillRect(o.x-.072,o.z,.144,1)
  }
  for(let o of m.items){g.fillStyle=L.isWater(o)?'#38c6dc':o.kind==='plant'?'#fd9040':o.kind==='stand'?'#256390':o.kind==='tree'?'#5aab83':'#c19560';g.fillRect(o.x+.04,o.z+.04,o.w-.08,o.d-.08)}
 }
 const {s,dx,dz}=mapTransform
 c.setTransform(1,0,0,1,0,0);c.clearRect(0,0,w,h);c.drawImage(radarBase,0,0)
 c.setTransform(s,0,0,s,dx,dz)
 c.fillStyle='#7effe2';for(let [x,z] of autopilot)c.fillRect(x-.095,z-.095,.19,.19)
 c.translate(player.x,player.z);c.rotate(player.yaw)
 c.beginPath();c.moveTo(0,0);c.arc(0,0,3,-Math.PI*.72,-Math.PI*.28);c.closePath();c.fillStyle='#fff7bf5e';c.fill()
 c.fillStyle='#fff896';c.strokeStyle='#163046';c.lineWidth=.075
 let k=Math.max(.8,12/s);c.beginPath();c.moveTo(0,-k);c.lineTo(k*.62,k*.67);c.lineTo(0,k*.42);c.lineTo(-k*.62,k*.67);c.closePath();c.fill();c.stroke()
 {const b=player.base||0,i=Math.floor(player.x),j=Math.floor(player.z),inside=L.at(m,i,j)
  const onEsc=L.escalatorAt(m,player.x,player.z,b)
  const f=b<-1&&!L.inBowl(m,player.x,player.z)?'地下 B1':onEsc?'エスカレーター':ride?'エレベーター':b>12?((m.decks||[]).some(g=>!g.staff&&player.x>g.x&&player.x<g.x+g.w&&player.z>g.z&&player.z<g.z+g.d&&Math.abs(g.h-b)<1)?'屋上テラス':'飼育員通路'):b>3?'2F':inside?'1F':'屋外'
  const el=$('#radar span');if(el&&el.textContent!==f)el.textContent=f}
 $('#direction').textContent=['北','北東','東','南東','南','南西','西','北西'][(Math.round(player.yaw/(Math.PI/4))%8+8)%8]
}
mini.onclick=e=>{
 if(player.seated){returnToDeck();refresh()}
 let b=mini.getBoundingClientRect(),{s,dx,dz}=mapTransform
 let x=Math.floor(((e.clientX-b.x)*mini.width/b.width-dx)/s),z=Math.floor(((e.clientY-b.y)*mini.height/b.height-dz)/s)
 let n=L.pathCheck(m,[player.x,player.z],true),goal=L.key(x,z),tank=m.items.find(o=>L.occupied(o,x+.5,z+.5))
 if(tank?.kind==='stand'){takeSeat(tank);return}
 if(tank?.kind==='plant')goal=H.servicePoint(m,n,tank)
 if(L.isWater(tank))goal=n.goals.get(tank.id)
 if(!n.reached.has(goal)){note('そこまでつながった通路がありません',true);return}
 autopilot=[]
 aim=null;serviceId=null;fieldPanel()
 approachId=tank?.kind==='plant'?tank.id:null
 if(L.isWater(tank)||approachId){
  const at=L.viewFrom(m,tank,goal)
  const next=L.key(Math.floor(at.x),Math.floor(at.z))
  if(n.reached.has(next)){goal=next;aim=at}
 }
 while(goal){autopilot.unshift(L.cellPoint(goal));goal=n.prev[goal]}
 dirty=true
}
window.onkeydown=e=>{
 if(e.target.matches('input,select,textarea')){if(e.key==='Escape')e.target.blur();return}
 if(e.key==='Escape'){if(!modal.hidden)modal.hidden=true;else if(app.classList.contains('hiddenUI'))act('hide');else if(walking)mode(false);else cancel();return}
 if(!modal.hidden)return
 if(e.code==='KeyV'&&!e.repeat)mode(!walking)
 if(e.code==='KeyH'&&walking&&!e.repeat)act('hide')
 if(e.code==='KeyS'&&(e.metaKey||e.ctrlKey)){e.preventDefault();act('save');return}
 if(!walking&&!e.repeat){
  if((e.metaKey||e.ctrlKey)&&['KeyZ','KeyY'].includes(e.code)){e.preventDefault();revise(e.shiftKey||e.code==='KeyY');return}
  if(e.code==='KeyR'&&(item()||moving||['tank','pool','plant','bench'].includes(tool)))act('turn')
  if(e.key==='Delete'&&focusId)deleteItem(focusId)
  if(+e.key>=1&&+e.key<=9)toolChange(toolset[Number(e.key)-1][0])
 }
 if(e.code.startsWith('Arrow'))e.preventDefault()
 keys[e.code]=true
 if(walking)autopilot=[]
 if(e.code==='Space'&&walking){e.preventDefault()
  if(!e.repeat){const now=e.timeStamp;if(now-lastSpace<300){lastSpace=0;toggleFly();return}lastSpace=now;act('jump')}}
 if(walking&&!e.repeat&&e.code==='KeyF')toggleFly()
 if(walking&&!e.repeat&&e.code==='KeyN'&&player?.fly)toggleGhost()
}
window.onkeyup=e=>keys[e.code]=false
// ジャンプボタン：指を置いた瞬間に跳ぶ（もう片方の指でスティックを倒したまま走りながら押せる）
$('#jump').addEventListener('pointerdown',e=>{e.preventDefault();e.stopPropagation();act('jump')})
$('#jump').addEventListener('click',e=>{e.stopPropagation()},true)
// 上昇・下降ボタン：押しているあいだだけ
for(const [id,set] of [['#flyUp',v=>flyUp=v],['#flyDown',v=>flyDown=v]]){
 const b=$(id)
 b.addEventListener('pointerdown',e=>{e.preventDefault();e.stopPropagation();b.setPointerCapture(e.pointerId);set(true);b.classList.add('held')})
 for(const ev of ['pointerup','pointercancel','lostpointercapture'])b.addEventListener(ev,()=>{set(false);b.classList.remove('held')})
 b.addEventListener('click',e=>e.stopPropagation(),true)
}
for(const id of ['#fly','#ghost'])$(id).addEventListener('pointerdown',e=>e.stopPropagation())
window.onblur=()=>{keys={};joystick=[0,0];points.clear();drag=null;pinch=null;flyUp=flyDown=false}
// 描くのが遅いとき（1 コマ 26 ms 超が続く）は解像度を下げ、余裕があれば少しずつ戻す
let paceAt=0,paceN=0,paceSum=0,paceLast=0
function pace(t){
 if(scene.renderer.soft)return
 const d=t-paceLast;paceLast=t
 if(d<=0||d>250)return
 paceSum+=d;paceN++
 if(t-paceAt<1200||paceN<15)return
 const avg=paceSum/paceN,top=globalThis.shiosaiLite?1.25:1.5,low=globalThis.shiosaiLite?.5:.6
 let r=scene.res
 if(avg>26&&r>low)r=Math.max(low,r-(avg>40?.25:.15))
 else if(avg<17&&r<top)r=Math.min(top,r+.05)
 if(r!==scene.res){scene.res=r;scene.resize()}
 paceAt=t;paceN=0;paceSum=0
}
/* ===== 自由飛行 ===== */
// 高さの範囲：部屋の中は床から天井まで、屋根の上と屋外は地面（海面）から 110 m まで
function flyRange(x,z,y){
 if(L.at(m,Math.floor(x),Math.floor(z))){
  const c=L.headroom(m,x,z,y-1.62)
  if(y<=c+.35)return [L.levelAt(m,x,z,y-1.62)+.35,c-.25]
  return [c+.6,110]
 }
 return [Math.max(World.ground(x,z),World.SEA)+.35,110]
}
function toggleFly(){
 const p=player;if(!walking||!p)return
 if(p.fly){land();return}
 if(p.fall!=null)return
 if(p.seated){returnToDeck()}
 const inSea=p.swimY!=null
 p.home={x:p.x,z:p.z,yaw:p.yaw};p.fly=true;p.ghost=inSea;p.jump=null;p.swimY=null;p.rise=0;p.vel=[0,1.2,0];autopilot=[];serviceId=null;approachId=null
 note(touchUI?'飛行中：上昇・下降は長押し。「貫通」で壁や水槽の中へ':'飛行中：Space で上昇、Shift で下降、N で壁や水槽を通り抜け、F で着地',false,4200)
 refresh();dirty=true
}
function toggleGhost(){
 const p=player;if(!p?.fly)return
 if(p.ghost){
  const [lo,hi]=flyRange(p.x,p.z,p.eye)
  if(!L.canFly(m,p.x,p.z,p.eye)||p.eye<lo-.01||p.eye>hi+.01){note('ここでは通り抜けをやめられません。壁や水槽の外へ出てください',true);return}
 }
 p.ghost=!p.ghost;refresh()
}
// 着地：真下の歩ける床へ降りる。屋根の上・水槽やプールの中・壁の中なら、飛び立った場所へ戻る
function land(){
 const p=player,x=p.x,z=p.z,i=Math.floor(x),j=Math.floor(z)
 let target=null,sea=false
 if(L.at(m,i,j)){
  const floor=L.levelAt(m,x,z,p.eye-1.62),c=L.headroom(m,x,z,floor)
  if(p.eye<=c+.35&&L.canWalk(m,x,z,.225,floor))target=floor
 }else if(L.outside(m,x,z)){
  const g=World.ground(x,z);if(World.SEA-g>1.45){sea=true;target=World.SEA-1.52}else if(L.canWalk(m,x,z,.225,g))target=g
 }
 p.fly=false;p.ghost=false;p.vel=null;flyUp=flyDown=false
 if(target==null){backHome();note('ここには降りられないので、飛び立った場所に戻りました',true);refresh();return}
 p.fall=0;p.landAt=target;p.landSea=sea
 refresh();dirty=true
}
function backHome(){
 const p=player;if(!p)return
 if(p.home){p.x=p.home.x;p.z=p.home.z}
 p.fly=false;p.ghost=false;p.fall=null;p.vel=null;p.swimY=null;flyUp=flyDown=false
 const b=L.at(m,Math.floor(p.x),Math.floor(p.z))?L.levelAt(m,p.x,p.z,0):World.ground(p.x,p.z)
 p.base=p.lastBase=b;p.eye=b+1.62;dirty=true
}
function flyStep(dt,side,ahead,yaw,pitch){
 const p=player
 p.yaw+=yaw*dt*1.74;p.pitch=L.clamp(p.pitch+pitch*dt*1.28,-1.45,1.45)
 // 着地中：落ちていく
 if(p.fall!=null){
  p.fall=Math.min(40,p.fall+dt*26);p.eye-=p.fall*dt
  const goal=p.landAt+1.62
  if(p.eye<=goal){p.eye=goal;p.base=p.lastBase=p.landAt;p.fall=null;if(p.landSea)p.swimY=World.SEA+.1;refresh()}
  dirty=true;return
 }
 if(!p.fly||!p.vel)return
 const fast=keys.KeyR||sprint,slow=keys.KeyQ
 const n0=Math.max(1,Math.hypot(side,ahead)),co=Math.cos(p.yaw),si=Math.sin(p.yaw),v=fast?25:slow?2:8
 const up=(keys.Space||flyUp?1:0)-(keys.ShiftLeft||keys.ShiftRight||flyDown?1:0)
 const goal=[(co*side+si*ahead)/n0*v,up*(fast?12:slow?1.5:5),(si*side-co*ahead)/n0*v]
 // ふわっと加速して、離すとその場にとどまる
 const k=1-Math.exp(-dt*(side||ahead||up?4.5:3.2))
 for(let a=0;a<3;a++)p.vel[a]+=(goal[a]-p.vel[a])*k
 if(Math.hypot(...p.vel)<.02){p.vel=[0,0,0];return}
 const dx=p.vel[0]*dt,dy=p.vel[1]*dt,dz=p.vel[2]*dt,n=Math.max(1,Math.ceil(Math.max(Math.abs(dx),Math.abs(dy),Math.abs(dz))/.08))
 for(let s=0;s<n;s++){
  if(p.ghost){p.x+=dx/n;p.z+=dz/n;p.eye=L.clamp(p.eye+dy/n,-32,110);continue}
  if(L.canFly(m,p.x+dx/n,p.z,p.eye))p.x+=dx/n;else p.vel[0]=0
  if(L.canFly(m,p.x,p.z+dz/n,p.eye))p.z+=dz/n;else p.vel[2]=0
  const [lo,hi]=flyRange(p.x,p.z,p.eye),y=L.clamp(p.eye+dy/n,lo,Math.max(lo,hi))
  if(L.canFly(m,p.x,p.z,y))p.eye=y;else p.vel[1]=0
 }
 p.x=L.clamp(p.x,-650,650);p.z=L.clamp(p.z,-650,650)
 dirty=true
}
function flyHud(){
 const p=player,h=$('#flyHud'),on=walking&&!!p&&(p.fly||p.fall!=null)
 h.hidden=!on;if(!on)return
 const s=Math.hypot(...(p.vel||[0,0,0]))
 h.innerHTML=`高度 ${(p.eye-1.62).toFixed(1)} m<small>${s.toFixed(1)} m/s</small>${p.ghost?'<span class="ghostOn">貫通中</span>':''}`
}
function tick(t){
 requestAnimationFrame(tick)
 let dt=L.clamp((t-when)/1000,0,.085);when=t
 let axis=(a,b)=>(keys[a]?1:0)-(keys[b]?1:0),side=axis('KeyD','KeyA')+joystick[0],ahead=axis('KeyW','KeyS')-joystick[1],yaw=axis('ArrowRight','ArrowLeft'),pitch=axis('ArrowUp','ArrowDown')
 if(!modal.hidden)return
 if(ride?.carry){side=0;ahead=0}
 if(ride)rideStep(dt)
 if(t-funTimer>250){funTimer=t;funScan()}
 if(running&&!drag&&t-lastHour>8000){lastHour=t;stepPlant(1)}
 if(walking&&(side||ahead)&&serviceId){serviceId=null;fieldPanel()}
 if(walking&&(side||ahead)&&player.seated){returnToDeck();refresh()}
 if(walking&&player&&(player.fly||player.fall!=null))flyStep(dt,side,ahead,yaw,pitch)
 else if(walking&&(side||ahead||yaw||pitch||autopilot.length)){
  let p=player
  p.yaw+=yaw*dt*1.74;p.pitch=L.clamp(p.pitch+pitch*dt*1.28,-1.38,1.38)
  let speed=(keys.ShiftLeft||keys.ShiftRight||sprint?5.4:2.78)*(p.swimY!=null?.62:1)*dt/Math.max(1,Math.hypot(side,ahead)),co=Math.cos(p.yaw),si=Math.sin(p.yaw)
  let dx=(co*side+si*ahead)*speed,dz=(si*side-co*ahead)*speed
  if(autopilot.length){
   let [x,z]=autopilot[0],dist=Math.hypot(x-p.x,z-p.z)
   if(dist<.075){
    if(autopilot.length===1&&aim){
     let diff=Math.atan2(Math.sin(aim.yaw-p.yaw),Math.cos(aim.yaw-p.yaw))
     p.yaw+=diff*Math.min(1,dt*8)
     p.pitch+=(aim.pitch-p.pitch)*Math.min(1,dt*8)
     if(Math.abs(diff)<.025&&Math.abs(aim.pitch-p.pitch)<.025){aim=null;autopilot.shift();if(approachId){serviceId=approachId;approachId=null;fieldPanel()}}
    }else autopilot.shift()
   }
   else{
    let a=Math.atan2(x-p.x,p.z-z)-p.yaw;p.yaw+=Math.atan2(Math.sin(a),Math.cos(a))*Math.min(1,dt*7)
    dx=(x-p.x)*Math.min(1,dt*3/dist);dz=(z-p.z)*Math.min(1,dt*3/dist)
   }
  }
  let n=Math.ceil(Math.max(Math.abs(dx),Math.abs(dz))/.08)
  for(let j=0;j<n;j++){
   if(L.canWalk(m,p.x+dx/n,p.z,undefined,p.base||0))p.x+=dx/n
   if(L.canWalk(m,p.x,p.z+dz/n,undefined,p.base||0))p.z+=dz/n
  }
  strafe+=Math.hypot(dx,dz)*3.88;if(!p.seated)p.eye=(p.base||0)+1.62+Math.sin(strafe)*.012;dirty=true
 }else if(!walking&&(side||ahead||yaw||pitch)){
  scene.shift((side+yaw)*dt*392,-(ahead+pitch)*dt*392);dirty=true
 }
 // 俯瞰：払ったあとの慣性
 if(!walking&&glide){scene.shift(-glide[0]*dt*60,-glide[1]*dt*60);let k=Math.exp(-dt*4.5);glide=[glide[0]*k,glide[1]*k];if(Math.hypot(...glide)<.15)glide=null;dirty=true}
 // 一人称：ジャンプ
 if(walking&&player&&player.jump!=null&&!player.fly){player.jump+=dt;let q=player.leap||1,k=player.jump/(.62*Math.sqrt(q));player.eye=(player.base||0)+1.62+(k<1?Math.sin(Math.PI*k)*.48*q:0);if(k>=1)player.jump=null;dirty=true}
 if(walking&&(side||ahead)&&!$('#peek').hidden)peek(null)
 // 屋外は地面の高さに合わせ、海の深いところでは泳ぐ
 // エスカレーター：乗っているあいだは上へ運ぶ（歩けばその分も進む）
 if(walking&&player&&!ride&&!player.fly&&player.swimY==null&&player.fall==null){
  const e=L.escalatorAt(m,player.x,player.z,player.base||0)
  if(e){const v=1.15*dt,nx=player.x+e.dx*v,nz=player.z+e.dz*v;if(L.canWalk(m,nx,nz,undefined,player.base||0)){player.x=nx;player.z=nz};dirty=true}
 }
 if(walking&&player&&!player.seated&&!player.fly&&player.fall==null&&!ride?.carry){
  if(keys.Space&&player.swimY!=null)player.rise=.15
  const sw=World.settle(m,player,dt,ahead);if(sw)dirty=true
  if(sw!==swimHint){swimHint=sw;refresh()}
 }
 const quick=!!(side||ahead||yaw||pitch||autopilot.length||drag?.moved||pinch)
 if(scene.renderer.soft&&scene.renderer.quick!==quick){scene.renderer.quick=quick;dirty=true}
 if(!scene.renderer.soft&&scene.hasWater&&walking&&t-lastFrame>40)dirty=true
 // 水槽の魚：泳ぐあいだは描き直し続ける（俯瞰はおよそ毎秒30回）
 if(!scene.renderer.soft&&scene.hasFish&&t-lastFrame>(walking?14:30))dirty=true
 if(dirty){
  pace(t)
  lastFrame=t;dirty=false;scene.draw(walking,player);circuitLabels()
  if(walking){radar();flyHud()}
  else {
   let angle=-scene.bearing*180/Math.PI
   $('#dial').style.transform=`rotate(${angle}deg)`
   let scale=scene.width/scene.span,dist=scale>50?1:scale>25?2:5
   $('.scale').innerHTML=`<b style="width:${scale*dist}px"></b>${dist} m`
  }
 }
}
function initialize(){
 app.classList.toggle('touch',touchUI)
 try{
  scene=new Museum(viewport)
  scene.resize()
  $$('[data-icon]').forEach(b=>b.insertAdjacentHTML('afterbegin',icon(b.dataset.icon,19)))
  $('#north').innerHTML=`<button class="glass compass" data-do="home" aria-label="向きを戻す"><svg id="dial" viewBox="0 0 60 60" width="60" height="60"><circle cx="30" cy="30" r="28.5" stroke="#8fa7ba50" fill="none"/><text x="30" y="12" text-anchor="middle" fill="#cfe6ef">N</text><path fill="#6ef0da" d="M30 15L23 34L30 30L37 34Z"/><path fill="#c0d6df" d="M30 49L23 34L30 30L37 34Z"/></svg></button><div class="scale"></div>`
  recalc(true)
  scene.draw(false,player);circuitLabels();dirty=false
  $('#loader').hidden=true
  if(startNote)note(startNote,true,9000)
  window.onresize=()=>{scene.resize();if(!walking)scene.fit(m,shifted);refresh()}
  requestAnimationFrame(tick)
 }catch(e){
  console.error(e)
  $('#loader small').textContent='3D の読み込みに失敗しました。再読み込みしても直らないときは、下の文をそのまま知らせてください。'
  let why=document.createElement('code');why.className='why';why.textContent=String(e?.name||'Error')+': '+String(e?.message||e).slice(0,240)+(e?.stack?' @ '+String(e.stack).split('\n').find(l=>/\.js/.test(l))?.trim().slice(-120):'')
  $('#loader').append(why)
  $('#loader').insertAdjacentHTML('beforeend','<button class="btn" onclick="location.reload()">再読み込み</button>')
 }
}
photoReady.then(initialize)
