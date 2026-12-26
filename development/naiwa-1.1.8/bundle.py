"""Build an independent 1.1.8 import folder and a byte-matched clean ZIP."""
import hashlib
import os
import json
import shutil
import zipfile
from pathlib import Path
src = Path(__file__).resolve().parent
root = Path(os.environ.get('NAIWA_UX_WORK') or src.parents[1])
out = root / 'artifacts/naiwa-1.1.8'
temp = root / 'temp/naiwa-1.1.8'
build = temp / 'build/wechatgame-naiwa-1-1-8'
dest = out / 'wechatgame-naiwa-1.1.8'
archive = out / 'naiwa-1.1.8.zip'
def sha(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()
def load(path):
    return json.loads(path.read_text(encoding='utf-8-sig'))
def files(folder):
    return {p.relative_to(folder).as_posix():sha(p) for p in sorted(folder.rglob('*')) if p.is_file()}
classic = src.parent/'naiwa-v353'
base = load(classic/'build/wechatgame-naiwa-release-1-0-1-final/project.config.json')
cfg = load(build/'project.config.json')
assert cfg['appid']==base['appid'] and cfg['projectname']=='naiwa-ocean-1.1.8' and cfg['compileType']=='game'
assert 'openDataContext' not in load(build/'game.json')
for f in ('persistence/NaiwaProfile.ts','persistence/NaiwaSave.ts','persistence/RoundCheckpoint.ts','model/RoundProps.ts','model/FruitRules.ts','../platform/CocosStorage.ts','../ui/TouchInput.ts'):
    rel = Path('assets/scripts/physics-v2')/f
    if f=='persistence/NaiwaSave.ts':
        data=(classic/rel).read_bytes()
        assert data.count(b'checkpoint(round: SavedRound, preferences:')==1
        assert (temp/rel).read_bytes()==data.replace(b'checkpoint(round: SavedRound, preferences:',b'checkpoint(round: SavedRound | null, preferences:')
    else:
        assert sha(temp/rel)==sha(classic/rel),f
release = Path('assets/scripts/physics-v2/NaiwaRelease.ts')
old_release = (classic/release).read_text(encoding='utf-8')
new_release = (temp/release).read_text(encoding='utf-8')
assert old_release.count("version: '1.0.1'")==1
assert new_release==old_release.replace("version: '1.0.1'","version: '1.1.8'",1)
for f in src.glob('*.ts'):
    assert sha(f)==sha(temp/'assets/scripts/physics-v2'/f.name),f.name
for f in (src.parent/'naiwa-bounce-b2').glob('*.ts'):
    if f.name not in ['NaiwaPreviewBootstrap.ts','PoolView.ts']:
        assert sha(f)==sha(temp/'assets/scripts/physics-v2'/f.name),f.name
content = files(build)
night = sha(src/'tea-lights.jpg')
assert [p.startswith('subpackages/naiwa-characters/') for p,h in content.items() if h==night]==[True]
art_sha = sha(src/'milk-valley.jpg')
assert sum(h==art_sha for p,h in content.items() if p.startswith('assets/resources/') and p.endswith('.jpg'))==1
for resource in [p.relative_to(src).as_posix() for p in (src/'farm-fx').glob('*.mp3')]:
    assert sum(h==sha(src/resource) for p,h in content.items() if p.startswith('assets/resources/') and p.endswith(Path(resource).suffix))==1,resource
music={name:sha(temp/'assets/naiwa-characters'/f'{name}.mp3') for name in ('bgm','pool','star','cue','sling','frog-laugh-voice')}
music['farm']=sha(src/'farm.mp3')
for resource in ['picnic-grove.jpg','farm.mp3']:
    assert [p.startswith('subpackages/naiwa-orchard/') for p,h in content.items() if h==sha(src/resource)]==[True]
assert len(set(music.values()))==7
for clip in music.values():
    assert [h for p,h in content.items() if p.startswith('subpackages/') and p.endswith('.mp3')].count(clip)==1
assert not any(p.endswith(('.map','.key','.pem','.log')) or 'private.config' in p for p in content)
assert all(f in content for f in ('game.js','game.json','src/settings.json','assets/main/index.js','project.config.json'))
main = sum((build/f).stat().st_size for f in content if not f.startswith('subpackages/'))
roles,orchard = (sum((build/f).stat().st_size for f in content if f.startswith('subpackages/naiwa-'+name+'/')) for name in ['characters','orchard'])
assert main+roles+orchard==sum((build/f).stat().st_size for f in content)
assert all(0 < size < 4000000 for size in (main,roles,orchard))
out.mkdir(parents=True, exist_ok=True)
if not dest.exists():
    shutil.copytree(build,dest)
else:
    assert files(dest)==content, 'Existing UX import folder differs from this build; preserving it.'
local=load(dest/'project.config.json')
assert all(local[k]==cfg[k] for k in ('projectname','appid','compileType'))
# The WeChat import operation populates local defaults. Leave the imported settings intact.
assert all(sha(dest/f)==h for f,h in content.items() if f!='project.config.json')
if not archive.exists():
    with zipfile.ZipFile(archive,'x',compression=zipfile.ZIP_DEFLATED,compresslevel=9) as z:
        for name in content:
            z.write(build/name,name)
else:
    with zipfile.ZipFile(archive) as z:
        assert z.testzip() is None
        assert {name: hashlib.sha256(z.read(name)).hexdigest() for name in z.namelist()}==content, 'Existing UX ZIP differs from this build; preserving it.'
with zipfile.ZipFile(archive) as z:
    assert z.testzip() is None and len(z.namelist())==len(content)
    assert all(hashlib.sha256(z.read(name)).hexdigest()==h for name,h in content.items())
# Farm service is an independent install. Credentials, test adapters, storage and Cocos assets stay out.
service = out / 'naiwa-farm-server-1.1.8.zip'
allow = ['FarmCore.ts','server/index.mjs','server/store.mjs','server/README.md','server/naiwa-farm.service','server/farm-nginx.conf']
if not service.exists():
    with zipfile.ZipFile(service,'x',compression=zipfile.ZIP_DEFLATED,compresslevel=9) as z:
        for rel in allow:
            z.write(src/rel,rel)
with zipfile.ZipFile(service) as z:
    assert z.testzip() is None and sorted(z.namelist())==sorted(allow)
    for rel in allow:
        assert z.read(rel)==(src/rel).read_bytes()
assert "const FARM_ORIGIN:string='';" in (src/'FarmOnline.ts').read_text(encoding='utf8')
assert not any(p.startswith('server/') or p.endswith(('.sqlite','.env','.db')) for p in content)
assert b'WX_APP_SECRET' not in (dest/'assets/main/index.js').read_bytes()
details = dict(server=service.name,serverSHA256=sha(service),onlineEnabled=False,music=music,project=cfg['projectname'],engine='3.8.8',wechat=build.name,importedConfig=sha(dest/'project.config.json'),
    mainBytes=main,roleBytes=roles,farmBytes=orchard,
    zip=archive.name,zipBytes=archive.stat().st_size,sha256=sha(archive),fileCount=len(content))
print(json.dumps(details,indent=2))
(out/'manifest.json').write_text(json.dumps(dict(**details,sources=files(src),files=content),indent=2)+'\n',encoding='utf-8')
