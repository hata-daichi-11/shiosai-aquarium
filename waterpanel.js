import {button,icon,ib} from './ui.js'
import * as L from './layout.js'
import * as H from './hydro.js'
const {fmt,dec,name,serial,profiles,units,bores}=H
const rows=(...arr)=>'<div class="row">'+arr.join('')+'</div>'
const hint=msg=>'<p class="caption">'+msg+'</p>'
const metric=(label,num,unit)=>'<div class="metric"><span>'+label+'</span><b>'+num+' <small>'+unit+'</small></b></div>'
const grid=arr=>'<div class="grid">'+arr.join('')+'</div>'
const metrics=(...arr)=>'<div class="metrics">'+arr.join('')+'</div>'
const meter=(pct,color)=>'<div class="meter"><i style="width:'+Math.min(100,pct)+'%;background:'+color+'"></i></div>'
const label=t=>'<div class="label">'+t+'</div>'
const legend='<div class="key"><b class="out"></b>取水管　<b></b>戻り管　<b class="off"></b>停止</div>'
export function poolTools(o,dimension){
 return (!o.id?grid(profiles.map(([n,w,d,depth],i)=>button('pool:'+i,n+'<small>'+w+' × '+d+' m</small>','',i===o.profile?'on':''))):'')+
 (o.show?hint('ショーの設備は固定寸法です。'):
  rows(button('outline:rect','長方形','',!o.round?'on':''),
       button('outline:circle','円形','',o.round?'on':'',!!o.shelf||!!o.beach||o.w!==o.d))+
  (o.round?dimension(o,'w','直径',4,200):
    dimension(o,'w','幅',4,200)+dimension(o,'d','奥行き',4,200)+dimension(o,'shelf','上陸場',0,40,'%',5)))+
 dimension(o,'depth','水深',1,30,'m',.5)+
 metrics(metric('概算水量',fmt(H.volume(o)),'m³'),metric('水面積',dec(H.surfaceArea(o)),'m²'))+
 hint(o.shelf?'上陸場は回転で向きを変えられます。':o.round?'直径に合わせて遊泳範囲とろ過が変わります。':'円形にするには幅と奥行きを同じにしてください。')
}
export function linkSummary(m,l){
 let o=l.o
 return '<div class="readline '+(l.state==='正常'?'':'caution')+'">'+icon('pipe',16)+l.state+'<span>'+dec(l.rate)+' m³/h</span></div>'+
 button('tech:'+o.id,'配管・水質を見る','pipe','inlineBtn')
}
function clock(m,active){
 return '<div class="simtime"><b>運転 '+fmt(m.hours||0)+' 時間</b><span>累積 '+dec(m.kwh||0)+' kWh</span></div>'+rows(button('run',active?'一時停止':'連続運転','',active?'on':''),button('advance:1','＋1 h'),button('advance:12','＋12 h'))+hint(active?'約8秒ごとに1時間進みます。':'時間を進めると、ろ材の汚れと水の透明度が変わります。')
}
export function operation(m,net,id,mode,active){
 const o=m.items.find(o=>o.id===id),back=button('tech:0','水処理一覧','pipe','inlineBtn')
 if(mode){
  let body=mode==='via'?'通したい床を1か所選びます。':mode==='both'?'ろ過機または水槽・プールを選びます。':o?.kind==='plant'?'接続する水槽・プールを選びます。':'接続先のろ過機を選びます。'
  return (o?'<h3>'+name(m,o)+'</h3>':'')+hint(body+' 取水管と戻り管を床下に通します。')+legend+button('tech:'+(id||0),'選択を中止')+hint('水処理中は、床下の配管を床面に重ねて表示します。')
 }
 if(!o){
  let n=net.links.size
  return metrics(metric('循環中',net.running+' / '+n,'基'),metric('総水量',fmt(net.water),'m³'),metric('総流量',fmt(net.flow),'m³/h'),metric('消費電力',dec(net.energy),'kW'))+
  rows(button('units','ろ過機を設置','','primary'),button('pick','配管する','pipe','',!net.nodes.size||!n))+
  button('auto','未接続を自動配管','', 'inlineBtn',!net.nodes.size||net.connected===n)+
  legend+hint('床下の往復配管を透かして表示中。設備を選んで流量を調整できます。')+
  clock(m,active)+
  label('ろ過機　'+net.nodes.size+' 台')+
  [...net.nodes.values()].map(node=>button('tech:'+node.a.id,serial(m,node.a)+'　'+fmt(node.out)+' / '+fmt(node.capacity)+' m³/h','plant','inlineBtn')).join('')+
  label('要確認　'+(n-net.ok)+' 基')+
  [...net.links.values()].filter(l=>l.state!=='正常').map(l=>button('tech:'+l.o.id,serial(m,l.o)+'　'+l.state,l.o.kind,'inlineBtn warn')).join('')+
  hint('水量・流量・電力はゲーム内の目安です。実際の施工や飼育の基準には使えません。')
 }
 if(o.kind==='plant'){
  let node=net.nodes.get(o.id)
  return back+button('onsite:'+o.id,'ろ過機の前に立つ','walk','inlineBtn')+label(units[o.level][0]+'　'+o.w+' × '+o.d+' m')+
   metrics(metric('現在流量',fmt(node.out),'m³/h'),metric('処理上限',fmt(node.capacity),'m³/h'),metric('必要流量',fmt(node.need),'m³/h'),metric('電力',dec(node.power),'kW'))+
   label('ポンプ出力（%）')+rows(...[0,50,75,100,120].map(v=>button('speed:'+v,v||'停止','','miniBtn '+(o.speed===v?'on':''))))+
   label('ろ材の汚れ　'+fmt(o.dirt)+' %')+meter(o.dirt,o.dirt>60?'#ffab77':'#ffc271')+
   rows(button('clean','逆洗する','', '',o.dirt<=0),button('pick','配管を追加','pipe','primary'))+
   clock(m,active)+label('接続先　'+node.links.length+' 基')+
   node.links.map(l=>button('tech:'+l.o.id,serial(m,l.o)+'　'+dec(l.rate)+' m³/h',l.o.kind,'inlineBtn')).join('')+
   rows(button('move','移動','move'),button('turn','回転','rotation'))+rows(button('copy','複製','copy'),button('delete','撤去','erase','danger'))+
   hint('取水した水はポンプ、ろ過槽、UVユニットを通って戻ります。逆洗するとろ材の汚れがリセットされます。')
 }
 let l=net.links.get(o.id),connected=!!o.filter
 return back+'<div class="readline '+(l.state==='正常'?'':'caution')+'">'+l.state+'<span>'+serial(m,o)+'</span></div>'+
 metrics(metric('水量',dec(H.volume(o)),'m³'),metric('流量',dec(l.rate),'m³/h'),metric('一巡の目安',l.hours?dec(l.hours):'—','h'),metric('必要流量',dec(l.need),'m³/h'))+
 label('透明度　'+fmt(H.qFor(o))+' %')+meter(H.qFor(o),'#42e0de')+
 label('一巡の目標')+rows(...[1,2,4].map(v=>button('cycle:'+v,v+' 時間','',(o.cycle||2)===v?'on':'')))+
 (connected?button('tech:'+l.node.a.id,'接続先　'+name(m,l.node.a),'plant','inlineBtn')+legend+
 label('配管径　'+bores[l.bore][0]+'　往復 '+(l.length?l.length*2+' m':'未通') )+
 rows(...bores.map(([s],i)=>button('bore:'+i,s.split(' ')[0],'','miniBtn '+((o.bore||0)===i?'on':''))))+
 rows(button('via','経由点を指定'),button('direct','最短に戻す','','',!o.via))+
 rows(button('pick','つなぎ替え','pipe'),button('detach','切り離す','','danger')):button(net.nodes.size?'pick':'units',net.nodes.size?'ろ過機と接続':'ろ過機を設置','plant','primary inlineBtn'))+
 clock(m,active)+button('edit:'+o.id,'寸法と配置を編集',o.kind,'inlineBtn')
}
export const machineMenu=o=>grid(units.map(([n,w,d,h,rate],i)=>button('level:'+i,n+'<small>'+fmt(rate)+' m³/h</small>','',i===o.level?'on':'')))+
 metrics(metric('設置寸法',o.w+' × '+o.d,'m'),metric('高さ',dec(o.h),'m'))+hint('機械室の床をクリックして設置。「配管する」で水槽やプールをつなぎます。')
