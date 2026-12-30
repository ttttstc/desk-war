// Shared roles and prices, separate identities for mixed formations.
// The original five IDs remain the Chinese slots to preserve atlas offsets.
export const uniforms = {
  cn:['解放军','星空迷彩','QBZ-191'],
  us:['美军','多地形迷彩','M4A1'],
  ru:['俄军','数码迷彩','AK-74M'],
  gb:['英军','多地形迷彩','L85A3'],
  fr:['法军','中欧迷彩','HK416F'],
  de:['德军','斑点迷彩','G36'],
  jp:['陆上自卫队','林地迷彩','20式']
};
const roles=['squad','operator','mortar','sam','sniper'];
export const infantry={};
for(const [country,[label,pattern,rifle]] of Object.entries(uniforms)){
  for(const role of roles){
    // The operator specifically flies an expendable attack drone.
    if(role==='operator' && !['cn','us','ru'].includes(country))continue;
    const key=country==='cn'?role:role+'_'+country;
    infantry[key]={country,role,label,pattern,rifle};
  }
}
export const roleOf=k=>infantry[k]?.role || k;
export const savedKey=(k,nation)=>nation && roles.includes(k) && nation!=='cn'?k+'_'+nation:k;
export const crewRole=u=>u.pilot?'operator':u.mort?'mortar':u.sam?'sam':u.snipe?'sniper':'squad';
