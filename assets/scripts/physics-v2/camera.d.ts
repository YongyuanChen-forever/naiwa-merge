export interface Shots {
  frog:boolean; left:boolean; right:boolean; dog:boolean; secret:boolean;
  night:boolean; order:0|1; cups:number; pose:boolean; fireworks:boolean;
}
export default function attachCamera(app:object, notify?:(s:Shots)=>void, initial?:Partial<Shots>): {
  readonly state:Shots;
  choose(night:boolean,order:0|1):boolean;
  tick():void;
  dispose():void;
};
