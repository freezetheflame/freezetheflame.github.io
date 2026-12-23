'use strict';
// 校验 demo.html 里用到的数值，以及内联脚本能否通过语法检查
const fs = require('fs'), path = require('path'), vm = require('vm');
const K = require('./core.js');
const { zeros, nrBoundary, polyAtMatrix, mnorm2, maxOnBoundary, chebMinimax, gmres } = K;

let bad = 0;
const ok = (name, cond, extra = '') => { console.log(`${cond ? '  ok ' : 'FAIL '} ${name} ${extra}`); if (!cond) bad++; };

// 演示 2：A = I + 1.2·S₇，p_k(z) = (1−z)^k
{
  const n = 7, A = zeros(n, n);
  for (let i = 0; i < n; i++) { A[i][i] = [1, 0]; if (i + 1 < n) A[i][i + 1] = [1.2, 0]; }
  const bd = nrBoundary(A, 300), spec = Array.from({ length: n }, () => [1, 0]);
  const binom = k => { const c = [1]; for (let i = 1; i <= k; i++) { c.push(0); for (let j = i; j > 0; j--) c[j] += c[j - 1]; } return c; };
  for (let k = 1; k <= 6; k++) {
    const b = binom(k), coef = b.map((v, j) => [v * (j % 2 ? -1 : 1), 0]);
    const act = mnorm2(polyAtMatrix(coef, A));
    const nr = 2 * maxOnBoundary(coef, bd);
    const sp = chebMinimax(spec, k, 300).value;
    ok(`d2 k=${k} 谱界=0`, sp < 1e-6, `sp=${sp.toExponential(2)}`);
    ok(`d2 k=${k} 实际=1.2^k`, Math.abs(act - Math.pow(1.2, k)) < 1e-8, `act=${act.toFixed(6)}`);
    ok(`d2 k=${k} 数值域界 ≥ 实际`, nr >= act * (1 - 1e-9), `nr=${nr.toFixed(4)} act=${act.toFixed(4)}`);
  }
  const r = 1.2 * Math.cos(Math.PI / 8);
  ok('d2 W(A) 半径 = 1.2cos(π/8)', Math.abs(Math.max(...bd.map(z => Math.hypot(z[0] - 1, z[1]))) - r) < 1e-6);
}

// 演示 4：两种矩阵的 GMRES 与两条界
for (const c of [2, 1]) {
  const n = 6, A = zeros(n, n);
  for (let j = 0; j < n; j++) { A[j][j] = [c, 0]; if (j + 1 < n) A[j][j + 1] = [1.2, 0]; }
  const b = Array.from({ length: n }, () => [1, 0]);
  const { res } = gmres(A, b, n);
  const bd = nrBoundary(A, 300), spec = Array.from({ length: n }, () => [c, 0]);
  const act = res.map(v => v / res[0]);
  let nr = [2], sp = [1];
  for (let k = 1; k <= n; k++) {
    nr.push(Math.min(nr[k - 1], 2 * chebMinimax(bd, k, 300).value));
    sp.push(Math.min(sp[k - 1], chebMinimax(spec, k, 300).value));
  }
  console.log(`  A = ${c}I + 1.2·S₆`);
  for (let k = 1; k <= n; k++)
    console.log(`    k=${k} act=${act[k].toExponential(3)} nr=${nr[k].toExponential(3)} sp=${sp[k].toExponential(3)}`);
  let nrOK = true, spViol = false;
  for (let k = 1; k <= n; k++) { if (act[k] > nr[k] * (1 + 1e-6)) nrOK = false; if (act[k] > sp[k] * (1 + 1e-6)) spViol = true; }
  ok(`d4 c=${c} 数值域界 ≥ 实际`, nrOK);
  ok(`d4 c=${c} 谱界被违反`, spViol);
  if (c === 2) ok('d4 c=2 数值域界有信息量', Math.min(...nr.slice(1)) < 0.2, `min=${Math.min(...nr.slice(1)).toExponential(2)}`);
  if (c === 1) ok('d4 c=1 数值域界恒 ≥ 2', Math.min(...nr.slice(1)) >= 1.999, `min=${Math.min(...nr.slice(1)).toFixed(4)}`);
}

// 演示 6 & 7：外部共形映射正性 R+R* ⪰ 0 与奇异对能量记账链
{
  const { cadd, csub, cmul, cdiv, cscale, cconj, mid, mmul, madd, msub, mscale, mdag, mvec, mnormF, hermMaxEig, resolventAtMatrix, polyAtMatrixMVeval } = K;
  const R2C = rows => rows.map(r => r.map(x => [x, 0]));
  const A = R2C([[0.2, 0.55], [0, -0.2]]);
  const aE = 1.35, bE = 0.78, c = (aE + bE) / 2, c1 = (aE - bE) / 2;
  const hMap = lam => cadd(cscale(lam, c), cdiv([c1, 0], lam));
  const qMap = lam => csub(cscale(lam, c), cdiv([c1, 0], lam));
  let minEigAll = Infinity;
  for (let s = 0; s < 64; s++) {
    const th = 2 * Math.PI * s / 64, lam = [Math.cos(th), Math.sin(th)];
    const hz = hMap(lam), qz = qMap(lam);
    const R = resolventAtMatrix(A, hz).map(row => row.map(e => cmul(qz, e)));
    const RpRd = madd(R, mdag(R));
    const lmin = -hermMaxEig(mscale(RpRd, -1)).val;
    if (lmin < minEigAll) minEigAll = lmin;
  }
  ok('d6 R(λ)+R(λ)* 全圆周半正定', minEigAll >= -1e-9, `minEig=${minEigAll.toFixed(6)}`);

  // 演示 7 能量记账链检验（非交换 m=2 矩阵值多项式）
  const A7 = R2C([[0, 1.8], [0, 0]]);
  const Blist = [R2C([[0.3, 0.5], [-0.2, 0.1]]), R2C([[0.9, -0.4], [0.7, 0.2]])];
  const S = 128, a7 = 1.05, b7 = 1.05;
  const h7 = lam => cscale(lam, a7), q7 = lam => cscale(lam, a7);
  let maxBd = 0;
  for (let s = 0; s < S; s++) {
    const th = 2 * Math.PI * s / S;
    maxBd = Math.max(maxBd, mnorm2(polyAtMatrixMVeval(Blist, h7([Math.cos(th), Math.sin(th)]))));
  }
  const F = Blist.map(Bk => mscale(Bk, 1 / maxBd));
  const evalPaperMV = (Bl, M) => {
    const n = M.length, m = Bl[0].length, d = Bl.length - 1;
    const pows = [mid(n)]; for (let k = 1; k <= d; k++) pows.push(mmul(pows[k - 1], M));
    const R = zeros(n * m, n * m);
    for (let a = 0; a < n; a++) for (let b = 0; b < n; b++)
      for (let i = 0; i < m; i++) for (let j = 0; j < m; j++) {
        let s = [0, 0];
        for (let k = 0; k <= d; k++) s = cadd(s, cmul(pows[k][a][b], Bl[k][i][j]));
        R[a * m + i][b * m + j] = s;
      }
    return R;
  };
  const FA = evalPaperMV(F, A7);
  const { val: g2, vec: x } = hermMaxEig(mmul(mdag(FA), FA));
  const gamma = Math.sqrt(g2), y = mvec(FA, x).map(v => cscale(v, 1 / gamma));
  const X = zeros(2, 2), Y = zeros(2, 2);
  for (let a = 0; a < 2; a++) for (let i = 0; i < 2; i++) { X[a][i] = x[a * 2 + i]; Y[a][i] = y[a * 2 + i]; }
  const Xd = mdag(X), Yd = mdag(Y);
  let a2 = 0, iCross = 0, iDiag = 0;
  for (let s = 0; s < S; s++) {
    const th = 2 * Math.PI * s / S, lam = [Math.cos(th), Math.sin(th)];
    const hz = h7(lam), qz = q7(lam);
    const R = resolventAtMatrix(A7, hz).map(row => row.map(e => cmul(qz, e)));
    const P = mmul(Xd, mmul(R, X)), Q = mmul(Yd, mmul(R, Y));
    const M = mmul(Yd, mmul(R, X)), L = mmul(Xd, mmul(R, Y));
    a2 += mnormF(M) ** 2;
    iCross += mnormF(madd(M, mdag(L))) ** 2;
    iDiag += mnormF(madd(P, mdag(P))) ** 2 + mnormF(madd(Q, mdag(Q))) ** 2;
  }
  a2 /= S; iCross /= S; iDiag /= S;
  const b1 = 2 * a2, b2 = 2 * iCross, b3 = iDiag, b4 = 8 * a2 / (gamma * gamma);
  ok('d7 能量记账链 2a² ≤ 2‖M+L*‖² ≤ ‖P+P*‖²+‖Q+Q*‖² ≤ 8a²/γ²',
     b1 <= b2 * 1.001 && b2 <= b3 * 1.001 && b3 <= b4 * 1.001 && gamma <= 2 + 1e-6,
     `γ=${gamma.toFixed(4)} [${b1.toFixed(3)} ≤ ${b2.toFixed(3)} ≤ ${b3.toFixed(3)} ≤ ${b4.toFixed(3)}]`);
}

// 内联脚本语法检查
{
  const html = fs.readFileSync(path.join(__dirname, 'demo.html'), 'utf8');
  const m = html.match(/<script>([\s\S]*?)<\/script>/g) || [];
  const inline = m.map(s => s.replace(/^<script>|<\/script>$/g, '')).join('\n');
  try { new vm.Script(inline, { filename: 'demo-inline.js' }); ok('demo.html 内联脚本语法', true); }
  catch (e) { ok('demo.html 内联脚本语法', false, e.message); }
}

console.log(bad === 0 ? '\n全部通过' : `\n${bad} 项失败`);
process.exit(bad ? 1 : 0);
