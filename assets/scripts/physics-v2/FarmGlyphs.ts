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
        // The field needs crop frames, but no full-size barn or animal sprites.
        const jobs=[{file:'hill-harvest',cols:4,rows:3,cell:156,base:0},{file:'summer-harvest',cols:5,rows:4,cell:118,base:12}] as const;
        let pending=jobs.length;
        const next:SpriteFrame[]=[];
        for(const {file,cols,rows,cell,base} of jobs)orchardTexture(file,tex=>{
            if(!tex||tex.width!==cols*cell||tex.height!==rows*cell)failed=true;
            else for(let i=0;i<cols*rows;i++){
                const frame=new SpriteFrame();
                frame.texture=tex;frame.packable=false;
                frame.rect=new Rect(i%cols*cell,Math.floor(i/cols)*cell,cell,cell);
                frame.originalSize=new Size(cell,cell);
                next[base+i]=frame;
            }
            if(--pending)return;
            busy=false;
            if(failed)next.forEach(f=>f.destroy());
            else next.forEach(f=>{f.addRef();frames.push(f);});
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
