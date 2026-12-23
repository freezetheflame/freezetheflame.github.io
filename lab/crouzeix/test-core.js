'use strict';
const K = require('./core.js');
const { zeros, mid, mmul, madd, msub, mscale, mdag, mvec, mnorm2, mnormF, nrBoundary, eigenvalues,
        polyAtMatrix, chebMinimax, gmres, crouzeixRatio, cabs, cadd, csub, cmul, cscale,
        maxOnBoundary, hermMaxEig, jacobiReal, expAtMatrix, resolventAtMatrix, csolve,
        worstPolynomial, crouzeixRatioMV, mnorm2fast } = K;

let fails = 0;
const ok = (name, cond, extra = '') => {
  console.log(`${cond ? '  ok ' : 'FAIL '} ${name} ${extra}`);
  if (!cond) fails++;
};
const near = (a, b, tol = 1e-8) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

const fromRe = rows => rows.map(r => r.map(x => [x, 0]));
const mat = rows => rows.map(r => r.map(x => (Array.isArray(x) ? x : [x, 0])));

// 1. Jacobi
{
  const S = [[4, 1, 2], [1, 3, 0], [2, 0, 5]];
  const { vals, vecs } = jacobiReal(S);
  const sorted = vals.slice().sort((a, b) => a - b);
  // 特征值应满足 trace 与 det
  const tr = vals.reduce((a, b) => a + b, 0);
  ok('jacobi trace', near(tr, 12, 1e-10), `tr=${tr}`);
  // 验证 S v = λ v
  let maxerr = 0;
  for (let j = 0; j < 3; j++) {
    const v = [0, 1, 2].map(i => vecs[i][j]);
    const Sv = S.map(r => r.reduce((s, x, i) => s + x * v[i], 0));
    maxerr = Math.max(maxerr, ...Sv.map((x, i) => Math.abs(x - vals[j] * v[i])));
  }
  ok('jacobi eigenpairs', maxerr < 1e-10, `err=${maxerr.toExponential(2)}`);
}

// 2. Hermitian 最大特征对
{
  const H = mat([[[2, 0], [1, 1]], [[1, -1], [3, 0]]]);   // Hermitian
  const { val, vec } = hermMaxEig(H);
  const Hv = mvec(H, vec);
  const err = Math.max(...Hv.map((c, i) => cabs(csub(c, cscale(vec[i], val)))));
  ok('hermMaxEig eigenpair', err < 1e-10, `λ=${val.toFixed(6)} err=${err.toExponential(2)}`);
}

// 3. 算子范数
{
  const A = fromRe([[0, 2], [0, 0]]);
  ok('mnorm2 nilpotent', near(mnorm2(A), 2, 1e-10), `‖A‖=${mnorm2(A)}`);
  const B = fromRe([[3, 0], [0, -4]]);
  ok('mnorm2 diagonal', near(mnorm2(B), 4, 1e-10));
}

// 4. 数值域：幂零 2×2 应为单位圆盘
{
  const A = fromRe([[0, 2], [0, 0]]);
  const b = nrBoundary(A, 240);
  const rs = b.map(cabs);
  const mn = Math.min(...rs), mx = Math.max(...rs);
  ok('NR nilpotent = unit disk', near(mn, 1, 1e-9) && near(mx, 1, 1e-9), `r∈[${mn.toFixed(10)}, ${mx.toFixed(10)}]`);
}

// 5. 数值域：正规对角矩阵应为谱的凸包
{
  const A = mat([[1, 0], [0, [0, 1]]]);   // 对角 1, i
  const b = nrBoundary(A, 360);
  // 支撑函数应等于 max(cosθ, sinθ) 之类；检查所有点落在三角形边上
  let inside = true;
  for (const z of b) {
    const re = z[0], im = z[1];
    if (re < -1e-9 || im < -1e-9 || re + im > 1 + 1e-9) inside = false;
  }
  ok('NR normal = convex hull of spectrum', inside);
}

// 6. 数值域：非正规 2×2 应为椭圆（中心 tr/2，长短轴正确）
{
  const A = fromRe([[1, 3], [0, 2]]);
  const b = nrBoundary(A, 360);
  const cx = b.reduce((s, z) => s + z[0], 0) / b.length;
  ok('NR ellipse center = tr/2', near(cx, 1.5, 1e-6), `center=${cx}`);
  // 椭圆：到两焦点的距离之和为常数
  const eigs = eigenvalues(A);
  const dsum = b.map(z => cabs(csub(z, eigs[0])) + cabs(csub(z, eigs[1])));
  const mn = Math.min(...dsum), mx = Math.max(...dsum);
  ok('NR ellipse focal sum constant', near(mn, mx, 1e-6), `[${mn.toFixed(8)}, ${mx.toFixed(8)}]`);
}

// 7. 特征值
{
  const A = fromRe([[1, 2], [3, 4]]);
  const e = eigenvalues(A).map(cabs).sort((a, b) => a - b);
  ok('eigenvalues 2x2', near(e[0], 0.3722813232690143, 1e-9) && near(e[1], 5.372281323269014, 1e-9), e.join(', '));
  const T = fromRe([[2, 5, 1], [0, 3, 7], [0, 0, -1]]);
  const et = eigenvalues(T).map(z => z[0]).sort((a, b) => a - b);
  ok('eigenvalues triangular', near(et[0], -1, 1e-9) && near(et[1], 2, 1e-9) && near(et[2], 3, 1e-9), et.join(', '));
  const R = fromRe([[0, -1], [1, 0]]);   // 旋转矩阵，特征值 ±i
  const er = eigenvalues(R);
  ok('eigenvalues rotation ±i', er.every(z => near(cabs(z), 1, 1e-9)) && er.some(z => z[1] > 0.99) && er.some(z => z[1] < -0.99), JSON.stringify(er));
}

// 8. 矩阵多项式
{
  const A = fromRe([[0, 1], [0, 0]]);
  ok('P(A)=A^2 for nilpotent', mnorm2(polyAtMatrix([[0, 0], [0, 0], [1, 0]], A)) < 1e-12);
  const B = fromRe([[2, 0], [0, 3]]);
  const PB = polyAtMatrix([[1, 0], [0, 0], [1, 0]], B);   // 1 + z^2
  const chk = madd(PB, mscale(fromRe([[5, 0], [0, 10]]), -1));
  ok('P(A)=I+A^2 exact', mnormF(chk) < 1e-12, `err=${mnormF(chk).toExponential(2)}`);
}

// 9. Crouzeix 比值：sharp 例子应恰为 2
{
  const A = fromRe([[0, 2], [0, 0]]);
  const bd = nrBoundary(A, 720);
  const r = crouzeixRatio([[0, 0], [1, 0]], A, bd);      // p(z)=z
  ok('Crouzeix ratio sharp = 2', near(r.ratio, 2, 1e-9), `ρ=${r.ratio.toFixed(12)}  ‖A‖=${r.num}  max|p|=${r.den}`);
  // 任意 t 都应是 2
  for (const t of [0.5, 1, 3, 10]) {
    const At = fromRe([[0, t], [0, 0]]);
    const rt = crouzeixRatio([[0, 0], [1, 0]], At, nrBoundary(At, 720));
    ok(`sharp ratio t=${t}`, near(rt.ratio, 2, 1e-8), `ρ=${rt.ratio.toFixed(10)}`);
  }
}

// 10. Crouzeix 比值：随机多项式应 ≤ 2
{
  let seed = 12345;
  const rnd = () => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed / 0x7fffffff * 2 - 1; };
  const mats = [
    fromRe([[0, 2], [0, 0]]),
    fromRe([[1, 3], [0, 2]]),
    mat([[[1, 0], [0, 1], [2, 0]], [[0, 0], [1, 0], [0, 2]], [[0, 0], [0, 0], [-1, 0]]]),
    fromRe([[1, 2, 0, 0], [0, 1, 2, 0], [0, 0, 1, 2], [0, 0, 0, 1]])
  ];
  let worst = 0;
  for (const A of mats) {
    const bd = nrBoundary(A, 360);
    for (let trial = 0; trial < 200; trial++) {
      const deg = 1 + Math.floor(Math.abs(rnd()) * 4);
      const coef = [];
      for (let k = 0; k <= deg; k++) coef.push([rnd(), rnd()]);
      const r = crouzeixRatio(coef, A, bd);
      worst = Math.max(worst, r.ratio);
    }
  }
  ok('random polynomial ratios ≤ 2', worst <= 2 + 1e-9, `max ρ = ${worst.toFixed(6)}`);
}

// 11. 极小极大：单位圆上 p(0)=1 的最小最大值应为 1
{
  const pts = [];
  for (let k = 0; k < 200; k++) { const t = 2 * Math.PI * k / 200; pts.push([Math.cos(t), Math.sin(t)]); }
  for (const k of [1, 2, 5]) {
    const r = chebMinimax(pts, k, 400);
    ok(`cheb on unit circle k=${k} → 1`, near(r.value, 1, 1e-3), `value=${r.value.toFixed(8)}`);
  }
}

// 12. 极小极大：两点 {1,-1}，k=1 → 1
{
  const r = chebMinimax([[1, 0], [-1, 0]], 1, 400);
  ok('cheb on {±1} k=1 → 1', near(r.value, 1, 1e-6), `value=${r.value.toFixed(10)}`);
}

// 13. 极小极大：圆盘 D(c,r)
//   0 ∈ D 时由最大模原理最小值为 1；0 ∉ D 时极值多项式是 ((z−c)/(0−c))^k，值为 (r/|c|)^k
{
  const circle = (c, r, M = 300) => Array.from({ length: M }, (_, k) => {
    const t = 2 * Math.PI * k / M; return [c + r * Math.cos(t), r * Math.sin(t)];
  });
  const r1 = chebMinimax(circle(0.3, 0.5), 3, 600);
  ok('cheb on disk containing 0 → 1', near(r1.value, 1, 5e-3), `value=${r1.value.toFixed(8)}`);
  for (const k of [1, 2, 3]) {
    const exact = Math.pow(0.5 / 2, k);
    const r2 = chebMinimax(circle(2, 0.5), k, 600);
    ok(`cheb on disk(2, .5) k=${k} → (r/|c|)^k`, near(r2.value, exact, 1e-6), `value=${r2.value.toFixed(8)} exact=${exact.toFixed(8)}`);
  }
}

// 14. GMRES：可对角化简单系统
{
  const A = fromRe([[2, 0], [0, 3]]);
  const b = [[1, 0], [1, 0]];
  const r = gmres(A, b, 2);
  ok('gmres diag converges in 2', r.res[2] < 1e-10, `res=${r.res.map(x => x.toExponential(2)).join(' ')}`);
  const err = Math.max(...r.x.map((c, i) => cabs(csub(c, [[0.5, 0], [1 / 3, 0]][i]))));
  ok('gmres diag solution', err < 1e-9, `err=${err.toExponential(2)}`);
}

// 15. GMRES：Jordan 块 2 步精确收敛；幂零 [[0,2],[0,0]] + b=e₁ 则完全停滞
{
  const J = fromRe([[1, 2], [0, 1]]);
  const rj = gmres(J, [[1, 0], [1, 0]], 2);
  ok('gmres Jordan converges in 2', rj.res[2] < 1e-10, `res=${rj.res.map(x => x.toExponential(2)).join(' ')}`);
  const A = fromRe([[0, 2], [0, 0]]);
  const b = [[1, 0], [0, 0]];
  const r = gmres(A, b, 2);
  // A e₁ = 0，Krylov 空间 span{e₁} 上 A 恒为 0，残差不可能下降；Arnoldi 在 h₁₀=0 处终止
  ok('gmres nilpotent stagnates', near(r.res[1], 1, 1e-12) && r.steps === 1, `res=${r.res.map(x => x.toExponential(2)).join(' ')}`);
  const Ax = mvec(A, r.x);
  ok('gmres nilpotent x consistent', near(vnorm2(b.map((c, i) => csub(c, Ax[i]))), 1, 1e-12));
}
function vnorm2(v) { return Math.sqrt(v.reduce((s, c) => s + c[0] * c[0] + c[1] * c[1], 0)); }

// 16. GMRES vs 界：数值域界必须成立，谱界对非正规矩阵失效
{
  const n = 6;
  const A = zeros(n, n);
  for (let i = 0; i < n; i++) {
    A[i][i] = [1, 0];
    if (i + 1 < n) A[i][i + 1] = [1.2, 0];
  }
  const b = Array.from({ length: n }, () => [1, 0]);     // 全 1 向量，不是特征向量
  const kmax = n;
  const { res } = gmres(A, b, kmax);
  const bd = nrBoundary(A, 480);
  const spec = Array.from({ length: n }, () => [1, 0]);   // A 是上三角，谱恰为对角元
  let nrOK = true, specViolated = false;
  const rows = [];
  for (let k = 1; k <= kmax; k++) {
    const nr = 2 * chebMinimax(bd, k, 300).value;
    const sp = chebMinimax(spec, k, 300).value;
    const actual = (res[k] !== undefined ? res[k] : res[res.length - 1]) / res[0];
    if (actual > nr * (1 + 1e-6)) nrOK = false;
    if (actual > sp * (1 + 1e-6)) specViolated = true;
    rows.push(`k=${k} actual=${actual.toExponential(3)} NRbound=${nr.toExponential(3)} specbound=${sp.toExponential(3)}`);
  }
  console.log('   ' + rows.join('\n   '));
  ok('NR bound ≥ actual residual', nrOK);
  ok('spectral bound violated (nonnormal)', specViolated);
}

// 17. exp 与 resolvent
{
  const A = fromRe([[0, 1], [0, 0]]);
  const E = expAtMatrix(A);
  ok('exp(nilpotent) = I + A', mnormF(msub(E, fromRe([[1, 1], [0, 1]]))) < 1e-12);
  const R = resolventAtMatrix(fromRe([[2, 0], [0, 3]]), [1, 0]);
  ok('resolvent diag', mnormF(msub(R, fromRe([[-1, 0], [0, -0.5]]))) < 1e-12);
}

// 18. csolve
{
  const A = mat([[[1, 1], [2, 0]], [[0, 0], [1, -1]]]);
  const b = [[1, 0], [0, 1]];
  const x = csolve(A, b);
  const Ax = mvec(A, x);
  ok('csolve', cabs(csub(Ax[0], b[0])) < 1e-10 && cabs(csub(Ax[1], b[1])) < 1e-10);
}

// 19. 0 ∉ W(A) 时数值域界才真正有信息量：A = 2I + 1.2·S₆，W(A) = 圆盘(2, 1.2·cos(π/7))
{
  const n = 6, A = zeros(n, n);
  for (let i = 0; i < n; i++) { A[i][i] = [2, 0]; if (i + 1 < n) A[i][i + 1] = [1.2, 0]; }
  const b = Array.from({ length: n }, () => [1, 0]);
  const { res } = gmres(A, b, n);
  const bd = nrBoundary(A, 480);
  const rad = 1.2 * Math.cos(Math.PI / (n + 1));
  let ok1 = true, informative = false;
  const rows = [];
  for (let k = 1; k <= n; k++) {
    const nr = 2 * chebMinimax(bd, k, 300).value;
    const actual = res[k] / res[0];
    if (actual > nr * (1 + 1e-6)) ok1 = false;
    if (nr < 0.5) informative = true;
    rows.push(`k=${k} actual=${actual.toExponential(3)} NRbound=${nr.toFixed(5)} 2·(r/|c|)^k=${(2 * Math.pow(rad / 2, k)).toFixed(5)}`);
  }
  console.log('   ' + rows.join('\n   '));
  ok('NR bound valid (0 ∉ W)', ok1);
  ok('NR bound informative (< 0.5)', informative);
}

// 20. 极值多项式搜索：幂零应达到 2，正规矩阵应恰为 1
{
  const N2 = fromRe([[0, 2], [0, 0]]);
  const r1 = worstPolynomial(N2, nrBoundary(N2, 240), 4, 500, 3);
  ok('worst polynomial nilpotent → 2', near(r1.ratio, 2, 1e-6), `ρ=${r1.ratio.toFixed(8)}`);
  const Nn = mat([[1, 0], [0, [0, 1]]]);
  const r2 = worstPolynomial(Nn, nrBoundary(Nn, 240), 4, 300, 2);
  ok('worst polynomial normal → 1', near(r2.ratio, 1, 1e-6), `ρ=${r2.ratio.toFixed(8)}`);
}

// 21. 矩阵值（完全）不等式：系数矩阵 B_k ∈ M_m
{
  const A = fromRe([[0, 2], [0, 0]]), bd = nrBoundary(A, 240);
  // P(z) = z·E₁₁：P[A] = E₁₁ ⊗ A，‖P[A]‖ = 2，max_W‖P(z)‖ = 1
  const B = [[[[0, 0], [0, 0]], [[0, 0], [0, 0]]], [[[1, 0], [0, 0]], [[0, 0], [0, 0]]]];
  const r = crouzeixRatioMV(B, A, bd);
  ok('MV sharp ratio = 2', near(r.ratio, 2, 1e-8), `ρ=${r.ratio.toFixed(10)}`);
  // 随机矩阵值系数应 ≤ 2
  let seed = 99;
  const rnd = () => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed / 0x7fffffff * 2 - 1; };
  const mats = [A, fromRe([[1, 3], [0, 2]]), fromRe([[1, 2, 0], [0, 1, 2], [0, 0, 1]])];
  let worstR = 0;
  for (const M of mats) {
    const b = nrBoundary(M, 240);
    for (let t = 0; t < 12; t++) {
      const deg = 1 + Math.floor(Math.abs(rnd()) * 3), m = 2;
      const Bk = Array.from({ length: deg + 1 }, () =>
        Array.from({ length: m }, () => Array.from({ length: m }, () => [rnd(), rnd()])));
      worstR = Math.max(worstR, crouzeixRatioMV(Bk, M, b).ratio);
    }
  }
  ok('random MV ratios ≤ 2', worstR <= 2 + 1e-8, `max ρ = ${worstR.toFixed(6)}`);
}

console.log(fails === 0 ? '\n全部通过' : `\n${fails} 项失败`);
process.exit(fails === 0 ? 0 : 1);
