export interface GiftRead {
  userId: string;
  uniqueId: string;
  nickname: string;
  giftId: string;
  giftName: string;
  /** Diamonds per gift, if the event carries it */
  diamondCount: number | null;
  /** True for gifts sent as a tap streak (giftType 1) */
  streakable: boolean;
  /** Cumulative count reported by this frame */
  repeatCount: number;
  repeatEnd: boolean;
  groupId: string | null;
  msgId: string | null;
}

export interface GiftUpdate {
  /** Identifies the streak: user, gift and group id */
  key: string;
  userId: string;
  uniqueId: string;
  nickname: string;
  giftId: string;
  giftName: string;
  /** How many gifts this event adds */
  added: number;
  /** Streak total so far (equals `added` for non-streak gifts) */
  total: number;
  /** The streak is over (always true for non-streak gifts) */
  ended: boolean;
  streakable: boolean;
  /** Diamonds per gift, from the event or the `price` option */
  diamondCount: number | null;
  /** `added * diamondCount`, or null if the price is unknown */
  diamonds: number | null;
}

export interface GiftStreaksOptions {
  /** A streak with no new frame for this long is considered over. Default 12000 */
  idleMs?: number;
  /** Diamond value of a gift, used when the event has none */
  price?: (giftId: string) => number | null | undefined;
  now?: () => number;
}

/** Reads a gift event in any of the shapes tiktok-live-connector has used */
export function readGift(data: unknown): GiftRead;

export class GiftStreaks {
  constructor(options?: GiftStreaksOptions);
  /** Returns what this event adds, or null if it adds nothing (repeat or out-of-order frame) */
  add(data: unknown): GiftUpdate | null;
  /** Forget frames and streaks that are no longer needed (called by add) */
  sweep(now?: number): void;
  /** Forget everything, e.g. after switching rooms */
  clear(): void;
}
