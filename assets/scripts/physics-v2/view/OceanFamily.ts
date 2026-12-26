import { Rect, Size, SpriteFrame, Texture2D } from 'cc';
import type { AssetManager } from 'cc';
import type { FruitRank } from '../model/FruitRules';

interface SeaRole {
    readonly name: string;
    readonly description: string;
    readonly personality: string;
    readonly merge: string;
}

export const OCEAN: Readonly<Record<FruitRank,SeaRole>> = {
    1: {name:'奶金鱼',description:'小尾巴带路',personality:'出门前刚记好路线，摆两下尾巴就忘了。',merge:'小鱼吐泡泡！'},
    2: {name:'奶蟹',description:'横着逛夜市',personality:'两只钳子各举一杯，碰个杯都不用等人。',merge:'横着走也能碰杯！'},
    3: {name:'奶龟',description:'自带小板凳',personality:'逛累了就缩回壳里，等奶茶叫号。',merge:'慢慢来，也能赢！'},
    4: {name:'奶章鱼',description:'八爪抢座',personality:'明明只占一个座，八只手已经把整桌拍遍了。',merge:'八只手一起鼓掌！'},
    5: {name:'奶企鹅',description:'冰块管够',personality:'明明点的是热奶茶，捂了一会儿又冰了。',merge:'滑进夜市！'},
    6: {name:'奶海豹',description:'顶球小能手',personality:'你点的是珍珠奶茶，它先把珍珠当球顶。',merge:'一球顶到天上！'},
    7: {name:'奶鲨',description:'露齿微笑',personality:'排队时一直在笑，前面的小鱼却都让了路。',merge:'一口咬住笑点！'},
    8: {name:'奶鲸',description:'笑出水花',personality:'捧腹时记得躲远一点，头顶的喷泉可关不掉。',merge:'鲸喜登场！'},
};

// All nine drawings share one RGBA texture. Frame nine is the whale's laugh.
export class OceanFamily {
    static load(bundle:AssetManager.Bundle):Promise<OceanFamily>{
        return new Promise((resolve,reject)=>{
            bundle.load('ocean-family/texture',Texture2D,(error,sheet)=>{
                if(error||!sheet||sheet.width!==780||sheet.height!==780){
                    reject(error??new Error('海洋角色图集尺寸异常'));return;
                }
                resolve(new OceanFamily(sheet));
            });
        });
    }
    private readonly frames:readonly SpriteFrame[];
    private constructor(texture:Texture2D){
        this.frames=Array.from({length:9},(_,i)=>{
            const frame=new SpriteFrame();
            frame.name='ocean-family-'+(i+1);
            frame.packable=false;
            frame.reset({texture,rect:new Rect(260*(i%3)+2,260*Math.floor(i/3)+2,256,256),
                originalSize:new Size(256,256)});
            return frame;
        });
    }
    portrait(rank:FruitRank,laughing=false):SpriteFrame {
        return this.frames[laughing&&rank===8?8:rank-1];
    }
    dispose():void { for(const f of this.frames)f.destroy(); }
}
