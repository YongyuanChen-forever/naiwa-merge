'use strict';
// One temporary Creator project. Never patch a release, a previous preview, or its generated package.
const fs=require('node:fs'), path=require('node:path'), assert=require('node:assert/strict');
const here=__dirname, base=path.resolve(here,'../naiwa-map2-animals'), classic=path.resolve(here,'../naiwa-v353'), pool=path.resolve(here,'../naiwa-bounce-b2');
const root=path.resolve(process.env.NAIWA_UX_WORK||path.resolve(here,'../..'),'temp/naiwa-1.1.8'), phys='assets/scripts/physics-v2/';
const uuid='e5b1019a-5903-45aa-9f84-c37a0bbfbcc5';
const read=(dir,file)=>fs.readFileSync(path.join(dir,file),'utf8');
const put=(file,content)=>fs.writeFileSync(path.join(root,file),content);
const pkg=JSON.parse(read(base,'package.json'));
assert.equal(pkg.name,'naiwa-map2-animals');assert.equal(pkg.creator.version,'3.8.8');
const patch=(src,replacements)=>{
  for(const [a,b] of replacements){const next=src.replace(a,b);assert.notEqual(next,src,'Missing patch anchor '+a);src=next;}
  return src;
};
if(!fs.existsSync(root)){
  fs.mkdirSync(root,{recursive:true});
  // Ignore demo-only studio scripts, counters, the demo save, and use only the real release's game screen.
  for(const name of ['assets','settings','tsconfig.json']){
    fs.cpSync(path.join(base,name),path.join(root,name),{recursive:true,filter:p=>
      !/^(StudioPanel|PhotoStore|TeaDirector|MarketArt|FrameProbe|StepCost)\.ts(\.meta)?$/.test(path.basename(p))
      && !/^(CocosStorage|NaiwaGameView|NaiwaPreviewBootstrap)\.ts$/.test(path.basename(p))
      && !/^bgm\.mp3(\.meta)?$/.test(path.basename(p))});
  }
  fs.mkdirSync(path.join(root,'tools'));
  fs.copyFileSync(path.join(base,'tools/naiwa-share-cover.png'),path.join(root,'tools/naiwa-share-cover.png'));
  put('package.json',JSON.stringify({...pkg,name:'naiwa-1.1.8',uuid},null,2));
}
assert.equal(fs.realpathSync(root),root);
assert.equal(JSON.parse(read(root,'package.json')).uuid,uuid);
// Keep first-play visuals and quick effect cues local. Fetch the larger soundtrack
// and picnic portrait together when the farm is opened, never at game launch.
const orchard='assets/naiwa-orchard';
fs.mkdirSync(path.join(root,orchard),{recursive:true});
const meta=JSON.parse(read(base,'assets/naiwa-characters.meta'));
meta.uuid='e23f571e-aa20-47e9-830d-6745a4cfed93';
meta.userData.bundleName='naiwa-orchard';
put(orchard+'.meta',JSON.stringify(meta,null,2));
put(orchard+'/farm.mp3',fs.readFileSync(path.join(here,'farm.mp3')));
put(orchard+'/farm.mp3.meta',JSON.stringify({...JSON.parse(read(base,'assets/resources/physics-v2/bgm.mp3.meta')),uuid:'2d0a6bb9-5661-4658-9ca6-7177b5d420be'},null,2));
for(const ext of ['', '.meta']){
  put('assets/naiwa-characters/tea-lights.jpg'+ext,fs.readFileSync(path.join(here,'tea-lights.jpg'+ext)));
  put('assets/resources/milk-valley.jpg'+ext,fs.readFileSync(path.join(here,'milk-valley.jpg'+ext)));
  put(orchard+'/picnic-grove.jpg'+ext,fs.readFileSync(path.join(here,'picnic-grove.jpg'+ext)));
  for(const cue of ['farm_seed','farm_water','farm_harvest','farm_feed','farm_weed','farm_bug','farm_nav','farm_trade','farm_stamp']){
    const f=cue+'.mp3'+ext;put('assets/resources/naiwa-sfx/'+f,fs.readFileSync(path.join(here,'farm-fx',f)));
  }
}
for(const ext of ['', '.meta']){
  const name='bgm.mp3'+ext;
  fs.copyFileSync(path.join(base,'assets/resources/physics-v2',name),path.join(root,'assets/naiwa-characters',name));
}

const original=path.join(base,'assets/resources/physics-v2/bgm.mp3.meta');
const prior=path.join(here,'../naiwa-islands2');
const tracks=['pool','star','cue','sling'];
const ids=['363cb2cc-50ea-402b-99e1-a2c70cb3dd9e','b96ca28d-ffce-4e74-8912-b24645b4747f','e347af46-71bc-4e10-99a9-e0bf6c814961','38d29a70-371b-4bab-a326-7ab7fc9432d2'];
for(const [i,name] of tracks.entries()){
  const mp3=name+'.mp3', file='assets/naiwa-characters/'+mp3;
  const musicRoot=name==='sling'?path.join(here,'../naiwa-islands3/music'):path.join(prior,'music');
  put(file,fs.readFileSync(path.join(musicRoot,mp3)));
  put(file+'.meta',JSON.stringify({...JSON.parse(fs.readFileSync(original,'utf8')),uuid:ids[i]},null,2));
}
for(const name of ['guard-boot.cjs','cc-bridge.cjs','Build-NaiwaGame.ps1']){
  let code=read(base,'tools/'+name).replaceAll('naiwa-map2-animals','naiwa-1.1.8')
    .replaceAll('naiwa-ocean-M2A1','naiwa-ocean-1.1.8');
  if(name.endsWith('ps1'))code=patch(code,[
    ["  $mainFiles = @(",[
      "  $orchardFolder = Join-Path $out 'subpackages\\naiwa-orchard'",
      "  if (@($game.subPackages | Where-Object { $_.name -eq 'naiwa-orchard' -and $_.root.TrimEnd('/') -eq 'subpackages/naiwa-orchard' }).Count -ne 1) { throw 'Farm audio bundle missing.' }",
      "  $orchardBytes = (Get-ChildItem -LiteralPath $orchardFolder -Recurse -File | Measure-Object -Property Length -Sum).Sum",
      "  if ($orchardBytes -gt 4000000 -or $roleBytes -gt 4000000) { throw 'Subpackage exceeds 4 MB.' }",
      "  $mainFiles = @("].join('\n')],
    ["!$_.FullName.StartsWith($roleFolder + '\\')","!$_.FullName.StartsWith($roleFolder + '\\') -and !$_.FullName.StartsWith($orchardFolder + '\\')"],
    ["  RoleSubpackageBytes = $roleBytes","  FarmSubpackageBytes = $orchardBytes\n  RoleSubpackageBytes = $roleBytes"],
    ["Extension -eq '.mp3').Count -ne 1","Extension -eq '.mp3').Count -ne 6"],
    ["  $roleBytes = ($roleFiles",[
      "  foreach ($clip in @('bgm.mp3','frog-laugh-voice.mp3','pool.mp3','star.mp3','cue.mp3','sling.mp3')) {",
      "    $hash = (Get-FileHash -LiteralPath (Join-Path $root ('assets\\naiwa-characters\\' + $clip)) -Algorithm SHA256).Hash",
      "    if (@($roleFiles | Where-Object { $_.Extension -eq '.mp3' -and (Get-FileHash -LiteralPath $_.FullName -Algorithm SHA256).Hash -ceq $hash }).Count -ne 1) { throw \"Missing $clip in role package.\" }",
      "  }",
      "  $roleBytes = ($roleFiles"].join('\n')]
  ]);
  put('tools/'+name,code);
}
put('assets/scripts/platform/CocosStorage.ts',read(classic,'assets/scripts/platform/CocosStorage.ts'));
put('assets/scripts/physics-v2/NaiwaRelease.ts',patch(read(base,'assets/scripts/physics-v2/NaiwaRelease.ts'),[
  ["version: '1.0.1'","version: '1.1.8'"]
]));
// PoolPhoto uses the same fireworks as the market.
for(const ext of ['', '.meta'])put(phys+'view/MarketArt.ts'+ext,read(base,phys+'view/MarketArt.ts'+ext));
put(phys+'view/NaiwaGameView.ts',patch(read(classic,phys+'view/NaiwaGameView.ts'),[
  ['const titleWidth = (this.friendsBox ?? this.settingsBox).x - side / 2 + 164;', 'const titleWidth = 176;']
]));
// Retain the existing D3 slow-stack optimization without installing the experimental step profiler.
put(phys+'model/FruitPhysics.ts',patch(read(base,phys+'model/FruitPhysics.ts'),[
  [/^import \{ StepCost \}.*$|^ +readonly stepCost = .*|^ +this\.stepCost\..*$/gm,'']
]));
// Share immutable frames and audio while keeping teams, outlines and reactions local to each game.
put(phys+'view/NaiwaTheme.ts',patch(read(base,phys+'view/NaiwaTheme.ts'),[
  ['    static async load()',[
    '    forMap(): NaiwaTheme {',
    '        return new NaiwaTheme(this.frames, this.rabbitIcon, this.frogLaugh, this.discs, this.animals);',
    '    }',
    '    static async load()'].join('\n')]
]));
for(const file of ['Evolution.ts','EvolutionPanel.ts','PoolCore.ts','PoolArt.ts','PoolView.ts','FestivalView.ts']){
  let code=read(pool,file);
  if(file==='PoolView.ts')code=patch(code,[
    ['-91,343,157,9,4', '-49,345,93,6,3'],
    ["'奶蛙碰碰池',-90,357,170,32","'碰碰池',-49,357,95,25"]
  ]);
  put(phys+file,code);
}

const united=path.join(here,'../naiwa-united');
put(phys+'PoolGame.ts',read(united,'PoolGame.ts'));
// A preference write from the farm must preserve an absent or paused classic round.
const saveFile=phys+'persistence/NaiwaSave.ts';
put(saveFile,patch(read(classic,saveFile),[
  ['checkpoint(round: SavedRound, preferences:', 'checkpoint(round: SavedRound | null, preferences:']
]));
put(phys+'NaiwaPreviewBootstrap.ts',patch(read(united,'NaiwaPreviewBootstrap.ts'),[
  ['this.maps = new MapHub(this.node,stage,theme,audio,{',[
    'this.maps = new MapHub(this.node,stage,theme,audio,{',
    '            toggleSound: key => {',
    '                const s=this.saves;',
    "                if(!s||s.savingReward)return '正在存档，请稍后再试';",
    '                if(s.warning)return s.warning;',
    '                this.applyPreferences({...this.preferences,[key]:!this.preferences[key]});',
    '                s.checkpoint(s.savedRound,this.preferences);',
    '                return s.warning;',
    '            },'].join('\n')],
  ["if (this.maps?.current === 'classic') this.applyPreferences(this.preferences);",
   "if (this.maps?.current !== 'home') this.applyPreferences(this.preferences);"]
]));
for(const file of ['CueCore.ts','CueGame.ts','CueArt.ts','StarGame.ts','StarBook.ts','StarAtlas.ts','StarCore.ts'])put(phys+file,read(prior,file));
for(const file of fs.readdirSync(here).filter(f=>f.endsWith('.ts')))put(phys+file,read(here,file));
console.log('Staged',root);
