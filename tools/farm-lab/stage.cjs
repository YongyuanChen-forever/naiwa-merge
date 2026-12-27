'use strict';
// Only the explicitly staged project can contain FarmLab. Never modify the source project.
const fs=require('node:fs');
const path=require('node:path');
const os=require('node:os');
const assert=require('node:assert/strict');
const root=path.resolve(__dirname,'../..');
const scripts='assets/scripts/physics-v2/';
const read=file=>fs.readFileSync(file,'utf8');
const here=file=>read(path.join(root,file));
function patched(file,changes){
    let text=here(file);
    for(const [from,to] of changes){
        assert.equal(text.split(from).length,2,'Unexpected source in '+file+' at '+from);
        text=text.replace(from,to);
    }
    return text;
}
function sources(){
    assert.match(here(scripts+'FarmOnline.ts'),/FARM_ORIGIN:string='';/);
    assert.match(here(scripts+'NaiwaRelease.ts'),/developmentTools: false/);
    const files=new Map();
    for(const [name,uuid] of [['FarmLab','64bfcf2b-afbc-460d-b16f-ef8a07c041ab'],
                              ['FarmLabPanel','b4e18376-aeac-482d-8baf-724c99ff248f']]){
        const file=name+'.ts';
        assert.ok(!fs.existsSync(path.join(root,scripts+file)));
        files.set(scripts+file,read(path.join(__dirname,file+'.in')));
        const meta=JSON.parse(here(scripts+'FarmBook.ts.meta'));
        files.set(scripts+file+'.meta',JSON.stringify({...meta,uuid},null,2));
    }
    const build='tools/Build-NaiwaGame.ps1';
    files.set(build,patched(build,[["$project.projectname = 'naiwa-ocean-'","$project.projectname = 'naiwa-lab-testonly-'"]]));
    const storage='assets/scripts/platform/CocosStorage.ts';
    files.set(storage,patched(storage,[
        ['export function createCocosStorage(): StoragePort {',`import { FarmLab } from '../physics-v2/FarmLab';
export function createCocosStorage(): StoragePort { return farmLab.storage; }
export const farmLab = new FarmLab(testBacking(),()=>Date.now());
function testBacking(): StoragePort {`]
    ]));
    const farm=scripts+'FarmGame.ts';
    files.set(farm,patched(farm,[
        ["import {createCocosStorage} from '../platform/CocosStorage';","import {farmLab} from '../platform/CocosStorage';"],
        ['import {FarmBook,LOCALS','import {LOCALS'],
        ['private readonly local=new FarmBook(createCocosStorage(),Date.now());',`private local=farmLab.open();
    reloadLab(timeOnly:boolean,visible:boolean){
        if(!timeOnly)this.local=farmLab.open();
        if(!visible)return;
        if(!timeOnly){this.seed=0;this.enter();return;}
        this.local.refresh(this.now(),this.neighbor);
        this.draw();
    }`],
        ['this.online?this.net.now():Date.now()','this.online?this.net.now():farmLab.now()'],
        ['this.local.refresh(Date.now())','this.local.refresh(this.now())']
    ]));
    const hub=scripts+'MapHub.ts';
    files.set(hub,patched(hub,[
        ["import {FarmGame}", "import {FarmLabPanel} from './FarmLabPanel';\nimport {FarmGame}"],
        ['private farm:FarmGame|null=null;', 'private farm:FarmGame|null=null;\n    private readonly lab:FarmLabPanel;'],
        ['this.islands=new IslandArt(frame,theme);',`this.islands=new IslandArt(frame,theme);
        this.lab=new FarmLabPanel(frame,timeOnly=>this.farm?.reloadLab(timeOnly,this.current==='farm'));`],
        ['this.current=id;', 'this.current=id;this.lab.change(id);'],
        ['// The map card overlaps',`if(this.current!=='classic'&&this.lab.begin(q)){this.cancelFarmEntry();return true;}
        // The map card overlaps`],
        ['if(this.paused||!this.gesture)return;', 'if(this.paused||this.lab.move(this.local(p))||!this.gesture)return;'],
        ['if(this.retryPressed){','if(this.lab.end(q))return;\n        if(this.retryPressed){'],
        ['    cancel(){','    cancel(){\n        this.lab.cancel();'],
        ['    tick(dt:number){','    tick(dt:number){\n        if(this.lab.open)return;']
    ]));
    const boot=scripts+'NaiwaPreviewBootstrap.ts';
    files.set(boot,patched(boot,[
        ["import { createCocosStorage }","import { createCocosStorage, farmLab }"],
        ["        } : undefined);\n        this.sharing.register();",
         "        } : () => {});\n        this.sharing.register();\n        farmLab.shareDetails = () => this.sharing?.describeDetails() ?? '';"],
        ["        this.sharing?.dispose();","        farmLab.shareDetails = () => '';\n        this.sharing?.dispose();"]
    ]));
    require('./tablet.cjs')(files,{here,scripts});
    return files;
}
function stage(){
    const changes=sources();
    const target=path.join(fs.mkdtempSync(path.join(os.tmpdir(),'naiwa-lab-')),'naiwa-1.1.8');
    fs.mkdirSync(target);
    for(const file of ['assets','settings','tsconfig.json','package.json','tools/Build-NaiwaGame.ps1',
                        'tools/guard-boot.cjs','tools/cc-bridge.cjs','tools/naiwa-share-cover.png']){
        fs.cpSync(path.join(root,file),path.join(target,file),{recursive:true,errorOnExist:true,force:false,
            filter:source=>{assert.ok(!fs.lstatSync(source).isSymbolicLink(),'Unexpected link '+source);return true;}});
    }
    for(const [file,text] of changes)fs.writeFileSync(path.join(target,file),text);
    return target;
}
if(require.main===module){
    if(process.argv.length!==3||process.argv[2]!=='--enable-farm-lab'){
        console.error('Disabled. For a private test project run node tools/farm-lab/stage.cjs --enable-farm-lab');
        process.exitCode=2;
    }else console.log(stage());
}
module.exports={sources};
