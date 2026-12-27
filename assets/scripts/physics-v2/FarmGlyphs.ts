import {Graphics,Rect,Size,Sprite,SpriteFrame,UITransform} from 'cc';
import {paint,uiNode} from '../render/UIPrimitives';
import {orchardTexture} from './FarmAssets';

// One immutable atlas for the farm lifetime. Only load alongside the field background.
const frames:SpriteFrame[]=[];
let busy=false,failed=false;
export const harvestArt={
    get loaded(){return frames.length>0;},
    get failed(){return failed;},
    preload(){
        if(busy||frames.length)return;
        busy=true;failed=false;
        orchardTexture('hill-harvest',tex=>{
            busy=false;
            if(!tex||tex.width!==624||tex.height!==468){failed=true;return;}
            for(let i=0;i<12;i++){
                const frame=new SpriteFrame();
                frame.texture=tex;frame.packable=false;
                frame.rect=new Rect(i%4*156,Math.floor(i/4)*156,156,156);
                frame.originalSize=new Size(156,156);
                frame.addRef();frames.push(frame);
            }
        });
    }
};

// A Graphics can be repainted as a different panel/plot. Recycle its children together.
type Layers={items:Sprite[];used:number};
const pools=new WeakMap<Graphics,Layers>();
export function clearGlyphs(g:Graphics){
    const pool=pools.get(g);
    if(pool)while(pool.used)pool.items[--pool.used].node.active=false;
}
export function shadeGlyphs(g:Graphics,y:number,height:number){
    const pool=pools.get(g);
    if(!pool)return;
    for(let i=0;i<pool.used;i++){
        const item=pool.items[i],n=item.node;
        if(2*Math.abs(n.position.y-y)<height+n.getComponent(UITransform)!.height)n.active=false;
        else item.color=paint('#98A38D');
    }
}
export function glyph(g:Graphics,id:number,x:number,y:number,size:number){
    if(!frames[id]||!g.node)return;
    let pool=pools.get(g);
    if(!pool)pools.set(g,pool={items:[],used:0});
    let item=pool.items[pool.used++];
    if(!item){
        item=uiNode(g.node,'HarvestIcon').addComponent(Sprite);
        item.sizeMode=Sprite.SizeMode.CUSTOM;pool.items.push(item);
    }
    item.spriteFrame=frames[id];item.color=paint('#FFFFFF');
    item.node.setPosition(x,y);
    item.node.getComponent(UITransform)!.setContentSize(size,size);
    item.node.active=true;
}
