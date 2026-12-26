import type {Action,Farm} from './FarmCore';
import {validFarm} from './FarmBook';

// Set only after HTTPS, the mini-game request domain and privacy notice have been verified.
export const FARM_ORIGIN:string='';
export interface Social {
    code:string; rev:number; self:Farm; friends:string[]; requests:string[]; sent:string[];
    target?:string; otherRev?:number; other?:Farm; now:number; msg?:string;
}
export type Kind='view'|'add'|'accept'|'remove'|'action';
interface WeChat {
    login(p:{timeout:number;success:(result:{code?:string})=>void;fail:()=>void}):void;
    request(p:{url:string;method:'POST';data:unknown;header:Record<string,string>;timeout:number;
        success:(result:{data:unknown;statusCode:number})=>void;fail:()=>void}):void;
}
declare const wx:WeChat|undefined;
const codeOK=(c:unknown):c is string=>typeof c==='string'&&/^\d{6}$/.test(c);
export class FarmOnline {
    state:Social|null=null;
    private token='';
    private seq=0;
    private offset=0;
    now(){return Date.now()+this.offset;}
    private async post(path:string,data:unknown):Promise<unknown>{
        return new Promise((resolve,reject)=>{
            if(!FARM_ORIGIN.startsWith('https://')||typeof wx==='undefined'||!wx.request)return reject(Error('请在微信内使用'));
            wx.request({url:FARM_ORIGIN+'/farm/'+path,data,timeout:9000,method:'POST',
                header:this.token?{Authorization:'Bearer '+this.token,'Content-Type':'application/json'}:{'Content-Type':'application/json'},
                fail:()=>reject(Error('网络未连接，刷新后查看进度')),
                success:r=>{
                    if(r.statusCode===200)return resolve(r.data);
                    if(r.statusCode===401)this.token='';
                    const err=r.data as {error?:string};
                    reject(Error(typeof err?.error==='string'?err.error.slice(0,22):'暂时不可用，请刷新'));
                }});
        });
    }
    private async login(){
        const code=await new Promise<string>((resolve,reject)=>{
            const fail=()=>reject(Error('微信登录失败，请稍后再试'));
            if(typeof wx==='undefined'||!wx.login)return fail();
            wx.login({timeout:8000,success:r=>r.code?resolve(r.code):fail(),fail});
        });
        const r=await this.post('login',{code}) as {token:string};
        if(typeof r?.token!=='string'||!r.token)throw Error('登录失败');
        this.token=r.token;
    }
    async send(kind:Kind,target?:string,action?:Action){
        if(!FARM_ORIGIN.startsWith('https://'))throw Error('联网农场未开启');
        if(!this.token){
            if(kind!=='view')throw Error('登录已过期，请先刷新');
            await this.login();
        }
        const s=this.state;
        const id=Date.now().toString(36)+'-'+(++this.seq)+'-'+Math.random().toString(36).slice(2);
        const data={id,kind,target,action,rev:kind!=='view'?s?.rev:undefined,otherRev:kind==='action'&&target?s?.otherRev:undefined};
        const r=await this.post('play',data) as Social;
        if(!codeOK(r?.code)||!validFarm(r.self)||!Number.isSafeInteger(r.rev)||!Number.isSafeInteger(r.now)||
            ![r.friends,r.requests,r.sent].every(a=>Array.isArray(a)&&a.every(codeOK))||
            (r.other&&(!validFarm(r.other)||!codeOK(r.target)||!Number.isSafeInteger(r.otherRev))))throw Error('请刷新农场');
        this.offset=r.now-Date.now();this.state=r;
    }
}