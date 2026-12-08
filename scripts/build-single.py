#!/usr/bin/env python3
"""Bundle the whole arcade (hub + all 4 games) into one file: arcade.html. Run after `npm run build`."""
import re, pathlib, base64
d = pathlib.Path('dist')
def esc(s): return s.replace('</script', '<\\/script')
sa = (d/'space-attacker/index.html').read_text()
m = re.search(r'<script type="module"[^>]*src="([^"]+)"[^>]*></script>', sa)
js = (d/'space-attacker'/m.group(1)).read_text()
sa = sa.replace(m.group(0), '').replace('</body>', '<script type="module">' + esc(js) + '</script></body>')
games = {
 'space-attacker': sa,
 'space-attacker-3d': (d/'games/space-attacker-3d.html').read_text(),
 'flight-simulator': (d/'games/flight-simulator.html').read_text(),
 'drive-sim': (d/'games/drive-sim.html').read_text(),
}
hub = (d/'index.html').read_text()
hub = hub.replace('href="./space-attacker/index.html"', 'href="#space-attacker"')
for k in ('space-attacker-3d','flight-simulator','drive-sim'):
    hub = hub.replace(f'href="./games/{k}.html"', f'href="#{k}"')
store = ''.join(f'<script type="text/plain" id="g-{k}">{base64.b64encode(v.encode()).decode()}</script>' for k, v in games.items())
loader = '''
<div id="player" style="display:none;position:fixed;inset:0;z-index:9;background:#000">
  <iframe id="frame" style="width:100%;height:100%;border:0" allow="fullscreen"></iframe>
  <button id="back" style="position:fixed;right:8px;bottom:8px;z-index:10;font:12px 'Courier New',monospace;padding:6px 10px;background:#000a;color:#fff;border:1px solid #fff6;border-radius:4px;cursor:pointer;opacity:.55">&larr; ARCADE</button>
</div>
<script>
(function(){
  var player=document.getElementById('player'),frame=document.getElementById('frame'),url=null;
  function open(id){
    var el=document.getElementById('g-'+id); if(!el) return close();
    if(url) URL.revokeObjectURL(url);
    var bin=atob(el.textContent.trim()),a=new Uint8Array(bin.length);for(var i=0;i<bin.length;i++)a[i]=bin.charCodeAt(i);
    url=URL.createObjectURL(new Blob([a],{type:'text/html'}));
    frame.src=url; player.style.display='block'; document.body.style.overflow='hidden';
  }
  function close(){ player.style.display='none'; frame.src='about:blank'; document.body.style.overflow=''; }
  function route(){ var id=location.hash.slice(1); id?open(id):close(); }
  document.getElementById('back').onclick=function(){ location.hash=''; };
  window.addEventListener('hashchange',route); route();
})();
</script>'''
hub = hub.replace('</body>', store + loader + '</body>')
pathlib.Path('arcade.html').write_text(hub)
print('arcade.html', len(hub)//1024, 'KB')
