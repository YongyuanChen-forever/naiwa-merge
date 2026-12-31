import type {Farm} from './FarmCore';

export type Familiarity=0|1|2;

// Keep this independent of paid rewards, daily objectives and inventory.
// Legacy farms can own productive animals without per-species history.
export function speciesFamiliarity(f:Farm,id:string):Familiarity{
    const t=f.tasks;
    const n=t?.version===2?t.herd?.[id]?.collectAnimal?.count:0;
    if(!Number.isSafeInteger(n))return 0;
    return n>=10?2:n>=3?1:0;
}
