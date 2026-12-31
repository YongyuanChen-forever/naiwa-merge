'use strict';
// Node 24 + Chromium. Use MEADOW_OUTPUT for an external evidence directory.
// node tools/test-farm-green.cjs build/farm-web-121-ready before
// node tools/test-farm-green.cjs build/farm-web-122 final --video
const fs=require('node:fs'),path=require('node:path');
const {createHash}=require('node:crypto');
const assert=require('node:assert/strict');
const {session,fixture,epoch,out}=require('./farm-meadow-run.cjs');
const {execFileSync}=require('node:child_process');

// Compositor screencasts can downsample to CSS pixels. Preserve the original
// canvas at native device resolution for inspecting edges during transitions.
async function record(page,name){
    await page.evaluate(()=>{
        const c=engine.game.canvas;
        if(c.width!==innerWidth*2||c.height!==innerHeight*2)throw Error('Unexpected canvas dimensions');
        const stream=c.captureStream(30),chunks=[];
        const recorder=new MediaRecorder(stream,{mimeType:'video/webm;codecs=vp8',videoBitsPerSecond:8500000});
        recorder.ondataavailable=event=>chunks.push(event.data);
        const finished=new Promise((resolve,reject)=>{
            recorder.onerror=reject;
            recorder.onstop=()=>{
                stream.getTracks().forEach(t=>t.stop());
                const file=new FileReader();
                file.onerror=reject;
                file.onload=()=>resolve(file.result.split(',')[1]);
                file.readAsDataURL(new Blob(chunks,{type:'video/webm'}));
            };
        });
        window.finishTour=()=>{recorder.stop();return finished;};
        recorder.start(250);
    });
    return async()=>{
        const file=path.join(out,name);
        fs.writeFileSync(file+'.webm',Buffer.from(await page.evaluate(()=>finishTour()),'base64'));
        execFileSync('ffmpeg',['-loglevel','error','-y','-i',file+'.webm','-vf','fps=30','-c:v','libx264',
            '-preset','veryfast','-threads','3','-crf','16','-movflags','+faststart','-pix_fmt','yuv420p',file+'.mp4'],{windowsHide:true});
    };
}
const captureVideo=process.argv.includes('--video');
const diagnose=process.argv.includes('--layers');
const widths=process.env.GREEN_WIDTHS?.split(',').map(Number);
const sizes=[[390,844,47,80,34],[1024,768,38,68,20],[320,568,20,48,10],[430,932,59,92,34],[768,1024,38,68,20]];
if(widths?.includes(1280))sizes.push([1280,800,38,68,20]);
if(widths)assert.ok(widths.every(w=>sizes.some(([n])=>n===w)),'unknown GREEN_WIDTHS');
const raw=fixture({level:20,plots:Array(25).fill(null)});
const sha=s=>createHash('sha256').update(s).digest('hex');
const landHash=sha(raw);
const bundle=fs.readFileSync(path.join(process.argv[2],'assets/main/index.js'));
const build={name:path.basename(process.argv[2]),mainSHA256:sha(bundle)};
assert.ok(!process.env.FARM_CASES);
process.env.FARM_SHOTS=out;

// Inspect final vertices, not the size of the wrapper node. Custom valley meshes
// in particular have transformed patches that differ from the host sprite size.
function projection(){
    const canvas=engine.director.getScene().getChildByName('Canvas');
    const camera=canvas.getComponent(engine.Canvas).cameraComponent;
    const el=engine.game.canvas,bounds=el.getBoundingClientRect();
    const round=n=>Math.round(n*100)/100;
    const point=(x,y,z)=>{
        const p=camera.worldToScreen(new engine.Vec3(x,y,z),new engine.Vec3());
        return [round(devicePixelRatio*(bounds.left+p.x*bounds.width/el.width)),
            round(devicePixelRatio*(bounds.bottom-p.y*bounds.height/el.height))];
    };
    const layers=[];
    function probe(node){
        if(!node.activeInHierarchy)return;
        const sp=node.getComponent(engine.Sprite),frame=sp?.spriteFrame;
        if(frame){
            const data=sp.renderData,tex=frame.texture;
            const transform=node.getComponent(engine.UITransform);
            const w=transform.width,h=transform.height;
            if(w>=90&&h>=70&&data?.chunk?.vb){
                const vertex=[],raw=data.chunk.vb;
                for(let i=0;i<raw.length;i+=data.floatStride){
                    const xyz=point(raw[i],raw[i+1],raw[i+2]);
                    vertex.push([...xyz,round(raw[i+3]*tex.width),round(raw[i+4]*tex.height),round(raw[i+8])]);
                }
                layers.push({node:node.name,parent:node.parent.name,
                    texture:[tex.width,tex.height],frame:[frame.rect.x,frame.rect.y,frame.rect.width,frame.rect.height],
                    local:[w,h],worldScale:[node.worldScale.x,node.worldScale.y],vertex});
            }
        }
        node.children.forEach(probe);
    }
    probe(canvas);
    const f=farm(),l=f.page==='ranch'?f.ranch.scene.camera:f.scene.lens;
    return {viewport:[innerWidth,innerHeight,devicePixelRatio],pixels:[el.width,el.height],page:f.page,
        lens:[l.x,l.y,l.zoom],vertexKey:['deviceX','deviceY','textureX','textureY','alpha'],layers};
}

// Optional diagnostic screenshots only. Restore each node in the same context
// before testing any interaction. Never hide a layer for canonical shots/video.
async function isolate(page,scene,width){
    const visible=async(state)=>page.evaluate(({scene,state})=>{
        const f=farm(),root=scene==='barn'?f.ranch.scene.root:f.scene.world;
        const target=scene==='barn'?'RiverVista':'Lawn';
        const node=root.getChildByName(target)||root.getChildByName('Landscape')?.getChildByName(target);
        if(!node)return null;
        const now=node.active;
        node.active=state;
        return now;
    },{scene,state});
    if(!await visible(false))return;
    try{
        await page.waitForTimeout(110);
        await page.screenshot({path:path.join(out,scene+'-'+width+'-layer-off.png'),scale:'device'});
    }finally{await visible(true);await page.waitForTimeout(110);}
}
assert.ok(!(captureVideo&&diagnose),'use a separate --layers run to avoid changing the video');
session(async run=>{
    for(const [width,height,top,capsule,bottom] of sizes){
        if(widths&&!widths.includes(width))continue;
        const inset={top,capsule,bottom};
        await run(async function greenery({page,read,hit,drag}){
            const before=await read();
            assert.equal(before.plots.length,25);
            assert.equal(before.ranch.pens.filter(p=>p.owned).length,8);
            assert.equal(before.picnic,3);
            const wait=ms=>page.waitForTimeout(ms);
            const snap=async name=>{
                const info=await page.evaluate(projection);
                const base=path.join(out,name+'-'+width);
                assert.deepEqual(info.viewport,[width,height,2]);
                const png=await page.screenshot({path:base+'.png',scale:'device'});
                assert.deepEqual([png.readUInt32BE(16),png.readUInt32BE(20)],[2*width,2*height]);
                fs.writeFileSync(base+'.json',JSON.stringify({build,inset,epoch,landHash,...info}));
                console.log(name,width,info.lens,info.layers.length);
                if(diagnose)await isolate(page,name,width);
            };
            const video=captureVideo&&width===390;
            const end=video?await record(page,'green-tour'):null;
            try{
                await page.waitForFunction(()=>farm().hive.root.activeInHierarchy);
                await wait(600);
                await snap('field');
                await hit('sign-yard');
                await page.waitForFunction(()=>farm().page==='yard');
                await wait(740);
                await snap('yard');
                await hit('yard-object-0');await wait(video?680:380);
                await hit('sample01');await wait(video?940:395);
                assert.equal(await page.evaluate(()=>farm().album.small.cloth),1);
                // Open grass, clear of all three moving companions and samples.
                await drag([0,-115]);await wait(video?700:400);
                assert.equal(await page.evaluate(()=>farm().album.small.cloth),0);
                assert.deepEqual(await read(),before);
                await hit('yard-back');await wait(video?940:480);
                assert.equal(await page.evaluate(()=>farm().page),'land');
                await drag([144,-255]);
                await page.waitForFunction(()=>farm().page==='ranch'&&farm().ranch.ready,null,{timeout:10000});
                // The trail caps simulation delta per frame on slow renderers.
                // Require arrival to actually finish before measuring the pasture.
                await page.waitForFunction(()=>farm().trail.arriving<0&&!farm().trail.walker.activeInHierarchy,
                    null,{timeout:6500});
                assert.equal(await page.evaluate(()=>farm().trail.walker.activeInHierarchy),false);
                await snap('barn');
                await wait(video?1300:100);
                await hit('tab0');await wait(565);
                assert.equal(await page.evaluate(()=>farm().page),'land');
                assert.deepEqual(await read(),before);
            }finally{if(end)await end();}
        },raw,width,height,inset);
    }
}).catch(error=>{console.error(error);process.exitCode=1;});
