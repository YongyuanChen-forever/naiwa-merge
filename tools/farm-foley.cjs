'use strict';
// Farm action foley only. Derived from the project's procedural 1.1.8 farm-fx.cjs.
// No recordings, soundtrack or external samples. Retain each Cocos UUID.
// node tools/farm-foley.cjs audits the checked-in MP3s. Add --write to rebuild them.
const fs = require('node:fs'), path = require('node:path'), assert = require('node:assert/strict');
const {execFileSync} = require('node:child_process');
const root = path.resolve(__dirname, '..', 'assets');
const dir = path.join(root, 'resources', 'naiwa-sfx');
const rate = 24000, write = process.argv.includes('--write');
const run = (args, input) => execFileSync('ffmpeg', ['-hide_banner','-loglevel','error', ...args], {input, windowsHide:true});
const format = ['-f','f32le','-ar',String(rate),'-ac','1'];
const mix = fs.readFileSync(path.join(root, 'scripts/physics-v2/V2Audio.ts'), 'utf8');
const db = v => 20*Math.log10(Math.max(v,1e-8));
let bytes = 0;

// Peak-only normalization previously made the first few milliseconds much
// louder than the body of the sound. Bound the loudest 20 ms as well.
function levels(pcm, gain=1) {
    const window = rate/50;
    let peak=0, sum=0, hot=0, running=0, head=0;
    for (let i=0; i<pcm.length; i++) {
        const s=pcm[i]*gain, tail=i<window ? 0 : pcm[i-window]*gain;
        peak=Math.max(peak,Math.abs(s));
        running+=s*s-tail*tail;
        hot=Math.max(hot,running);
        sum+=s*s;
        if (i<rate/250) head+=s*s;
    }
    return {peak, hot:Math.sqrt(hot/window), rms:Math.sqrt(sum/pcm.length), head:Math.sqrt(head/(rate/250))};
}

function synth(seconds, make) {
    let seed=1138;
    const pcm=new Float32Array(Math.round(rate*seconds));
    const random=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
    // Short grains, a resonating cavity and band-limited rustle.
    function pulse(start,level,attack,decay,from,to,bend,noise=0) {
        const at=Math.round(rate*start);
        let phase=0, low=0, slow=0;
        for (let i=at; i<pcm.length; i++) {
            const t=(i-at)/rate;
            if (t>decay*8) break;
            const f=to+(from-to)*Math.exp(-t/bend);
            const env=level*(1-Math.exp(-t/attack))*Math.exp(-t/decay);
            phase+=2*Math.PI*f/rate;
            low+=Math.min(.9,f*5/rate)*(random()*2-1-low);
            slow+=.05*(low-slow);
            pcm[i]+=env*((1-noise)*Math.sin(phase)+noise*(low-slow));
        }
    }
    make(pulse,random);
    const ramp=t=>.5-.5*Math.cos(Math.PI*Math.min(1,t));
    let smooth=0;
    for (let i=0; i<pcm.length; i++) {
        smooth+=.59*(pcm[i]-smooth);
        pcm[i]=Math.tanh(smooth*1.55)*ramp(i/(rate*.014))*ramp((pcm.length-1-i)/(rate*.045));
    }
    const {peak,hot}=levels(pcm);
    const gain=Math.min(.45/peak,.212/hot);
    for (let i=0; i<pcm.length; i++) pcm[i]*=gain;
    return pcm;
}

function make(action,seconds,render) {
    const name='farm_'+action, file=path.join(dir,name+'.mp3');
    const meta=JSON.parse(fs.readFileSync(file+'.meta','utf8'));
    assert.equal(meta.importer,'audio-clip');
    const gain=Number(mix.match(new RegExp(name+':\\s*\\{\\s*volume:\\s*([.0-9]+)'))[1]);
    if (write) {
        const pcm=synth(seconds,render);
        run(['-y',...format,'-i','pipe:0','-codec:a','libmp3lame','-b:a','56k','-map_metadata','-1','-id3v2_version','0',file],Buffer.from(pcm.buffer));
    }
    const buf=run(['-i',file,...format,'pipe:1']);
    const pcm=new Float32Array(buf.buffer,buf.byteOffset,buf.length/4);
    assert.equal(pcm.length,Math.round(rate*seconds));
    const {peak,hot,head,rms}=levels(pcm,gain);
    console.log(name, 'gain',gain,'peak / hot20 / first4 / RMS dBFS',...[peak,hot,head,rms].map(v=>db(v).toFixed(1)));
    assert.ok(db(peak)<=-19.2 && db(hot)<=-26 && db(head)<-36 && db(rms)>-47, name);
    bytes+=fs.statSync(file).size;
}

make('seed',.224,(p,r)=>{
    // Soft earth contact, then a handful of smaller grains landing out of sync.
    p(0,.66,.006,.036,344,136,.022,.33);
    p(.031,.37,.005,.026,778,410,.011,.5);
    p(.079,.31,.004,.026,502,247,.018,.31);
    for (let i=0;i<26;i++) p(.009+r()*.11,.18+r()*.26,.003,.008+r()*.012,1370+r()*1630,620,.01,.95);
});
make('water',.346,(p,r)=>{
    // A little trickle with overlapping droplets, no sharp whistle on top.
    p(.002,.65,.034,.112,3180,1370,.08,1);
    for (let i=0;i<33;i++) {
        const f=480+r()*1070;
        p(.01+r()*.208,.065+r()*.092,.004,.012+r()*.009,f,f*1.38,.018,.36);
    }
    p(.001,.48,.011,.042,360,604,.04,.15);
    p(.071,.38,.009,.038,453,820,.037,.19);
    p(.152,.27,.006,.026,615,1012,.032,.14);
    p(.22,.14,.006,.022,828,1260,.026,.21);
});
make('harvest',.224,p=>{
    p(0,.55,.006,.021,2860,891,.019,1);
    p(.009,.65,.008,.038,253,691,.027,.12);
    p(.011,.17,.006,.025,490,1180,.017,.11);
    p(.08,.4,.006,.028,720,1030,.021,.11);
    p(.094,.2,.008,.029,2600,902,.04,1);
});
make('feed',.34,(p,r)=>{
    p(0,.49,.012,.067,1190,454,.075,.96);
    for (let j=0;j<43;j++) p(.021+.174*r(),.21*r()+.12,.003,.015,731+r()*1300,320+r()*450,.009,.8);
    p(.158,.29,.009,.041,220,480,.043,.3);
});
make('weed',.246,(p,r)=>{
    for (let j=0;j<16;j++) p(.072*r(),.49,.007,.024,900,3320,.04,1);
    p(.073,.6,.006,.034,190,645,.026,.18);
    p(.098,.26,.006,.019,388,980,.026,.27);
});
make('bug',.258,(p,r)=>{
    for (const start of [0,.1]) {
        p(start,.55,.006,.017,1110,620,.013,.3);
        p(start+.006,.69,.015,.029,510,2810,.025,1);
        for (let i=0;i<8;i++) p(start+.016+r()*.05,.14,.004,.012,2150,1240,.019,.86);
    }
});
make('nav',.104,p=>{
    p(0,.58,.004,.018,593,351,.013,.2);
    p(.003,.21,.004,.012,1310,707,.009,.42);
});
make('trade',.222,p=>{
    for (const t of [0,.066]) {
        p(t,.53,.006,.024,793,660,.006,.45);
        p(t,.29,.006,.039,1160+t*4330,1130+t*4170,.018,.14);
        p(t,.09,.005,.025,2290,2100,.01,.18);
    }
});
make('stamp',.31,p=>{
    p(0,.78,.006,.046,330,123,.014,.39);
    p(.037,.42,.009,.051,420,918,.038,.16);
    p(.1,.22,.008,.049,1200,1650,.033,.12);
});
assert.ok(bytes<22000,'Farm foley exceeds the original budget');
console.log('Farm foley bytes',bytes);
