import {assetManager,type AssetManager,Texture2D} from 'cc';

// Bound each operation so a native callback that never arrives cannot pin
// the shared loading promise. Late completions cannot replace a newer result.
function request<T>(start:(done:(result:T|null)=>void)=>void):Promise<T|null>{
    return new Promise<T|null>(resolve=>{
        const timeout=setTimeout(()=>resolve(null),7000);
        const done=(value:T|null)=>{clearTimeout(timeout);resolve(value);};
        try{start(done);}catch{done(null);}
    });
}

// Music and the farm share the same in-flight bundle request. A miss can be retried.
let loading:Promise<AssetManager.Bundle|null>|null=null;
export function orchard(){
    const cached=assetManager.getBundle('naiwa-orchard');
    if(cached)return Promise.resolve(cached);
    if(!loading){
        loading=request<AssetManager.Bundle>(resolve=>{
            assetManager.loadBundle('naiwa-orchard',(err,b)=>resolve(err?null:b));
        }).catch(()=>null).then(b=>{loading=null;return b;});
    }
    return loading;
}
export function picnicTexture(receive:(texture:Texture2D|null)=>void){
    orchardTexture('picnic-grove',receive);
}
type OrchardArt='riverbanks'|'riverside'|'milk-valley'|'picnic-grove'|'big-barn'|'meadow-friends'|'summer-harvest'|'barn-friends'|'hill-friends'|'barn-wings'|'bloom-friends'|'hill-harvest';
// The red barn and the footpath share one painted texture. Keep the other
// visits (shop, warehouse and tea table) free of meadow-only requests.
export const meadowGround=['riverbanks','big-barn','barn-wings','hill-harvest','summer-harvest'] as const;
export function orchardTexture(asset:OrchardArt,receive:(texture:Texture2D|null)=>void){
    void orchard().then(bundle=>{
        if(!bundle)return null;
        return request<Texture2D>(resolve=>{
            bundle.load(asset+'/texture',Texture2D,(error,texture)=>resolve(error||!texture?null:texture));
        });
    }).catch(()=>null).then(receive);
}
