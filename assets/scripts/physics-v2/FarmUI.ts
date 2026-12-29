import type {Graphics} from 'cc';
import type {Action,Farm} from './FarmCore';

export const SHOP_NAME='商店';

export type Page='tasks'|'meals'|'yard'|'picnic'|'land'|'ranch'|'animals'|'shop'|'stock'|'friends'|'diary'|'code'|'connect'|'visits'|'tea'|'celebrate';
/** Shared Cocos drawing surface. The caller owns input dispatch, storage and label reuse. */
export interface FarmUI {
    g:Graphics; me:Farm; now:number; seed:number; pressed:string; teaRounds:number; online:boolean;
    // When a goal led to this scene the sign should show that same route back.
    returnTask?:{herd:boolean;animal:number;key:string};
    word(s:string,x:number,y:number,w:number,size?:number,color?:string,bold?:boolean):void;
    box(x:number,y:number,w:number,h:number,color:string,r?:number):void;
    area(id:string,x:number,y:number,w:number,h:number,run:()=>void):void;
    button(s:string,x:number,y:number,w:number,run:()=>void,color:string,h:number,size:number,icon:string,id:string):void;
    tip(s:string):void;
    play(a:Action):boolean;
    choose(crop:number,slot:number):void;
    findIngredient(crop:number,qty:number,animal?:number):void;
    findProduct(i:number):void;
    showProducts():void;
    returnMeal:boolean;
    returnOrder?:boolean;
    returnGrowth?:boolean;
    detour?(i:number,product:boolean):void;
    ranchLocked():void;
    levels():void;
    cheer():void;
    face(index:number,x:number,y:number,scale:number):void;
    modal(y:number,h:number,close:()=>void):void;
    change(p:Page):void;
}