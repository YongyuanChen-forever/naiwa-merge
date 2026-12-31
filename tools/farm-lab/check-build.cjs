'use strict';
// Scans the actual Web/WeChat artifacts. A file count alone would pass on an empty output.
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const [mode,...roots]=process.argv.slice(2);
assert.ok(['lab','release'].includes(mode)&&roots.length,'check-build.cjs lab|release <build> [build...]');
const markers=['naiwa.lab.121:','三位到齐','全动物','TabletHitAreas','旧山羊在产','显示热区','FarmLabPanel','农场调试中心','备份测试档','新品刚解锁','旧四只在产'];
for(const root of roots){
    const dir=fs.realpathSync(root);
    assert.ok(['game.js','index.html'].some(name=>fs.existsSync(path.join(dir,name))),'Missing package entry');
    if(fs.existsSync(path.join(dir,'project.config.json'))){
        const project=JSON.parse(fs.readFileSync(path.join(dir,'project.config.json'),'utf8'));
        assert.equal(project.projectname,(mode==='lab'?'naiwa-lab-testonly-':'naiwa-ocean-')+'1.1.21');
    }
    const files=fs.readdirSync(dir,{recursive:true}).filter(file=>/\.(?:[cm]?js|json|html|map|ts)$/i.test(file));
    const found=new Set();
    let farm=false;
    for(const file of files){
        const text=fs.readFileSync(path.join(dir,file),'utf8').replace(/\\u([0-9a-f]{4})/ig,(_,hex)=>String.fromCharCode(parseInt(hex,16)));
        assert.ok(!text.includes('naiwa.lab.117:')&&!text.includes('naiwa.lab.118:')&&!text.includes('naiwa.lab.119:')&&!text.includes('naiwa.lab.120:'),'Old lab code in '+file);
        if(text.includes('naiwa.garden.local'))farm=true;
        for(const marker of markers)if(text.includes(marker))found.add(marker);
    }
    assert.ok(farm,'Farm runtime missing in '+root);
    assert.deepEqual(found,new Set(mode==='lab'?markers:[]),'Wrong lab marker set in '+root);
    console.log(mode,dir,files.length+' scripts and manifests, '+found.size+' lab markers');
}
