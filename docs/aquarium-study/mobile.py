# リポジトリ直下から python3 docs/aquarium-study/mobile.py。ローカルの一時サーバー内でのみ観測する。
from pathlib import Path
import http.server,socketserver,os,threading,re
from playwright.sync_api import sync_playwright
class Quiet(http.server.SimpleHTTPRequestHandler):
 def log_message(self,*a):pass
sv=socketserver.ThreadingTCPServer(('127.0.0.1',0),Quiet)
threading.Thread(target=sv.serve_forever,daemon=True).start()
with sync_playwright() as w:
 b=w.chromium.launch(executable_path=os.getenv('CHROMIUM'),args=['--disable-gpu','--disable-webgl'])
 for sub in ['.']:
  page=b.new_page(viewport={'width':844,'height':390},has_touch=True,is_mobile=True)
  page.on("pageerror",lambda err:print('pageerror',str(err)[:155]))
  page.route('**/studio.js',lambda route:route.fulfill(content_type='application/javascript',body=Path(sub,'studio.js').read_text()+'''\nwindow.qa={selectItem,act,view:()=>({...player}),state:()=>({flyUp,flyDown})};'''))
  page.goto(f'http://127.0.0.1:{sv.server_address[1]}/{sub}/')
  page.wait_for_function("typeof qa!='undefined' && document.getElementById('loader').hidden",timeout=60000)
  page.evaluate("qa.selectItem(80);qa.act('visit');qa.act('fly')")
  print(sub, page.evaluate("document.querySelector('main').className"))
  if sub=='.':assert page.evaluate('Number.isFinite(qa.view().eye)')
  style=Path(sub,'studio.css').read_text()
  page.evaluate("document.querySelector('link[rel=stylesheet]').remove();document.head.appendChild(document.createElement('style')).id='test'")
  for width,height,right,bottom in [(844,390,44,21),(852,393,59,21),(932,430,59,21),(568,320,0,0),(667,375,0,0),(812,375,44,21),(1024,768,0,20),(1180,820,48,20),(390,844,0,34)]:
   css=re.sub(r'env\(safe-area-inset-right[^)]*\)',str(right)+'px',style)
   css=re.sub(r'env\(safe-area-inset-bottom[^)]*\)',str(bottom)+'px',css)
   page.set_viewport_size({'width':width,'height':height})
   page.evaluate("s=>document.getElementById('test').textContent=s",css)
   page.wait_for_timeout(120)
   a=page.evaluate("""()=>{const items=['fly','flyUp','flyDown','ghost','walkOps'].map(id=>{
    const e=document.getElementById(id),r=e.getBoundingClientRect(),pt=document.elementFromPoint(r.x+r.width/2,r.y+r.height/2)
    return {id,left:r.x,right:r.right,top:r.y,bottom:r.bottom,size:r.width,hit:pt===e||e.contains(pt)}
   });return [items,getComputedStyle(document.getElementById('turnPhone')).display]}""")
   items,portrait=a;fly,up,down,ghost,op=items
   dx=up['left']-fly['right']
   print(width,height,right,'gap',dx,'vertical',down['top']-up['bottom'],'toolbar',op['top']-down['bottom'],'hits',[v['hit'] for v in items[:4]],'rotate',portrait)
   if width==844 and os.getenv('CAPTURE'):page.screenshot(path=os.getenv('CAPTURE'))
   if sub=='.' and width>height:
    assert dx>=10 and down['top']-up['bottom']>=10 and op['top']>down['bottom'] and all(i['size']>=48 and i['hit'] for i in items[:4])
    assert up['right']<=width-right
   if width<height:assert portrait=='grid'
  if sub=='.':
   page.set_viewport_size({'width':844,'height':390})
   page.evaluate("s=>document.getElementById('test').textContent=s",style.replace('env(safe-area-inset-right,0px)','44px').replace('env(safe-area-inset-right)','44px'))
   page.wait_for_timeout(350)
   for k in ['flyUp','flyDown']:
    page.evaluate("""k=>{const x=document.getElementById(k).getBoundingClientRect();window.xy=[x.x+x.width/2,x.y+x.height/2]}""",k)
    x,y=page.evaluate('xy');session=page.context.new_cdp_session(page)
    session.send('Input.dispatchTouchEvent',{'type':'touchStart','touchPoints':[{'x':x,'y':y}]})
    page.wait_for_timeout(175);assert page.evaluate('qa.state()')[k]
    session.send('Input.dispatchTouchEvent',{'type':'touchEnd','touchPoints':[]})
    assert not any(page.evaluate('qa.state()').values())
   page.locator('#fly').tap(timeout=9000)
   print('landed',page.evaluate('qa.view().fly'),page.locator('#fly').inner_text(),page.locator('#jump').is_visible())
   assert not page.evaluate('qa.view().fly') and page.locator('#jump').is_visible()
  page.close()
 b.close()
sv.shutdown()
