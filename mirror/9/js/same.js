// Mathematics that gives the same number on every phone. The built-in sin, cos, atan2, exp, hypot and powers may differ in the last digit from one browser to another,
// and in a fight that two phones compute apart such a digit grows into another battle. Here is only + - x / sqrt floor, and those are exact everywhere.
const PI = 3.141592653589793, T = 6.283185307179586, L2 = .6931471805599453;
const s0 = x => { const q = x * x; return x * (1 + q * (-1 / 6 + q * (1 / 120 + q * (-1 / 5040 + q * (1 / 362880 + q * (-1 / 39916800 + q * (1 / 6227020800 - q / 1307674368000))))))); };
export const sin = x => { x -= Math.floor(x / T + .5) * T; if (x > PI / 2) x = PI - x; else if (x < -PI / 2) x = -PI - x; return s0(x); }, cos = x => sin(x + PI / 2), tan = x => sin(x) / cos(x);
export const atan = x => { const n = x < 0; if (n) x = -x; const big = x > 1; if (big) x = 1 / x; for (let i = 0; i < 2; i++) x = x / (1 + Math.sqrt(1 + x * x)); const q = x * x; let a = 0; for (let k = 17; k > 0; k -= 2) a = ((k - 1) / 2 % 2 ? -1 : 1) / k + q * a; a = 4 * x * a; if (big) a = PI / 2 - a; return n ? -a : a; };
export const atan2 = (y, x) => x > 0 ? atan(y / x) : x < 0 ? y >= 0 ? atan(y / x) + PI : atan(y / x) - PI : y > 0 ? PI / 2 : y < 0 ? -PI / 2 : 0;
export const exp = x => { if (x < -700) return 0; const k = Math.floor(x / L2 + .5), r = x - k * L2; let a = 1; for (let i = 14; i > 0; i--) a = 1 + r / i * a; for (let i = 0; i < Math.abs(k); i++) a = k > 0 ? a * 2 : a / 2; return a; };
export const log = x => { if (x <= 0) return -Infinity; let k = 0; while (x > 1.5) { x /= 2; k++; } while (x < .75) { x *= 2; k--; } const y = (x - 1) / (x + 1), q = y * y; let a = 0; for (let i = 31; i > 0; i -= 2) a = 1 / i + q * a; return 2 * y * a + k * L2; };
export const pow = (a, b) => a === 0 ? 0 : exp(b * log(a)), hypot = (a, b, c = 0) => Math.sqrt(a * a + b * b + c * c);
