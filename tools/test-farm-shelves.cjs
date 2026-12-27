'use strict';
// Node 24. Load the actual menu/hit-registration code against an in-memory
// content extension. This checks layout callbacks, not pixels or Cocos touch.
const test = require('node:test');
const assert = require('node:assert/strict');
const { registerHooks, stripTypeScriptTypes } = require('node:module');
const { resolve } = require('node:path');
const { readFileSync } = require('node:fs');
const { fileURLToPath } = require('node:url');

const source = resolve(__dirname, '../assets/scripts/physics-v2');
// Preserve the 1.1.16 six/four fixture and exercise its original 12/8 shelves.
const fixture=process.env.NAIWA_SHELF_CASE;
const future=fixture==='future';
const extended = fixture?(future?[
    'for (const base of CROP_CONFIG.slice(0,6)) CROP_CONFIG.push({...base,slot:CROP_CONFIG.length,',
    '  id:"future-"+base.id,name:"新"+base.name,level:9,starter:0});',
    'for (const base of ANIMAL_CONFIG.slice(0,3)) ANIMAL_CONFIG.push({...base,slot:ANIMAL_CONFIG.length,',
    '  id:"future-"+base.id,name:"新"+base.name,zone:2,feedId:"future-"+base.feedId,',
    '  productId:"future-"+base.productId,level:9});',
].join('\n'):''):[
    'CROP_CONFIG.splice(6);ANIMAL_CONFIG.splice(4);',
    'for (const base of CROP_CONFIG.slice()) CROP_CONFIG.push({...base,slot:CROP_CONFIG.length,',
    '   id:"new-"+base.id,name:"新"+base.name,level:9,starter:0});',
    'for (const base of ANIMAL_CONFIG.slice()) ANIMAL_CONFIG.push({...base,slot:ANIMAL_CONFIG.length,',
    '   id:"new-"+base.id,name:"新"+base.name,zone:1,feedId:"new-"+base.feedId,',
    '   productId:"new-"+base.productId,level:9});',
].join('\n');
registerHooks({
    resolve(id, context, next) {
        if (id === 'cc') return { shortCircuit: true, url: 'mock:cc' };
        if (/^\.\/Farm\w+$|^\.\.\/render\/UIPrimitives$/.test(id))
            return { shortCircuit: true, url: new URL(id + '.ts', context.parentURL).href };
        return next(id, context);
    },
    load(url, context, next) {
        if (url === 'mock:cc') return {
            shortCircuit: true, format: 'module',
            source: 'export class Color {static fromHEX(c){return c}};' +
                'export const Graphics=0,Label=0,Layers=0,Node=0,Rect=0,Size=0,Sprite=0,SpriteFrame=0,' +
                'Texture2D=0,UITransform=0,isValid=0,assetManager=0;'
        };
        if (!url.endsWith('.ts')) return next(url, context);
        let text = readFileSync(fileURLToPath(url), 'utf8');
        if (url.endsWith('/FarmCatalog.ts')) text = text.replace('export const CROPS=indexed',extended+'\nexport const CROPS=indexed');
        return { shortCircuit: true, format: 'module', source: stripTypeScriptTypes(text,{ mode:'transform' }) };
    },
});
const current = name => require(resolve(source, 'Farm'+name+'.ts'));
const { makeFarm, CROPS, LIVESTOCK, act, validRanch, dayOf } = current('Core');
const { FarmMarket } = current('Market'), { FarmPanels } = current('Panels');
const { FarmRanch } = current('Ranch'), { pastures, pens } = current('Pasture');
const { taskBoard } = current('Tasks');
const now = Date.UTC(2026,1,1,5);
function scene() {
    const me = makeFarm(now), rectangles = new Map(), labels = [];
    me.level = 9;
    me.stock.fill(7);
    me.seeds.fill(2);
    me.ranch = {version:2,revision:180,at:now,collected:25,
        pens:LIVESTOCK.map(() => ({owned:true,readyAt:0,stock:1}))};
    assert.ok(validRanch(me));
    const g = new Proxy({}, {get:() => () => {}});
    const ui = {
        me,now,seed:0,pressed:'',g,box(){},face(){},tip(msg){this.tipText=msg;},
        word(s){labels.push(s);}, modal(){rectangles.clear();},
        area(id,x,y,w,h,run) {
            assert.ok(!rectangles.has(id), 'Duplicate button '+id);
            assert.ok(Math.abs(x)+w/2<=195 && Math.abs(y)+h/2<=370, 'Clipped button '+id);
            for (const rect of rectangles.values()) {
                assert.ok(Math.abs(rect.x-x)>=(rect.w+w)/2 || Math.abs(rect.y-y)>=(rect.h+h)/2,
                    'Overlapping buttons '+rect.id+' and '+id);
            }
            rectangles.set(id,{id,x,y,w,h,run});
        },
        button(label,x,y,w,run,color,h,size,icon,id) {
            labels.push(label);
            ui.area(id,x,y,w,h,run);
        },
        play(a){act(me,a,now);return true;},
        choose(crop,slot){this.selected={crop,slot};},
        findProduct(i){this.target=i;},
        change(page){ui.page=page;},
        levels(){ui.modalShown=true;},
        ranchLocked(){ui.lock=true;},
    };
    function draw(render) {
        labels.length=0;rectangles.clear();render();
    }
    function press(id) {
        const b=rectangles.get(id);
        assert.ok(b,'No button '+id);
        b.run();
        return b;
    }
    const ranch=Object.assign(Object.create(FarmRanch.prototype),{
        region:0,shopPage:0,focusSlot:-1,
        scene:{ready:true,portrait(){},show(){},stopFlights(){},hitCenter:i=>pens[i]},
    });
    return {ui,ranch,me,draw,press,rectangles,labels};
}

if(fixture){
    test('real crops and livestock, grouped browsing '+fixture,()=>{
        const {ui,me,draw,press,rectangles,ranch}=scene();
        assert.deepEqual([CROPS.length,LIVESTOCK.length,pastures.length],future?[14,9,3]:[8,6,2]);
        const before=structuredClone(me),market=new FarmMarket(),stock=new FarmPanels();
        const last=CROPS.length-1, shelf=Math.floor(last/6);
        const shop=()=>draw(()=>market.shop(ui));
        shop();
        for(let i=1;i<=shelf;i++){press('market-page-'+i);shop();}
        const [a,b]=[last-1,last].map(i=>rectangles.get('market-crop-'+i));
        assert.equal(a.x,-b.x);
        assert.ok(a.w>100&&b.h>120);
        press('market-crop-'+last);draw(()=>market.drawer(ui));press('market-cancel');
        market.pick(1,last);draw(()=>market.drawer(ui));press('seed-pick-'+last);
        assert.deepEqual(ui.selected,{crop:last,slot:1});
        const browse=()=>draw(()=>stock.stock(ui));
        browse();
        for(let i=0;i<shelf;i++){press('stock-next');browse();}
        press('stock-crop-'+last);draw(()=>stock.drawer(ui));press('panel-cancel');
        browse();press('stock-next-region');browse();
        for(const i of [4,5]){press('stock-products-'+i);assert.equal(ui.target,i);}
        for(let i=0;i<pastures.length;i++){
            draw(()=>ranch.draw(ui));
            for(const slot of pastures[i].slots)assert.ok(rectangles.has('ranch-action-'+slot));
            press('pasture-page-'+((i+1)%pastures.length));
        }
        const herd=LIVESTOCK.length-1;
        ranch.focus(herd);draw(()=>market.shop(ui,ranch));press('market-animal-'+herd);
        assert.equal(ui.target,herd);
        const view={herd:true,animal:0},tasks=()=>draw(()=>taskBoard(ui,()=>{},()=>{},view));
        tasks();
        for(let i=0;i<Math.floor(herd/3);i++){press('task-next-group');tasks();}
        press('task-animal-'+herd);assert.equal(view.animal,herd);
        press('task-next-group');assert.equal(view.animal,0);
        assert.deepEqual(me,before);
    });
}else{
for(const fixture of ['current','future'])test('independent '+fixture+' shelf fixture',()=>{
    const env={...process.env,NAIWA_SHELF_CASE:fixture};
    delete env.NODE_TEST_CONTEXT;
    const r=require('node:child_process').spawnSync(process.execPath,[__filename],{env,encoding:'utf8'});
    assert.equal(r.status,0,r.stderr+r.stdout);
});
test('seed shop and planting drawer keep six full-size packets per page',()=>{
    const {ui,me,draw,press,rectangles}=scene(), market=new FarmMarket();
    const shop=()=>draw(()=>market.shop(ui));
    const drawer=()=>draw(()=>market.drawer(ui));
    const before=structuredClone(me);
    shop();
    assert.equal(CROPS.length,12);
    const size=rectangles.get('market-crop-0').h;
    assert.ok(!rectangles.has('market-crop-6'));
    press('market-page-1');shop();
    assert.equal(rectangles.get('market-crop-6').h,size);
    assert.ok(!rectangles.has('market-crop-0'));
    press('market-crop-11');drawer();press('market-cancel');
    assert.deepEqual(me,before);
    market.pick(3,11);drawer();
    press('picker-page-0');drawer();
    press('picker-page-1');drawer();
    press('seed-pick-11');
    assert.deepEqual(ui.selected,{crop:11,slot:3});
    assert.deepEqual(me,before);
    me.level=8;
    shop();press('market-crop-10');
    assert.match(ui.tipText,/9 级/);
    assert.ok(!market.open);
});

test('warehouse covers every basket and zone, including the total-value confirmation',()=>{
    const {ui,me,draw,press,rectangles,labels}=scene(), stock=new FarmPanels();
    const browse=()=>draw(()=>stock.stock(ui));
    const detail=()=>draw(()=>stock.drawer(ui));
    const before=structuredClone(me);
    browse();press('stock-next');browse();
    assert.ok(!rectangles.has('stock-crop-0'));
    press('stock-crop-11');detail();press('panel-cancel');
    browse();press('stock-next-region');browse();
    press('stock-products-6');assert.equal(ui.target,6);
    press('stock-all');detail();
    press('sale-next');detail();
    assert.ok(labels.some(s=>s.includes(CROPS[11].name)));
    press('panel-cancel');assert.deepEqual(me,before);
    browse();press('stock-extra');detail();press('stock-confirm');
    assert.equal(me.stock[11],0);
    assert.equal(me.stock[0],3,'order reserve');
    assert.equal(me.ranch.pens[7].stock,1,'only the crops were sold');
});

test('new pasture keeps full-size animals, product hit targets, and matching task slots',()=>{
    const {ui,me,ranch,draw,press,rectangles}=scene();
    assert.equal(pastures.length,2);
    assert.equal(LIVESTOCK.length,8);
    const field=()=>draw(()=>ranch.draw(ui)),shop=()=>draw(()=>ranch.market(ui));
    field();
    const width=rectangles.get('ranch-pen-0').w;
    press('pasture-page-1');field();
    assert.ok(!rectangles.has('ranch-pen-0'));
    assert.equal(rectangles.get('ranch-pen-4').w,width);
    assert.ok(rectangles.has('ranch-action-7')&&rectangles.has('ranch-product-7'));
    ranch.focus(7);shop();press('market-animal-7');
    assert.equal(ui.target,7);
    field();press('ranch-action-7');
    assert.equal(ranch.offer.i,7);assert.equal(ranch.offer.kind,'feedAnimal');
    const view={herd:true,animal:0};
    const tasks=()=>draw(()=>taskBoard(ui,()=>{},()=>{},view));
    tasks();press('task-next-group');tasks();press('task-next-group');tasks();
    press('task-animal-7');assert.equal(view.animal,7);
    assert.equal(me.stock[7],7);
});

test('locked ranch preview offers a planting shortcut, never a purchase or feeding',()=>{
    const {ui,me,ranch,draw,press,rectangles}=scene();
    delete me.ranch;
    me.tasks={version:1,id:8,count:2,done:1,claimed:0,day:dayOf(now),gems:0};
    const before=structuredClone(me);
    for(const show of [()=>ranch.draw(ui),()=>ranch.market(ui)]){
        draw(show);
        assert.deepEqual(Array.from(rectangles.keys()),['ranch-locked']);
        press('ranch-locked');assert.equal(ui.lock,true);
        assert.deepEqual(me,before);
    }
    me.tasks.count=3;
    draw(()=>ranch.draw(ui));
    const trigger=press('ranch-first');
    draw(()=>ranch.drawer(ui));
    const confirm=rectangles.get('ranch-confirm');
    assert.ok(Math.abs(trigger.y-confirm.y)>(trigger.h+confirm.h)/2);
    press('ranch-cancel');assert.equal(me.ranch,undefined);
});
}
