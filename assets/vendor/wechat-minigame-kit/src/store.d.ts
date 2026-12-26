export interface StoragePort { read(key:string): unknown; write(key:string,text:string): boolean; }
export interface SaveEnvelope<T> { readonly formatVersion:1; readonly namespace:string; readonly schemaVersion:number; readonly revision:number; readonly appliedKeys:readonly string[]; readonly data:T; }
export interface SaveIssue { readonly code:string; readonly message:string; }
export interface SaveResult<T> { readonly status:string; readonly snapshot:SaveEnvelope<T>|null; readonly result:{readonly status:string;readonly changed:boolean}|null; readonly issue:SaveIssue|null; }
export interface SaveOptions<T> {
  namespace:string; schemaVersion:number; storage:StoragePort;
  initial():T; validate(raw:unknown):T;
  migrations?:Readonly<Record<number,(raw:unknown)=>unknown>>;
  maxAppliedKeys?:number;
}
export interface SaveStore<T> {
  readonly namespace:string; readonly key:string;
  load():SaveResult<T>;
  getSnapshot():SaveEnvelope<T>|null;
  getIssue():SaveIssue|null;
  hasApplied(onceKey:string):boolean;
  transact(expectedRevision:number,reducer:(state:T)=>{status:string;state:T;changed:boolean},options?:{onceKey?:string}):SaveResult<T>;
  retry():SaveResult<T>;
  /** Explicit host UI choice only; drops a pending unsaved transaction. */
  discardPendingAndReload():SaveResult<T>;
}
export function createSaveStore<T>(options:SaveOptions<T>):SaveStore<T>;
export function createWechatStorage(api:{getStorageSync(key:string):unknown;setStorageSync(key:string,text:string):void}):StoragePort;
