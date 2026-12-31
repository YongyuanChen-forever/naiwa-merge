'use strict';
// Compare identical saved bytes in disposable mobile Web contexts. The layer
// probe is local to the test page, never part of an exported game.
const {serve,exercise,save,epoch}=require('./test-farm-touch.cjs');
const {chromium}=require(process.env.V2_PLAYWRIGHT);
const {createHash}=require('node:crypto');
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const root=fs.realpathSync(process.argv[2]),tag=process.argv[3]||'after',before=tag==='before';
const dir=process.env.FARM_SHOTS=path.resolve(process.env.MEADOW_OUTPUT||'screenshots','lawn',tag);
fs.mkdirSync(dir,{recursive:true});
const sizes=[[390,844,47,80,34],[320,568,20,48,10],[430,932,59,92,34],[768,1024,38,68,20],[1024,768,38,68,20]];
const write=(name,data)=>fs.writeFileSync(path.join(dir,name+'.json'),JSON.stringify(data,null,2));
const history=[];
async function layers({page,capture}){
    for(const name of ['GardenPath','Clearing','NearBank','Hedge','Leaves','Understory']){
        const layer=await page.evaluateHandle(name=>{
            const land=farm().scene.world.getChildByName('Landscape');
            const n=land.getChildByName(name)||land.getChildByPath('NearBank/'+name)||land.getChildByPath('PicnicLawn/'+name);
            if(n)n.active=false;
            return n;
        },name);
        assert.ok(await layer.evaluate(n=>!!n));
        await capture('hide-'+name);
        await layer.evaluate(n=>n.active=true);
        await layer.dispose();
    }
}
// Sample real frog mesh frames in source-image coordinates. The source
// contours are pixels with alpha >= 126 of the untrimmed 512px lv08.png.
async function startProbe(page,bridge){
    await page.evaluate(bridge=>{
        const metrics=[],shots={};
        const f=farm(),w=f.album.small.walkers[2],rig=bridge?f.trail.rig:w.rig;
        const eye=rig.vertices;
        function pt(x,y){
            const col=(x-eye[0].x)/(eye[1].x-eye[0].x);
            const row=(y-eye[0].y)/(eye[25].y-eye[0].y);
            const i=Math.max(0,Math.min(23,Math.floor(col))),j=Math.max(0,Math.min(23,Math.floor(row)));
            const ix=(j*25+i)*2,s=rig.skin.xy;
            const u=col-i,v=row-j,rev=u+v>1;
            const mix=k=>(s[k+(rev?52:0)]*(rev?u+v-1:1-u-v)+s[k+2]*(rev?1-v:u)+s[k+50]*(rev?1-u:v))/rig.scale;
            return [mix(ix),mix(ix+1)];
        }
        const dist=([x,y],[u,v])=>Math.hypot(x-u,y-v);
        const event=engine.Director.EVENT_AFTER_DRAW;
        const inspect=()=>{
            if(!rig.skin.node.activeInHierarchy)return;
            const l=pt(178,424),r=pt(322,436),sole=pt(277,454);
            const standby=dist(pt(178,424),pt(259,424));
            const pose={foot:standby,other:dist(pt(257,448),pt(310,448)),span:r[0]-l[0],
                height:pt(241,56)[1]-sole[1],body:dist(pt(161,256),pt(354,256)),
                dip:bridge?f.trail.elapsed:w.dip,lift:rig.skin.node.position.y,
                x:rig.skin.node.parent.position.x,y:rig.skin.node.parent.position.y};
            const {dip,lift}=pose;
            const shot=bridge?(dip<0?'entry':dip>.48&&lift>10?'stride':null):
                lift>=31?'jump':dip>.79&&shots.jump?'landing':dip>.78?'crouch':!dip&&!lift?'stand':null;
            if(shot&&!shots[shot]){
                const canvas=engine.director.getScene().getChildByName('Canvas');
                const camera=canvas.getComponent(engine.Canvas).cameraComponent;
                const screen=(p,q)=>{
                    const xy=pt(p,q),v=new engine.Vec3(xy[0]*rig.scale,xy[1]*rig.scale,0);
                    const pos=camera.worldToScreen(engine.Vec3.transformMat4(new engine.Vec3(),v,rig.skin.node.worldMatrix),new engine.Vec3());
                    return [pos.x,engine.game.canvas.height-pos.y];
                };
                const head=screen(241,56),toe=screen(277,454);
                pose.crop=[screen(256,256)[0],(head[1]+toe[1])/2,toe[1]-head[1]];
                pose.file=shot;
                shots[shot]=engine.game.canvas.toDataURL('image/png').split(',')[1];
            }
            metrics.push(pose);
        };
        engine.director.on(event,inspect);
        window.finishProbe=()=>{
            engine.director.off(event,inspect);
            return {metrics,shots,mesh:[eye[0].x,eye[0].y,eye.at(-1).x,eye.at(-1).y]};
        };
    },bridge);
}
async function finishProbe(page,bridge){
    const {metrics,shots,mesh}=await page.evaluate(()=>window.finishProbe());
    for(const [k,v] of Object.entries(shots))fs.writeFileSync(path.join(dir,'pose-'+k+'.png'),Buffer.from(v,'base64'));
    assert.ok(metrics.length>10);
    const stats={};
    for(const key of ['foot','other','span','height','body']){
        const a=metrics.map(p=>p[key]);
        stats[key]=[Math.min(...a),Math.max(...a)];
    }
    console.log(bridge?'bridge':'yard',mesh,stats,Object.keys(shots));
    write(bridge?'bridge':'frog',{metrics,stats,mesh});
    if(!before){
        assert.ok(stats.foot[0]>78&&stats.foot[1]<85);
        assert.ok(stats.other[0]>51&&stats.other[1]<56);
        assert.ok(stats.span[0]>133&&stats.span[1]<154);
        assert.ok(stats.body[0]>192&&stats.body[1]<194);
    }
}
async function main(){
    const server=await serve(root);
    const browser=await chromium.launch({headless:true,executablePath:process.env.V2_CHROME,args:['--mute-audio']});
    try{
        for(const [w,h,top,capsule,bottom] of sizes){
            if(process.env.YARD_WIDTHS&&!process.env.YARD_WIDTHS.split(',').includes(String(w)))continue;
            for(const stage of [3,0,1,2]){
                const stamp=epoch-(stage===2?8:0)*3600000;
                const fields=stage===2?25:9;
                const raw=save(fields,{level:20,picked:90,orders:2,picnic:stage,ranch:{version:1,revision:17,collected:7,at:stamp,pens:[{owned:true,readyAt:stamp-5000,stock:0},{owned:true,readyAt:0,stock:0}]},coins:460,stock:[4,5,2,3,0,0],ticket:{id:2,i:2,qty:5,price:75}});
                const log={w,h,stage,fields,top,capsule,bottom,dpr:2,stamp,hash:createHash('sha256').update(raw).digest('hex')};
                const base=path.join(dir,'..','before','visits.json');
                if(!before&&fs.existsSync(base)){
                    const pair=JSON.parse(fs.readFileSync(base)).find(b=>b.w===w&&b.stage===stage);
                    assert.equal(pair?.hash,log.hash);
                }
                await exercise(browser,server.origin,w,h,raw,async function lawn(ui){
                    const {page,hit,read,capture,drag}=ui;
                    const wait=ms=>page.waitForTimeout(ms);
                    let errors=0;
                    page.on('pageerror',e=>{if(++errors<=2)console.warn(e.stack);});
                    page.on('console',m=>{if(m.type()==='error'&&++errors<=2)console.warn(m.text());});
                    const initial=await read();assert.equal(initial.picnic,stage);assert.ok(initial.ranch?.pens[0].owned,JSON.stringify(initial));
                    if(stage===2||stage===3)await capture('farm-'+fields);
                    await hit('sign-yard');
                    await page.waitForFunction(()=>farm().page==='yard');
                    await capture('yard-'+stage);
                    const snapshot=await page.evaluate(()=>{
                        const f=farm(),l=f.scene.lens;
                        return {x:l.x,y:l.y,zoom:l.zoom,active:f.scene.plots[l.count]?.node.activeInHierarchy,
                            visibleFields:f.scene.plots.filter(p=>p.node.activeInHierarchy).length,
                            friends:f.buttons.filter(p=>p.id.startsWith('yard-friend-')).length,
                            objects:f.buttons.filter(p=>p.id.startsWith('yard-')).map(b=>[b.id,f.hit(b)?.id])};
                    });
                    Object.assign(log,snapshot);
                    assert.equal(log.friends,stage);
                    if(!before){
                        assert.ok(!log.active);
                        for(const [id,hit] of log.objects)assert.equal(hit,id);
                        if(fields<25)assert.equal(await page.evaluate(()=>{
                            const s=farm().scene;return s.at(s.lens.center(s.lens.count));
                        }),null);
                    }
                    if(stage===3&&w===390){
                        if(before)await layers(ui);
                        await startProbe(page,false);
                        await wait(2900);await finishProbe(page,false);
                        await hit('yard-basket');await wait(370);
                        await hit('album-play');await wait(1150);await capture('photo');
                        await wait(1700);await drag([0,260]);await wait(400);
                        if(await page.evaluate(()=>farm().page!=='land')){
                            const back=await page.evaluate(()=>farm().buttons.map(v=>v.id));
                            console.log('after photo',back);
                            if(back.includes('tab0'))await hit('tab0');
                        }
                        if(await page.evaluate(()=>farm().page==='land')){
                            await wait(380);await startProbe(page,true);
                            await drag([144,-255]);await wait(3900);await finishProbe(page,true);
                        }
                    }else{
                        await wait(360);await hit('yard-back');
                        await page.waitForFunction(()=>farm().page==='land');
                        if(fields<25)assert.equal(await page.evaluate(()=>farm().scene.plots[farm().scene.lens.count].node.activeInHierarchy),true);
                    }
                    assert.equal(errors,0);
                    assert.deepEqual(await read(),initial);
                },{top,capsule,bottom},stamp);
                history.push(log);write('visits',history);
            }
        }
    }finally{await browser.close();server.server.close();}
}
main().catch(e=>{console.error(e);process.exitCode=1;});
