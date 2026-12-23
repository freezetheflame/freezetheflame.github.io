'use strict';
/* Crouzeix 实验室 —— 数学核心
 * 复数用 [re, im] 表示；矩阵是二维数组。
 * 全部算法自包含，无外部依赖。 */

// ───────────── 复数 ─────────────
const cadd = (a, b) => [a[0] + b[0], a[1] + b[1]];
const csub = (a, b) => [a[0] - b[0], a[1] - b[1]];
const cmul = (a, b) => [a[0] * b[0] - a[1] * b[1], a[0] * b[1] + a[1] * b[0]];
const cconj = a => [a[0], -a[1]];
const cscale = (a, s) => [a[0] * s, a[1] * s];
const cabs = a => Math.hypot(a[0], a[1]);
const cdiv = (a, b) => {
  const d = b[0] * b[0] + b[1] * b[1];
  return [(a[0] * b[0] + a[1] * b[1]) / d, (a[1] * b[0] - a[0] * b[1]) / d];
};
const cexp = a => { const e = Math.exp(a[0]); return [e * Math.cos(a[1]), e * Math.sin(a[1])]; };

// ───────────── 矩阵 ─────────────
const zeros = (n, m) => Array.from({ length: n }, () => Array.from({ length: m }, () => [0, 0]));
const cloneMat = A => A.map(r => r.map(c => [c[0], c[1]]));
const mid = n => { const I = zeros(n, n); for (let i = 0; i < n; i++) I[i][i] = [1, 0]; return I; };

function mmul(A, B) {
  const n = A.length, p = A[0].length, m = B[0].length, C = zeros(n, m);
  for (let i = 0; i < n; i++) for (let k = 0; k < p; k++) {
    const a = A[i][k];
    if (a[0] === 0 && a[1] === 0) continue;
    for (let j = 0; j < m; j++) C[i][j] = cadd(C[i][j], cmul(a, B[k][j]));
  }
  return C;
}
const madd = (A, B) => A.map((r, i) => r.map((c, j) => cadd(c, B[i][j])));
const msub = (A, B) => A.map((r, i) => r.map((c, j) => csub(c, B[i][j])));
const mscale = (A, s) => A.map(r => r.map(c => cscale(c, s)));
const mdag = A => {
  const n = A.length, m = A[0].length, C = zeros(m, n);
  for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) C[j][i] = cconj(A[i][j]);
  return C;
};
function mvec(A, v) {
  return A.map(r => { let s = [0, 0]; for (let j = 0; j < r.length; j++) s = cadd(s, cmul(r[j], v[j])); return s; });
}
function mpow(A, k) { let R = mid(A.length); for (let i = 0; i < k; i++) R = mmul(R, A); return R; }
function mnormF(A) { let s = 0; for (const r of A) for (const c of r) s += c[0] * c[0] + c[1] * c[1]; return Math.sqrt(s); }
const vnorm = v => Math.sqrt(v.reduce((s, c) => s + c[0] * c[0] + c[1] * c[1], 0));
const cdot = (a, b) => { let s = [0, 0]; for (let i = 0; i < a.length; i++) s = cadd(s, cmul(cconj(a[i]), b[i])); return s; };
function qform(A, v) { return cdot(v, mvec(A, v)); }

// 复线性方程组：列主元高斯消元
function csolve(A, b) {
  const n = A.length, M = cloneMat(A), x = b.map(c => [c[0], c[1]]);
  for (let k = 0; k < n; k++) {
    let piv = k, best = cabs(M[k][k]);
    for (let i = k + 1; i < n; i++) { const v = cabs(M[i][k]); if (v > best) { best = v; piv = i; } }
    if (best < 1e-300) return null;
    if (piv !== k) { [M[k], M[piv]] = [M[piv], M[k]]; [x[k], x[piv]] = [x[piv], x[k]]; }
    for (let i = k + 1; i < n; i++) {
      const f = cdiv(M[i][k], M[k][k]);
      if (f[0] === 0 && f[1] === 0) continue;
      for (let j = k; j < n; j++) M[i][j] = csub(M[i][j], cmul(f, M[k][j]));
      x[i] = csub(x[i], cmul(f, x[k]));
    }
  }
  for (let i = n - 1; i >= 0; i--) {
    let s = x[i];
    for (let j = i + 1; j < n; j++) s = csub(s, cmul(M[i][j], x[j]));
    x[i] = cdiv(s, M[i][i]);
  }
  return x;
}

// ───────────── 实对称 Jacobi 特征分解 ─────────────
function jacobiReal(S) {
  const n = S.length, A = S.map(r => r.slice());
  const V = Array.from({ length: n }, (_, i) => Array.from({ length: n }, (_, j) => (i === j ? 1 : 0)));
  const scale = Math.max(1, Math.sqrt(A.reduce((s, r) => s + r.reduce((t, x) => t + x * x, 0), 0)));
  for (let sweep = 0; sweep < 200; sweep++) {
    let off = 0;
    for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) off += A[i][j] * A[i][j];
    if (Math.sqrt(off) < 1e-15 * scale) break;
    for (let p = 0; p < n - 1; p++) for (let q = p + 1; q < n; q++) {
      const apq = A[p][q];
      if (Math.abs(apq) < 1e-300) continue;
      const theta = (A[q][q] - A[p][p]) / (2 * apq);
      const t = (theta >= 0 ? 1 : -1) / (Math.abs(theta) + Math.sqrt(theta * theta + 1));
      const c = 1 / Math.sqrt(t * t + 1), s = t * c;
      for (let k = 0; k < n; k++) { const x = A[k][p], y = A[k][q]; A[k][p] = c * x - s * y; A[k][q] = s * x + c * y; }
      for (let k = 0; k < n; k++) { const x = A[p][k], y = A[q][k]; A[p][k] = c * x - s * y; A[q][k] = s * x + c * y; }
      for (let k = 0; k < n; k++) { const x = V[k][p], y = V[k][q]; V[k][p] = c * x - s * y; V[k][q] = s * x + c * y; }
    }
  }
  return { vals: A.map((r, i) => r[i]), vecs: V };   // vecs[k][j]：第 j 个特征向量的第 k 个分量
}

// Hermitian 矩阵的最大特征对（实嵌入 2n×2n 后做 Jacobi）
function hermMaxEig(H) {
  const n = H.length, N = 2 * n;
  const S = Array.from({ length: N }, () => new Array(N).fill(0));
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
    const re = H[i][j][0], im = H[i][j][1];
    S[i][j] = re; S[i][j + n] = -im; S[i + n][j] = im; S[i + n][j + n] = re;
  }
  const { vals, vecs } = jacobiReal(S);
  let idx = 0;
  for (let i = 1; i < N; i++) if (vals[i] > vals[idx]) idx = i;
  const v = [];
  for (let i = 0; i < n; i++) v.push([vecs[i][idx], vecs[i + n][idx]]);
  const s = vnorm(v) || 1;
  return { val: vals[idx], vec: v.map(c => cscale(c, 1 / s)) };
}

// 算子范数（最大奇异值）
function mnorm2(A) {
  return Math.sqrt(Math.max(0, hermMaxEig(mmul(mdag(A), A)).val));
}

// ───────────── 数值域边界（Johnson 算法）─────────────
// 对每个方向 θ，取 H(θ)=Re(e^{-iθ}A) 的最大特征向量 v，边界点为 v*Av。
function nrBoundary(A, M = 240) {
  const n = A.length, Ad = mdag(A), pts = [];
  for (let k = 0; k < M; k++) {
    const th = 2 * Math.PI * k / M, e = [Math.cos(th), -Math.sin(th)], ec = cconj(e);
    const H = zeros(n, n);
    for (let i = 0; i < n; i++) for (let j = 0; j < n; j++)
      H[i][j] = cscale(cadd(cmul(e, A[i][j]), cmul(ec, Ad[i][j])), 0.5);
    pts.push(qform(A, hermMaxEig(H).vec));
  }
  return pts;
}

// ───────────── 特征值（Faddeev–LeVerrier + Durand–Kerner）─────────────
function polyEvalComplex(coef, z) {   // coef[k] 是 z^k 的系数
  let s = [0, 0];
  for (let k = coef.length - 1; k >= 0; k--) s = cadd(cmul(s, z), coef[k]);
  return s;
}
function polyRoots(coef) {
  const n = coef.length - 1;
  if (n === 0) return [];
  if (n === 1) return [cdiv(cscale(coef[0], -1), coef[1])];
  const lead = coef[n], c = coef.map(x => cdiv(x, lead));
  const roots = [];
  let z = [1, 0];
  for (let i = 0; i < n; i++) { roots.push(cmul(z, [0.4, 0.9])); z = cmul(z, [0.4, 0.9]); }
  for (let it = 0; it < 500; it++) {
    let md = 0;
    for (let i = 0; i < n; i++) {
      const p = polyEvalComplex(c, roots[i]);
      let den = [1, 0];
      for (let j = 0; j < n; j++) if (j !== i) den = cmul(den, csub(roots[i], roots[j]));
      const d = cdiv(p, den);
      roots[i] = csub(roots[i], d);
      md = Math.max(md, cabs(d));
    }
    if (md < 1e-15) break;
  }
  // Newton 抛光：p'(z) 的 z^j 系数是 (j+1)·c[j+1]
  const dc = new Array(n).fill(null).map((_, j) => cscale(c[j + 1], j + 1));
  for (let it = 0; it < 20; it++)
    for (let i = 0; i < n; i++) {
      const d = polyEvalComplex(dc, roots[i]);
      if (cabs(d) < 1e-300) continue;
      const cand = csub(roots[i], cdiv(polyEvalComplex(c, roots[i]), d));
      if (cabs(polyEvalComplex(c, cand)) <= cabs(polyEvalComplex(c, roots[i]))) roots[i] = cand;
    }
  return roots;
}
function eigenvalues(A) {
  const n = A.length, nrm = mnormF(A) || 1, B = mscale(A, 1 / nrm);
  const coef = new Array(n + 1).fill(null).map(() => [0, 0]);
  coef[n] = [1, 0];
  let Bk = zeros(n, n);
  for (let k = 1; k <= n; k++) {
    const T = cloneMat(Bk), cprev = k === 1 ? [1, 0] : coef[n - k + 1];
    for (let i = 0; i < n; i++) T[i][i] = cadd(T[i][i], cprev);
    Bk = mmul(B, T);
    let tr = [0, 0];
    for (let i = 0; i < n; i++) tr = cadd(tr, Bk[i][i]);
    coef[n - k] = cscale(tr, -1 / k);
  }
  return polyRoots(coef).map(z => cscale(z, nrm));
}

// ───────────── 多项式 / 全纯函数在矩阵上的取值 ─────────────
function polyAtMatrix(coef, A) {     // P(A) = Σ coef[k] A^k，Horner 法
  const n = A.length, d = coef.length - 1;
  let R = zeros(n, n);
  for (let i = 0; i < n; i++) R[i][i] = coef[d];
  for (let k = d - 1; k >= 0; k--) {
    R = mmul(R, A);
    for (let i = 0; i < n; i++) R[i][i] = cadd(R[i][i], coef[k]);
  }
  return R;
}
function expAtMatrix(A, terms = 40) {
  const n = A.length; let R = zeros(n, n), T = mid(n);
  for (let k = 0; k < terms; k++) {
    R = madd(R, mscale(T, 1 / factorial(k)));
    T = mmul(T, A);
    if (mnormF(T) < 1e-300) break;
  }
  return R;
}
function factorial(k) { let r = 1; for (let i = 2; i <= k; i++) r *= i; return r; }
function minv(A) {
  const n = A.length, R = zeros(n, n);
  for (let j = 0; j < n; j++) {
    const e = new Array(n).fill([0, 0]); e[j] = [1, 0];
    const x = csolve(A, e);
    if (!x) return null;
    for (let i = 0; i < n; i++) R[i][j] = x[i];
  }
  return R;
}
function resolventAtMatrix(A, z) {   // (zI − A)^{-1}
  const n = A.length, M = zeros(n, n);
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) M[i][j] = cscale(A[i][j], -1);
  for (let i = 0; i < n; i++) M[i][i] = cadd(M[i][i], z);
  return minv(M);
}

// ───────────── 极小极大逼近（Lawson 迭代）─────────────
// 求 min over c of max_j |1 + Σ_{i=1..k} c_i z_j^i|
function chebMinimax(points, k, iters = 300) {
  const M = points.length;
  if (k === 0 || M === 0) return { value: 1, coeffs: [] };
  const U = points.map(z => { const u = []; let p = [1, 0]; for (let i = 1; i <= k; i++) { p = cmul(p, z); u.push(p); } return u; });
  const w = new Array(M).fill(1 / M);
  let best = null, bestVal = Infinity;
  for (let it = 0; it < iters; it++) {
    const G = zeros(k, k), b = new Array(k).fill([0, 0]);
    for (let j = 0; j < M; j++) {
      const uj = U[j], wj = w[j];
      for (let a = 0; a < k; a++) {
        b[a] = cadd(b[a], cscale(uj[a], wj));
        for (let c = 0; c < k; c++) G[a][c] = cadd(G[a][c], cscale(cmul(cconj(uj[a]), uj[c]), wj));
      }
    }
    for (let a = 0; a < k; a++) G[a][a] = cadd(G[a][a], [1e-14, 0]);   // 正则化，防止奇异
    const c = csolve(G, b.map(x => cscale(cconj(x), -1)));
    if (!c) break;
    const vals = new Array(M); let mx = 0;
    for (let j = 0; j < M; j++) {
      let s = [1, 0];
      for (let a = 0; a < k; a++) s = cadd(s, cmul(U[j][a], c[a]));
      vals[j] = cabs(s); if (vals[j] > mx) mx = vals[j];
    }
    if (mx < bestVal) { bestVal = mx; best = c.slice(); }
    let tot = 0;
    for (let j = 0; j < M; j++) { w[j] *= vals[j]; tot += w[j]; }
    if (!(tot > 0)) break;
    for (let j = 0; j < M; j++) w[j] /= tot;
  }
  return { value: bestVal, coeffs: best || [] };
}

// 数值域上 |p| 的最大值：|p| 是次调和的，紧凸集上的最大值取在边界
function maxOnBoundary(coef, boundary) {
  let mx = 0;
  for (const z of boundary) mx = Math.max(mx, cabs(polyEvalComplex(coef, z)));
  return mx;
}

// ───────────── 最小二乘（Householder QR）─────────────
// 返回 min_y ‖b − A y‖₂ 以及最小范数解 y；A 秩亏时 y 取 0。
function lsq(A, b) {
  const m = A.length, k = A[0].length;
  const R = A.map(r => r.map(c => [c[0], c[1]])), rhs = b.map(c => [c[0], c[1]]);
  for (let j = 0; j < k && j < m; j++) {
    let nx = 0;
    for (let i = j; i < m; i++) nx += R[i][j][0] ** 2 + R[i][j][1] ** 2;
    nx = Math.sqrt(nx);
    if (nx < 1e-300) continue;
    const x0 = R[j][j], ax0 = cabs(x0);
    const alpha = ax0 > 0 ? [-nx * x0[0] / ax0, -nx * x0[1] / ax0] : [-nx, 0];
    const v = [];
    for (let i = j; i < m; i++) v.push(i === j ? csub(R[i][j], alpha) : [R[i][j][0], R[i][j][1]]);
    const nv = Math.sqrt(v.reduce((s, c) => s + c[0] * c[0] + c[1] * c[1], 0));
    if (nv < 1e-300) continue;
    for (let i = 0; i < v.length; i++) v[i] = cscale(v[i], 1 / nv);
    for (let col = j; col < k; col++) {
      let s = [0, 0];
      for (let i = j; i < m; i++) s = cadd(s, cmul(cconj(v[i - j]), R[i][col]));
      s = cscale(s, 2);
      for (let i = j; i < m; i++) R[i][col] = csub(R[i][col], cmul(s, v[i - j]));
    }
    let s = [0, 0];
    for (let i = j; i < m; i++) s = cadd(s, cmul(cconj(v[i - j]), rhs[i]));
    s = cscale(s, 2);
    for (let i = j; i < m; i++) rhs[i] = csub(rhs[i], cmul(s, v[i - j]));
  }
  let res = 0;
  for (let i = 0; i < m; i++) {
    // R[i][i] = 0 的行无法被 y 消掉，其右端分量必须计入残差
    const alive = i < k && cabs(R[i][i]) > 1e-300;
    if (!alive) res += rhs[i][0] * rhs[i][0] + rhs[i][1] * rhs[i][1];
  }
  res = Math.sqrt(res);
  const y = new Array(k).fill([0, 0]);
  for (let i = k - 1; i >= 0; i--) {
    let s = rhs[i];
    for (let j = i + 1; j < k; j++) s = csub(s, cmul(R[i][j], y[j]));
    const d = R[i][i];
    y[i] = cabs(d) > 1e-300 ? cdiv(s, d) : [0, 0];
  }
  return { y, res };
}

// ───────────── GMRES ─────────────
function gmres(A, b, kmax) {
  const n = A.length, beta = vnorm(b);
  if (beta === 0) return { res: [0], x: b.map(() => [0, 0]), steps: 0 };
  const V = [b.map(c => cscale(c, 1 / beta))];
  const H = zeros(kmax + 1, kmax);
  const res = [beta];
  let steps = 0, x = new Array(n).fill([0, 0]);
  for (let j = 0; j < kmax; j++) {
    let w = mvec(A, V[j]);
    for (let pass = 0; pass < 2; pass++)               // 两次 MGS，保证正交性
      for (let i = 0; i <= j; i++) {
        const h = cdot(V[i], w);
        H[i][j] = cadd(H[i][j], h);
        w = w.map((c, t) => csub(c, cmul(h, V[i][t])));
      }
    const hn = vnorm(w);
    H[j + 1][j] = [hn, 0];
    steps = j + 1;
    // 最小二乘：min_y ‖βe₁ − H_{j+1,j} y‖
    const Hsub = [];
    for (let i = 0; i <= j + 1; i++) Hsub.push(H[i].slice(0, j + 1));
    const rhs = Array.from({ length: j + 2 }, (_, i) => (i === 0 ? [beta, 0] : [0, 0]));
    const { y, res: r } = lsq(Hsub, rhs);
    res.push(r);
    x = new Array(n).fill([0, 0]);
    for (let t = 0; t <= j; t++) x = x.map((c, i) => cadd(c, cmul(y[t], V[t][i])));
    if (hn < 1e-13 * beta) break;                     // Krylov 空间不变，精确终止
    V.push(w.map(c => cscale(c, 1 / hn)));
  }
  return { res, x, steps };
}

// ───────────── Crouzeix 比值 ─────────────
// ρ(P) = ‖P[A]‖ / max_{z∈W(A)}‖P(z)‖，定理保证 ρ ≤ 2
function crouzeixRatio(coef, A, boundary) {
  const PA = polyAtMatrix(coef, A);
  const num = mnorm2(PA), den = maxOnBoundary(coef, boundary);
  return { ratio: den > 0 ? num / den : Infinity, num, den };
}

// ───────────── 幂迭代求最大奇异值（大批量内层循环用）─────────────
function mnorm2fast(A, iters = 300) {
  const n = A.length;
  if (n <= 3) return mnorm2(A);
  const G = mmul(mdag(A), A);
  let s = 987654321;
  const rnd = () => { s = (s * 1103515245 + 12345) & 0x7fffffff; return s / 0x7fffffff * 2 - 1; };
  let v = Array.from({ length: n }, () => { const c = [rnd(), rnd()]; return cscale(c, 1 / (cabs(c) || 1)); });
  for (let it = 0; it < iters; it++) {
    const w = mvec(G, v), nw = vnorm(w);
    if (nw < 1e-300) return 0;
    v = w.map(c => cscale(c, 1 / nw));
  }
  const Gv = mvec(G, v);
  return Math.sqrt(Math.max(0, cdot(v, Gv)[0]));
}

// ───────────── 矩阵值多项式（"完全" Crouzeix 不等式）─────────────
// P(z) = Σ_k B_k z^k，B_k ∈ M_m；P[A] = Σ_k B_k ⊗ A^k ∈ M_{mn}
function polyAtMatrixMV(B, A) {
  const m = B[0].length, n = A.length, d = B.length - 1;
  const pows = [mid(n)];
  for (let k = 1; k <= d; k++) pows.push(mmul(pows[k - 1], A));
  const R = zeros(m * n, m * n);
  for (let i = 0; i < m; i++) for (let j = 0; j < m; j++) {
    for (let a = 0; a < n; a++) for (let b = 0; b < n; b++) {
      let s = [0, 0];
      for (let k = 0; k <= d; k++) {
        const c = B[k][i][j];
        if (c[0] === 0 && c[1] === 0) continue;
        s = cadd(s, cmul(c, pows[k][a][b]));
      }
      R[i * n + a][j * n + b] = s;
    }
  }
  return R;
}
function polyAtMatrixMVeval(B, z) {   // P(z) ∈ M_m
  const m = B[0].length, d = B.length - 1;
  let P = B[d].map(r => r.map(c => [c[0], c[1]]));
  for (let k = d - 1; k >= 0; k--) {
    P = P.map(r => r.map(c => cmul(c, z)));
    for (let i = 0; i < m; i++) for (let j = 0; j < m; j++) P[i][j] = cadd(P[i][j], B[k][i][j]);
  }
  return P;
}
function maxOnBoundaryMV(B, boundary) {
  let mx = 0;
  for (const z of boundary) mx = Math.max(mx, mnorm2fast(polyAtMatrixMVeval(B, z)));
  return mx;
}
function crouzeixRatioMV(B, A, boundary) {
  const num = mnorm2(polyAtMatrixMV(B, A)), den = maxOnBoundaryMV(B, boundary);
  return { ratio: den > 0 ? num / den : Infinity, num, den };
}

// ───────────── 极值多项式搜索 ─────────────
// ρ(c) = ‖P_c[A]‖ / max_{W(A)}|P_c|，两个齐次函数之比，对 c 的缩放不变。
// 直接对 ρ 做梯度上升：∇‖P[A]‖ 由最大奇异对给出，∇max|P| 由取到最大值的边界点给出。
// ρ 不是凸函数，所以用多起点（随机 + 单项式 z^k）取最好的。
function worstPolynomialFrom(A, boundary, deg, coef, iters, eta0) {
  const n = A.length;
  const pows = [mid(n)];
  for (let k = 1; k <= deg; k++) pows.push(mmul(pows[k - 1], A));
  coef = coef.map(c => [c[0], c[1]]);
  let best = { ratio: 0, coef: coef.slice() };
  for (let it = 0; it < iters; it++) {
    let den = 0, z0 = null;
    for (const z of boundary) {
      const v = cabs(polyEvalComplex(coef, z));
      if (v > den) { den = v; z0 = z; }
    }
    if (!(den > 1e-300)) break;
    const PA = polyAtMatrix(coef, A);
    const { vec: x } = hermMaxEig(mmul(mdag(PA), PA));
    const PAx = mvec(PA, x), num = vnorm(PAx);
    if (!(num > 1e-300)) break;
    const rho = num / den;
    if (rho > best.ratio) best = { ratio: rho, coef: coef.map(c => cscale(c, 1 / den)) };
    const y = PAx.map(c => cscale(c, 1 / num));
    const sP = polyEvalComplex(coef, z0);
    const zk = []; let p = [1, 0];
    for (let k = 0; k <= deg; k++) { zk.push(p); p = cmul(p, z0); }
    const d = coef.map((_, k) => {
      let g = [0, 0];                                   // g_k = y* A^k x
      for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) g = cadd(g, cmul(cmul(cconj(y[i]), pows[k][i][j]), x[j]));
      const h = cscale(cmul(sP, cconj(zk[k])), 1 / den);   // ∇max|P| 的方向
      return csub(cconj(g), cscale(h, rho));
    });
    const dn = Math.sqrt(d.reduce((t, c) => t + c[0] * c[0] + c[1] * c[1], 0)) || 1;
    const eta = eta0 / Math.sqrt(it + 1);
    coef = coef.map((c, k) => cadd(c, cscale(d[k], eta / dn)));
  }
  return best;
}
function worstPolynomial(A, boundary, deg, iters = 500, seeds = 3) {
  const starts = [];
  for (let k = 1; k <= deg; k++) starts.push(Array.from({ length: deg + 1 }, (_, j) => (j === k ? [1, 0] : [0, 0])));
  for (let t = 0; t < seeds; t++) {
    let s = (t + 1) * 7919;
    const rnd = () => { s = (s * 1103515245 + 12345) & 0x7fffffff; return s / 0x7fffffff * 2 - 1; };
    starts.push(Array.from({ length: deg + 1 }, () => [rnd(), rnd()]));
  }
  let best = { ratio: 0, coef: [] };
  for (const c0 of starts) {
    const r = worstPolynomialFrom(A, boundary, deg, c0, iters, 1);
    if (r.ratio > best.ratio) best = r;
  }
  return best;
}

if (typeof module !== 'undefined') module.exports = {
  cadd, csub, cmul, cconj, cscale, cabs, cdiv, cexp, zeros, cloneMat, mid, mmul, madd, msub, mscale, mdag,
  mvec, mpow, mnormF, vnorm, cdot, qform, csolve, jacobiReal, hermMaxEig, mnorm2, nrBoundary,
  polyEvalComplex, polyRoots, eigenvalues, polyAtMatrix, expAtMatrix, minv, resolventAtMatrix,
  chebMinimax, maxOnBoundary, lsq, gmres, crouzeixRatio, mnorm2fast,
  polyAtMatrixMV, polyAtMatrixMVeval, maxOnBoundaryMV, crouzeixRatioMV, worstPolynomialFrom, worstPolynomial
};
