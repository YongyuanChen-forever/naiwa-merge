// Storage slots are append-only. Historic tours and orders deliberately never use catalog.length.
export const ORIGINAL_CROPS=['radish','tomato','corn','strawberry','pumpkin','watermelon'] as const;
export const ORIGINAL_PENS=['hen','cow','duck','sheep'] as const;
export interface CropSpec {
    id:string;slot:number;name:string;time:number;cost:number;sell:number;xp:number;level:number;color:string;
    art:number;starter:number;growthCoins:number;growthXp:number;
}
export interface AnimalSpec {
    id:string;slot:number;name:string;productId:string;product:string;unit:string;collectLabel:string;
    level:number;herd:number;cost:number;feedId:string;time:number;sell:number;art:number;zone:number;
}
export const CROP_CONFIG:CropSpec[]=[
    {id:'radish',slot:0,name:'萝卜',time:30,cost:3,sell:2,xp:4,level:1,color:'#FF813D',art:0,starter:6,growthCoins:4,growthXp:6},
    {id:'tomato',slot:1,name:'番茄',time:90,cost:6,sell:4,xp:7,level:1,color:'#F75837',art:1,starter:3,growthCoins:7,growthXp:8},
    {id:'corn',slot:2,name:'玉米',time:300,cost:11,sell:7,xp:10,level:2,color:'#FFD250',art:2,starter:0,growthCoins:10,growthXp:10},
    {id:'strawberry',slot:3,name:'草莓',time:900,cost:19,sell:12,xp:16,level:3,color:'#EF4160',art:3,starter:0,growthCoins:13,growthXp:12},
    {id:'pumpkin',slot:4,name:'南瓜',time:3600,cost:32,sell:20,xp:28,level:4,color:'#FA942A',art:4,starter:0,growthCoins:16,growthXp:14},
    {id:'watermelon',slot:5,name:'西瓜',time:14400,cost:48,sell:32,xp:48,level:5,color:'#86CB62',art:5,starter:0,growthCoins:19,growthXp:16},
    {id:'wheat',slot:6,name:'小麦',time:1200,cost:23,sell:14,xp:18,level:6,color:'#E9AE39',art:6,starter:0,growthCoins:14,growthXp:13},
    {id:'potato',slot:7,name:'土豆',time:2700,cost:29,sell:18,xp:25,level:7,color:'#CE9659',art:7,starter:0,growthCoins:15,growthXp:14},
    {id:'sunflower',slot:8,name:'向日葵',time:7200,cost:38,sell:25,xp:37,level:8,color:'#FFA520',art:8,starter:0,growthCoins:17,growthXp:15},
    {id:'grape',slot:9,name:'葡萄',time:10800,cost:41,sell:28,xp:42,level:10,color:'#A663CC',art:9,starter:0,growthCoins:18,growthXp:16},
    {id:'pineapple',slot:10,name:'菠萝',time:21600,cost:56,sell:38,xp:57,level:12,color:'#FCC24C',art:10,starter:0,growthCoins:21,growthXp:19},
    {id:'hami-melon',slot:11,name:'哈密瓜',time:28800,cost:64,sell:44,xp:64,level:15,color:'#F6A44D',art:11,starter:0,growthCoins:22,growthXp:20},
];
export const ANIMAL_CONFIG:AnimalSpec[]=[
    {id:'hen',slot:0,name:'母鸡',productId:'egg',product:'鸡蛋',unit:'枚',collectLabel:'收鸡蛋',level:1,herd:1,cost:18,feedId:'radish',time:60,sell:7,art:0,zone:0},
    {id:'cow',slot:1,name:'奶牛',productId:'milk',product:'牛奶',unit:'瓶',collectLabel:'挤牛奶',level:2,herd:1,cost:65,feedId:'corn',time:180,sell:18,art:1,zone:0},
    {id:'duck',slot:2,name:'白鸭',productId:'duck-egg',product:'鸭蛋',unit:'枚',collectLabel:'收鸭蛋',level:2,herd:2,cost:95,feedId:'tomato',time:120,sell:12,art:2,zone:0},
    {id:'sheep',slot:3,name:'绵羊',productId:'wool',product:'羊毛',unit:'团',collectLabel:'剪羊毛',level:3,herd:3,cost:160,feedId:'strawberry',time:300,sell:32,art:3,zone:0},
    {id:'angora-rabbit',slot:4,name:'长毛兔',productId:'rabbit-fiber',product:'兔绒',unit:'团',collectLabel:'梳兔绒',level:5,herd:4,cost:225,feedId:'radish',time:480,sell:27,art:4,zone:1},
    {id:'goat',slot:5,name:'山羊',productId:'goat-milk',product:'羊奶',unit:'瓶',collectLabel:'挤羊奶',level:6,herd:5,cost:340,feedId:'wheat',time:720,sell:48,art:5,zone:1},
    {id:'bee',slot:6,name:'蜜蜂',productId:'honey',product:'蜂蜜',unit:'罐',collectLabel:'取蜜',level:8,herd:6,cost:450,feedId:'sunflower',time:1080,sell:70,art:6,zone:2},
    {id:'alpaca',slot:7,name:'羊驼',productId:'alpaca-fiber',product:'羊驼绒',unit:'团',collectLabel:'梳羊驼绒',level:6,herd:8,cost:620,feedId:'wheat',time:1500,sell:72,art:7,zone:2},
];
function indexed<T extends {slot:number;id:string}>(rows:T[],legacy:readonly string[]){
    const list=rows.slice().sort((a,b)=>a.slot-b.slot);
    if(legacy.some((id,i)=>list[i]?.id!==id)||new Set(list.map(d=>d.id)).size!==list.length||
        list.some((d,i)=>i!==d.slot||!/^[a-z][a-z0-9-]*$/.test(d.id)))throw Error('品种编号或旧存档位置冲突');
    return list;
}
export const CROPS=indexed(CROP_CONFIG,ORIGINAL_CROPS);
export const LIVESTOCK=indexed(ANIMAL_CONFIG,ORIGINAL_PENS).map(d=>{
    const feed=CROPS.findIndex(c=>c.id===d.feedId);
    if(feed<0||CROPS[feed].level>d.level||!d.productId||
        ANIMAL_CONFIG.some(other=>other.id!==d.id&&other.productId===d.productId))throw Error('饲料或牧产配置异常');
    return {...d,feed};
});
export const HERD_REWARDS={collectXP:2,growthXP:1,growthCoins:5,dailyXP:1,steps:[1,3,6,10],stride:5};
export const PLANT_REWARDS={coins:10,bags:1,stepXp:18};
export const GROWTH_RULES={first:3,limit:6,harvestCoins:1,harvestXp:2,ranchGate:'strawberry',ranchAction:'harvest'};
export const DAILY_GEMS=[1,2,2] as const;
export interface Unlock {id:string;kind:'crop'|'animal'|'building'|'scene';name:string;level:number;herd:number;pasture:boolean}
// An entitlement is derived, never a mutable claim or an automatic purchase.
export const UNLOCKS:Unlock[]=[
    ...CROPS.map(c=>({kind:'crop' as const,id:c.id,name:c.name,level:c.level,herd:1,pasture:false})),
    ...LIVESTOCK.map(a=>({kind:'animal' as const,id:a.id,name:a.name,level:a.level,herd:a.herd,pasture:true})),
    {id:'pasture',kind:'scene',name:'后山牧场',level:1,herd:1,pasture:true},
];
