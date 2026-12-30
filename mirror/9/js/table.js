// The places of a fight without a camera (demo.js shows them). A fight between two phones stands on one and the same.
// The first six are laid with things of today (tools/places); the other six are the tables they were made from.
export const TABLE_NAMES = { office: '办公桌', dorm: '出租屋', cook: '家常厨房', repair: '维修台', parcels: '快递角', table: '书桌', store: '储藏室', kitchen: '厨房', shelves: '置物架', kids: '儿童桌', workshop: '工作台' };
export const TABLES = Object.keys(TABLE_NAMES);      // the first one is what the game starts with

// Additional arenas use their own rosters. Keep the land table indices stable
// because peers exchange a table index and old saves store a land table id.
export const ROOMS = {
  tub: {domain:'sea', name:'浴缸海峡', brief:'泡沫间有三条航道。用护航舰拦截导弹，航母可从后方派出舰载机。'},
  sink: {domain:'sea', name:'洗手池', brief:'穿过海绵和浮皂之间的水道，绕到对方舰队侧面。留意舰炮射界。'},
  living: {domain:'air', name:'客厅上空', brief:'在沙发和茶几上空迎击。截击机先发射导弹，护航机转弯接战。'},
  balcony: {domain:'air', name:'阳台上空', brief:'沿阳台长边展开编队，利用转弯和诱饵摆脱追击，抓住迎头开火的机会。'}
};
export const DOMAINS = { land:'陆战', sea:'海战', air:'空战' };
export const room = id => Object.hasOwn(ROOMS,id) ? ROOMS[id] : null;
