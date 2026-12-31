import {glyph} from './FarmGlyphs';
import {GROWTH_RULES} from './FarmCatalog';
import {canSwitch,guestNeed,canDeliver,mealSafe,ranchQuote,type Farm} from './FarmCore';
import type {Graphics} from 'cc';
import {paint} from '../render/UIPrimitives';
import {dot,oval,produce} from './FarmArt';
import {CROPS,LIVESTOCK,ranchOpen,penOf,type Meal,dailyMenu,dayOf,extraValue,order,PICNIC,reservedStock,saleQuote,
    sellableProduct,sharedPicnic,yardOf} from './FarmCore';
import {productArt} from './FarmAnimalArt';
import {dish} from './FarmDishes';
import {ingredientButton,kitchenPlan} from './FarmIngredients';
import {toolArt} from './FarmTools';
import type {FarmUI} from './FarmUI';

const ink='#254D39',milk='#FFFCED',brown='#784423',gold='#FFD46A',green='#287554';
const wood='#713719',sun='#FFDA88';
const sheetSize=4,detailSize=6,columns=3,rowsPerShelf=2,capacity=columns*rowsPerShelf;

type Drawer=
    | {kind:'guest';quote:string}
    | {kind:'product';slot:number;qty:number;quote:string}
    | {kind:'crop';crop:number;quote:string}
    | {kind:'sale';quote:string;page?:number}
    | {kind:'journal';lines:string[];page:number};

function polygon(g:Graphics,color:string,...p:number[]){
    g.fillColor=paint(color);g.moveTo(p[0],p[1]);
    for(let k=2;k<p.length;k+=2)g.lineTo(p[k],p[k+1]);
    g.close();g.fill();
}

function peg(g:Graphics,x:number,y:number){
    dot(g,x,y-1,4.3,wood);dot(g,x,y,3.5,'#D88435');dot(g,x-1,y+1,1.7,sun);
}

function clock(seconds:number){
    const s=Math.max(1,Math.ceil(seconds)),m=Math.floor(s/60),h=Math.floor(m/60);
    return h?h+'时'+(m%60?m%60+'分':''):m?m+'分'+(s%60?s%60+'秒':''):s+'秒';
}

// The old save has no timestamps or event IDs. Only contiguous, exact harvest
// records for the same crop can share a line. Keep the text for the detail view.
interface LogLine {start:number;count:number;crop:number;amount:number;xp:number}
export function journalRows(log:readonly string[]):LogLine[]{
    const rows:LogLine[]=[];
    log.forEach((msg,start)=>{
        const hit=/^收获(\S+) ×([1-9]\d*)，经验 \+([1-9]\d*)$/.exec(msg);
        const amount=hit?Number(hit[2]):0,xp=hit?Number(hit[3]):0;
        const crop=hit&&Number.isSafeInteger(amount)&&Number.isSafeInteger(xp)?CROPS.findIndex(c=>c.name===hit[1]):-1;
        const last=rows[rows.length-1];
        if(crop>=0&&last?.crop===crop&&Number.isSafeInteger(last.amount+amount)&&Number.isSafeInteger(last.xp+xp)){
            last.amount+=amount;last.xp+=xp;last.count++;
        }else rows.push({start,count:1,crop,amount,xp});
    });
    return rows;
}

function shelf(ui:FarmUI,y:number){
    const {g}=ui;
    polygon(g,wood,-167,y+26,167,y+26,185,y-2,-185,y-2);
    polygon(g,'#F1AB53',-165,y+23,165,y+23,181,y,-181,y);
    ui.box(0,y-15,370,37,wood,9);
    ui.box(0,y-13,366,32,'#C86C2A',7);
    ui.box(0,y-10,364,26,'#E79442',6);
    ui.box(-1,y+1,360,4,sun,2);
    for(const x of [-173,173])peg(g,x,y-12);
}

// Only pin a second label if part or all of the basket is spoken for.
function basket(ui:FarmUI,x:number,y:number,i:number,n:number,free=n){
    const {g}=ui;
    oval(g,x+3,y-31,51,9,'#622D11',110);
    oval(g,x,y-30,42,6,'#562210',150);
    // Bent strip of willow, lit along the left edge.
    for(const [width,color,dx] of [[10,wood,0],[6,'#DB8039',0],[2,sun,-1]] as const){
        g.lineWidth=width;g.strokeColor=paint(color);
        g.moveTo(x-40+dx,y+3);g.quadraticCurveTo(x-38+dx,y+57,x+dx,y+57);
        g.quadraticCurveTo(x+38+dx,y+57,x+40+dx,y+3);g.stroke();
    }
    polygon(g,wood,x-51,y+6,x+51,y+6,x+41,y-29,x+30,y-34,x-30,y-34,x-42,y-29);
    polygon(g,'#CB722B',x-47,y+3,x+47,y+3,x+39,y-26,x+28,y-31,x-29,y-31,x-39,y-26);
    for(let k=-3;k<=3;k++)ui.box(x+12*k,y-14,7,24,'#F6A745',2);
    for(const dy of [-9,-24]){
        const w=dy===-9?95:86;
        ui.box(x,y+dy,w,6,'#9D4F20',3);ui.box(x,y+dy+2,w,4,'#FFCC68',2);
    }
    oval(g,x,y+8,52,14,wood);oval(g,x,y+9,49,12,sun);
    oval(g,x,y+8,45,9,'#B35B1C');oval(g,x,y+6,42,7,'#7E3F1A');
    if(n>=2)produce(g,x-22,y+21,i,.95);
    if(n>=3)produce(g,x+22,y+18,i,1.05);
    if(n)produce(g,n===2?x+15:x,y+26,i,1.28);
    else{
        // An empty basket has a miniature crop label above it, never a pile of fruit.
        dot(g,x,y+41,17,wood);dot(g,x,y+42,15,milk);
        produce(g,x,y+42,i,.56);
    }
    ui.box(x,y+3,106,13,wood,6);ui.box(x,y+4,102,9,'#EF982F',4);
    ui.box(x-1,y+6,99,4,sun,2);
    for(const dx of [-44,44])ui.box(x+dx,y+4,5,10,'#BF6D21',2);
    if(free<n){
        ui.box(x,y-14,75,26,wood,6);ui.box(x,y-12,72,23,free?'#E6F1CF':'#FFE6A6',5);
        ui.word(free?'可卖 '+free:'已预留',x,y-12,68,15,free?green:brown);
    }
}

function supplies(ui:FarmUI,open:()=>void){
    ui.box(0,-143,348,71,wood,16);ui.box(0,-140,342,66,'#FFE5A2',14);
    toolArt(ui.g,'bag',-140,-139,39);
    ui.word('肥料 ×'+ui.me.bags,-78,-140,85,16,wood);
    ui.button('牧产  ›',70,-139,179,open,green,51,18,'','stock-products');
    productArt(ui.g,14,-138,0,36);
}

export class FarmPanels {
    private sheet:Drawer|null=null;
    private page=0;
    private shelfPage=0;
    private productsShown=false;
    private productPage=0;
    get selectedProduct(){return this.sheet?.kind==='product'?this.sheet.slot:-1;}
    produceOnly(){this.productsShown=false;}
    products(slot=-1,f?:Farm,now=0){
        this.productsShown=true;
        if(slot>=0&&f){
            this.productPage=Math.floor(slot/8);
            this.sheet={kind:'product',slot,qty:sellableProduct(f,slot,now),quote:ranchQuote(f,slot,now)};
        }
    }
    focus(crop:number){
        if(CROPS[crop])this.shelfPage=Math.floor(crop/capacity);
    }
    get open(){return this.sheet!==null;}
    reset(){this.sheet=null;this.page=0;}

    private productsRack(ui:FarmUI){
        const {me,now,g}=ui,per=8,pages=Math.ceil(LIVESTOCK.length/per);
        ui.box(0,-3,353,569,wood,17);ui.box(0,-1,341,557,'#9E582B',15);
        for(let k=-3;k<=3;k++)ui.box(k*47,3,44,536,k%2?'#884422':'#82401E',5);
        ui.box(0,253,342,64,'#FFE3A0',14);
        ui.word('仓库 · 牧产',0,253,175,22,wood);
        ui.button('‹ 蔬果',-118,253,88,()=>this.produceOnly(),milk,47,16,'','stock-fruit');
        ui.button('牧舍 ›',118,253,88,()=>ui.change('ranch'),green,47,16,'','stock-barn');
        for(let row=0;row<4;row++){
            const y=162-row*110;
            shelf(ui,y-36);
            for(let side=0;side<2;side++){
                const i=this.productPage*per+row*2+side,a=LIVESTOCK[i];if(!a)continue;
                const x=side?85:-85,n=penOf(me,i).stock,free=sellableProduct(me,i,now);
                oval(g,x-42,y-22,32,8,'#4C270F',128);
                productArt(g,x-43,y+6,i,58);
                ui.box(x+32,y+3,88,71,n?milk:'#D9AC73',13);
                ui.word(a.product+' ×'+n,x+32,y+18,84,15,wood);
                if(free<n)ui.word(free?'可卖 '+free:'已预留',x+32,y-11,86,14,green);
                else {toolArt(g,'coin',x+16,y-12,22);ui.word(String(a.sell),x+47,y-12,39,17,wood);}
                ui.area('stock-product-'+i,x,y,164,103,()=>{
                    if(n)this.products(i,me,now);
                    else if(a.id==='bee')ui.findProduct(i);
                    else ui.tip('还没有'+a.product);
                });
            }
        }
        if(pages>1)this.pager(ui,this.productPage,pages,-252,p=>{this.productPage=p;},'stock-herd');
        else {toolArt(g,'bag',-47,-250,34);ui.word('肥料 ×'+me.bags,20,-250,120,17,milk);}
    }
    private productTrade(ui:FarmUI,s:Extract<Drawer,{kind:'product'}>){
        const {me,now,g}=ui,i=s.slot,a=LIVESTOCK[i],n=penOf(me,i).stock;
        const free=sellableProduct(me,i,now),amount=s.qty*a.sell;
        const changed=s.quote!==ranchQuote(me,i,now);
        // The action row must clear the whole source slot, including the bottom shelf.
        const row=Math.floor((i%8)/2);
        const y=[-181,-224,28,-68][row],held=!changed&&n>free;
        const top=y+(held?316:265);
        this.paper(ui,(top+y-45)/2,top-y+45);
        productArt(g,-92,top-60,i,68);
        ui.word(a.product+' ×'+n,28,top-45,185,21,wood);
        ui.word('每'+a.unit+' '+a.sell+' 金币',28,top-78,170,17,green);
        const fiber=order(me).kind==='product'&&order(me).i===i;
        if(held)ui.button((fiber?'熟客单':'餐单')+'预留 '+(n-free)+'  ›',0,y+184,225,
            ()=>ui.change(fiber?'stock':'meals'),'#FFE19B',46,16,'',fiber?'product-order':'product-meals');
        if(changed)ui.word('库存有变化，请重新核对',0,y+110,304,19,wood);
        else if(free){
            const select=(v:number)=>{s.qty=Math.min(free,Math.max(1,v));};
            ui.button('−',-117,y+122,54,()=>select(s.qty-1),'#F7DEAE',49,24,'','product-less');
            ui.word('卖 '+s.qty+' '+a.unit,-25,y+122,110,18,wood);
            ui.button('+',59,y+122,51,()=>select(s.qty+1),'#F7DEAE',49,21,'','product-more');
            ui.button('余量',123,y+122,57,()=>select(free),gold,49,16,'','product-max');
            ui.word('余额 '+me.coins+' → '+(me.coins+amount)+' 金币',0,y+62,302,18,green);
        }else ui.word(fiber?'已为熟客留好，暂无余量':'已为餐单留好，暂无余量',0,y+103,300,17,wood);
        ui.button('取消',free&&!changed?-100:0,y,121,()=>{this.sheet=null;},'#F7E3BC',55,17,'','panel-cancel');
        if(free&&!changed)ui.button('卖出 +'+amount+' 金币',65,y,176,()=>{
            if(this.sheet!==s)return;
            this.sheet=null;
            ui.play({type:'sellProduct',slot:i,qty:s.qty,cost:amount,quote:s.quote});
        },green,55,17,'','product-sell');
    }
    private orderSlip(ui:FarmUI,tag:number,quote:string){
        const {g,me:f,now}=ui,o=order(f),other=o.guest&&o.route!=='returned',active=o.route==='guest';
        const product=o.kind==='product',name=product?LIVESTOCK[o.i].product:CROPS[o.i].name;
        const have=product?penOf(f,o.i).stock:
            Math.max(0,f.stock[o.i]-reservedStock(f,now)[o.i]+o.qty);
        const enough=canDeliver(f,'order',now);
        const x=other?-66:-31;
        if(product)productArt(g,-136,tag,o.i,54);else produce(g,-136,tag,o.i,1.03);
        ui.word((other?'':sharedPicnic(f)?'野餐单  ':'订单  ')+name+' '+have+'/'+o.qty,x,tag+14,other?95:155,17);
        toolArt(g,'coin',x-34,tag-14,20);
        ui.word(o.price+' · 6经验',x+12,tag-14,86,14,brown);
        const go=()=>product?ui.findProduct(o.i):ui.findIngredient(o.i,reservedStock(f,now)[o.i]);
        if(!enough)ui.area('stock-find',-90,tag,144,69,go);
        if(other){
            const id=active?'stock-order-original':'stock-order-guest';
            ui.button(active?'回原单':'熟客单',25,tag,77,()=>{this.sheet={kind:'guest',quote};},gold,55,16,'',id);
        }
        ui.button(enough?'交付':product?'去收':'找货',other?115:107,tag,other?84:98,
            enough?()=>ui.play({type:'order',slot:o.id,quote}):go,enough?green:'#F3E5C3',56,18,'',
            other?'stock-order-deliver':'stock-order');
    }
    private compareOrders(ui:FarmUI,quote:string){
        const {g,me:f,now}=ui,t=f.ticket!;
        if(!t.guest)return;
        const back=t.route==='guest',ok=back||canSwitch(f,now),gItem=t.guest;
        const product=gItem.kind==='product',need=guestNeed(f,gItem,now);
        const short=!ok&&(product?penOf(f,gItem.i).stock:f.stock[gItem.i])<need;
        this.paper(ui,0,400);
        ui.word(back?'回到原单？':'熟客想收',0,157,300,23,wood);
        [t,t.guest].forEach((item,k)=>{
            const x=k?80:-80,product=item.kind==='product';
            ui.box(x,44,149,163,k===Number(!back)?'#FFF0BC':'#F1E8D0',16);
            ui.word(k?'熟客单':'原单',x,104,126,16,wood);
            if(product)productArt(g,x,58,item.i,65);else produce(g,x,57,item.i,1.25);
            ui.word((product?LIVESTOCK[item.i].product:CROPS[item.i].name)+' ×'+item.qty,x,12,139,18);
            toolArt(g,'coin',x-24,-16,22);ui.word('+'+item.price,x+14,-16,76,18,brown);
        });
        if(short){
            const find=()=>product?ui.findProduct(gItem.i):ui.findIngredient(gItem.i,need);
            ui.area('guest-find',80,44,149,163,find);
            ui.button(product?(LIVESTOCK[gItem.i].id==='bee'?'找蜂箱':'去牧舍'):'去田地',66,-142,172,find,gold,59,18,'','guest-source');
        }
        ui.word(short?'余量 0 / '+gItem.qty+' · 先保留原单':!ok?'请先校准设备日期':back?'返回后不再换单':'只换预留，交付前可回原单一次',0,-75,321,16,wood);
        ui.button('取消',ok||short?-92:0,-142,120,()=>{this.sheet=null;},'#F7E3BC',59,18,'','panel-cancel');
        if(ok)ui.button(back?'回原单':'换成熟客单',66,-142,172,()=>{
            this.sheet=null;ui.play({type:back?'returnOrder':'switchOrder',slot:t.id,quote});
        },green,59,18,'',back?'stock-order-return':'stock-order-switch');
    }
    stock(ui:FarmUI){
        if(this.productsShown){this.productsRack(ui);return;}
        const {g,me:f,now}=ui;
        const keep=reservedStock(f,now),quote=saleQuote(f,now),extra=extraValue(f,now);
        // Vertical planks mask the fields so a ripe crop behind the rack cannot look like stock.
        ui.box(0,28,341,383,'#5B2B18',8);
        for(let k=-3;k<=3;k++){
            const x=k*47;
            ui.box(x,28,45,381,k%2?'#8B4825':'#804022',4);
            ui.box(x-18,28,4,379,'#98552C',2);
            oval(g,x+7,108+(k*47)%26,4,19,'#663115',100);
            oval(g,x+7,107+(k*47)%26,2,12,'#C3773C',75);
        }
        for(const y of [198,51,-114])ui.box(0,y,324,16,'#60311B',3);
        // Order slip and stockroom uprights. The first two picnic orders share one delivery.
        for(const side of [-1,1]){
            const x=side*166;
            ui.box(x,26,23,447,wood,9);ui.box(x-1,27,17,444,'#C77A39',7);
            ui.box(x-6,30,4,433,'#F9B964',2);
        }
        const pages=Math.ceil(CROPS.length/capacity),paged=pages>1,tag=paged?218:245;
        if(paged){
            ui.box(0,291,318,50,wood,15);ui.box(0,293,312,46,milk,13);
            this.pager(ui,this.shelfPage,pages,293,p=>{this.shelfPage=p;},'stock');
        }
        ui.box(0,tag-5,346,86,wood,15);ui.box(0,tag-2,340,80,'#EDB163',13);
        ui.box(0,tag,335,77,milk,13);
        for(const x of [-140,140])peg(g,x,tag+36);
        this.orderSlip(ui,tag,quote);

        let retained=0,available=0,kinds=0;
        f.stock.forEach((n,i)=>{
            const free=Math.max(0,n-keep[i]);
            retained+=n-free;available+=free;
            if(free)kinds++;
        });
        for(let row=0;row<rowsPerShelf;row++){
            const remaining=CROPS.length-capacity*this.shelfPage-columns*row;
            if(remaining<=0)break;
            const display=!row&&remaining<columns;
            const y=display?5:paged?102-137*row:127-156*row;
            shelf(ui,y-35);
            for(let col=0;col<columns;col++){
                const i=capacity*this.shelfPage+columns*row+col;
                if(!CROPS[i])continue;
                const x=remaining<columns?(col-(remaining-1)/2)*160:(col-1)*116,n=f.stock[i]??0,free=Math.max(0,n-keep[i]);
                const id='stock-crop-'+i;
                const art=CROPS[i].art,cy=y-(ui.pressed===id?3:0);
                if(display&&n&&(art===6||art===7)){
                    oval(g,x,cy-26,70,13,wood,111);
                    glyph(g,art===6?10:11,x,cy+39,141);
                    if(free<n)ui.word(free?'可卖 '+free:'已预留',x,cy+126,96,16,milk);
                }else basket(ui,x,cy,i,n,free);
                ui.box(x,y-52,97,33,wood,9);
                ui.box(x,y-50,94,30,n?milk:'#F1D5A5',8);
                ui.word(CROPS[i].name+(n?' ×'+n+' ›':''),x,y-50,89,17,n?green:brown,!!n);
                if(n)ui.area(id,x,display?y+23:y,display?151:111,display?180:paged?132:140,()=>{this.sheet={kind:'crop',crop:i,quote};});
            }
        }
        supplies(ui,()=>this.products());
        const cy=-240;
        ui.box(0,cy-4,358,102,wood,22);
        ui.box(0,cy-1,354,100,'#E8A34F',21);
        ui.box(0,cy,346,92,milk,18);
        if(!available&&!retained){
            ui.word('还没有蔬果',-75,cy,155,17,brown);
            ui.button('回田地',81,cy,150,()=>ui.change('land'),green,61,18,'plant','stock-empty-go');
            return;
        }
        // A single basket already shows its sale quantity. Sum only across baskets.
        const label=(retained?'只卖多余':'卖完蔬果')+(kinds>1?' ×'+available:'');
        // Never expand a direct sale over the former preview target on the right.
        if(extra){
            toolArt(g,'coin',87,cy,30);
            ui.word('+'+extra,132,cy,62,17,brown);
            ui.button(label,-54,cy,212,()=>{
                this.sheet={kind:'sale',quote};
            },green,61,17,'','stock-extra');
        }
        else ui.word('蔬果已全部预留',0,cy,280,17,brown);
    }

    private paper(ui:FarmUI,y:number,h:number){
        ui.modal(y,h,()=>{this.sheet=null;});
        ui.box(0,y-3,360,h,wood,23);ui.box(0,y,356,h,'#E6A04C',22);
        ui.box(0,y+1,346,h-10,milk,18);
        for(const x of [-139,139])peg(ui.g,x,y+h/2-14);
    }

    private cropDetails(ui:FarmUI,s:Extract<Drawer,{kind:'crop'}>){
        const {crop:i,quote}=s,{now,me:f}=ui,c=CROPS[i];
        const n=f.stock[i],keep=reservedStock(f,now)[i],free=Math.max(0,n-keep);
        const offset=keep&&free?0:80;
        this.paper(ui,-85-offset/2,380-offset);
        basket(ui,-86,31-offset,i,n);
        ui.word(c.name+' ×'+n,50,58-offset,154,24);
        ui.word('每个 '+c.sell+' 金币',50,23-offset,148,16,brown);
        if(keep){
            const o=order(f),orderQty=o.kind!=='product'&&o.i===i?o.qty:0,shared=sharedPicnic(f);
            const picnicQty=shared?0:PICNIC[f.picnic??0]?.needs.find(need=>need.i===i)?.qty??0;
            const mealQty=keep-orderQty-picnicQty;
            const reasons=[{name:shared?'野餐单':'订单',qty:orderQty},
                {name:'野餐',qty:picnicQty},{name:'已接餐单',qty:mealQty}].filter(r=>r.qty);
            const y=-57-offset;
            if(reasons.length===1){
                const name=reasons[0].name;
                const text=free?name+'预留 '+keep+' 个':'全部为'+name+'预留'+(keep>n?'，还缺 '+(keep-n)+' 个':'');
                ui.box(0,y,302,61,'#E6F1CF',15);
                ui.word(text,0,y,290,17);
            }else{
                ui.box(0,y,302,82,'#E6F1CF',15);
                ui.word(free?'已预留 '+(n-free)+' 个':'已全部预留',0,y+16,294,19);
                ui.word(reasons.map(r=>r.name+' ×'+r.qty).join('  ·  '),0,y-16,292,15,brown,false);
            }
        }
        if(free){
            const label=keep?'只卖 '+free+' 个':'卖出'+c.name;
            ui.button(label+'   +'+free*c.sell+' 金币',0,-143,300,()=>{
                this.sheet=null;ui.play({type:'sellExtra',slot:dayOf(now),quote,crop:i});
            },green,61,18,'','stock-extra-'+i);
        }
        ui.button('取消',0,-222,265,()=>{this.sheet=null;},'#F2E5C7',61,17,'','panel-cancel');
    }

    private confirmSale(ui:FarmUI,s:Extract<Drawer,{kind:'sale'}>){
        const {quote}=s,{me:f,now,g}=ui,keep=reservedStock(f,now);
        const selling=(i:number)=>Math.max(0,f.stock[i]-keep[i]);
        const items=CROPS.map((_,i)=>i).filter(i=>selling(i));
        const page=s.page??0,pages=Math.ceil(items.length/capacity),paged=pages>1;
        const single=items.length===1,height=252+Math.min(items.length,capacity)*48+(paged?53:0),top=height-274;
        this.paper(ui,top-height/2,height);
        ui.word(single?'确认出售':'卖出多余蔬果',0,top-40,260,23,brown);
        const total=items.reduce((sum,i)=>sum+selling(i)*CROPS[i].sell,0);
        if(paged)this.pager(ui,page,pages,-77,p=>{s.page=p;},'sale');
        items.slice(page*capacity,(page+1)*capacity).forEach((i,k)=>{
            const y=top-89-k*48,n=selling(i);
            const amount=n*CROPS[i].sell;
            produce(g,-134,y,i,.82);
            ui.word(CROPS[i].name+' ×'+n,-69,y,90,16);
            if(single)ui.word('每个 '+CROPS[i].sell+' 金币',76,y,141,16,brown);
            else{
                ui.word('+'+amount+' 金币',104,y,90,16,brown);
            }
        });
        ui.box(0,-109,303,2,'#E7D4A8',1);
        ui.word('不动用预留食材 · 合计 +'+total+' 金币',0,-145,319,16,ink);
        ui.button('确认卖出',111,-220,98,()=>{
            this.sheet=null;
            ui.play({type:'sellExtra',slot:dayOf(now),quote});
        },gold,61,17,'','stock-confirm');
        ui.button('取消',-58,-220,189,()=>{this.sheet=null;},'#F2E5C7',61,17,'','panel-cancel');
    }

    drawer(ui:FarmUI){
        const s=this.sheet;
        if(!s)return;
        if(s.kind==='product'){this.productTrade(ui,s);return;}
        if(s.kind==='journal'){
            this.paper(ui,-20,482);
            ui.word('收获明细  ·  '+s.lines.length+' 笔',0,174,300,22);
            s.lines.slice(s.page*detailSize,(s.page+1)*detailSize).forEach((msg,i)=>{
                const y=118-i*43;
                ui.word(msg,0,y,308,16,ink,false);
                ui.box(0,y-20,306,1,'#DDDCBD',.5);
            });
            this.pager(ui,s.page,Math.ceil(s.lines.length/detailSize),-151,p=>{s.page=p;});
            ui.button('收起明细',0,-215,221,()=>{this.sheet=null;},green,53,17,'','panel-cancel');
        }else if(s.quote!==saleQuote(ui.me,ui.now)){
            // Do not replace the amount under an already-armed confirmation.
            this.paper(ui,-87,239);
            ui.word('库存或订单有变化',0,-17,310,21);
            ui.word('未卖出，请回仓库重新核对预留和收益',0,-70,317,16,brown);
            ui.button('返回仓库',0,-143,242,()=>{this.sheet=null;},green,54,17,'','panel-cancel');
        }else if(s.kind==='guest')this.compareOrders(ui,s.quote);
        else if(s.kind==='crop')this.cropDetails(ui,s);
        else this.confirmSale(ui,s);
    }

    private supper(ui:FarmUI,meal:Meal,made:number,cooked:number){
        const {g,word,box,button}=ui;
        // The upper half is the live river bank. The kitchen receipt sits
        // below the blanket, leaving the guests and both decorations clear.
        for(const d of [-1,1]){
            polygon(g,'#893717',d*85,289,d*161,282,d*147,260,d*160,234,d*90,239);
            polygon(g,'#DE6038',d*85,286,d*154,278,d*141,260,d*153,238,d*90,242);
            polygon(g,'#FFD77A',d*115,260,d*122,268,d*130,260,d*122,252);
        }
        box(0,269,214,64,wood,19);box(0,273,211,62,gold,19);box(0,273,203,54,green,16);
        word('河畔开饭啦',0,273,180,26,milk);
        ui.area('dinner-table',0,65,48,46,ui.cheer);
        button('再聚一次',0,0,172,ui.cheer,milk,44,16,'','meal-toast');
        box(0,-164,355,243,wood,24);box(0,-159,354,242,'#E6A14F',24);
        box(0,-155,346,237,milk,21);
        for(const d of [-1,1])peg(g,d*151,-57);
        oval(g,-103,-102,51,35,'#EBC687');oval(g,-103,-98,51,35,'#FFE3AB');
        dish(g,-103,-92,meal.id,1.24);
        word(meal.name+'已上桌',49,-78,198,21);
        toolArt(g,'coin',-34,-114,24);
        word('已得 '+meal.price+' 金币 · '+meal.xp+' 经验',66,-114,178,16,brown);
        for(let x=-141;x<=145;x+=17)box(x,-145,10,2,'#E7CDA0',1);
        const progress=cooked<3?'再做一道解锁'+(cooked===1?'花架':'路灯'):'明天 0 点换新菜';
        word('累计交餐 '+made+' 次  ·  '+progress,0,-172,309,16,green);
        button('回田地',-99,-230,112,()=>ui.change('land'),'#F8E6C3',54,18,'','meals-land');
        button('去布置小院',62,-230,185,()=>ui.change('yard'),green,54,18,'','meals-yard');
    }

    meals(ui:FarmUI){
        const {g,me:f,now}=ui,menu=dailyMenu(f,now),yard=yardOf(f),cooked=(f.picnic??0)+yard.made;
        if(menu.done&&!menu.blocked){
            this.supper(ui,menu.choices[menu.pick],yard.made,cooked);
            return;
        }
        // A freestanding slate with a ledge, two wooden legs and little brass fasteners.
        for(const x of [-145,145]){
            ui.box(x,-224,28,113,wood,6);
            ui.box(x-2,-220,21,111,'#C07739',4);
        }
        ui.box(0,19,362,509,wood,20);
        ui.box(0,23,356,506,'#DE9047',17);
        ui.box(0,24,347,497,sun,15);
        ui.box(0,25,337,486,'#543A20',12);
        ui.box(0,22,331,480,'#194C42',11);
        for(const x of [-172,172])for(const y of [-195,244])peg(g,x,y);
        ui.box(0,-206,369,25,wood,8);ui.box(0,-202,367,19,'#D98844',7);
        ui.box(0,-197,362,7,sun,3);
        ui.box(-103,-188,51,7,milk,3);ui.box(-60,-188,28,7,gold,3);
        ui.box(0,253,225,67,wood,24);ui.box(0,256,219,64,'#E8A34C',23);
        ui.box(0,257,207,53,'#FFE6A6',19);
        ui.word('今日餐单',0,257,147,26,brown);
        // Fork and spoon on either side of the sign.
        ui.box(-78,255,4,30,brown,2);ui.box(-78,258,13,4,brown,2);
        for(const dx of [-5,0,5])ui.box(dx-78,264,3,12,brown,1);
        ui.box(78,255,4,30,brown,2);oval(g,78,264,7,9,brown);
        if(menu.blocked){
            ui.face(0,0,114,1.48);
            ui.word('暂时无法更新餐单',0,26,310,22,milk);
            ui.word('请校准设备日期，食材会保留',0,-14,310,16,sun);
            ui.button('回田地',0,-115,227,()=>ui.change('land'),gold,55,18,'','meals-back');
            return;
        }
        const goYard=()=>ui.change('yard');
        const deadline='北京时间 0 点截止';
        if(menu.pick<0){
            const three=menu.choices.length>2;
            ui.word('今天选一道，接单后不能换',0,198,310,18,milk);
            ui.word(deadline,0,172,316,15,sun,false);
            menu.choices.forEach((m,i)=>{
                const y=three?102-i*112:74-i*169;
                const cx=three?-120:-98,cy=three?y:y+17,scale=three ? .69 : 1;
                oval(g,cx,cy-4,60*scale,52*scale,'#11392E');
                oval(g,cx,cy,59*scale,52*scale,['#97CC84','#E78752','#83CDEC'][i]);
                oval(g,cx,cy,54*scale,47*scale,milk);
                dish(g,cx,cy-1,m.id,1.32*scale);
                const {next,waiting,plant,unsown,products,nextProduct,ready}=kitchenPlan(f,m,now);
                let summary=next?'可去收获':'食材已齐';
                if(nextProduct){
                    const a=LIVESTOCK[nextProduct.i];
                    const missing:string[]=products.filter(p=>p.step!=='stored').map(p=>LIVESTOCK[p.i].product);
                    if(next)missing.unshift(CROPS[next.i].name);
                    summary=missing.length>1?'缺'+missing.join('、'):
                        nextProduct.step==='collect'?a.product+'待收':
                        nextProduct.step==='making'?a.product+' '+clock((nextProduct.end-now)/1000):
                        nextProduct.step==='feed'?'待喂'+a.name:'缺'+a.product;
                }else if(plant){
                    const crop=CROPS[plant.i];
                    summary=plant.step==='space'?'请先腾出空地':
                        '待种'+(unsown>1?unsown+'种':crop.name)+' · '+clock(crop.time);
                }else if(waiting){
                    summary=CROPS[waiting.i].name+' '+clock((waiting.end-now)/1000)+'后熟';
                }
                const needs=m.needs.map(n=>CROPS[n.i].name+' ×'+n.qty);
                for(const p of products)needs.push(LIVESTOCK[p.i].product+' ×'+p.qty);
                const x=three?-9:62,w=three?128:187;
                ui.word(m.id>=9?m.name:['快单','备餐','牧场'][i]+' · '+m.name,x,y+(three?28:51),w,three?18:20,milk);
                ui.word(needs.join('  '),x,y+(three?0:21),w,16,milk,false);
                ui.word(m.price+'金币 · '+m.xp+'经验',x,y-(three?27:7),w,16,sun);
                ui.word(summary,three?110:-96,y-(three?35:51),three?96:135,15,ready?sun:milk);
                if(!mealSafe(f,m,now))ui.word('先喂食',three?110:62,y+(three?13:-54),91,16,sun);
                else ui.button('接这单',three?110:62,y+(three?13:-54),three?92:166,
                    ()=>ui.play({type:'takeMeal',slot:menu.day,crop:m.id}),gold,three?64:52,18,'','meals-take-'+i);
                if(i)for(let dx=-148;dx<=145;dx+=18)ui.box(dx,three?y+56:-11,9,2,'#72A486',1);
            });
        }else{
            const meal=menu.choices[menu.pick],{rows,next,products,nextProduct,ready}=kitchenPlan(f,meal,now);
            ui.word((ready?'可交餐':'备餐中')+'  ·  '+meal.name,0,189,310,23,milk);
            dish(g,-89,105,meal.id,1.55);
            ui.word('交餐得 '+meal.price+' 金币',66,126,181,18,sun);
            ui.word('经验 +'+meal.xp,66,93,173,17,milk);
            const total=rows.length+products.length;
            [...rows,...products].forEach((item,k)=>{
                const {i,qty,have,step,end}=item,isCrop='slot' in item;
                const y=(total>1?35:7)-k*57,done=step==='stored';
                const status=done?'已备齐':step==='collect'?'去收取':step==='feed'?(LIVESTOCK[i].id==='bee'?'去摆花':'去喂'+LIVESTOCK[i].name):
                    step==='making'?clock((end-now)/1000)+'后可收':step==='adopt'?(LIVESTOCK[i].id==='bee'?'找蜂箱':'去牧场'):
                    step==='gather'?'去收获':step==='growing'?clock((end-now)/1000)+'后熟':
                    step==='space'?'田已满':step==='locked'?'种植'+CROPS[i].level+'级解锁':'去种 · 缺 '+(qty-have);
                if(!done){
                    ui.box(0,y-2,302,50,'#0D352D',15);ui.box(0,y,302,50,'#30715B',15);
                    ui.word('›',132,y,22,23,sun);
                    if(isCrop)ui.area('meal-item-'+i,0,y,302,53,()=>ui.findIngredient(i,reservedStock(f,now)[i]));
                    else ui.area('meal-product-'+i,0,y,302,53,()=>ui.findProduct(i));
                }
                dot(g,-123,y,19,milk);
                if(isCrop)produce(g,-123,y,i,.75);
                else productArt(g,-123,y,i,36);
                ui.word((isCrop?CROPS[i].name:LIVESTOCK[i].product)+'  '+have+'/'+qty,-44,y,116,17,milk);
                ui.word(status,68,y,112,16,done?'#C1ECB8':sun);
            });
            if(ready){
                // Leave the previous accept buttons clear even if a second tap
                // lands just outside the repeat guard. Only this tap spends food.
                const serve=()=>ui.play({type:'serveMeal',slot:menu.day,crop:meal.id});
                if(menu.choices.length>2){
                    ui.button('交付'+meal.name,-59,-113,182,serve,gold,66,18,'','meals-serve');
                    ui.word('北京时间',100,-99,107,16,milk,false);
                    ui.word('0 点截止',100,-126,107,16,sun);
                }else{
                    ui.button('交付'+meal.name,0,-87,225,serve,gold,64,18,'','meals-serve');
                    ui.word(deadline,0,-152,316,15,milk,false);
                }
            }else ui.word(deadline,0,-75,316,15,milk,false);
            if(nextProduct&&(!next||nextProduct.step==='collect'||next.step==='growing'&&nextProduct.step==='feed')){
                const {i,step}=nextProduct,a=LIVESTOCK[i];
                const label=a.id==='bee'?(step==='collect'?'去取蜜':step==='feed'?'去摆花':'去看蜂箱'):step==='collect'?'去收'+a.product:step==='feed'?'去喂'+a.name:'去牧场看'+a.product;
                ui.button(label,-59,-140,182,()=>ui.findProduct(i),gold,55,18,'','meals-ranch');
            }else if(next){
                ui.button(ingredientButton(next,now),-59,-140,182,()=>ui.findIngredient(next.i,reservedStock(f,now)[next.i]),gold,55,18,'','meals-grow');
            }
        }
        ui.box(0,-253,321,54,wood,14);ui.box(0,-250,317,51,milk,13);
        ui.word(cooked<3?'再做 1 道，解锁'+['桌布','花架','路灯'][cooked]:'已交餐 '+yard.made+' 次',-51,-250,205,15,brown);
        ui.word('布置小院 ›',103,-250,104,16,green);
        ui.area('meals-yard',0,-250,313,54,goYard);
    }

    private pager(ui:FarmUI,page:number,count:number,y:number,move:(page:number)=>void,id='diary'){
        if(count<=1)return;
        if(page>0){
            ui.word('‹ 上一页',-101,y,91,16,green);
            ui.area(id+'-prev',-101,y,107,53,()=>move(page-1));
        }
        ui.word((page+1)+' / '+count,5,y,76,15,brown,false);
        if(page+1<count){
            ui.word('下一页 ›',112,y,93,16,green);
            ui.area(id+'-next',112,y,107,53,()=>move(page+1));
        }
    }

    private photo(ui:FarmUI,x:number,night:boolean){
        const {g,me:f}=ui;
        const stage=f.picnic??0;
        ui.box(x+1,154,151,122,'#CEB281',4);ui.box(x,157,151,122,'#FFFFFF',4);
        ui.box(x,171,139,82,night?'#263D76':'#96DCF7',2);
        if(night){
            for(const [dx,y] of [[-51,184],[-35,197],[-24,184],[34,192],[56,179],[46,156],[-46,162]]){
                dot(g,x+dx,y,2,sun);
            }
            dot(g,x+48,195,11,'#FFE278');dot(g,x+52,199,10,'#263D76');
            ui.box(x,138,139,16,'#477E72',1);
            oval(g,x,143,54,6,'#364E58');
            if(ui.teaRounds>0){
                ui.face(1,x-25,170,.93);ui.face(2,x+19,166,.88);
            }else ui.face(2,x,169,1.04);
            ui.word(ui.teaRounds?'重温茶会 ›':'星灯茶会 ›',x,112,133,15,ink);
            ui.area('diary-tea',x,157,151,122,()=>ui.change(ui.teaRounds?'celebrate':'tea'));
        }else{
            dot(g,x-47,195,10,'#FFF2A8');
            for(const dx of [31,43,51])dot(g,x+dx,194,dx===43?8:5,milk);
            ui.box(x,151,139,42,'#AED778',2);
            for(let k=0;k<7;k++)dot(g,x+10*(k*2-6),172,9,'#AED778');
            ui.box(x,141,110,18,'#FFDFB8',5);
            for(let k=-4;k<=4;k++)ui.box(x+11*k,141,5,18,'#F1876D',1);
            ui.box(x,141,110,5,'#FFAC89',1);
            ui.face(0,x-15,174,1.14);dish(g,x+27,153,Math.max(0,stage-1),.65);
            ui.word(stage===3?'重温野餐合照 ›':'野餐会  '+stage+'/3 ›',x,112,138,15,ink);
            ui.area('diary-picnic',x,157,151,122,()=>ui.change('picnic'));
        }
        polygon(g,night?'#EDAE68':'#68B79E',x-26,213,x-25,225,x+23,220,x+22,208);
    }

    diary(ui:FarmUI){
        const {g,me:f}=ui;
        // Leather cover, page edges, punched rings and two taped photographs.
        ui.box(1,-2,363,571,'#642F1C',18);ui.box(1,2,359,570,'#B5572E',17);
        ui.box(7,1,337,554,'#DFB97A',14);ui.box(8,4,334,552,'#F5D8A3',13);
        ui.box(9,7,332,549,'#FFF7DB',12);
        for(let y=229;y>-260;y-=78){
            dot(g,-142,y,7,brown);
            ui.box(-159,y,41,11,wood,5);ui.box(-159,y+1,40,8,'#E79F44',4);
            ui.box(-160,y+3,35,3,'#FFEAA5',1.5);
        }
        ui.word('农场手记',-77,250,119,23,brown);
        if(dayOf(ui.now)>f.day){
            // Wrapped gift and broad, single tap target for the daily claim.
            ui.box(86,249,148,43,'#D18A36',13);ui.box(86,252,148,43,gold,13);
            ui.box(35,249,25,21,brown,3);ui.box(35,249,22,18,milk,2);
            ui.box(35,257,29,6,'#E15D32',2);ui.box(35,249,6,19,'#E15D32',1);
            for(const dx of [-6,6]){dot(g,35+dx,263,6,'#E15D32');dot(g,35+dx,263,3,milk);}
            ui.word('领今日礼包',102,252,107,16,brown);
            ui.area('diary-daily',86,252,148,53,()=>ui.play({type:'daily'}));
        }else{
            toolArt(g,'check',27,250,24);
            ui.word('礼包已领取',99,250,111,16,green);
        }
        this.photo(ui,ui.online?8:-65,false);
        if(!ui.online)this.photo(ui,96,true);
        [f.picked,f.visits,f.orders].forEach((n,i)=>{
            const x=(i-1)*102+12;
            ui.word(String(n),x,72,97,21);
            ui.word(['收获地块','摘菜次数','交付订单'][i],x,46,97,14,brown,false);
            if(i)ui.box(x-51,59,1,36,'#DEBE8C',.5);
        });
        ui.box(13,27,300,2,'#E4C38A',1);
        ui.word('最近动态',-94,5,95,17,ink);
        const groups=journalRows(f.log),pages=Math.ceil(groups.length/sheetSize);
        this.page=Math.max(0,Math.min(this.page,pages-1));
        if(!groups.length){
            toolArt(g,'plant',10,-84,69);
            ui.word('种下第一颗种子吧',10,-151,282,18,brown);
            ui.button('回田地',10,-215,200,()=>ui.change('land'),green,53,17,'','diary-empty-go');
            return;
        }
        groups.slice(this.page*sheetSize,(this.page+1)*sheetSize).forEach(({start,count,crop,amount,xp},k)=>{
            const y=-35-k*54;
            ui.box(14,y-26,299,1,'#DFD6B1',.5);
            if(count>1){
                produce(g,-114,y,crop,.76);
                ui.word(CROPS[crop].name+' ×'+amount+' · 经验 +'+xp,-5,y,179,16);
                ui.word(count+' 笔 ›',127,y,70,15,green);
                ui.area('diary-detail-'+start,14,y,298,53,()=>{
                    this.sheet={kind:'journal',lines:f.log.slice(start,start+count),page:0};
                });
            }else ui.word(f.log[start],14,y,294,16,ink,false);
        });
        this.pager(ui,this.page,pages,-252,p=>{this.page=p;});
    }
}
