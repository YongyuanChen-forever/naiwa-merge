'use strict';
// Original, non-musical farm foley. 2026-12-26, Codex, v1.1.5.
// Rebuild with "node farm-fx.cjs" using local ffmpeg. No recordings or remote inputs.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {execFileSync}=require('node:child_process');
const hz=24000,dir=path.join(__dirname,'farm-fx');
fs.mkdirSync(dir,{recursive:true});
assert.equal(fs.realpathSync(dir),dir);
const ff=(args,input)=>execFileSync('ffmpeg',['-hide_banner','-loglevel','error',...args],{input,windowsHide:true});
const raw=['-f','f32le','-ar',String(hz),'-ac','1'];
let bytes=0;
function make(name,id,len,synth){
    const pcm=new Float32Array(Math.round(hz*len));
    let seed=1138;
    const random=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
    // Attack and exponential decay over a filtered thud, grit, or curving air cavity.
    function pulse(start,volume,attack,decay,h0,h1,bend,grit=0){
        let phase=0,low=0,slow=0;
        const at=Math.round(hz*start);
        for(let i=at;i<pcm.length;i++){
            const t=(i-at)/hz;
            const env=volume*(1-Math.exp(-t/attack))*Math.exp(-t/decay);
            if(t>decay*8)break;
            const f=h1+(h0-h1)*Math.exp(-t/bend);
            phase+=2*Math.PI*f/hz;
            low+=Math.min(.96,f*5/hz)*(random()*2-1-low);
            slow+=.057*(low-slow);
            pcm[i]+=env*((1-grit)*Math.sin(phase)+grit*(low-slow));
        }
    }
    synth(pulse,random);
    let peak=0;
    for(let i=0;i<pcm.length;i++){
        pcm[i]=Math.tanh(1.45*pcm[i])*Math.min(1,(pcm.length-i-1)/(.018*hz));
        peak=Math.max(peak,Math.abs(pcm[i]));
    }
    for(let i=0;i<pcm.length;i++)pcm[i]*=.65/peak;
    const file=path.join(dir,name+'.mp3');
    ff(['-y',...raw,'-i','pipe:0','-codec:a','libmp3lame','-b:a','56k','-map_metadata','-1','-id3v2_version','0',file],Buffer.from(pcm.buffer));
    const asset={ver:'1.0.0',importer:'audio-clip',imported:true,uuid:id,files:['.json','.mp3'],subMetas:{},userData:{downloadMode:0}};
    fs.writeFileSync(file+'.meta',JSON.stringify(asset,null,2)+'\n');
    const data=ff(['-i',file,...raw,'pipe:1']);
    let max=0,energy=0;
    for(let i=0;i<data.length;i+=4){
        const s=data.readFloatLE(i);
        max=Math.max(Math.abs(s),max);
        energy+=s*s;
    }
    const rms=Math.sqrt(energy/(data.length/4)),size=fs.statSync(file).size;
    bytes+=size;
    const db=v=>Number((20*Math.log10(v)).toFixed(1));
    console.log(name,{bytes:size,seconds:data.length/4/hz,peakDb:db(max),rmsDb:db(rms)});
    assert.equal(data.length,pcm.byteLength);
    assert(max<.93 && max>.3 && rms>.065 && rms<.25);
}
make('farm_seed','8fd11856-d2e5-4c1b-b4d4-33afb9eec912',.17,(impact,rnd)=>{
    impact(0,.82,.0013,.023,455,147,.009,.26);
    impact(.022,.52,.001,.019,1240,580,.005,.45);
    impact(.067,.43,.001,.019,684,315,.011,.37);
    for(let n=0;n<19;n++)impact(.004+rnd()*.096,.23+rnd()*.35,.0005,.005+rnd()*.012,3300,995,.008,1);
});
make('farm_water','0a4f95ea-7d7c-43d3-b988-3dddf1c6d6d0',.316,(splash,rnd)=>{
    splash(.004,.58,.011,.089,4400,1260,.07,1);
    for(let n=0;n<24;n++){
        const f=560+rnd()*1470;
        splash(.004+rnd()*.201,.085+rnd()*.11,.001,.009+rnd()*.012,f,f*1.44,.011,.19);
    }
    splash(0,.67,.002,.027,365,740,.023,.08);
    splash(.065,.56,.003,.028,480,993,.029,.08);
    splash(.161,.47,.002,.021,752,1406,.02,.05);
    splash(.223,.28,.001,.018,1250,1880,.016,.1);
});
make('farm_harvest','c38939c9-1180-4857-9562-f351727dca0f',.208,pop=>{
    pop(0,.78,.003,.015,3950,932,.014,1);
    pop(.011,.89,.002,.033,236,771,.022,.05);
    pop(.011,.26,.003,.024,501,1310,.017,.06);
    pop(.079,.51,.002,.025,785,1260,.017,.04);
    pop(.101,.31,.005,.026,3811,980,.04,1);
});
assert(bytes<=8000,'Farm foley exceeds the 8 KB budget');
// Short, unpitched interactions, layered with the same material model as the field.
make('farm_feed','fff59ef7-b026-41a2-b30c-34314b2863de',.38,(hit,rnd)=>{
    hit(0,.5,.007,.065,1130,390,.075,.94);
    for(let j=0;j<43;j++)hit(.032+.22*rnd(),.39*rnd()+.12,.001,.013,730+rnd()*1500,320+rnd()*450,.005,.67);
    hit(.214,.7,.002,.033,220,540,.03,.1);
});
make('farm_weed','99e81342-c12b-48b2-94aa-669238921991',.26,(hit,rnd)=>{
    for(let j=0;j<14;j++)hit(.08*rnd(),.48,.004,.018,900,4600,.04,1);
    hit(.085,.94,.003,.03,209,739,.023,.1);
    hit(.11,.37,.002,.019,388,1020,.026,.27);
});
make('farm_bug','0f29a768-6122-4b19-bc9e-34b9eaa553dd',.29,(hit,rnd)=>{
    for(const start of [0,.115]){
        hit(start,.67,.001,.012,1220,631,.005,.25);
        hit(start+.006,.88,.012,.031,500,3800,.019,1);
        for(let i=0;i<8;i++)hit(start+.015+rnd()*.065,.16,.001,.009,2300,1200,.01,.8);
    }
});
make('farm_nav','09d0d0f3-cca7-48be-9aca-e4a643a99785',.105,hit=>{
    hit(0,.72,.001,.014,610,346,.007,.14);
    hit(.002,.3,.001,.009,1660,770,.006,.33);
});
make('farm_trade','7b91f7de-b1f0-42cf-9094-ef13b2248648',.235,hit=>{
    for(const t of [0,.066]){
        hit(t,.7,.001,.022,813,687,.002,.43);
        hit(t,.46,.002,.042,1380+t*5800,1357+t*5620,.01,.01);
        hit(t,.19,.001,.025,2750,2340,.006,.04);
    }
});
make('farm_stamp','a1556237-f829-4bca-a914-1eac97531583',.33,hit=>{
    hit(0,.85,.002,.042,346,113,.007,.34);
    hit(.038,.54,.004,.056,420,1060,.032,.05);
    hit(.101,.35,.003,.053,1480,1980,.027,.05);
});
assert(bytes<22000,'Farm audio budget exceeded');
console.log('Total bytes:',bytes);
