export type RoundProp = 'hammer' | 'swap' | 'shake';

interface PropBalance {
    readonly granted: number;
    readonly used: number;
}

export type RoundPropLedger = Readonly<Record<'hammer' | 'swap', PropBalance> & { shake?: PropBalance }>;
export type RoundPropLimits = Readonly<Record<RoundProp, Readonly<{ openingGrant: number; maxUses: number }>>>;

export const ROUND_PROP_LIMITS = {
    hammer: { openingGrant: 1, maxUses: 2 },
    swap: { openingGrant: 1, maxUses: 1 },
    shake: { openingGrant: 0, maxUses: 1 },
} as const;

export class RoundProps {
    private readonly balance: Record<RoundProp, PropBalance>;
    private applying = false;

    constructor(saved?: RoundPropLedger, private readonly limits: RoundPropLimits = ROUND_PROP_LIMITS) {
        const empty = { granted: 0, used: 0 };
        this.balance = { hammer: { ...(saved?.hammer ?? empty) }, swap: { ...(saved?.swap ?? empty) },
            shake: { ...(saved?.shake ?? empty) } };
        if (!saved) {
            this.grant('hammer', limits.hammer.openingGrant);
            this.grant('swap', limits.swap.openingGrant);
            this.grant('shake', limits.shake.openingGrant);
        }
    }

    get snapshot(): RoundPropLedger {
        return { hammer: { ...this.balance.hammer }, swap: { ...this.balance.swap }, shake: { ...this.balance.shake } };
    }

    remaining(prop: RoundProp): number {
        const { granted, used } = this.balance[prop];
        return Math.max(0, Math.min(granted, this.limits[prop].maxUses) - used);
    }

    /** Awards uses up to the round limit, independently of applying any effect. */
    grant(prop: RoundProp, amount: number): number {
        if (!Number.isSafeInteger(amount) || amount < 1) return 0;
        const current = this.balance[prop];
        const granted = Math.min(amount, Math.max(0, this.limits[prop].maxUses - current.granted));
        this.balance[prop] = { ...current, granted: current.granted + granted };
        return granted;
    }

    use<T extends string>(prop: RoundProp, apply: () => T, success: T): T | 'spent' | 'busy' {
        if (this.applying) return 'busy';
        if (this.remaining(prop) === 0) return 'spent';
        this.applying = true;
        try {
            const result = apply();
            if (result === success) {
                const current = this.balance[prop];
                this.balance[prop] = { ...current, used: current.used + 1 };
            }
            return result;
        } finally {
            this.applying = false;
        }
    }
}
