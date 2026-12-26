import { SaveStore,SaveResult } from './store';
export interface RewardedIntent {readonly intentId:string;readonly placement:string;readonly namespace:string;}
export interface RewardedReceipt extends RewardedIntent {readonly requestId:number;}
export interface RewardedHandle {
  onClose(fn:(result:unknown)=>void):void;offClose?(fn:(result:unknown)=>void):void;
  onError(fn:(error:unknown)=>void):void;offError?(fn:(error:unknown)=>void):void;
  show():void|PromiseLike<unknown>;load?():void|PromiseLike<unknown>;
}
export interface RewardedVideoOptions {api:{createRewardedVideoAd?(options:{adUnitId:string}):RewardedHandle;canIUse?(name:string):boolean};adUnitId?:string;timeoutMs?:number;timers?:{set(fn:()=>void,delay:number):unknown;clear(handle:unknown):void};}
export interface RewardedVideo {
  isSupported():boolean;
  show(intent:RewardedIntent):Promise<{status:string;receipt?:RewardedReceipt}>;
  claim<T>(store:SaveStore<T>,receipt:RewardedReceipt,expectedRevision:number,reducer:(state:T,receipt:RewardedReceipt)=>{status:string;state:T;changed:boolean}):SaveResult<T>|{status:string};
  rewardKey(receipt:RewardedIntent):string;
  dispose():void;
}
export function createRewardedVideo(options:RewardedVideoOptions):RewardedVideo;
