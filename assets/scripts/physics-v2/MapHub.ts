import {harvestArt} from './FarmGlyphs';
import {Node, sys, UIOpacity, view} from 'cc';
import {uiNode,title,fillBox} from '../render/UIPrimitives';
import {Graphics,Label} from 'cc';
import {SlingBook} from './SlingBook';
import {FarmGame} from './FarmGame';
import {FarmLandscape} from './FarmScene';
import {NAIWA_RELEASE} from './NaiwaRelease';
import {CueBook} from './CueBook';
import type {Point} from '../ui/TouchInput';
import type {V2Audio} from './V2Audio';
import {capsuleCeiling} from './V21MiniGame';
import type {NaiwaTheme} from './view/NaiwaTheme';
import {PoolGame} from './PoolGame';
import {StarGame} from './StarGame';
import {StarBook} from './StarBook';
import {createCocosStorage} from '../platform/CocosStorage';
import {CueRoom} from './CueRoom';
import {SlingGame} from './SlingGame';
import {COURSES} from './SlingCore';
import {IslandArt, backButton} from './IslandArt';

interface Classic {
    toggleSound(key:'music'|'effects'):string;
    begin(p:Point):boolean;
    update(p:Point):void;
    end(p:Point):void;
    cancel():void;
    description():string;
    leaving():void;
    switched():void;
}
export type MapId='classic'|'pool'|'star'|'cue'|'sling'|'farm';
type SceneId=MapId|'home';

// One TouchInput owns the whole scene. The original Box2D parent never moves or deactivates.
export class MapHub {
    current:SceneId='home';
    private readonly frame:Node;
    private readonly mainOpacity:UIOpacity;
    private readonly classicBack:Node;
    private readonly islands:IslandArt;
    private readonly beach:Node;
    private readonly sky:Node;
    private readonly billiards:Node;
    private readonly clouds:Node;
    private readonly garden:Node;
    private farm:FarmGame|null=null;
    private readonly farmLandscape=new FarmLandscape();
    private warmDelay=.12;
    private farmWaiting=false;
    private farmWaitTime=0;
    private farmTap:{point:Point;until:number}|null=null;
    private readonly book=new StarBook(createCocosStorage());
    private readonly cueBook=new CueBook(createCocosStorage());
    private readonly slingBook=new SlingBook(createCocosStorage(),COURSES.length);
    private readonly retryPanel:Node;
    private readonly retryText:Label;
    private retryPressed=false;
    private cue:CueRoom|null=null;
    private sling:SlingGame|null=null;
    private readonly altBack:Node;
    private pool:PoolGame|null=null;
    private star:StarGame|null=null;
    private paused=false;
    private target:SceneId|null=null;
    private gesture=false;
    constructor(parent:Node,private readonly stage:Node,private readonly theme:NaiwaTheme,
        private readonly audio:V2Audio,private readonly classic:Classic){
        const frame=this.frame=uiNode(parent,'IslandStage');
        const vis=view.getVisibleSize(),safe=sys.getSafeAreaRect(false);
        const left=Math.max(0,safe.x),right=Math.min(vis.width,safe.x+safe.width);
        const top=Math.min(vis.height,safe.y+safe.height,capsuleCeiling()??vis.height),bottom=Math.max(0,safe.y);
        if(right>left&&top>bottom){
            const scale=Math.min(1,(right-left)/390,(top-bottom)/778);
            frame.setScale(scale,scale,1);
            frame.setPosition((right+left-vis.width)/2,(bottom+top-vis.height)/2);
        }
        this.classicBack=backButton(stage,49,458,true);
        this.mainOpacity=stage.addComponent(UIOpacity);
        this.mainOpacity.opacity=0;
        this.beach=uiNode(frame,'BounceIsland');
        this.sky=uiNode(frame,'StarIsland');
        this.billiards=uiNode(frame,'CueIsland');
        this.clouds=uiNode(frame,'SlingIsland');
        this.clouds.active=false;
        this.garden=uiNode(frame,'FarmIsland');this.garden.active=false;
        this.billiards.active=false;
        this.altBack=backButton(frame,-147,351,false);
        const banner=this.retryPanel=uiNode(frame,'RackSaveWarning');
        const layer=banner.addComponent(Graphics);
        fillBox(layer,0,0,308,116,16,'#FFF6D4');
        title(banner,'Tip','关卡进度未同步',290,19,'#4B3732').node.setPosition(0,23);
        fillBox(layer,0,-21,185,43,19,'#215744');
        this.retryText=title(banner,'Again','点击重试',182,15,'#FFFFFF');
        this.retryText.node.setPosition(0,-21);
        banner.active=false;
        this.beach.active=this.sky.active=this.altBack.active=false;
        this.islands=new IslandArt(frame,theme);
        this.refreshTiles();
    }
    private refreshTiles(farmAction='去种菜'){
        this.islands.refresh(this.classic.description(),this.pool?.actionLabel??'去弹射',
          this.book.title,'进球房',
          this.slingBook.notice?'进度重试':this.slingBook.won.every(Boolean)?'全部通关':'第 '+this.slingBook.next+' 关',farmAction);
    }
    private cancelFarmEntry(){
        if(!this.farmWaiting)return;
        this.farmWaiting=false;
        this.refreshTiles();
    }
    private warmFarm(dt:number){
        // Only run on the idle map. A late download must never navigate from another game.
        const landscape=this.farmLandscape;
        if(this.farmWaiting){
            this.farmWaitTime+=dt;
            if(landscape.loaded&&harvestArt.loaded)this.open('farm');
            else if(harvestArt.failed||landscape.failed||this.farmWaitTime>=NAIWA_RELEASE.startupTimeoutSeconds){
                this.farmWaiting=false;
                this.refreshTiles('点此重试');
            }
        }else if(landscape.loaded){
            if(!landscape.ready)landscape.mount(this.garden);
        }else if(!landscape.loading&&!landscape.failed&&(this.warmDelay-=dt)<=0){
            landscape.preload();harvestArt.preload();
        }
    }
    private open(id:SceneId){
        if(this.current===id||this.paused)return;
        if(id==='farm'&&(!this.farmLandscape.loaded||!harvestArt.loaded)){
            if(!this.farmWaiting){
                this.farmWaiting=true;
                this.farmWaitTime=0;
                this.refreshTiles('加载中…');
                this.farmLandscape.preload();harvestArt.preload();
            }
            return;
        }
        this.farmWaiting=false;
        if(this.current==='farm')this.farm?.suspend();
        if(this.current==='classic')this.classic.leaving();
        this.audio.reset();
        this.audio.selectTrack(null);
        this.current=id;
        this.mainOpacity.opacity=id==='classic'?255:0;
        this.beach.active=id==='pool';
        this.sky.active=id==='star';
        this.billiards.active=id==='cue';
        this.clouds.active=id==='sling';
        this.garden.active=id==='farm';
        this.retryPanel.active=id==='sling'&&this.activeBook.notice;
        this.retryText.string=this.activeBook.conflict?'放弃本次，载入最新进度':'点击重试';
        this.altBack.setPosition(-147,id==='pool'?356:351);
        this.altBack.active=id!=='classic'&&id!=='home';
        this.islands.root.active=id==='home';
        this.classic.switched();
        if(id==='pool'){
            if(!this.pool)this.pool=new PoolGame(this.beach,this.theme.forMap(),this.audio);
            this.pool.enter();
        }
        if(id==='star'&&!this.star)this.star=new StarGame(this.sky,this.theme.forMap(),this.audio,this.book);
        if(id==='star')this.star!.showLevels();
        if(id==='farm'){
            if(!this.farm)this.farm=new FarmGame(this.garden,this.theme.forMap(),this.audio,key=>this.classic.toggleSound(key),this.farmLandscape,()=>this.open('home'));
            this.farm.enter();
            if(this.farmTap)this.farmTap.until=Date.now()+200;
        }
        if(id==='cue'||(id==='sling'&&!this.activeBook.notice))this.enterChallenge();
        if(id==='home')this.refreshTiles();
        else this.audio.selectTrack(id);
        this.audio.unlock();
    }
    private get activeBook(){return this.current==='sling'?this.slingBook:this.cueBook;}
    private enterChallenge(){
        const book=this.activeBook;
        const changed=(level:number,won:boolean)=>{
            if(!book.change(level,won)){
                this.retryText.string=book.conflict?'放弃本次，载入最新进度':'点击重试';
                this.retryPanel.active=true;
            }
        };
        if(this.current==='sling'){
            if(!this.sling)this.sling=new SlingGame(this.clouds,this.theme.forMap(),this.audio,book.next,changed,()=>({next:this.slingBook.next,won:this.slingBook.won}));
            this.sling.showLevels();
        }else{
            if(!this.cue)this.cue=new CueRoom(this.billiards,this.theme.forMap(),this.audio,book.next,changed,()=>{
                this.retryPanel.active=book.notice;
                return !book.notice;
            });
            this.cue.lobby();
        }
    }
    setClassicBack(visible:boolean){this.classicBack.active=visible;}
    private local(p:Point):Point{
        if(this.current==='classic')return p;
        const s=this.stage,f=this.frame;
        return {x:(p.x*s.scale.x+s.position.x-f.position.x)/f.scale.x,
            y:(p.y*s.scale.y+s.position.y-f.position.y)/f.scale.y};
    }
    private navigation(p:Point):SceneId|null{
        if(this.current==='home')return this.islands.at(p);
        if(this.current==='classic')return this.classicBack.active&&Math.abs(p.x-49)<=40&&Math.abs(p.y-458)<=34?'home':null;
        if(this.current==='farm'&&this.farm?.blocking)return null;
        return Math.abs(p.x+147)<=42&&Math.abs(p.y-this.altBack.position.y)<=26?'home':null;
    }
    begin(p:Point){
        if(this.paused||this.gesture||this.target)return false;
        const q=this.local(p);
        // The map card overlaps the farm tabs. Ignore only a second tap at the
        // entry point, keeping the plots and other controls live immediately.
        if(this.current==='farm'&&this.farmTap){
            const {point,until}=this.farmTap;
            if(Date.now()<until&&Math.hypot(q.x-point.x,q.y-point.y)<12)return false;
            this.farmTap=null;
        }
        this.target=this.navigation(q);
        if(this.target!=='farm')this.cancelFarmEntry();
        if(this.target){
            if(this.target!=='home')this.islands.press(this.target);
            return true;
        }
        if(this.retryPanel.active){
            this.retryPressed=Math.abs(q.x)<105&&Math.abs(q.y+21)<28;
            return this.retryPressed;
        }
        if(this.current==='classic')this.gesture=this.classic.begin(q);
        if(this.current==='pool')this.gesture=this.pool!.begin(q);
        if(this.current==='star')this.gesture=this.star!.begin(q);
        if(this.current==='cue')this.gesture=this.cue!.begin(q);
        if(this.current==='sling')this.gesture=this.sling!.begin(q);
        if(this.current==='farm')this.gesture=this.farm!.begin(q);
        return this.gesture;
    }
    update(p:Point){
        if(this.paused||!this.gesture)return;
        if(this.current==='classic')this.classic.update(p);
        if(this.current==='pool')this.pool!.move(this.local(p));
        if(this.current==='star')this.star!.move(this.local(p));
        if(this.current==='cue')this.cue!.move(this.local(p));
        if(this.current==='sling')this.sling!.move(this.local(p));
        if(this.current==='farm')this.farm!.move(this.local(p));
    }
    end(p:Point){
        const target=this.target, gesture=this.gesture;
        this.gesture=false;this.target=null;
        if(this.paused)return;
        const q=this.local(p);
        if(this.retryPressed){
            this.retryPressed=false;
            if(Math.abs(q.x)<105&&Math.abs(q.y+21)<28){
                const book=this.activeBook,conflict=book.conflict;
                if(conflict?book.reloadLatest():book.retry()){
                    if(conflict&&this.current==='sling'){this.sling?.dispose();this.sling=null;}
                    if(this.current==='cue'&&(conflict||!this.cue?.practice))this.cue?.resetPractice(book.next);
                    this.retryPanel.active=false;this.enterChallenge();
                }else this.retryText.string=book.conflict?'放弃本次，载入最新进度':'点击重试';
            }
            return;
        }
        if(target){
            this.islands.press(null);
            if(this.navigation(q)===target){
                if(target==='farm')this.farmTap={point:q,until:0};
                this.open(target);
            }
            return;
        }
        if(!gesture)return;
        if(this.current==='classic')this.classic.end(q);
        if(this.current==='pool')this.pool!.release(q);
        if(this.current==='star')this.star!.release(q);
        if(this.current==='cue')this.cue!.release(q);
        if(this.current==='sling')this.sling!.release(q);
        if(this.current==='farm')this.farm!.release(q);
    }
    cancel(){
        this.gesture=false;this.target=null;this.retryPressed=false;
        this.cancelFarmEntry();
        this.islands.press(null);
        if(this.current==='classic')this.classic.cancel();
        if(this.current==='pool')this.pool?.clear();
        if(this.current==='star')this.star?.clear();
        if(this.current==='cue')this.cue?.clear();
        if(this.current==='sling')this.sling?.clear();
        if(this.current==='farm')this.farm?.clear();
    }
    suspend(on:boolean){this.paused=on;this.cancel();if(on&&this.current==='farm')this.farm?.suspend();}
    tick(dt:number){
        if(this.paused)return;
        if(this.current==='pool'){this.pool!.tick(dt);return;}
        const delta=Math.min(.05,dt);
        if(this.retryPanel.active){this.audio.tick(delta,dt);return;}
        if(this.current==='home'&&!this.target&&!this.farm)this.warmFarm(delta);
        if(this.current==='star')this.star!.tick(delta);
        else if(this.current==='cue')this.cue?.tick(delta);
        else if(this.current==='sling')this.sling?.tick(delta);
        else if(this.current==='farm')this.farm?.tick(delta);
        else this.islands.tick(delta);
        this.audio.tick(delta,dt);
    }
    dispose(){
        this.paused=true;this.star?.dispose();this.cue?.dispose();this.sling?.dispose();
        if(this.farm)this.farm.dispose();
        else this.farmLandscape.dispose();
    }
}
