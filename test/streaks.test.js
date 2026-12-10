import test from 'node:test';
import assert from 'node:assert/strict';
import { GiftStreaks, readGift } from '../src/index.js';

// Frames in the shape tiktok-live-connector 2.x emits (WebcastGiftMessage, flat fields).
const rose = (repeatCount, extra = {}) => ({
  user: { userId: '7001', uniqueId: 'viewer_one', nickname: 'Viewer One' },
  giftId: 5655, giftName: 'Rose', giftType: 1, diamondCount: 1,
  repeatCount, repeatEnd: 0, groupId: '1700000000001', ...extra,
});
const clock = () => {
  let t = 0;
  return { now: () => t, tick: (ms) => { t += ms; } };
};

test('a streak reports what each frame adds, not the cumulative count', () => {
  const s = new GiftStreaks();
  assert.equal(s.add(rose(1)).added, 1);
  assert.equal(s.add(rose(4)).added, 3);
  const last = s.add(rose(10, { repeatEnd: 1 }));
  assert.deepEqual([last.added, last.total, last.ended], [6, 10, true]);
});

test('a repeated frame is counted once', () => {
  const s = new GiftStreaks();
  s.add(rose(3));
  assert.equal(s.add(rose(3)), null);
});

test('the end frame repeating the final count adds nothing but is not double counted', () => {
  const s = new GiftStreaks();
  s.add(rose(5));
  assert.equal(s.add(rose(5, { repeatEnd: 1 })), null);
  assert.equal(s.add(rose(6, { repeatEnd: 1 })).added, 1);
});

test('frames with a message id are deduplicated by it', () => {
  const s = new GiftStreaks();
  s.add(rose(2, { common: { msgId: '99' } }));
  assert.equal(s.add(rose(2, { common: { msgId: '99' } })), null);
});

test('out-of-order frames never subtract', () => {
  const s = new GiftStreaks();
  s.add(rose(8));
  assert.equal(s.add(rose(6)), null);
  assert.equal(s.add(rose(9)).added, 1);
});

test('two streaks of the same gift by the same viewer are kept apart by group id', () => {
  const s = new GiftStreaks();
  s.add(rose(5, { groupId: 'a' }));
  assert.equal(s.add(rose(2, { groupId: 'b' })).added, 2);
  assert.equal(s.add(rose(7, { groupId: 'a' })).added, 2);
});

test('without a group id, a new streak starts after the previous one ended', () => {
  const s = new GiftStreaks();
  s.add(rose(3, { groupId: '' }));
  s.add(rose(4, { groupId: '', repeatEnd: 1 }));
  assert.equal(s.add(rose(2, { groupId: '' })).added, 2);
});

test('a streak whose end never arrives is forgotten after idleMs', () => {
  const c = clock();
  const s = new GiftStreaks({ idleMs: 1000, now: c.now });
  s.add(rose(5, { groupId: '' }));
  c.tick(1500);
  assert.equal(s.add(rose(2, { groupId: '' })).added, 2);
});

test('non-streak gifts count every message', () => {
  const s = new GiftStreaks();
  const universe = { user: { userId: '7002' }, giftId: 7934, giftType: 2, diamondCount: 34999, repeatCount: 1, repeatEnd: 0 };
  const a = s.add({ ...universe, common: { msgId: '1' } });
  const b = s.add({ ...universe, common: { msgId: '2' } });
  assert.deepEqual([a.added, b.added, a.ended, a.diamonds], [1, 1, true, 34999]);
});

test('diamonds come from the event or from the price callback', () => {
  const s = new GiftStreaks({ price: (id) => (id === '5655' ? 1 : null) });
  const noPrice = s.add(rose(3, { diamondCount: 0 }));
  assert.deepEqual([noPrice.diamondCount, noPrice.diamonds], [1, 3]);
  const unknown = new GiftStreaks().add(rose(3, { diamondCount: 0 }));
  assert.equal(unknown.diamonds, null);
});

test('older nested shapes are read too', () => {
  const g = readGift({ user: { id: '8' }, giftId: '5655', repeatCount: '2', repeatEnd: true, giftDetails: { giftType: 1, diamondCount: 1, giftName: 'Rose' } });
  assert.deepEqual([g.userId, g.giftId, g.streakable, g.repeatCount, g.repeatEnd, g.diamondCount, g.giftName], ['8', '5655', true, 2, true, 1, 'Rose']);
});

test('events without a user or gift id are rejected', () => {
  assert.throws(() => readGift({ giftId: 1 }), /user id/);
  assert.throws(() => readGift({ user: { userId: '1' } }), /gift id/);
});

test('the README example: frames 1, 2, 2, 5, 9, 20, 20 (end) add 1, 1, 3, 4, 11', () => {
  const s = new GiftStreaks();
  const frames = [[1, 0], [2, 0], [2, 0], [5, 0], [9, 0], [20, 0], [20, 1]];
  const added = frames.map(([count, end]) => s.add(rose(count, { repeatEnd: end }))?.added ?? null);
  assert.deepEqual(added, [1, 1, null, 3, 4, 11, null]);
  assert.equal(added.reduce((a, b) => a + (b || 0), 0), 20);
});
