// The places of a fight without a camera (demo.js shows them). A fight between two phones stands on one and the same.
// The first six are laid with things of today (tools/places); the other six are the tables they were made from.
export const TABLE_NAMES = { office: '办公桌', dorm: '出租屋', cook: '家常厨房', repair: '维修台', parcels: '快递角', table: '书桌', store: '储藏室', kitchen: '厨房', shelves: '置物架', kids: '儿童桌', workshop: '工作台' };
export const TABLES = Object.keys(TABLE_NAMES);      // the first one is what the game starts with

// Additional arenas use their own rosters. Keep the land table indices stable
// because peers exchange a table index and old saves store a land table id.
export const ROOMS = {
  tub: {domain:'sea', name:'浴缸海峡', brief:'泡沫间有三条航道。用护航舰拦截导弹，航母可从后方派出舰载机。'},
  sink: {domain:'sea', name:'洗手池', brief:'穿过海绵和浮皂之间的水道，绕到对方舰队侧面。留意直航鱼雷的白色尾迹。'},
  pool: {domain:'sea',name:'泳池航线',brief:'沿泳道展开舰队，绕过浮板和泳圈，利用开阔水面发射反舰导弹。'},
  puddle: {domain:'sea',name:'雨后水洼',brief:'路缘落叶遮挡射界。保持编队，从中路或沿两翼发起攻击。'},
  poolair: {domain:'air',name:'泳馆上空',brief:'飞越泳道与跳台，沿长轴截击，趁对手调头时向侧翼延伸。'},
  avenue: {domain:'air',name:'雨后街口',brief:'沿雨后的城市道路升空，用雷达搜索远处的机群，保护预警机。'},
  living: {domain:'air', name:'客厅上空', brief:'预警机共享航迹，战机超视距发射导弹，转向脱离后再次截击。'},
  balcony: {domain:'air', name:'阳台上空', brief:'沿阳台长边分散接敌。保护后方预警机，利用诱饵摆脱来袭导弹。'}
};
export const DOMAINS = { land:'陆战', sea:'海战', air:'空战' };
export const room = id => Object.hasOwn(ROOMS,id) ? ROOMS[id] : null;
