import type { Node } from 'cc';
import type { Point } from '../ui/TouchInput';
import { V2Audio } from './V2Audio';
import type { NaiwaTheme } from './view/NaiwaTheme';
import { PoolCore, inside, near, Stroke } from './PoolCore';
import type { Ball, Mode } from './PoolCore';
import { PoolView } from './PoolView';
import type { Control } from './PoolView';
import { EvolutionPanel } from './EvolutionPanel';
import { PoolPhoto } from './FestivalView';
import { SKILLS } from './Evolution';
import type { Skill } from './Evolution';

export class PoolGame {
    private pool!:PoolCore;
    private hud!:PoolView;
    private mode:Mode=0;
    private panel!:EvolutionPanel;
    private photo!:PoolPhoto;
    private pressed:Control|'aim'|'skipLaugh'|'closePhoto'|'close'|Skill|null=null;
    private seenLaughs=0;
    private pendingPhoto=false;
    private origin:Point|null=null;
    private selected:Ball|null=null;
    private stroke:Stroke|null=null;
    private dirty=false;
    private muted=false;
    private mix: {music:boolean;effects:boolean}|null=null;
    get actionLabel(){return !this.pool.hearts?'查看得分':this.pool.shots?'继续弹射':'去弹射';}
    constructor(stage:Node,private readonly theme:NaiwaTheme,private readonly audio:V2Audio) {
        const hud=this.hud=new PoolView(stage,theme);
        this.photo=new PoolPhoto(stage,theme);
        this.panel=new EvolutionPanel(stage);
        this.pool=new PoolCore(e=>{
            hud.notice(e);
            if(e.kind==='impact')audio.impact(e.speed/75);
            if(e.kind==='merge'&&e.result!==null)audio.merge(e.result,e.chain,false,e.rank);
            if(e.kind==='stop'&&this.pool.hearts===0){audio.end();hud.result(this.pool,false);}
        },317,Date.now());
        hud.sync(this.pool);
    }
    enter(){
        if(this.mix){
            // Re-entering the pool must respect any mute set in a different map.
            this.audio.musicEnabled=this.audio.musicEnabled&&this.mix.music;
            this.audio.effectsEnabled=this.audio.effectsEnabled&&this.mix.effects;
        }
        this.muted=!this.audio.musicEnabled&&!this.audio.effectsEnabled;
        this.hud.sound(this.muted);
    }
    begin(p:Point){
        if(this.pressed!==null)return false;
        if(this.panel.visible){
            this.pressed=this.panel.action(p.x,p.y);
            return this.pressed!==null;
        }
        if(this.photo.visible){
            if(Math.abs(p.x)>122||Math.abs(p.y+165)>30)return false;
            this.pressed='closePhoto';return true;
        }
        if(this.hud.playing){this.pressed='skipLaugh';return true;}
        const button=this.hud.action(p);
        if(button==='sound'){this.pressed=button;return true;}
        if(this.pool.moving||this.pool.evo.options.length)return false;
        if(button!==null){this.pressed=button;return true;}
        if(this.hud.dialog||!this.pool.hearts||!inside(p))return false;
        if(this.mode)this.stroke=new Stroke(p);
        else {
            this.selected=this.pool.pick(p);
            if(!this.selected){this.hud.hint('先按住池里的一只伙伴');return false;}
        }
        this.pressed='aim';this.origin=p;
        this.hud.preview(this.pool,this.selected,p,p,this.stroke);
        return true;
    }
    move(p:Point){
        if(this.pressed!=='aim'||!this.origin)return;
        this.stroke?.add(p);
        this.hud.preview(this.pool,this.selected,this.origin,p,this.stroke);
    }
    clear(){
        const aiming=this.pressed==='aim';
        this.pressed=null;this.selected=null;this.stroke=null;this.origin=null;
        if(aiming){this.hud.cancel();this.hud.choose(this.mode);}
    }
    private switchRoster(){
        this.theme.setOcean(!this.theme.isOcean);
        this.hud.hint(this.theme.isOcean?'海洋队到场！两只奶鲸碰出捧腹':'奶家军到场！两只奶蛙碰出捧腹');
    }
    private newRound(){
        this.clear();this.mode=0;
        this.audio.reset();this.hud.reset();this.panel.close();this.photo.reset();
        this.seenLaughs=0;this.pendingPhoto=false;
        this.pool.reset((Date.now()^this.pool.shots)>>>0,true);
        this.hud.sync(this.pool);this.dirty=false;
        this.hud.hint('新阵型！试试借墙反弹，合成得双倍分');
    }
    private prompts(){
        if(this.pool.moving||this.hud.playing||this.hud.dialog||this.panel.visible||this.photo.visible)return;
        const e=this.pool.evo;
        const newStage=this.seenLaughs<this.pool.laughs;
        if(newStage){
            this.seenLaughs=this.pool.laughs;
            this.hud.hint(e.label+' · '+e.description,4);
        }
        if(this.pendingPhoto){this.pendingPhoto=false;this.photo.show();return;}
        if(e.options.length){
            this.panel.showPick(e.options,e.owned,newStage?'捧腹进化 · '+e.label:'第 '+this.pool.shots+' 手 · 选择一项本局技能');
        }
    }
    private switchMode(next:Mode){
        if(next===1&&!this.pool.evo.full){
            this.hud.hint('弹射充能，满 3 格可画水流 · 多合充得快',2);
            return;
        }
        this.mode=next===this.mode?0:next;
        this.hud.choose(this.mode);
    }
    release(p:Point) {
        const act=this.pressed,from=this.origin,ball=this.selected,stroke=this.stroke;
        this.clear();
        if(act===null)return;
        if(this.panel.visible){
            if(act!==this.panel.action(p.x,p.y))return;
            if(act==='close'){this.panel.close();return;}
            if(typeof act==='string'&&act in SKILLS&&this.pool.choose(act as Skill)){
                this.panel.close();this.hud.sync(this.pool);
                const selected=SKILLS[act as Skill];
                this.hud.hint(selected.short+' · '+selected.detail,3.5);
            }
            return;
        }
        if(this.photo.visible){
            if(act==='closePhoto'&&Math.abs(p.x)<=122&&Math.abs(p.y+165)<=30){
                this.photo.close();this.prompts();
            }
            return;
        }
        if(act==='skipLaugh'){
            this.hud.skipLaugh();this.audio.stopPerformance();
            this.prompts();
        }else if(act==='aim'){
            if(!from||this.hud.dialog||this.hud.playing||this.pool.moving)return;
            if(near(from,p)<9)return;
            stroke?.add(p);
            const ok=ball?this.pool.strike(ball,from,p):stroke&&this.pool.flow(stroke);
            if(!ok){this.hud.hint('水流要经过伙伴，试试画长一点');return;}
            if(stroke){this.mode=0;this.hud.choose(0);}
            this.hud.released();this.audio.unlock();this.audio.drop();
            if(ball)this.hud.kick(ball.id);
            this.dirty=true;
        }else if(!this.hud.playing&&act===this.hud.action(p)){
            if(act==='sound'){
                this.muted=!this.muted;
                this.audio.musicEnabled=this.audio.effectsEnabled=!this.muted;
                this.mix={music:!this.muted,effects:!this.muted};
                if(!this.muted)this.audio.unlock();
                this.hud.sound(this.muted);
            }else if(typeof act==='number')this.switchMode(act);
            else if(act==='book'){
                const e=this.pool.evo;
                this.panel.showBook(e.owned,e.label+' · '+e.description,
                    e.complete?'本局已装备四项技能':'再出手 '+(e.nextPick-this.pool.shots)+' 次进化 · 满三格可用水流',
                    e.guardLeft,e.twinIn);
            }else if(act==='photo'){
                if(this.photo.earned)this.photo.show();
                else this.hud.hint('本局捧腹满 5 次，解锁派对纪念照',2.6);
            }else if(act==='roster'){
                if(!this.pool.hearts)this.newRound();
                this.switchRoster();
            }else if(act==='retry'){
                if(this.pool.shots)this.hud.result(this.pool,true);
                else this.newRound();
            }else if(act==='back')this.hud.close();
            else if(act==='again')this.newRound();
        }
    }
    tick(dt:number){
        const delta=Math.min(.05,Math.max(0,dt));
        if(this.pool.moving||this.dirty){
            this.pool.update(dt);
            if(this.hud.sync(this.pool)){
                this.audio.merge(null,this.pool.chain,false,8);
                if(!this.photo.earned&&this.pool.laughs>=5){
                    this.photo.earn(this.pool);this.pendingPhoto=true;
                }
            }
            this.dirty=false;
        }
        this.theme.update(delta);
        this.audio.tick(delta,dt);
        this.hud.update(this.pool,delta);
        this.photo.update(delta);
        this.prompts();
        this.hud.panelShown(this.panel.visible);
    }
}
