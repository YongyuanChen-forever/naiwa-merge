'use strict';
// Node + ffmpeg. The three source rectangles are identical in 1.1.18–1.1.21.
// Keep four extra pixels on each available side for linear filtering.
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const {resolve}=require('node:path');
const {execFileSync}=require('node:child_process');
const root=resolve(__dirname,'..'), source='assets/naiwa-orchard/barn-wings.png';
const original='7bca6ab470162651b209f9350a73647e802a16d0';
const W=624,H=420;
const read=file=>fs.readFileSync(resolve(root,file));
const prior=file=>execFileSync('git',['show',original+':'+file],{cwd:root});
function pixels(data){
    assert.equal(data.readUInt32BE(16),W);
    assert.equal(data.readUInt32BE(20),H);
    const rgba=execFileSync('ffmpeg',['-v','error','-i','pipe:0','-frames:v','1',
        '-pix_fmt','rgba','-f','rawvideo','pipe:1'],{input:data,maxBuffer:W*H*8});
    assert.equal(rgba.length,W*H*4);
    return rgba;
}

test('barn atlas keeps original texture coordinates and import properties',()=>{
    const meta=source+'.meta';
    assert.deepEqual(JSON.parse(read(meta)),JSON.parse(prior(meta)));
    const sampler=JSON.parse(read(meta)).subMetas['6c48a'].userData;
    assert.deepEqual([sampler.minfilter,sampler.magfilter,sampler.mipfilter],['linear','linear','none']);
});

test('all placed and previewed furniture matches the original RGBA with four pixels of bleed',()=>{
    const lane=read('assets/scripts/physics-v2/FarmLane.ts').toString();
    const room=read('assets/scripts/physics-v2/FarmPasture.ts').toString();
    const props=Array.from(room.matchAll(/\[\s*'(\w+)'\s*,\s*props\s*,/g),m=>m[1]);
    assert.deepEqual(props.sort(),['Feeder','Flowers','Nest']);
    const base=pixels(prior(source)), expected=Buffer.alloc(base.length);
    for(const name of props){
        const match=lane.match(new RegExp('\\b'+name+':\\s*(\\[\\[[\\s\\d,\\[\\]]*?\\]\\])'));
        assert.ok(match,'Check the sampled contour for '+name);
        const spans=JSON.parse(match[1]);
        const x0=Math.max(0,Math.min(...spans.map(s=>s[1]))-4);
        const x1=Math.min(W,Math.max(...spans.map(s=>s[2]))+5);
        const y0=Math.max(0,Math.min(...spans.map(s=>s[0]))-4);
        const y1=Math.min(H,Math.max(...spans.map(s=>s[0]))+5);
        for(let y=y0;y<y1;y++){
            const start=4*(y*W+x0);
            base.copy(expected,start,start,4*(y*W+x1));
        }
    }
    assert.ok(pixels(read(source)).equals(expected),'An in-use pixel changed or obsolete wings remain');
});
