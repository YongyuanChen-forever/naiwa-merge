import {assetManager,type AssetManager,Texture2D} from 'cc';

// Bundle and decode requests are independent of the map transition and never block touch.
let loading:Promise<AssetManager.Bundle|null>|null=null;
export function orchard(){
    const cached=assetManager.getBundle('naiwa-orchard');
    if(cached)return Promise.resolve(cached);
    if(!loading){
        loading=new Promise<AssetManager.Bundle|null>(resolve=>{
            assetManager.loadBundle('naiwa-orchard',(err,b)=>resolve(err?null:b));
        }).catch(()=>null).then(b=>{loading=null;return b;});
    }
    return loading;
}
export function picnicTexture(receive:(texture:Texture2D|null)=>void){
    orchardTexture('picnic-grove',receive);
}
export function orchardTexture(asset:'milk-valley'|'picnic-grove',receive:(texture:Texture2D|null)=>void){
    void orchard().then(b=>{
        if(!b){receive(null);return;}
        b.load(asset+'/texture',Texture2D,(e,t)=>receive(e?null:t));
    });
}
