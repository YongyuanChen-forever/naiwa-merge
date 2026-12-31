'use strict';
// Use test-farm-green.cjs with the same GREEN_WIDTHS and save to two
// separate directories, then run this check with <1.1.22> <current>.
const assert=require('node:assert/strict');
const {readFileSync,readdirSync}=require('node:fs');
const {join}=require('node:path');
const [before,after]=process.argv.slice(2);
const load=(dir,key)=>JSON.parse(readFileSync(join(dir,key+'.json'),'utf8'));
const widths=readdirSync(after).map(s=>/^field-(\d+)\.json$/.exec(s)?.[1]).filter(Boolean);
assert.ok(widths.includes('390')&&widths.includes('1024'),'Include phone and landscape tablet');
const surface=new Set(['Meadow','Banks','Dairy','Lawn','RiverVista','CentralAisle']);
for(const w of widths){
    for(const scene of ['field','yard','barn']){
        const key=scene+'-'+w;
        const a=load(before,key),b=load(after,key);
        for(const k of ['inset','epoch','landHash','lens','viewport','pixels','page'])
            assert.deepEqual(b[k],a[k],key+' '+k);
        // Moving companions are intentionally outside the landscape comparison.
        const terrain=s=>s.layers.filter(l=>surface.has(l.node));
        assert.ok(terrain(a).length>0,key);
        assert.deepEqual(terrain(b),terrain(a),key+' scenery moved');
        const layers=b.layers.filter(l=>l.node==='FieldView');
        assert.equal(layers.length,scene==='barn'?0:1,key);
        if(!layers.length)continue;
        const [{texture,vertex}]=layers;
        assert.deepEqual(texture,[1152,1536]);
        assert.ok(vertex.every(([,,u,v])=>u>=0&&u<=texture[0]&&v>=0&&v<=texture[1]),key);
        const opaque=vertex.filter(p=>p[4]===1);
        if(scene==='yard')assert.ok(vertex.every(p=>p[4]===0),key+' field overlaps yard');
        else for(const side of [-1,1]){
            // 1.1.20 has fruit trees at both edges of the original 590-unit field.
            assert.ok(opaque.some(([,,u,v])=>side*(u-576)>530&&v>375&&v<1100),key+' orchard missing');
        }
    }
    console.log('PASS',w,'field, yard and barn');
}
