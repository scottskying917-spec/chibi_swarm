import { tr } from '../words/tr.ts';

/** What each thing a figure does is called, wherever it is told of: where it is put together, where it is drawn and where it is looked at. In the order they stand in on a page. */
export const POSE_NAMES = {
  stand: tr`站著`,
  walk: tr`走路`,
  type0: tr`坐著打字`,
  raise: tr`舉手找你`,
  talk: tr`說話`,
  think: tr`想事情`,
  yay: tr`開心`,
  oops: tr`失望`,
  sofa: tr`坐沙發‖動作`,
  sleep: tr`睡著`,
  cup: tr`喝東西`,
  game: tr`打電動`,
  stretch: tr`伸懶腰`,
  search: tr`查資料‖動作`,
  wavepose: tr`揮手`,
  held: tr`被抓起來`,
  dizzy: tr`頭暈`,
} as const;
