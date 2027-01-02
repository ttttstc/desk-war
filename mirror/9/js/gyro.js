// Tilt control. An aircraft is steered by holding the phone like a yoke:
// turn it to bank, bring its upper edge nearer to climb. Everything else is
// aimed by turning the phone. The pose in hand when it starts is neutral.
const rad=Math.PI/180, cap=(v,m)=>Math.max(-m,Math.min(m,v));
export const supported=()=>typeof DeviceOrientationEvent!=='undefined' && navigator.maxTouchPoints>0;

export function gyro() {
  let on=false, seen=0, zero=null, now=null, last=null, yaw=0, pitch=0, bank=0, climb=0;
  function read(e) {
    if(e.beta==null || e.gamma==null)return;
    seen=performance.now();
    const a=(e.alpha||0)*rad,b=e.beta*rad,g=e.gamma*rad;
    const ca=Math.cos(a),sa=Math.sin(a),cb=Math.cos(b),sb=Math.sin(b),cg=Math.cos(g),sg=Math.sin(g);
    // Rows: east, north and up, written in the axes of the phone.
    const R=[ca*cg-sa*sb*sg,-sa*cb,ca*sg+sa*sb*cg, sa*cg+ca*sb*sg,ca*cb,sa*sg-ca*sb*cg, -cb*sg,sb,cb*cg];
    const t=(screen.orientation?.angle ?? window.orientation ?? 0)*rad,c=Math.cos(t),s=Math.sin(t);
    const across=(x,y)=>c*x-s*y, along=(x,y)=>s*x+c*y;
    const ux=across(R[6],R[7]),uy=along(R[6],R[7]),uz=R[8];
    const pose=[Math.asin(cap(-ux,1)),Math.atan2(uz,uy)];
    now=now?now.map((v,i)=>v+Math.atan2(Math.sin(pose[i]-v),Math.cos(pose[i]-v))*.18):pose;
    zero||=now.slice();
    if(last) {
      const d=(i,j)=>last[i]*R[j]+last[i+3]*R[j+3]+last[i+6]*R[j+6];
      const w=[(d(2,1)-d(1,2))/2,(d(0,2)-d(2,0))/2,(d(1,0)-d(0,1))/2];
      // A jump is a sensor reset or a turned screen, not a hand.
      if(Math.hypot(...w)<.4) {
        yaw-=w[0]*R[6]+w[1]*R[7]+w[2]*R[8];
        pitch+=across(w[0],w[1]);
      }
    }
    last=R;
  }
  const reset=()=>{zero=now=last=null;yaw=pitch=bank=climb=0;};
  screen.orientation?.addEventListener?.('change',reset);
  const shape=(v,dead,full)=>Math.sign(v)*Math.pow(cap(Math.max(0,Math.abs(v)-dead)/(full-dead),1),1.25);
  return {
    get on(){return on;},
    /** false when the phone delivers nothing */
    get alive(){return performance.now()-seen<900;},
    /** Must be called from a tap: some phones ask for permission. */
    async start() {
      try {
        const ask=DeviceOrientationEvent.requestPermission;
        if(ask && await ask.call(DeviceOrientationEvent)==='denied')return false;
      } catch {return false;}
      if(!on)window.addEventListener('deviceorientation',read);
      on=true;reset();return true;
    },
    stop() {on=false;window.removeEventListener('deviceorientation',read);reset();},
    centre:reset,
    /** bank and climb, each -1..1 */
    yoke() {
      if(!on || !now || !zero || performance.now()-seen>350)return [0,0];
      const turn=v=>Math.atan2(Math.sin(v),Math.cos(v));
      bank=shape(turn(now[0]-zero[0]),4.5*rad,38*rad);
      climb=shape(turn(zero[1]-now[1]),5*rad,34*rad);
      return [bank,climb];
    },
    /** the turn of the phone since the last call, in radians */
    turn() {const r=[yaw,pitch];yaw=pitch=0;return on?r:[0,0];}
  };
}
