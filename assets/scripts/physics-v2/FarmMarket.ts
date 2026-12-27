import {glyph} from './FarmGlyphs';
import type {Graphics} from 'cc';
import {fillBox,paint} from '../render/UIPrimitives';
import {cropOpen,diamonds,farmTasks,BAG_COST,CROPS,DOG_COST,DOG_DURATION,MAX_SEED_BUY,type Action} from './FarmCore';
import {dot,oval} from './FarmArt';
import {cropIcon} from './FarmCrops';
import type {FarmRanch} from './FarmRanch';
import {productArt} from './FarmAnimalArt';
import {toolArt} from './FarmTools';
import {SHOP_NAME,type FarmUI} from './FarmUI';

const wood='#643119',coffee='#522811',cream='#FFF8DF',green='#287554';
const station=[-109,0,109] as const;
// A shelf has a fixed screen capacity. New seed packets continue on another
// shelf rather than shrinking the art, prices or touch rectangles.
const shelfCapacity=station.length*2;

// Work in local coordinates so the tool tray, the till and both shelves use one paper fold.
class Cutout {
    constructor(readonly g:Graphics,readonly x=0,readonly y=0,readonly s=1){}
    path(c:string,w:number,x:number,y:number,...points:number[]){
        const {g,s}=this;
        g.moveTo(this.x+s*x,this.y+s*y);
        for(let i=0;i<points.length;i+=2)g.lineTo(this.x+s*points[i],this.y+s*points[i+1]);
        if(w){g.lineWidth=w*s;g.strokeColor=paint(c);g.stroke();}
        else {g.close();g.fillColor=paint(c);g.fill();}
    }
    box(c:string,x:number,y:number,w:number,h:number,r:number){
        fillBox(this.g,this.x+x*this.s,this.y+y*this.s,w*this.s,h*this.s,r*this.s,c);
    }
}

export function seedPacket(g:Graphics,x:number,y:number,crop:number,size:number):void{
    const s=size/100,b=new Cutout(g,x,y,s);
    // Tucked side gusset in shade and two crisp creases along the base.
    b.path(wood,0,-44,-46,-41,-17,-32,34,-32,47,-29,50,30,50,33,46,33,34,44,-39,43,-45,31,-50,-40,-50);
    b.path('#BF7739',0,26,43,31,40,42,-41,30,-47,17,-36);
    b.path('#975126',0,29,31,36,-32,42,-42,30,-47,20,-14);
    b.path('#E29D52',0,29,28,36,-33,30,-45,24,-34);
    b.path('#FFCF7B',0,-42,-46,-39,-16,-29,40,29,39,31,-46,29,-48,-39,-48);
    b.path('#FFE3A6',0,-41,-44,-37,-12,-29,37,22,35,10,-39);
    b.path('#F4B762',0,-40,-47,-30,-39,21,-39,30,-47);
    b.path('#DB8F48',0,-39,-47,-27,-43,23,-44,29,-47);
    b.path('#FFF0BF',0,-41,-42,-38,-14,-29,36,-26,32,-35,-14);
    b.path('#E8A14F',0,29,25,31,-46,25,-36);
    // A printed cream label, with the full crop silhouette clear of the folded edge.
    b.box('#D89850',-4,-6,57,65,9);
    b.box('#FFF9E2',-5,-4.8,57,65,9);
    b.box('#FFEFBE',-5,-5.6,54,61,8);
    b.box('#FFF7D6',-5,-4.2,53,59,8);
    cropIcon(g,x-5*s,y-5*s,crop,57*s);
    b.path('#AC6026',0,-31,38,31,37,30,29,-29,31);
    b.box('#F3AD54',0,42,62,12,2);
    b.box('#FFD588',-.6,43,60,10,2);
    b.box('#FFF1AC',-3,47,53,1.6,.8);
    b.box('#D38940',0,36,60,1.8,.9);
    // Twine bow on the packet mouth. The fertilizer sack has a gathered, open neck.
    for(const d of [-1,1]){
        b.path('#8C4B21',2.7,0,37,d*6,41,d*10,41,d*11,38,d*9,36,d*2,36,d*5,30);
        b.path('#FFE398',1.1,d*2,38,d*6,42,d*10,42);
    }
    dot(g,x,y+37*s,3.6*s,'#8A431C');dot(g,x-s,y+38*s,2*s,'#EAA54D');
}

function leaf(g:Graphics,x:number,y:number,dx:number,dy:number,light:boolean){
    const sign=dx>0?1:-1,u=sign*dy*.55,v=-sign*dx*.55,a=x+dx*.5,b=y+dy*.5;
    g.moveTo(x,y);g.quadraticCurveTo(a+u,b+v,x+dx,y+dy);
    g.quadraticCurveTo(a-u,b-v,x,y);g.fillColor=paint('#31602C');g.fill();
    g.moveTo(x,y);g.quadraticCurveTo(a-u,b-v,x+dx,y+dy);
    g.quadraticCurveTo(a+u*.65,b+v*.65,x,y);g.fillColor=paint(light?'#94B731':'#50882A');g.fill();
    g.moveTo(x,y);g.quadraticCurveTo(a-u*.9,b-v*.9,x+dx*.94,y+dy*.94);
    g.quadraticCurveTo(a-u*.2,b-v*.2,x,y);g.fillColor=paint(light?'#DFED66':'#A2D046');g.fill();
}
function vine(g:Graphics,x:number,y:number,d:number){
    for(let i=0;i<4;i++){
        const u=x+d*Math.sin(i*1.7)*5,v=y-12*i;
        leaf(g,u,v,(i%2?15:21)*d,i===0?16:-12,i!==2);
        leaf(g,u,v,-12*d,i===0?22:-17,i===1);
    }
}
function daisy(g:Graphics,x:number,y:number){
    for(let i=0;i<5;i++)dot(g,x+Math.cos(1.26*i)*5,y+Math.sin(1.26*i)*5,4.7,i>=3?'#FFE9AD':'#FFFFE7');
    dot(g,x,y,4.4,'#ED8C22');dot(g,x-1,y+1,3.2,'#FFDD4E');
}

function canopy(ui:FarmUI,paged:boolean){
    const {g}=ui,b=new Cutout(g);
    ui.box(0,226,367,24,wood,6);
    ui.box(0,230,365,19,'#D77F38',6);
    ui.box(-3,236,352,5,'#FFCB75',2);
    // The stripes diverge toward the counter. The scalloped valance casts a second shadow.
    for(let i=-3;i<=3;i++){
        const x=53*i,t=43*i,red=i%2!==0;
        b.path(red?'#F5653F':'#FFF1CC',0,t-22,223,t+22,223,x+26.6,188,x-26.6,188);
        b.path(red?'#FF9A5E':'#FFFEEC',0,t-22,223,t-19,223,x-21,188,x-26.6,188);
        b.path(red?'#E24731':'#FAD998',0,t+19,223,t+22,223,x+26.6,188,x+22,188);
        for(const [y,c] of [[177,coffee],[182,red?'#942F1C':'#AC6835'],[184,red?'#FF8F53':'#FFEDB4'],[186,red?'#D9452C':'#FFE5B4']] as const){
            g.fillColor=paint(c);g.moveTo(x-26.5,y);g.lineTo(x+26.5,y);
            g.lineTo(x+26,y-7);g.quadraticCurveTo(x+24,y-25,x,y-26);
            g.quadraticCurveTo(x-24,y-25,x-26,y-7);g.close();g.fill();
        }
        b.path(red?'#E25036':'#F9D496',0,x-26,186,x-26,173,x-20,167,x-22,182,x+24,182,x+26,186);
        ui.box(x,188,52,3,red?'#FF9F63':'#FFFFE8',1);
    }
    // Short wooden shop sign on a little crown with two brass studs.
    for(const d of [-1,1]){
        leaf(g,92*d,240,17*d,35,d<0);leaf(g,94*d,239,40*d,20,d>0);
        leaf(g,98*d,235,34*d,-6,true);leaf(g,101*d,233,15*d,-23,false);
    }
    for(const [y,w,h,r,c] of [[237,216,61,55,wood],[242,216,61,55,'#FFBC60'],
        [240,211,59,53,'#BD6528'],[241,199,53,48,'#7B3918'],[240,196,50,46,'#FFF1B5'],[238,194,48,44,'#FFDB8A']] as const){
        oval(g,0,y+23,r,h*.55,c);ui.box(0,y,w,h,c,21);
    }
    b.path('#F9BF68',1.3,-90,230,-34,231,4,229,91,230);
    b.path('#FFEAB2',1.7,-89,252,-43,251,26,254,89,253);
    for(const x of [-83,83])for(const y of [229,249]){
        dot(g,x,y-1,3.4,wood);dot(g,x,y,3.2,'#C57029');dot(g,x-1,y+1,1.5,'#FFDF81');
    }
    b.path('#41742D',4,0,262,0,271);
    leaf(g,0,266,-22,14,false);leaf(g,0,267,23,17,false);
    ui.word(SHOP_NAME,paged?-26:0,238,89,32,coffee);
}

function counter(ui:FarmUI,paged:boolean){
    const {g}=ui,b=new Cutout(g);
    ui.box(0,-31,347,514,'#513018',10);
    for(let i=-4;i<=4;i++){
        const x=36*i;
        ui.box(x,-34,34,504,i%2?'#844220':'#8E4923',3);
        ui.box(x-14,-34,3,502,'#A25325',1);
        b.path('#753719',1.4,x+10,191,x+8,67,x+10,-37,x+9,-137,x+11,-283);
    }
    for(const y of [162,5,-147]){
        // The seams between the back boards remain visible in the shade.
        for(const k of [0,1,2]){
            const v=y-9*k;
            g.moveTo(-164,v+27);g.lineTo(164,v+27);g.lineTo(164,v-32);g.lineTo(-164,v-9);
            g.close();g.fillColor=paint('#2D0E05',62);g.fill();
        }
    }
    for(const d of [-1,1]){
        const x=169*d;
        ui.box(x,-30,22,516,wood,6);
        ui.box(x-2,-29,16,510,d<0?'#E5994E':'#BD6A32',5);
        ui.box(x-8,-29,3,507,'#FFD579',1);
        ui.box(x+2,-28,2,504,'#A85626',1);
        for(const y of [161,12]){
            b.path(wood,16,163*d,y-40,128*d,y-1);
            b.path('#B9632B',12,163*d,y-37,128*d,y);
            b.path('#DD8D42',3,162*d,y-31,131*d,y+2);
        }
    }
    canopy(ui,paged);
}

function shelf(ui:FarmUI,y:number,w:number){
    const b=new Cutout(ui.g,0,y),r=w/2;
    b.path('#753715',0,15-r,33,r-15,33,r,9,-r,9);
    b.path('#D88439',0,16-r,31,r-16,31,r,8,-r,8);
    b.path('#FFB653',0,8-r,18,r-8,18,r,9,-r,9);
    b.path('#FFE5A0',0,9-r,18,42-r,23,r-14,18,r-30,16);
}
function edge(ui:FarmUI,y:number,w:number){
    const b=new Cutout(ui.g,0,y);
    b.box(wood,0,-3,w,28,5);b.box('#9C4B21',0,-1,w-2,25,5);
    b.box('#D87E35',0,2,w-3,21,4);b.box('#F8A54E',0,7,w-4,11,4);
    b.box('#FFDF8D',0,11,w-12,3,1.5);
    for(const d of [-1,1]){
        b.path('#BA6029',1.5,d*2,-1,d*59,-3,d*117,-1,d*(w/2-7),-2);
        b.path('#F4A04E',1,d*12,-5,d*98,-4,d*(w/2-10),-6);
    }
}

function priceTag(ui:FarmUI,x:number,y:number,w:number){
    ui.box(x+1,y-3,w+2,30,'#803A19',13);ui.box(x,y-1,w,30,'#FBC378',13);
    ui.box(x,y+1,w,28,'#FFFFE8',13);ui.box(x,y,w-3,26,cream,12);
}
function lock(ui:FarmUI,x:number,y:number,level:number){
    const {g}=ui;
    ui.box(x,y-2,57,25,'#77441E',11);ui.box(x,y,57,24,'#415345',11);
    dot(g,x-15,y+4,5.7,cream);dot(g,x-15,y+4,3.3,'#415345');
    ui.box(x-15,y-3,14,11,'#FFD05A',3);dot(g,x-15,y-2,2,wood);
    ui.word(level+'级',x+8,y,32,14,cream);
}

function duration(seconds:number){
    if(seconds<60)return seconds+'秒';
    if(seconds<3600)return Math.floor(seconds/60)+'分'+(seconds%60?seconds%60+'秒':'');
    return seconds/3600+'小时';
}

// The short-screen viewport displays about two thirds of a drawing unit per CSS pixel.
// Keep a generous hit area around the visible bevel without crowding the balance line.
function checkoutButton(ui:FarmUI,id:string,label:string,x:number,w:number,run:()=>void,primary=false,base=-327){
    const pressed=ui.pressed===id,y=base+(pressed?-3:0);
    ui.box(x,base-3,w,54,primary?'#185537':'#CC9752',15);
    ui.box(x,y,w,53,primary?green:'#FFE3AA',15);
    ui.box(x,y+24,w-28,2,primary?'#6DAF78':'#FFF6C7',1);
    ui.word(label,x,y,w-10,17,primary?'#FFFFFF':'#254D39');
    ui.area(id,x,base,w,66,run);
}

type Sheet={mode:'pick';slot:number}|{mode:'buy';crop:number;qty:number}|
    {mode:'refill';crop:number;slot:number;picker:boolean}|{mode:'bulk';crop:number}|{mode:'bag'}|{mode:'dog'};
type Order=Exclude<Sheet,{mode:'pick'}>;

export class FarmMarket {
    private sheet:Sheet|null=null;
    private shelfPage=0;
    focus(crop:number){
        if(CROPS[crop])this.shelfPage=Math.floor(crop/shelfCapacity);
    }
    private get pages(){return Math.ceil(CROPS.length/shelfCapacity);}
    private turn(ui:FarmUI,y:number,picking:boolean){
        if(this.pages<=1)return;
        if(picking)ui.word('种子  '+(this.shelfPage+1)+' / '+this.pages,0,y,152,17,cream);
        else {
            ui.box(44,237,54,26,wood,12);
            ui.word((this.shelfPage+1)+' / '+this.pages,44,238,52,15,cream);
        }
        for(const step of [-1,1]){
            const page=this.shelfPage+step;
            if(page<0||page>=this.pages)continue;
            const x=(picking?118:149)*step;
            ui.box(x,y-3,58,46,wood,17);ui.box(x,y,55,44,'#FFE5A6',16);
            cropIcon(ui.g,x-step*8,y,page*shelfCapacity,29);
            ui.word(step<0?'‹':'›',x+step*16,y+2,19,29,green);
            ui.area((picking?'picker-page-':'market-page-')+page,x,y,61,55,()=>{this.shelfPage=page;});
        }
    }
    get open(){return !!this.sheet;}
    reset(){this.sheet=null;}
    pick(slot:number,crop?:number){if(crop!==undefined)this.focus(crop);this.sheet={mode:'pick',slot};}
    refill(slot:number,crop:number){this.sheet={mode:'refill',slot,crop,picker:this.sheet?.mode==='pick'};}
    bulk(crop:number){this.sheet={mode:'bulk',crop};}
    fertilizer(){this.sheet={mode:'bag'};}

    shop(ui:FarmUI,ranch?:FarmRanch){
        counter(ui,!ranch&&this.pages>1);
        // Hang the two counters on the awning. The bottom edge clears the top row.
        for(const animals of [false,true]){
            const x=animals?81:-81,selected=animals===!!ranch;
            ui.box(x,178,155,45,wood,15);
            ui.box(x,181,150,41,selected?green:cream,13);
            if(animals){productArt(ui.g,x-42,183,1,32);productArt(ui.g,x-54,178,0,22);}
            else seedPacket(ui.g,x-47,182,0,33);
            ui.word(animals?'牧场动物':'种子农具',x+17,181,105,18,selected?cream:coffee);
            if(!selected)ui.area(animals?'market-animals':'market-seeds',x,181,157,60,()=>ui.change(animals?'animals':'shop'));
        }
        if(ranch){
            ranch.market(ui);
            return;
        }
        this.turn(ui,246,false);
        this.row(ui,0,27);this.row(ui,1,-120);
        vine(ui.g,-174,90,1);vine(ui.g,173,-60,-1);
        this.supplies(ui);
    }
    private row(ui:FarmUI,row:number,y:number,picker?:Extract<Sheet,{mode:'pick'}>){
        const start=this.shelfPage*shelfCapacity+row*station.length;
        const products=CROPS.slice(start,start+station.length);
        if(!products.length)return;
        const display=!row&&products.length<station.length;
        const {g,me}=ui,w=picker?344:row||display?371:354;
        const h=display?(picker?138:157):picker?83:row?109:101;
        if(display)y=picker?-318:-111;
        const center=(k:number)=>products.length===station.length?station[k]:(k-(products.length-1)/2)*160;
        shelf(ui,y,w);
        products.forEach((c,k)=>{
            const x=center(k),crop=k+start,id=(picker?'seed-pick-':'market-crop-')+crop;
            const selected=picker?picker.slot<0&&ui.seed===crop:this.sheet?.mode==='buy'&&this.sheet.crop===crop;
            const lift=ui.pressed===id?-4:selected?7:0,cy=y+10+h/2+lift+(display?(picker?51:71):0);
            oval(g,x+7,y+13,h*.46,8,coffee,130);oval(g,x+1,y+12,h*.37,5,coffee,146);
            if(selected){
                oval(g,x,cy,h*.5,h*.55,'#FFEB72',124);
                oval(g,x,cy,h*.47,h*.52,'#FFF694',185);
            }
            seedPacket(g,x,cy,crop,h);
            if(!cropOpen(me,crop)){
                g.fillColor=paint('#645341',82);
                g.roundRect(x-.337*h,cy-.44*h,.60*h,.80*h,8);g.fill();
                lock(ui,x+19,cy+.36*h,c.level);
            }
            if(display){
                const foot=y+(picker?59:69),size=picker?84:107;
                oval(g,x,foot-size*.40,63,11,wood,142);
                if(c.art===6||c.art===7)glyph(g,c.art===6?10:11,x,foot+lift,size);
                else cropIcon(g,x,foot+lift,crop,size*.79);
            }
            const reach=display?(picker?202:240):h;
            ui.area(id,x,y+reach*.5,display?154:105,reach+28,()=>{
                if(!cropOpen(me,crop)){ui.tip(c.name+'种子 · 种植 '+c.level+' 级解锁');return;}
                if(!picker){this.sheet={mode:'buy',crop,qty:1};return;}
                if(this.sheet!==picker)return;
                if(picker.slot>=0&&!me.seeds[crop])this.refill(picker.slot,crop);
                else {this.reset();ui.choose(crop,picker.slot);}
            });
        });
        edge(ui,y,w);
        products.forEach((c,k)=>{
            const x=center(k),qty=me.seeds[k+start];
            priceTag(ui,x,y,display?127:101);
            if(picker){
                const crop=start+k,empty=!qty&&cropOpen(me,crop);
                ui.word(c.name+(!cropOpen(me,crop)?'':empty?' · 补种':' ×'+qty),x,y,94,15,empty?'#AC451A':coffee);
            }else{
                ui.word(c.name,x-23,y,42,17,coffee);
                toolArt(g,'coin',x+8,y,20);ui.word(String(c.cost),x+31,y,29,18,coffee);
            }
        });
    }

    private supplies(ui:FarmUI){
        const {g,me}=ui,y=-248,guarding=me.dogUntil>ui.now;
        shelf(ui,y,374);
        for(const dog of [false,true]){
            const x=dog?88:-88,id=dog?'market-dog':'market-bag';
            const cy=y+55+(ui.pressed===id?-4:0);
            oval(g,x+6,y+16,44,9,coffee,128);oval(g,x,y+14,34,5,coffee,164);
            if(dog){
                const b=new Cutout(g,x,y+13);
                b.box(wood,0,33,92,66,7);b.box('#DF8840',0,33,86,62,6);
                b.box(coffee,0,31,70,63,25);
                b.path(wood,16,-50,60,0,81,50,60);
                b.path('#DB502C',11,-50,62,0,83,50,62);
                b.path('#FF985D',3,-50,65,0,86,50,65);
                if(!this.open)ui.face(1,x,cy-5,1.03);
            }else{
                toolArt(g,'bag',x,cy,77);
                leaf(g,x-26,y+14,-28,23,true);leaf(g,x-27,y+14,-31,3,false);
            }
            ui.area(id,x,y+37,159,110,()=>{
                if(dog)this.sheet={mode:'dog'};else this.fertilizer();
            });
        }
        edge(ui,y,374);
        for(const dog of [false,true]){
            const x=dog?88:-88,active=dog&&guarding;
            priceTag(ui,x,y,151);
            if(active)ui.word('奶狗守田中',x,y,139,16,green);
            else {
                ui.word(dog?'守田 '+duration(DOG_DURATION/1000):'肥料 1 袋',x-26,y,87,15,coffee);
                toolArt(g,dog?'coin':'gem',x+29,y,21);
                ui.word(String(dog?DOG_COST:BAG_COST),x+53,y,31,17,coffee);
            }
        }
        for(const d of [-1,1]){
            leaf(g,162*d,-283,25*d,30,true);leaf(g,159*d,-282,-31*d,14,false);
            daisy(g,160*d,-275);
        }
    }

    drawer(ui:FarmUI){
        const sheet=this.sheet;
        if(!sheet)return;
        // Never put the pay target under the packet just tapped. The picker occupies
        // the lower half; a direct field refill still opens in the lower tray.
        const shift=sheet.mode==='refill'&&sheet.picker?312:0;
        const h=sheet.mode==='pick'?(this.pages>1?399:335):sheet.mode==='buy'?216:187,y=-369+h/2+shift;
        ui.modal(y,h,()=>this.reset());
        ui.box(0,y-3,369,h,wood,23);ui.box(0,y,368,h,'#D87E36',23);
        ui.box(0,y+2,362,h-6,'#FFCC75',20);
        if(sheet.mode==='pick'){
            ui.box(0,y,352,h-18,'#82451F',17);
            ui.box(0,y+h/2-37,351,53,cream,14);
            const multi=sheet.slot>=0&&ui.me.plots.filter(p=>!p).length>1;
            ui.word(sheet.slot<0?'选择种子 · 点地播种':'播到第 '+(sheet.slot+1)+' 块田',multi?-90:-17,y+h/2-37,multi?148:263,sheet.slot<0?17:20,wood);
            if(multi){
                ui.box(55,y+h/2-37,106,39,green,14);
                ui.word('全田选种',55,y+h/2-37,101,17,cream);
                ui.area('pick-all',55,y+h/2-37,110,56,()=>this.pick(-1));
            }
            const b=new Cutout(ui.g,144,y+h/2-37);
            dot(ui.g,b.x,b.y,17,'#FFDF9F');
            b.path(wood,3,-6,-6,6,6);b.path(wood,3,-6,6,6,-6);
            ui.area('market-cancel',b.x,b.y,66,66,()=>this.reset());
            this.turn(ui,-70,true);
            this.row(ui,0,-207,sheet);this.row(ui,1,-332,sheet);
        }else{
            ui.box(0,y,352,h-16,cream,17);
            this.purchase(ui,sheet,y+h/2-(sheet.mode==='buy'?42:47),shift-327);
        }
    }
    private quantity(ui:FarmUI,sheet:Extract<Sheet,{mode:'buy'}>){
        const {qty,crop}=sheet,limit=Math.min(MAX_SEED_BUY,Math.floor(ui.me.coins/CROPS[crop].cost));
        const step=(x:number,label:string,id:string,next:number,width:number)=>{
            const active=next>=1&&next<=limit&&next!==qty;
            const y=ui.pressed==='market-'+id?-252:-249;
            ui.box(x,-252,width,42,active?'#AE6034':'#E2D5BB',15);
            ui.box(x,y,width,41,active?'#FFD976':'#EFE6CF',15);
            ui.word(label,x,y,width-6,label==='最大'?16:25,active?wood:'#8F8872');
            if(active)ui.area('market-'+id,x,-249,Math.max(width,66),66,()=>{
                if(this.sheet===sheet)this.sheet={...sheet,qty:next};
            });
        };
        ui.box(-49,-249,96,38,'#F9E9C2',10);ui.word(qty+' 颗',-49,-249,90,21,wood);
        step(-128,'−','less',qty-1,54);step(30,'＋','more',qty+1,54);step(116,'最大','max',limit,78);
    }
    private purchase(ui:FarmUI,sheet:Order,y:number,base:number){
        const {me,g}=ui;
        let action:Action,name:string,detail:string,button:string,cost:number,blocked='';
        if(sheet.mode==='dog'){
            const time=duration(DOG_DURATION/1000);
            action={type:'dog',cost:DOG_COST};cost=DOG_COST;
            name='奶狗守田 · '+time;detail='邻居可帮忙照料，不能摘菜';
            button='请奶狗守田 · '+cost+' 金币';
            if(me.dogUntil>ui.now)blocked='正在守田 · 剩余约 '+Math.ceil((me.dogUntil-ui.now)/60000)+' 分钟';
            ui.face(1,-119,y-.5,.91);
        }else if(sheet.mode==='bag'){
            action={type:'bag',cost:BAG_COST};cost=BAG_COST;
            name='肥料 · 库存 '+me.bags+' 袋';detail='加快成熟，每茬限用 1 袋';
            button='买 1 袋 · '+cost+' 钻石';
            toolArt(g,'bag',-119,y,61);
        }else{
            const crop=sheet.crop,c=CROPS[crop],stock=me.seeds[crop];
            const empty=me.plots.filter(p=>p===null).length;
            const qty=sheet.mode==='bulk'?Math.max(0,empty-stock):sheet.mode==='buy'?sheet.qty:1;
            cost=c.cost*qty;
            name=c.name+'种子 · '+c.cost+' 金币/颗';detail='库存 '+stock+' 颗 · '+duration(c.time)+'成熟';
            seedPacket(g,-119,y,crop,sheet.mode==='buy'?57:65);
            if(sheet.mode==='refill'){
                name=c.name+'种子 · 第 '+(sheet.slot+1)+' 块田';
                action={type:'buyPlant',slot:sheet.slot,crop,cost};
                button='买 1 颗并播种 · '+cost+' 金币';
                if(stock||me.plots[sheet.slot]!==null)blocked='库存或空地有变化，请重新选地';
            }else if(sheet.mode==='bulk'){
                name=c.name+'种子 · 只补货';
                detail=empty+' 块空地 · 已有 '+stock+' 颗';
                action={type:'buy',crop,qty,cost,forSow:true};
                button='补 '+qty+' 颗 · '+cost+' 金币';
                if(!qty)blocked='种子已足够，可回田地播种';
            }else{
                this.quantity(ui,sheet);
                action={type:'buy',crop,qty,cost};
                button='购买 '+qty+' 颗 · '+cost+' 金币';
            }
            if(!cropOpen(me,crop))blocked='种植 '+c.level+' 级解锁';
        }
        ui.word(name,35,y+10,248,20,coffee);
        ui.word(detail,35,y-16,249,15,'#80502D',false);
        if(blocked){
            ui.word(blocked,0,base+47,311,16,green);
            checkoutButton(ui,'market-cancel','返回',0,224,()=>this.reset(),false,base);
            return;
        }
        const gems=sheet.mode==='bag',enough=(gems?diamonds(me):me.coins)>=cost;
        if(gems){
            toolArt(g,'gem',enough?-51:-99,-283,25);
            ui.word('现有 '+diamonds(me)+' 钻石'+(enough?'':' · 每袋 '+cost+' 钻石'),enough?15:19,-283,217,16,'#1F5179');
        }else ui.word('余额 '+me.coins+' 金币'+(enough?'':' · 差 '+(cost-me.coins)+'，可去仓库卖菜'),0,base+42,316,15,enough?wood:'#A0421B');
        checkoutButton(ui,'market-cancel','取消',-119,86,()=>this.reset(),false,base);
        if(gems&&!enough){
            const {daily,blocked}=farmTasks(me,ui.now);
            if(blocked||daily.every(t=>t.claimed)){
                ui.word(blocked?'请先校准设备时间':'今日已领完，明日再来',46,-327,218,16,coffee);
            }else checkoutButton(ui,'market-tasks','做每日任务领钻石',46,227,()=>ui.change('tasks'),true);
            return;
        }
        if(!enough){
            ui.box(46,base,227,54,'#E7E3D1',14);ui.word(button,46,base,217,17,'#686550');
            return;
        }
        checkoutButton(ui,'market-confirm-'+sheet.mode,button,46,227,()=>{
            // A quantity change replaces the sheet and invalidates any old confirmation.
            if(this.sheet!==sheet)return;
            if(ui.play(action)||ui.online)this.reset();
        },true,base);
    }
}
