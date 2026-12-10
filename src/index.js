// Real-time gift streak counting for TikTok LIVE gift events (e.g. from tiktok-live-connector).
//
// TikTok sends a streakable gift (a rose tapped 20 times) as a series of messages whose repeatCount is
// CUMULATIVE (1, 2, 5, 9, ... 20), the same frame can arrive twice, and the final "streak ended" message
// may never come (disconnects, dropped frames). Counting only at repeatEnd delays every reaction until the
// viewer stops tapping and loses streaks whose end never arrives. GiftStreaks reports, for every message,
// exactly how many gifts it ADDS, at once, and forgets streaks that went quiet.

const idOf = (value) => (value !== undefined && value !== null && String(value) !== '' && String(value) !== '0' ? String(value) : null);

/**
 * Reads a gift event in any of the shapes tiktok-live-connector has used (flat v3 fields,
 * `giftDetails`, `gift`, `extendedGiftInfo`, older top-level names).
 * @param {any} data
 */
export function readGift(data) {
  if (!data || typeof data !== 'object') throw new TypeError('Gift event must be an object');
  const user = data.user || {};
  const userId = idOf(user.userId) || idOf(user.id) || idOf(user.idStr) || idOf(data.userId);
  if (!userId) throw new Error('Gift event has no user id');

  const sources = [data, data.giftDetails, data.gift, data.extendedGiftInfo].filter((s) => s && typeof s === 'object');
  const pick = (...keys) => {
    for (const source of sources) for (const key of keys) {
      const value = source[key];
      if (value !== undefined && value !== null && value !== '') return value;
    }
    return undefined;
  };

  const giftId = idOf(data.giftId) || idOf(pick('id', 'giftId'));
  if (!giftId) throw new Error('Gift event has no gift id');
  const unit = Number(pick('diamondCount', 'diamond_count'));
  const count = Math.floor(Number(data.repeatCount));

  return {
    userId,
    uniqueId: String(user.uniqueId || user.displayId || data.uniqueId || ''),
    nickname: String(user.nickname || data.nickname || ''),
    giftId,
    giftName: String(pick('giftName', 'name') || ''),
    diamondCount: Number.isSafeInteger(unit) && unit > 0 ? unit : null,
    streakable: Number(pick('giftType', 'type')) === 1,
    repeatCount: Number.isSafeInteger(count) && count > 0 ? count : 1,
    repeatEnd: data.repeatEnd === true || Number(data.repeatEnd) === 1,
    groupId: idOf(data.groupId) || idOf(data.streakId),
    msgId: idOf(data.common?.msgId) || idOf(data.event?.msgId) || idOf(data.msgId),
  };
}

export class GiftStreaks {
  /**
   * @param {object} [options]
   * @param {number} [options.idleMs=12000] A streak with no new frame for this long is considered over.
   * @param {(giftId: string) => number | null | undefined} [options.price] Diamond value of a gift, used when the event has none.
   * @param {() => number} [options.now=Date.now]
   */
  constructor({ idleMs = 12000, price = () => null, now = Date.now } = {}) {
    if (!(idleMs > 0)) throw new RangeError('idleMs must be positive');
    this.idleMs = idleMs;
    this.price = price;
    this.now = now;
    this.streaks = new Map(); // streak key -> { total, at, ended }
    this.frames = new Map(); // frame key -> time seen
  }

  /**
   * Feed one gift event. Returns what this event adds, or null if it adds nothing
   * (a repeated frame, or a frame that does not raise the streak's count).
   * @param {any} data
   */
  add(data) {
    const gift = readGift(data);
    const now = this.now();
    this.sweep(now);

    const frame = gift.msgId
      ? `${gift.msgId}|${gift.repeatEnd}`
      : `${gift.userId}|${gift.giftId}|${gift.groupId || ''}|${gift.repeatCount}|${gift.repeatEnd}`;
    if (this.frames.has(frame)) return null;
    this.frames.set(frame, now);

    let added = gift.repeatCount;
    let total = gift.repeatCount;
    const key = `${gift.userId}|${gift.giftId}|${gift.groupId || ''}`;
    if (gift.streakable) {
      const state = this.streaks.get(key);
      // Without a group id, a streak that already ended cannot continue: the next frame starts a new one.
      if (state && (gift.groupId || !state.ended)) {
        added = Math.max(0, gift.repeatCount - state.total);
        state.total = Math.max(state.total, gift.repeatCount);
        state.at = now;
        state.ended ||= gift.repeatEnd;
        total = state.total;
      } else {
        this.streaks.set(key, { total: gift.repeatCount, at: now, ended: gift.repeatEnd });
      }
      if (!gift.groupId && gift.repeatEnd) this.streaks.delete(key);
    }
    if (!added) return null;

    const unit = gift.diamondCount ?? positive(this.price(gift.giftId));
    return {
      key,
      userId: gift.userId,
      uniqueId: gift.uniqueId,
      nickname: gift.nickname,
      giftId: gift.giftId,
      giftName: gift.giftName,
      added,
      total,
      ended: gift.streakable ? gift.repeatEnd : true,
      streakable: gift.streakable,
      diamondCount: unit,
      diamonds: unit === null ? null : added * unit,
    };
  }

  /** Forget frames and streaks that are no longer needed. Called by add(); call it yourself on a timer if you like. */
  sweep(now = this.now()) {
    // Frames are only needed to drop repeats, which arrive within seconds; prune them in batches.
    if (this.frames.size > 4000) for (const [key, at] of this.frames) if (now - at > 120000) this.frames.delete(key);
    for (const [key, state] of this.streaks) if (now - state.at > (state.ended ? 120000 : this.idleMs)) this.streaks.delete(key);
  }

  /** Forget everything, e.g. after reconnecting to a different room. */
  clear() {
    this.streaks.clear();
    this.frames.clear();
  }
}

const positive = (value) => {
  const n = Number(value);
  return Number.isSafeInteger(n) && n > 0 ? n : null;
};
