import {lightMotion} from './FarmMotion';
import {footpath} from './FarmLane';
import {YardRig} from './FarmYardRig';
import {CROPS,GROWTH_RULES} from './FarmCatalog';
import {cropIcon} from './FarmCrops';
import {Graphics,Node} from 'cc';
import {fillBox,paint,title,uiNode} from '../render/UIPrimitives';
import type {NaiwaTheme} from './view/NaiwaTheme';
import {dot,oval} from './FarmArt';
import {toolArt} from './FarmTools';
import {productArt} from './FarmAnimalArt';
import type {FarmScene} from './FarmScene';

// Footfall coordinates in MilkValley, from the crest of the wooden bridge
// to the dirt path along the far bank. Keep the turn clear of the picnic.
const route=[[29,-211],[59,-217],[87,-235],[109,-269],[135,-293],[173,-306]] as const;
const mix=(a:number,b:number,t:number)=>a+(b-a)*t;
const ease=(t:number)=>t*t*(3-2*t);

function signboard(parent:Node,locked:boolean){
    const board=uiNode(parent,'RanchSign'),g=board.addComponent(Graphics);
    const plank=(inset:number,y:number,color:string)=>{
        const h=15-inset,x=-36+inset;
        g.fillColor=paint(color);
        g.moveTo(x,y+h-5);g.quadraticCurveTo(x,y+h,x+5,y+h);
        g.lineTo(20-inset*.4,y+h);
        g.lineTo(35-inset,y+2);g.quadraticCurveTo(37-inset,y,35-inset,y-2);
        g.lineTo(20-inset*.4,y-h);g.lineTo(x+5,y-h);
        g.quadraticCurveTo(x,y-h,x,y-h+5);g.close();g.fill();
    };
    plank(0,-2,'#713718');plank(0,1,'#90491E');plank(1.7,1,'#E69A49');
    plank(3.7,2,'#FFF0BB');
    if(locked){
        cropIcon(g,-21,2,CROPS.findIndex(c=>c.id===GROWTH_RULES.ranchGate),22);
        dot(g,24,14,10,'#723915');dot(g,24,15,9,'#FFF3C0');
        dot(g,24,17,4.7,'#8E4A21');dot(g,24,17,2.6,'#FFF3C0');
        fillBox(g,24,13,12,8,2,'#B35E21');dot(g,24,13,1.5,'#FFF6D5');
    }else productArt(g,-21,2,0,21);
    dot(g,24,1,2.2,'#A55726');dot(g,23.6,1.7,1,'#FFCE65');
    const l=title(board,'Destination','牧场',36,15,'#633715');
    l.isBold=true;l.node.setPosition(4,2);
    return board;
}

export class FarmTrail {
    private readonly sign:Node;
    private readonly post:Node;
    private readonly alert:Node;
    private readonly board:Node;
    private readonly gate:Node;
    private readonly unlocked:Node;
    private flip=-1;
    private locked=true;
    private pressed=false;
    private readonly walker:Node;
    private readonly feet:Node;
    private readonly rig:YardRig;
    private arriving=-1;
    private skipping=false;
    private elapsed=-1;
    private fromX=0;
    private fromY=0;
    get walking(){return this.elapsed>=0;}

    constructor(private readonly scene:FarmScene,theme:NaiwaTheme){
        this.sign=uiNode(scene.world,'RanchTrail');
        const turf=this.sign.addComponent(Graphics);
        oval(turf,5,0,17,4,'#3B491B',105);oval(turf,1,1,9,2.5,'#453520',106);
        this.post=uiNode(this.sign,'Timber');
        const stake=this.post.addComponent(Graphics);
        fillBox(stake,0,17,10,36,3,'#713C20');
        fillBox(stake,-1,17,6,34,2,'#B86C32');
        fillBox(stake,-2,16,2,28,1,'#E9A24E');
        const grass=uiNode(this.sign,'MeadowGrass').addComponent(Graphics);
        for(const [x,h,c] of [[-13,10,'#538527'],[0,12,'#729D25'],[6,7,'#A2C42B']] as const){
            grass.fillColor=paint(c);
            grass.moveTo(-5,-1);grass.quadraticCurveTo(-6,h*.7,x,h);
            grass.quadraticCurveTo(x,h*.4,-5,-1);grass.fill();
        }
        this.board=uiNode(this.sign,'RanchBoard');
        this.gate=signboard(this.board,true);
        this.unlocked=signboard(this.board,false);
        this.alert=uiNode(this.board,'Ready');
        const badge=this.alert.addComponent(Graphics);
        dot(badge,0,0,10,'#80401A');dot(badge,0,1,9,'#FFDE61');
        toolArt(badge,'check',0,1,14);this.alert.setPosition(24,13);
        this.walker=uiNode(scene.world,'Crossing');
        this.feet=uiNode(this.walker,'FootShadow');
        const shadow=this.feet.addComponent(Graphics);
        oval(shadow,2,0,14,4.5,'#4D391E',95);oval(shadow,0,0,10,2.5,'#3E3018',85);
        const original=uiNode(this.walker,'Source');
        this.rig=new YardRig(this.walker,2,theme.mountPortrait(original,8,29,false,false).spriteFrame!);
        original.active=false;
        this.walker.active=this.sign.active=false;
    }
    show(enabled:boolean,ready=false,open=false){
        if(enabled){
            this.locked=!open;
            if(!open)this.flip=-1;
            this.paintFlip();
        }
        this.alert.active=ready&&open;
        this.sign.active=enabled&&!this.walking;
        // At 1.2× the bottom tabs cover the foot of the sign. Raise its face
        // and keep both the label and its hit area on the same world node.
        const close=this.scene.lens.zoom>1;
        this.sign.setPosition(close?130:148,-289);
        this.post.setScale(1,close?1.7:1,1);
        this.board.setPosition(-4,close?59:34);
    }
    at(p:{x:number;y:number}){
        if(!this.sign.active||this.walking||p.y<=-298)return false;
        const l=this.scene.lens,x=(p.x-l.x)/l.zoom,y=(p.y-l.y)/l.zoom;
        if(y> -211||y< -319)return false;
        const root=this.sign.position,face=this.board.position;
        if(Math.abs(x-root.x-face.x)<=38&&Math.abs(y-root.y-face.y)<=24)return true;
        // The bridge and the short path are one target. Stop at the turn,
        // before the first stepping stone towards the lantern.
        return route.some(([a,b])=>Math.hypot(x-a,y-b)<=24);
    }
    // A reward claimed from the task page can also complete the harvest.
    // Keep the reveal pending until the actual sign is visible in the field.
    unlock(){this.flip=0;}
    animate(dt:number){
        if(this.flip<0||!this.sign.activeInHierarchy||this.walking)return;
        if(this.flip===0)this.scene.life.greet('frog');
        this.flip+=Math.min(.06,dt)/.86;
        if(this.flip>=1)this.flip=-1;
        this.paintFlip();
    }
    private paintFlip(){
        const t=this.flip,k=this.pressed ? .93 : 1;
        this.gate.active=this.locked||t>=0&&t<.5;
        this.unlocked.active=!this.gate.active;
        this.board.setScale(k*(t<0?1:Math.max(.06,Math.abs(Math.cos(Math.PI*t)))),
            k*(t<0?1:1+.18*Math.sin(Math.PI*t)),1);
    }
    press(pressed:boolean){
        this.pressed=pressed;
        this.paintFlip();
    }
    start(){
        if(this.walking)return;
        // Capture the roaming companion's last foot position before the
        // scene parks its idle actors for the duration of the walk.
        const frog=this.scene.world.getChildByName('BridgeFrog');
        this.fromX=frog?.active?frog.position.x:57;
        this.fromY=frog?.active?frog.position.y:-202;
        this.press(false);
        // Only the game loop consumes the handoff. With motion reduced,
        // tick(0) would otherwise finish the crossing before it can switch pages.
        this.walker.active=!lightMotion();this.elapsed=0;this.walker.setScale(.62,.62,1);
        if(this.walker.active)this.tick(0);
    }
    private bound(side:number,f:number,step:number,t:number){
        const lift=4*f*(1-f),swing=step%2?1:-1;
        this.feet.setScale(1-lift*.22,1-lift*.34,1);
        this.rig.skin.node.setScale(side,1,1);
        this.rig.skin.node.setPosition(-side*lift*2,lift*12);
        this.rig.pose(t,swing*lift,.08*swing*lift,0,0,(1-lift)*.62,lift,0);
    }
    // The same companion continues on the meadow path. This last part
    // never blocks a tap, initiates a purchase or changes the camera.
    arrive(overlay:Node){
        if(lightMotion())return;
        this.walker.parent=overlay.parent;
        this.walker.setSiblingIndex(overlay.getSiblingIndex());
        this.arriving=0;
        this.advance(0);
    }
    leaveLane(){
        if(this.arriving<0)return;
        this.arriving=-1;this.walker.active=false;this.walker.parent=this.scene.world;
    }
    advance(dt:number){
        if(this.arriving<0)return;
        this.arriving+=Math.min(.06,dt);
        const u=Math.min(1,this.arriving/2.14);
        if(this.arriving>=2.43){this.leaveLane();return;}
        // Match the bridge cut on the first visible footfall above the tabs.
        const step=mix(2,footpath.length-1,u),i=Math.min(footpath.length-2,Math.floor(step)),t=step-i;
        const [a,b]=footpath[i],[c,d]=footpath[i+1];
        this.walker.active=true;
        this.walker.setPosition(mix(a,c,t),mix(b,d,t));
        const size=(1.04-.60*u)*Math.min(1,(2.43-this.arriving)*9);
        this.walker.setScale(size,size,1);
        this.bound(-1,step/2%1,Math.floor(step/2),this.arriving);
    }
    skip(){if(this.walking)this.skipping=true;}
    stop(){
        this.skipping=false;
        this.leaveLane();
        if(!this.walking)return;
        this.walker.active=false;this.elapsed=-1;
        this.scene.position();
    }
    tick(dt:number,prepared=true){
        if(!this.walking)return false;
        this.elapsed+=Math.min(dt,.06);
        const u=lightMotion()?1:Math.min(1,this.elapsed/1.35);
        // On a cache miss stay on the last painted footstep for a short
        // grace period, then hand slow or failed loads to the retry UI.
        if(this.skipping||u>=1&&(prepared||this.elapsed>=2.2||lightMotion())){this.stop();return true;}
        const lead=.26,approach=u<lead;
        const step=approach?u/lead:(u-lead)/(1-lead)*(route.length-1);
        const i=Math.min(route.length-2,Math.floor(step)),f=step-i;
        const [a,b]=route[i],[c,d]=route[i+1];
        const t=approach?ease(f):mix(f,ease(f),.24);
        const x=approach?mix(this.fromX,a,t):mix(a,c,t);
        const y=approach?mix(this.fromY,b,t):mix(b,d,t);
        this.walker.setPosition(x,y);
        this.bound(approach&&this.fromX>a?1:-1,f,i,this.elapsed);
        // Frame the bridge, then follow the last few steps around the bend.
        // The user's lens stays untouched and can be restored on interruption.
        const {lens,world}=this.scene,q=ease(Math.min(1,u/.82)),z=mix(lens.zoom,2.1,q);
        const exit=route[route.length-1],turn=ease(Math.max(0,(u-.55)/.45));
        const cx=mix(49+77*u,exit[0],turn),cy=mix(215+60*u,footpath[2][1]/z-exit[1],turn);
        this.walker.setScale(mix(.62,1.04/z,turn),mix(.62,1.04/z,turn),1);
        world.setScale(z,z,1);
        world.setPosition(mix(lens.x,-cx*z,q),mix(lens.y,cy*z,q));
        return false;
    }
}
