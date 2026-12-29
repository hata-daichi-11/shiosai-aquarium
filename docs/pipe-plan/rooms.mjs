// しおさい水族館 / 追加検証。読み込み時の副作用なし。呼び出すと複製にだけ増築する。
import * as H from '../../hydro.js'
import * as L from '../../layout.js'
export function westWing(input) {
  const m=structuredClone(input)
  if(!m.items.some(o=>o.fish==='belugas'&&o.x===-158&&o.z===-16) ||
     !m.items.some(o=>o.fish==='penguin'&&o.x===-94&&o.z===20))throw Error('対象は 0497977f の全館')
  if((m.decks?.length||0)>22 || (m.galleries?.length||0)>=8)throw Error('既存の階数上限を確認')
  for(let x=-122;x<-96;x++)for(let z=12;z<33;z++) {
    if(m.tiles[L.key(x,z)])throw Error('増築位置に既存床あり')
  }
  for(let z=25;z<29;z++)if(L.getEdge(m,'v',-122,z)!=='door')throw Error('西端に既存扉なし')
  L.rect(m,-122,12,26,11,'slate')
  L.rect(m,-122,23,26,10,'stone')
  // 北を設備展示、南を自由通路に。機械側は固定ガラスで仕切る。
  const wall=(d,x,z,n,k='wall')=>L.partition(m,d,x,z,n,k)
  wall('h',-122,12,26)
  wall('v',-122,12,13)
  wall('v',-122,29,4)
  wall('v',-96,12,20)
  wall('v',-96,25,4,'door')
  wall('h',-122,23,26,'glass')
  wall('h',-121,23,3,'door')
  L.setRoomHeight(m,-119,14,10)
  L.setRoomHeight(m,-119,27,10)
  // 1F 南側の階段と 2F の踊り場。階段を下りる B1 は乾いた見学用区画のみ。
  m.decks??=[]
  m.decks.push({x:-120,z:29,w:22,d:3,h:5,stair:{side:'w',len:11}},
               {x:-109,z:23,w:11,d:6,h:5})
  m.galleries??=[]
  m.galleries.push({x:-120,z:16,w:21,d:5,depth:4,stair:{side:'w',len:8},win:'n'})
  return m
}
// 検証点間を 0.1m 以下に分けて通行判定。実際のカメラ描画は含まない。
export function walk(m,points,start=0) {
  let y=start
  for(let i=1;i<points.length;i++){
    const [a,b]=points[i-1],[u,v]=points[i]
    const n=Math.ceil(Math.hypot(u-a,v-b)*10)
    for(let t=0;t<=n;t++) {
      const x=a+(u-a)*t/n,z=b+(v-b)*t/n
      if(!L.canWalk(m,x,z,.225,y))throw Error('通行不可 '+[x,z,y].join('/'))
      const next=L.levelAt(m,x,z,y)
      if(Math.abs(next-y)>.2)throw Error('床の段差 '+[x,z,y,next].join('/'))
      y=next
    }
  }
  return y
}
export function testWing(input=H.design('world')){
  const m=westWing(input)
  const goals=L.pathCheck(m),spawn=L.pathCheck(m,m.spawn,true)
  const b=H.basins(m).find(o=>o.fish==='belugas')
  const routes=[
    ['corridor',0,[[-95.5,26.5],[-125.5,26.5]]],
    ['upper',5,[[-119.5,26.5],[-120.75,26.5],[-120.75,30.55],[-103.55,30.55],[-103.55,23.55]]],
    ['lower',-4,[[-119.6,26.5],[-119.6,22.4],[-121.35,22.4],[-121.35,18.55],[-102.55,18.55]]]
  ]
  const checks={valid:L.validateProject(m),blocked:goals.blocked,spawnBlocked:spawn.blocked,
    beluga:goals.goals.get(b.id),floor:Object.keys(m.tiles).length,
    decks:m.decks.length,galleries:m.galleries.length}
  for(const [k,h,path] of routes){
    const end=walk(m,path)
    if(Math.abs(end-h)>.01||Math.abs(walk(m,[...path].reverse(),end))>.01)throw Error(k+' 往復失敗')
    checks[k]=end
  }
  return checks
}
