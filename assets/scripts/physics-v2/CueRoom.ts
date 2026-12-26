import {Node,Label} from 'cc';
import {uiNode} from '../render/UIPrimitives';
import type {Point} from '../ui/TouchInput';
import type {V2Audio} from './V2Audio';
import type {NaiwaTheme} from './view/NaiwaTheme';
import {CueGame} from './CueGame';
import {EightGame} from './EightGame';
import {words,hall,rules} from './EightArt';
import {FOAM,INK,MILK} from './CueArt';

type Mode='cpu'|'local'|'practice';
type Action=Mode|'help'|'close';
export class CueRoom {
    mode:Mode|null=null;
    cpu:EightGame|null=null;
    local:EightGame|null=null;
    practice:CueGame|null=null;
    private readonly root:Node;
    private readonly practiceRoot:Node;
    private readonly menu:Node;
    private readonly help:Node;
    private readonly labels:Label[]=[];
    private pressure:Action|null=null;
    constructor(parent:Node,private readonly theme:NaiwaTheme,private readonly audio:V2Audio,
        private start:number,private readonly changed:(level:number,won:boolean)=>void,private readonly permitPractice:()=>boolean){
        const n=this.root=uiNode(parent,'BilliardHall');
        this.practiceRoot=uiNode(n,'Practice');this.practiceRoot.active=false;
        this.menu=uiNode(n,'Reception');hall(this.menu,theme);
        const captions=['挑战奶蛙电脑','两人轮流使用同一台设备','五局挑战 · 练习借墙与清台'];
        for(let j=0;j<3;j++){
            const y=-68-j*86;
            this.labels.push(words(this.menu,'Play'+j,'',-2,y+10,190,20,j?MILK:INK));
            words(this.menu,'Detail'+j,captions[j],-2,y-14,193,13,j?FOAM:INK);
        }
        this.help=rules(this.menu);
        this.lobby();
    }
    get active(){return this.mode===null?null:this[this.mode];}
    resetPractice(level:number){
        this.start=level;
        this.practice?.dispose();this.practice=null;
        this.lobby();
    }
    lobby(){
        this.clear();this.mode=null;this.menu.active=true;this.help.active=false;
        for(const key of ['cpu','local'] as const){
            const game=this[key];
            if(!game)continue;
            game.root.active=false;
            if(game.state.winner!==null){game.root.destroy();this[key]=null;}
        }
        this.practiceRoot.active=false;
        this.labels[0].string=this.cpu?'继续人机对战':'人机对战';
        this.labels[1].string=this.local?'继续双人对战':'同屏双人';
        this.labels[2].string='练习场 · 第 '+(this.practice?.state.level??this.start)+' 局';
    }
    private at(p:Point):Action|null{
        if(this.help.active)return Math.abs(p.y+276)<28&&Math.abs(p.x)<99?'close':null;
        if(Math.abs(p.x)>159)return null;
        if(Math.abs(p.y+68)<37)return 'cpu';
        if(Math.abs(p.y+154)<36)return 'local';
        if(Math.abs(p.y+240)<36)return 'practice';
        return Math.abs(p.y+304)<24&&Math.abs(p.x)<98?'help':null;
    }
    begin(p:Point){
        if(this.active)return this.active.begin(p);
        this.pressure=this.at(p);
        return !!this.pressure;
    }
    move(p:Point){this.active?.move(p);}
    release(p:Point){
        if(this.active){this.active.release(p);return;}
        const act=this.pressure;this.pressure=null;
        if(!act||act!==this.at(p))return;
        if(act==='help'||act==='close'){this.help.active=act==='help';return;}
        if(act==='practice'&&!this.permitPractice())return;
        this.menu.active=false;this.mode=act;
        if(act==='practice'){
            this.practiceRoot.active=true;
            if(!this.practice)this.practice=new CueGame(this.practiceRoot,this.theme,this.audio,this.start,this.changed);
        }else{
            const match=this[act]??new EightGame(this.root,this.audio,act==='cpu',()=>this.lobby());
            this[act]=match;match.root.active=true;
        }
    }
    clear(){this.pressure=null;this.active?.clear();}
    tick(dt:number){this.active?.tick(dt);}
    dispose(){this.clear();this.practice?.dispose();this.root.destroy();}
}
