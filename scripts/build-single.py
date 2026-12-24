#!/usr/bin/env python3
"""Bundle the whole arcade (hub + all 8 games) into one file: arcade.html. Run after `npm run build`."""
import re, pathlib, base64
d = pathlib.Path('dist')
def esc(s): return s.replace('</script', '<\\/script')
sa = (d/'space-attacker/index.html').read_text()
m = re.search(r'<script type="module"[^>]*src="([^"]+)"[^>]*></script>', sa)
js = (d/'space-attacker'/m.group(1)).read_text()
sa = sa.replace(m.group(0), '').replace('</body>', '<script type="module">' + esc(js) + '</script></body>')
games = {
 'space-attacker': sa,
 'flight-simulator': (d/'games/flight-simulator.html').read_text(),
 'drive-sim': (d/'games/drive-sim.html').read_text(),
 'car-racing': (d/'games/car-racing.html').read_text(),
 'stunt-bike-race': (d/'games/stunt-bike-race.html').read_text(),
 'striker-3d': (d/'games/striker-3d.html').read_text(),
 'ice-hockey': (d/'games/ice-hockey.html').read_text(),
 'rainbow-obby': (d/'games/rainbow-obby.html').read_text(),
 'drift-world': (d/'games/drift-world.html').read_text(),
 'neon-rush': (d/'games/neon-rush.html').read_text(),
}
hub = (d/'index.html').read_text()
hub = hub.replace('href="./space-attacker/index.html"', 'href="#space-attacker"')
for k in ('flight-simulator','drive-sim','car-racing','stunt-bike-race','striker-3d','ice-hockey','rainbow-obby','drift-world','neon-rush'):
    hub = hub.replace(f'href="./games/{k}.html"', f'href="#{k}"')
store = ''.join(f'<script type="text/plain" id="g-{k}">{base64.b64encode(v.encode()).decode()}</script>' for k, v in games.items())
loader = '''
<div id="player" style="display:none;position:fixed;inset:0;z-index:9;background:#000">
  <iframe id="frame" style="width:100%;height:100%;border:0" allow="fullscreen"></iframe>
</div>
<script>
(function(){
  var player=document.getElementById('player'),frame=document.getElementById('frame'),url=null;
  function open(id){
    var el=document.getElementById('g-'+id); if(!el) return close();
        var bin=atob(el.textContent.trim()),a=new Uint8Array(bin.length);for(var i=0;i<bin.length;i++)a[i]=bin.charCodeAt(i);
        frame.srcdoc=new TextDecoder().decode(a); player.style.display='block'; document.body.style.overflow='hidden';
  }
  function close(){ player.style.display='none'; frame.srcdoc=''; document.body.style.overflow=''; }
  function route(){ var id=location.hash.slice(1); id?open(id):close(); }
  window.addEventListener('hashchange',route);
  window.addEventListener('message',function(e){ if(e.data==='tg-back') location.hash=''; });
  route();
})();
</script>'''
hub = hub.replace('</body>', store + loader + '</body>')
pathlib.Path('arcade.html').write_text(hub)
print('arcade.html', len(hub)//1024, 'KB')
