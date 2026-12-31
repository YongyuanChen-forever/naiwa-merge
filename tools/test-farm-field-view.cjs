'use strict';
// Use test-farm-green.cjs with the same GREEN_WIDTHS and save to two
// separate directories, then run with <1.1.22> <current> or
// <1.1.23> <current> --yard to check the grass and unchanged scenery.
const assert=require('node:assert/strict');
const {readFileSync,readdirSync}=require('node:fs');
const {join}=require('node:path');
const [before,after]=process.argv.slice(2);
const load=(dir,key)=>JSON.parse(readFileSync(join(dir,key+'.json'),'utf8'));
const widths=readdirSync(after).map(s=>/^field-(\d+)\.json$/.exec(s)?.[1]).filter(Boolean);
assert.ok(widths.includes('390')&&widths.includes('1024'),'Include phone and landscape tablet');
const surface=new Set(['Meadow','Banks','Dairy','Lawn','RiverVista','CentralAisle']);
const yard=process.argv.includes('--yard');
if(yard)surface.add('FieldView');
function verifyGrass(shot,key){
    const turf=shot.layers.filter(l=>l.node==='YardGrass');
    if(shot.page==='ranch')return assert.equal(turf.length,0,key);
    assert.equal(turf.length,1,key);
    const {texture,vertex}=turf[0];
    assert.deepEqual(texture,[1536,1024]);
    assert.ok(vertex.every(([,,u,v])=>u>=580&&u<=1022&&v>=345&&v<=698),key+' crop');
    if(shot.page==='land')return assert.ok(vertex.every(p=>!p[4]),key+' field covered');
    assert.equal(shot.page,'yard');
    assert.ok(vertex.some(p=>p[4]>.95),key+' no detail');
    // Compare projected device pixels per source texel for horizontal
    // segments in the centre. Larger blades in front, finer ones farther away.
    function pitch(fraction){
        const ratios=[],[width,height]=shot.pixels;
        // Each patch has four rows of four vertices. Follow its centre quad
        // across the probe line even when neither vertex lies on that line.
        for(let i=0;i<vertex.length;i+=16){
            const [x,y,u,,a]=vertex[i+5],[right,,end,,b]=vertex[i+6];
            if(right<0||x>width||Math.min(a,b)<.45)continue;
            if(y>height*fraction||vertex[i+9][1]<height*fraction)continue;
            ratios.push((right-x)/(end-u));
        }
        assert.ok(ratios.length,key+' missing grass band');
        return ratios.reduce((sum,x)=>sum+x,0)/ratios.length;
    }
    const far=pitch(.52),near=pitch(.94);
    assert.ok(near>far*1.09&&near<1.49,key+' grass projection');
    console.log(key,'far',far.toFixed(2),'near',near.toFixed(2));
}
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
        if(yard)verifyGrass(b,key);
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
