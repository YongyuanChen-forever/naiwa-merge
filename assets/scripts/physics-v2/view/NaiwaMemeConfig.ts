import type { FruitRank } from '../model/FruitRules';

export const NAIWA_MERGE_TEXT: Readonly<Record<FruitRank, string>> = Object.freeze({
    1: '小奶驾到！',
    2: '蛋生了！',
    3: '笑一个！',
    4: '鼠实离谱！',
    5: '汪汪立大功！',
    6: '蹦不住了！',
    7: '彻底绷不住了！',
    8: '奶家军集合！',
});

export const DOUBLE_FROG_TEXT = '全军狂笑！！！';
export const COMBO_TEXT = '离谱连击';
export const MEME_TIMING = Object.freeze({ ordinary: .78, combo: .95, repeatGuard: .28 });

export const ROLE_PERSONALITIES: Readonly<Record<FruitRank, string>> = Object.freeze({
    1: '明明个头最小，却总觉得自己是第一个到场的。',
    2: '说好站稳，下一秒就滚到了别人怀里。',
    3: '先把自己的笑话笑完，再想起来讲给你听。',
    4: '两只耳朵先来签到，鼠本人随后就到。',
    5: '笑到尾巴翘起，四只脚还站得稳。',
    6: '长耳朵专收笑声，笑得太响就蹦两下。',
    7: '嘴角绝不乱动。肩膀为什么在抖，拒绝回答。',
    8: '负责召集全军，最后带头笑得最大声。',
});
