import {Graphics,Label,Node,Sprite} from 'cc';
import {fillBox,paint,title,uiNode} from '../render/UIPrimitives';
import type {NaiwaTheme} from './view/NaiwaTheme';
import type {FruitRank} from './model/FruitRules';
import type {Point} from '../ui/TouchInput';
import {COURSES} from './SlingCore';
import {SKIES} from './StarCore';
import type {MapId} from './MapHub';

const ink='#174E40',paper='#FFFAE9',milk='#FFFDF4';
const row=[236,12,-100,-212,124,-324],ids:MapId[]=['classic','pool','star','cue','sling','farm'];
const layer=(n:Node,name:string)=>uiNode(n,name).addComponent(Graphics);
function text(n:Node,key:string,s:string,x:number,y:number,w:number,h:number,c:string,bold=true){
    const l=title(n,key,s,w,h,c);l.node.setPosition(x,y);l.isBold=bold;return l;
}
function line(g:Graphics,x:number,y:number,u:number,v:number,w:number,col:string){
    g.lineWidth=w;g.strokeColor=paint(col);g.moveTo(x,y);g.lineTo(u,v);g.stroke();
}
function dot(g:Graphics,x:number,y:number,r:number,col:string,a=255){
    g.fillColor=paint(col,a);g.circle(x,y,r);g.fill();
}
function twinkle(g:Graphics,x:number,y:number,r:number,c:string){
    g.fillColor=paint(c);g.moveTo(x,y+r);
    for(const [a,b] of [[1,0],[0,-1],[-1,0],[0,1]]) g.quadraticCurveTo(x,y,x+r*a,y+r*b);
    g.close();g.fill();
}
function star(g:Graphics,x:number,y:number,r:number){
    g.fillColor=paint('#FFE175');
    for(let k=0;k<10;k++){
        const a=k*Math.PI/5,d=k%2?r*.55:r,u=x+Math.sin(a)*d,v=y+Math.cos(a)*d;
        if(k===0)g.moveTo(u,v);else g.lineTo(u,v);
    }
    g.close();g.fill();
}
function portrait(n:Node,t:NaiwaTheme,rank:FruitRank,x:number,y:number,r:number,angle=0,sea=false){
    const item=uiNode(n,'IslandFriend'+rank);
    item.setPosition(x,y);item.angle=angle;
    t.mountPortrait(item,rank,r,false,sea);
    return item;
}
function cloud(g:Graphics,x:number,y:number,s:number,c:string){
    for(const [a,b,r] of [[-13,0,6],[-4,4,10],[6,2,8],[13,0,6]])dot(g,x+a*s,y+b*s,r*s,c);
    fillBox(g,x,y-2*s,33*s,8*s,4*s,c);
}
function leaf(g:Graphics,x:number,y:number,dx:number,dy:number,c:string){
    g.fillColor=paint(c);g.moveTo(x,y);
    g.quadraticCurveTo(x+dx*.24-dy*.36,y+dy*.24+dx*.36,x+dx,y+dy);
    g.quadraticCurveTo(x+dx*.67+dy*.36,y+dy*.67-dx*.36,x,y);g.fill();
}
export function backButton(n:Node,x:number,y:number,classic:boolean){
    const node=uiNode(n,'BackToIslands');node.setPosition(x,y);
    const g=node.addComponent(Graphics);
    fillBox(g,0,-2,75,classic?42:38,15,'#D3B483');
    fillBox(g,0,0,75,classic?42:38,15,milk);
    line(g,-26,0,-20,6,2.8,ink);line(g,-26,0,-20,-6,2.8,ink);
    text(node,'Label','地图',7,0,44,17,ink);return node;
}

function meadow(n:Node,g:Graphics,t:NaiwaTheme){
    dot(g,104,15,70,'#FFDD7E');
    cloud(g,141,46,1.2,milk);cloud(g,45,61,.75,milk);
    for(const [x,y,w,h] of [[121,-35,94,45],[74,-40,84,57],[22,-52,57,39]]){
        fillBox(g,x,y,w,h,h/2,'#BBD980');
    }
    fillBox(g,93,-61,152,41,20,'#96CC75');
    for(const x of [58,107,137])fillBox(g,x,-59,52,8,4,'#69AC6C');
    portrait(n,t,8,97,10,63);
    portrait(n,t,5,48,-28,42,-5);
    portrait(n,t,6,138,-17,43,-5);
    const grass=layer(n,'Daisies');
    for(const x of [22,150]){
        leaf(grass,x,-68,-15,21,'#57A87A');leaf(grass,x,-68,13,25,'#388E6B');
        for(let k=0;k<5;k++)dot(grass,x+4*Math.cos(k*1.257),-65+4*Math.sin(k*1.257),3,milk);
        dot(grass,x,-65,3,'#EDAF36');
    }
    twinkle(grass,48,26,8,milk);
}
function sea(n:Node,g:Graphics,t:NaiwaTheme){
    dot(g,95,0,76,'#8EE0E8');
    for(const [x,y,r] of [[31,47,11],[46,67,5],[150,37,14],[155,-19,7],[122,57,5]]){
        g.lineWidth=2;g.strokeColor=paint(milk,202);g.circle(x,y,r);g.stroke();
        dot(g,x-r*.33,y+r*.36,r*.21,milk);
    }
    for(let i=0;i<3;i++){
        const y=2-i*8;
        g.lineWidth=3;g.strokeColor=paint('#FFFDEE',204);
        g.moveTo(13,y);g.quadraticCurveTo(46,y+36,92,y+16);g.stroke();
    }
    portrait(n,t,8,101,11,65,-9,true);
    const waves=layer(n,'Surf');
    for(let i=0;i<2;i++){
        const y=-47-i*15;
        waves.fillColor=paint(i?'#42B5CA':'#F7FFF0');
        waves.moveTo(9,y);
        waves.bezierCurveTo(50,y-18,74,y+26,116,y+4);
        waves.quadraticCurveTo(135,y-5,169,y+17);
        waves.quadraticCurveTo(174,-82,149,-82);waves.lineTo(39,-82);waves.quadraticCurveTo(12,-82,9,y);waves.fill();
    }
    fillBox(waves,111,-70,32,3,1.5,'#9AE2EA');fillBox(waves,88,-70,7,3,1.5,'#9AE2EA');
    portrait(n,t,1,43,-29,33,19,true);
    twinkle(waves,63,50,8,milk);
}
function night(n:Node,g:Graphics,t:NaiwaTheme){
    dot(g,96,0,77,'#454B93');
    dot(g,132,49,19,'#FFE899');dot(g,139,55,16,'#454B93');
    for(let i=0;i<23;i++)dot(g,8+i*67%152,75-i*37%150,i%3===0?1.6:.85,'#F9F2FF',210);
    const path=[[25,8],[71,49],[123,0],[83,-44],[149,-57]];
    for(let i=1;i<path.length;i++){
        const [x,y]=path[i-1],[u,v]=path[i];
        line(g,x,y,u,v,8,'#927BD5');line(g,x,y,u,v,3,'#FFDC7E');
    }
    for(const [x,y] of path){
        if(x===25||x===149){star(g,x,y,13);continue;}
        for(const [r,c] of [[26,'#B3FFE1'],[23,'#35CF9D']] as const){
            g.fillColor=paint(c);g.moveTo(x,y+r);
            for(let i=1;i<6;i++)g.lineTo(x+r*Math.sin(i*Math.PI/3),y+r*Math.cos(i*Math.PI/3));
            g.close();g.fill();
        }
        const item=portrait(n,t,3,x,y,17,10);
        item.getComponentInChildren(Sprite)!.color=paint('#90FFEF');
    }
    twinkle(g,31,-48,9,'#9CF1EB');twinkle(g,159,15,8,'#F6E2FF');
}
function billiards(n:Node,g:Graphics,t:NaiwaTheme){
    fillBox(g,84,-4,175,138,22,'#673E2F');
    fillBox(g,84,0,175,138,22,'#E5A359');
    fillBox(g,84,0,158,120,19,'#113F40');
    fillBox(g,84,-3,155,111,17,'#21856D');
    for(const x of [13,155])for(const y of [-52,52]){
        dot(g,x,y,11,'#E5A359');dot(g,x,y,9,'#142A32');
    }
    line(g,-19,-74,42,-27,10,'#6E3E27');line(g,-19,-72,42,-25,7,'#FFCF7D');
    line(g,38,-28,44,-23,7,'#EAF1DB');
    for(let k=0;k<6;k++)dot(g,110+8*k,24+5*k,2,'#FFF3B0');
    for(const [x,y,r,c] of [[109,16,32,'#FFF0BD'],[66,-8,22,milk],[118,-30,14,'#EE8064'],[54,36,13,'#A297EF']] as const){
        dot(g,x,y-4,r,'#105744');dot(g,x,y,r,c);
        dot(g,x-r*.38,y+r*.46,r*.23,milk,198);
    }
    dot(g,109,16,30,'#172735');dot(g,109,16,17,milk);
    text(n,'BlackEight','8',109,16,32,26,'#142032');
    portrait(n,t,1,66,-8,19);
    twinkle(g,22,13,9,'#FFDF85');
}
function cloudRide(n:Node,g:Graphics,t:NaiwaTheme){
    dot(g,94,0,78,'#80D8F4');dot(g,130,45,24,'#FFDC6D');
    cloud(g,21,28,1.1,milk);cloud(g,111,-55,1.9,milk);cloud(g,157,30,1.15,milk);
    for(let i=0;i<6;i++)dot(g,58+i*16,17+i*12-i*i*1.25,3,'#FFFFFF');
    for(const [th,c] of [[19,'#783C29'],[13,'#D88036'],[5,'#F8BD68']] as const){
        line(g,38,-69,45,-19,th,c);
        line(g,45,-19,6,15,th,c);line(g,45,-19,79,19,th,c);
    }
    line(g,6,14,30,-2,6,'#A5293F');line(g,30,-2,79,19,6,'#A5293F');
    portrait(n,t,3,33,-2,27,-12);
    for(let i=0;i<4;i++){
        const a=i*Math.PI/2+.34,u=Math.cos(a),v=Math.sin(a);
        g.fillColor=paint(i%2?'#F16452':'#FFD258');
        g.moveTo(146,-9);g.lineTo(146+37*u,-9+37*v);
        g.lineTo(146+26*u-17*v,-9+26*v+17*u);g.close();g.fill();
    }
    dot(g,146,-9,8,milk);dot(g,146,-9,5,'#BD593A');
    star(g,83,49,15);twinkle(g,104,22,9,milk);
}
function farm(n:Node,g:Graphics,t:NaiwaTheme){
    dot(g,98,8,69,'#B2DE89');dot(g,138,51,22,'#FFDA6C');
    cloud(g,59,53,1.15,milk);
    fillBox(g,78,-8,93,74,9,'#D9603C');
    line(g,19,18,78,54,12,'#914A2B');line(g,76,54,137,18,12,'#914A2B');
    fillBox(g,78,-17,45,48,4,'#FFEDD3');fillBox(g,78,-21,34,40,2,'#965439');
    for(const i of [-1,1])line(g,78+i*16,-2,78-i*16,-39,4,milk);
    fillBox(g,81,-51,173,40,20,'#649D54');
    for(const x of [8,38,68]){
        leaf(g,x,-43,-14,23,'#397552');leaf(g,x,-43,9,28,'#417E39');
        dot(g,x,-51,13,'#FF9234');dot(g,x-4,-47,3,'#FFE291');
    }
    portrait(n,t,6,137,-12,56,-6);
}
export class IslandArt {
    readonly root:Node;
    private readonly tiles:Node[]=[];
    private readonly actions:Label[]=[];
    private pressed:MapId|null=null;
    private readonly pin:Node;
    private clock=0;
    constructor(parent:Node,theme:NaiwaTheme){
        const n=this.root=uiNode(parent,'MapHome');
        const bg=layer(n,'Shore');
        fillBox(bg,0,0,2100,3000,4,'#FFF3D8');
        for(let i=0;i<130;i++){
            const x=(i*83%600)-300,y=(i*139%1170)-585;
            if(i%7)dot(bg,x,y,i%2+1,'#F4D5A0');else twinkle(bg,x,y,7,'#EAB477');
        }
        for(const sign of [-1,1]){
            cloud(bg,sign*169,333,1.35,'#FFFDFA');
            leaf(bg,sign*209,-421,-sign*25,149,'#AEDAB5');
            leaf(bg,sign*209,-421,-sign*77,97,'#91CEA7');
            leaf(bg,sign*209,-421,-sign*120,45,'#63B793');
        }
        // Little folded atlas and pin, drawn at game resolution.
        const book=layer(n,'Atlas');
        for(let i=0;i<3;i++){
            const x=-122+i*15,y=i===1?349:343;
            fillBox(book,x,y,16,34,4,['#5BAC85','#90CF94','#38876D'][i]);
        }
        for(let i=0;i<7;i++)dot(book,-124+5.6*i,341+3*Math.sin(i),1.3,milk);
        this.pin=uiNode(n,'Pin');this.pin.setPosition(-104,360);
        const pin=this.pin.addComponent(Graphics);
        pin.fillColor=paint('#EC7151');pin.moveTo(-10,0);pin.lineTo(0,-16);pin.lineTo(10,0);pin.fill();
        dot(pin,0,2,10,'#EC7151');dot(pin,0,2,4,milk);
        fillBox(bg,26,332,192,9,4.5,'#FFD37D');
        text(n,'Heading','合成奶家军',27,348,214,37,ink);
        twinkle(bg,135,361,9,'#F0A348');twinkle(bg,146,344,5,'#E7AE61');
        text(n,'Sub','选一张地图，和伙伴们出发',0,309,310,15,'#6E785E',false);
        for(let i=0;i<ids.length;i++){
            const tile=uiNode(n,ids[i]+'Card');tile.setPosition(0,row[i]);
            this.tiles.push(tile);
            const g=tile.addComponent(Graphics),dark=i===2||i===3;
            fillBox(g,0,-4,356,101,20,['#DDB77C','#A6BFAA','#A9A0BD','#B8A88A','#94B9CC','#92BB78'][i]);
            fillBox(g,0,0,356,101,20,milk);
            fillBox(g,0,0,349,94,17,['#FFEAB2','#C3F4EF','#2D3065','#155341','#C8EDFF','#E0F6BD'][i]);
            const fg=[ink,'#165669','#FFF6D5','#FFEDBE','#194968','#355832'][i];
            const color=['#317352','#117B8E','#FDD677','#FFDA8D','#176597','#468044'][i];
            const name=['经典合成','奶蛙碰碰池','星夜连线','奶蛙台球','云朵弹弓','奶家农场'][i];
            const heading=text(tile,'MapName',name,-70,27,166,22,fg);
            heading.horizontalAlign=Label.HorizontalAlign.LEFT;
            const note=text(tile,'Controls',['松手投放，同级合成','向下拉反弹，三选一进化','连伙伴点星座 · '+SKIES.length+' 关','中式八球 · 人机 / 双人','弹射摘星 · '+COURSES.length+' 关','种菜收获，拜访邻居'][i],-67,4,172,13,i===2?'#D7DEFF':fg,false);
            note.horizontalAlign=Label.HorizontalAlign.LEFT;
            fillBox(g,-93,-28,121,29,14,['#245638','#116175','#C38C56','#AC7237','#104369','#265D37'][i]);
            fillBox(g,-93,-25,121,29,14,color);
            this.actions.push(text(tile,'Action','',-101,-25,95,15,dark?'#3F355D':milk));
            line(g,-55,-30,-49,-24,2.5,dark?'#3F355D':milk);
            line(g,-49,-25,-55,-19,2.5,dark?'#3F355D':milk);
            const art=uiNode(tile,'SceneArt');
            art.setScale(.54,.54,1);art.setPosition(49,0);
            [meadow,sea,night,billiards,cloudRide,farm][i](art,art.addComponent(Graphics),theme);
        }
    }
    refresh(a:string,b:string,c:string,d:string,e:string,f:string){
        [a,b,c,d,e,f].forEach((s,i)=>this.actions[i].string=s);
    }
    at(p:Point):MapId|null{
        const i=row.findIndex(y=>Math.abs(p.y-y)<=51);
        return Math.abs(p.x)<=178&&i>=0?ids[i]:null;
    }
    press(id:MapId|null){
        if(this.pressed===id)return;
        this.pressed=id;
        this.tiles.forEach((t,i)=>{const s=id===ids[i] ? .975 : 1;t.setScale(s,s,1);});
    }
    tick(dt:number){
        this.clock+=dt;
        this.pin.setPosition(-104,360+2.3*Math.sin(this.clock*2.5));
    }
}
