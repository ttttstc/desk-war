// One array buffer per vehicle. Delta columns wrap at their native integer
// width, preserving every quantized vertex and triangle. No base64 copies.
export function unpackVehicle(data) {
  const view = new DataView(data);
  if (view.getUint32(0) !== 0x44575631) throw new Error('无法识别装备模型格式');
  const length = view.getUint32(4,true);
  const model = JSON.parse(new TextDecoder().decode(new Uint8Array(data,8,length)));
  let offset = 8 + length;
  function take(Type,count,stride) {
    const column = new Type(data,offset,count);
    offset += column.byteLength;
    if (stride) for (let i=stride;i<count;i++) column[i]+=column[i-stride];
    return column;
  }
  for (const key of ['hull','turret','gun']) {
    const p=model.parts[key];
    p.p=take(Int16Array,p.n*3,3);
    p.nr=take(Int8Array,p.n*4,0);
    p.uv=take(Uint16Array,p.n*2,2);
    p.i=take(Uint16Array,p.tris*3,1);
  }
  if (offset!==data.byteLength) throw new Error('装备模型数据长度异常');
  return model;
}
