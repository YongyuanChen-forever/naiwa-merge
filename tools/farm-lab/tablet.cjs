'use strict';
// This hook only edits in-memory copies produced by tools/farm-lab/stage.cjs.
const fs=require('node:fs');
const path=require('node:path');
const assert=require('node:assert/strict');
module.exports=(files,{here,scripts})=>{
    const id='FarmTabletLab.ts';
    files.set(scripts+id,fs.readFileSync(path.join(__dirname,id+'.in'),'utf8'));
    const meta=JSON.parse(here(scripts+'FarmBook.ts.meta'));
    meta.uuid='efb0ce8d-46b8-4800-840c-91ce9faa406b';
    files.set(scripts+id+'.meta',JSON.stringify(meta,null,2));
    const farm=scripts+'FarmGame.ts';
    let game=files.get(farm);
    const patch=(from,to)=>{
        assert.equal(game.split(from).length,2,'Review farm touch diagnostics injection at '+from);
        game=game.replace(from,to);
    };
    patch('        const last=this.lastCare;',`        farmTabletLab.start(p,this.page,this.hit(p),this.inVillage(p)?this.targetAt(p):null,this.scene.lens);
        const last=this.lastCare;`);
    patch('Math.abs(p.y-last.y)<27)return false;', "Math.abs(p.y-last.y)<27)return farmTabletLab.block('防连点');");
    patch('Math.abs(p.y-r.y)<=r.h/2)return false;', "Math.abs(p.y-r.y)<=r.h/2)return farmTabletLab.block('防误购');");
    patch('if(this.trail.walking){this.trail.skip();return true;}', "if(this.trail.walking){farmTabletLab.block('过桥跳过');this.trail.skip();return true;}");
    patch('if(this.pending)return false;', "if(this.pending)return farmTabletLab.block('待提交');");
    patch('if(!this.inVillage(p))return false;', "if(!this.inVillage(p))return farmTabletLab.block(this.blocking?'遮罩':'界外');");
    patch('    move(p:Point){',`    move(p:Point){
        farmTabletLab.move(Math.hypot(p.x-this.startPoint.x,p.y-this.startPoint.y));`);
    patch('if(this.pressed&&!this.stayedOnButton(p,this.pressed)){',`if(this.pressed&&!this.stayedOnButton(p,this.pressed)){
            farmTabletLab.block('移出');`);
    patch('    release(p:Point){',`    release(p:Point){
        farmTabletLab.up();
        try{this.tabletRelease(p);}
        finally{farmTabletLab.finish(this.page,this.buttons,this.pending||this.blocking);}
    }
    private tabletRelease(p:Point){`);
    patch('            if(!tap)return;', "            if(!tap){farmTabletLab.block('拖动或移出');return;}");
    patch('            if(!same){this.draw();return;}', "            if(!same){farmTabletLab.block('状态变化');this.draw();return;}");
    patch('if(!t||!valid){if(t)this.draw();return;}',"if(!t||!valid){farmTabletLab.block(this.pending?'待提交':'目标变化');if(t)this.draw();return;}");
    patch('    private change(p:Page){',`    private change(p:Page){
        farmTabletLab.navigating(p);`);
    patch('    tick(_dt:number){',`    tick(_dt:number){
        farmTabletLab.paint(this.g.node.parent!,this.scene.lens,this.buttons,this.page==='land'&&!this.guest&&!this.blocking&&!this.error&&!this.pending&&!this.trail.walking&&!this.touring);`);
    const imported="import {farmTabletLab} from './FarmTabletLab';\n";
    files.set(farm,imported+game);
    const hub=scripts+'MapHub.ts';
    game=files.get(hub);
    patch("if(this.current==='farm')this.farm?.clear();","if(this.current==='farm'){farmTabletLab.block('系统取消');this.farm?.clear();}");
    patch("if(Date.now()<until&&Math.hypot(q.x-point.x,q.y-point.y)<12)return false;",
        "if(Date.now()<until&&Math.hypot(q.x-point.x,q.y-point.y)<12)return farmTabletLab.guarded();");
    files.set(hub,imported+game);
};
