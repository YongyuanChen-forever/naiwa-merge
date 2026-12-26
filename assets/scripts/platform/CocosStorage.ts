import { sys } from 'cc';
import type { StoragePort } from '../../vendor/wechat-minigame-kit/src/store.js';

export function createCocosStorage(): StoragePort {
    return {
        read(key): string | null {
            return sys.localStorage.getItem(key);
        },
        write(key, text): boolean {
            sys.localStorage.setItem(key, text);
            return sys.localStorage.getItem(key) === text;
        },
    };
}
