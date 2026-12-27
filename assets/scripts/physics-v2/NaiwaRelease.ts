import type { RoundPropLimits } from './model/RoundProps';

export const NAIWA_RELEASE = Object.freeze({
    version: '1.1.16',
    adsEnabled: false,
    friendsRankEnabled: false,
    developmentTools: false,
    startupTimeoutSeconds: 15,
    props: {
        hammer: { openingGrant: 1, maxUses: 1 },
        shake: { openingGrant: 1, maxUses: 1 },
        swap: { openingGrant: 1, maxUses: 1 },
    } satisfies RoundPropLimits,
});
