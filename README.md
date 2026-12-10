# tiktok-live-gift-streaks

[![npm](https://img.shields.io/npm/v/tiktok-live-gift-streaks)](https://www.npmjs.com/package/tiktok-live-gift-streaks) [![CI](https://github.com/yehonatanshalit/tiktok-live-gift-streaks/actions/workflows/ci.yml/badge.svg)](https://github.com/yehonatanshalit/tiktok-live-gift-streaks/actions/workflows/ci.yml)

Count TikTok LIVE gift streaks **in real time**. For every gift event you get exactly how many gifts it **adds**, with no double counting and no waiting for the streak to end.

For Python (TikTokLive), see [tiktoklive-gift-streaks](https://github.com/yehonatanshalit/tiktoklive-gift-streaks).

Zero dependencies. Works with the events of [tiktok-live-connector](https://github.com/zerodytrash/TikTok-Live-Connector) and with plain objects of the same shape.

## The problem

When a viewer taps a streakable gift (a Rose, 20 times), TikTok sends a series of gift messages whose `repeatCount` is **cumulative**: 1, 2, 5, 9, … 20. The same frame can arrive more than once, and the final `repeatEnd` message sometimes never arrives (a dropped connection, for example).

The usual fix is to count a streak only when `repeatEnd` arrives. That has two costs:
- an overlay cannot react until the viewer stops tapping;
- a streak whose end message never comes is never counted.

`GiftStreaks` reports what each frame adds as it arrives, ignores repeated and out-of-order frames, and forgets streaks that go quiet.

## Install

```bash
npm install tiktok-live-gift-streaks
```

## Use

```js
import { TikTokLiveConnection, WebcastEvent } from 'tiktok-live-connector';
import { GiftStreaks } from 'tiktok-live-gift-streaks';

const connection = new TikTokLiveConnection('tiktok_username', {});
const streaks = new GiftStreaks();

connection.on(WebcastEvent.GIFT, (event) => {
  const gift = streaks.add(event);
  if (!gift) return; // a repeated frame: nothing new

  console.log(`${gift.nickname}: +${gift.added} ${gift.giftName} (streak total ${gift.total})`);
  // award points, play an animation, add gift.diamonds to a goal, ...
});

await connection.connect();
```

A 20-rose streak that arrives as frames 1, 2, 2 (repeat), 5, 9, 20, 20 (end) produces `added` values of 1, 1, 3, 4, 11. That is 20 in total, counted as it happens.

### What `add()` returns

`null` when the event adds nothing, otherwise:

| Field | Meaning |
|---|---|
| `added` | Gifts this event adds |
| `total` | The streak's total so far (equals `added` for non-streak gifts) |
| `ended` | The streak is over (always `true` for non-streak gifts) |
| `diamonds` | `added × diamondCount`, or `null` if the price is unknown |
| `diamondCount` | Diamonds per gift, from the event or the `price` option |
| `userId`, `uniqueId`, `nickname` | The sender |
| `giftId`, `giftName`, `streakable` | The gift |
| `key` | Identifies the streak (user + gift + group id) |

### Options

```js
new GiftStreaks({
  idleMs: 12000,             // a streak with no new frame for this long is over
  price: (giftId) => null,   // diamonds per gift, when the event has no diamondCount
});
```

Some gift events arrive without a price. If you keep a gift list (for example from `connection.fetchAvailableGifts()`), pass a `price` function that looks the gift up.

`streaks.clear()` forgets everything, which is useful after switching rooms.

## How it decides

- **Repeats:** a frame is identified by its message id (`common.msgId`) when present, otherwise by sender, gift, group id, count and end flag. A frame seen before returns `null`.
- **Streaks:** streakable gifts (`giftType === 1`) are tracked per sender, gift and `groupId`. Each frame adds `repeatCount − highest count seen so far`, never less than 0, so out-of-order frames cannot subtract.
- **Without a group id:** once a streak has ended, the next frame starts a new streak.
- **Lost endings:** a streak that receives nothing for `idleMs` is forgotten, so the next frame counts as new.
- **Other gifts:** a non-streak gift counts its `repeatCount` (usually 1) for every message.

It reads the field names of current tiktok-live-connector versions (flat `giftType`, `diamondCount`, `giftName`), and the older nested `giftDetails`, `gift` and `extendedGiftInfo` shapes too.

## Where it comes from

This is the gift counting from [WANTED LIVE](https://github.com/yehonatanshalit/wanted-live), an interactive TikTok LIVE overlay, extracted so other overlays and bots can use it.

## License

MIT
