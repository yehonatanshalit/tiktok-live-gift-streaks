// npm install tiktok-live-connector tiktok-live-gift-streaks
// node examples/connector.js <tiktok_username>
import { TikTokLiveConnection, WebcastEvent } from 'tiktok-live-connector';
import { GiftStreaks } from 'tiktok-live-gift-streaks';

const connection = new TikTokLiveConnection(process.argv[2] || 'tiktok_username');
const streaks = new GiftStreaks();

connection.on(WebcastEvent.GIFT, (event) => {
  const gift = streaks.add(event);
  if (!gift) return; // a repeated frame, nothing new
  console.log(`${gift.nickname || gift.userId}: +${gift.added} ${gift.giftName} (total ${gift.total})${gift.ended ? ', done' : ''}`);
});

await connection.connect();
console.log('Connected');
