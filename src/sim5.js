/* ---------- Model: ek bloklar ----------
   Hazır işlev blokları (LF: küçük MATLAB betikleri, sim3.js ile JS ve C'ye çevrilir), uçuş mekaniği, If / Switch Case / Merge / Data Store,
   .m S-Function (Level-1 ve Level-2), yorumlayıcıyla çalışan bloklar ve ortak yardımcı işlevler (matris tersi, cebirsel döngü çözücüsü). */
(() => {
  const {T, D, SimError, err, lit, def, U, at, map1} = SIM;

  /* --- Çalışma zamanı yardımcıları: aynı algoritma JS ve C --- */
  // alg_next: Newton yinelemesinin bir adımı. s düzeni: [evre, yineleme, yarılama, artık, z(n), taban(n), artık vektörü(n), dz(n), boş(2n), J(n×n)]
  const ALG = `
    INTD i, j, k, p, zb = 4 + n, rb = 4 + 2 * n, dz = 4 + 3 * n, J = 4 + 6 * n;
    DBLD nr = 0.0, mz = 1.0, d, v;
    if (s[1] < 0.0) s[1] = 0.0;
    if (s[0] == 0.0) {
        for (i = 0; i < n; i++) {
            v = fabs(y[i] - s[4 + i]);
            if (!(v <= nr)) nr = v;
            if (fabs(s[4 + i]) + 1.0 > mz) mz = fabs(s[4 + i]) + 1.0;
        }
        if (nr <= ALGTOL * mz || (s[1] >= 4.0 && nr <= 1e4 * ALGTOL * mz)) { s[1] = 0.0; s[2] = 0.0; return 1; }
        if (s[1] > 0.0 && s[2] < 12.0 && !(nr <= s[3] * 0.9999)) {
            s[2] += 1.0;
            for (i = 0; i < n; i++) { s[dz + i] = 0.5 * s[dz + i]; s[4 + i] = s[zb + i] + s[dz + i]; }
            return 0;
        }
        if (s[1] >= 60.0 || !(nr <= 1.7e308)) { s[1] = -1.0; s[2] = 0.0; return 1; }
        for (i = 0; i < n; i++) { s[zb + i] = s[4 + i]; s[rb + i] = y[i] - s[4 + i]; }
        s[3] = nr; s[2] = 0.0; s[0] = 1.0; s[1] += 1.0;
        s[4] = s[zb] + ALGDEL * (1.0 + fabs(s[zb]));
        return 0;
    }
    k = TOINT(s[0]) - 1;
    d = s[4 + k] - s[zb + k];
    for (i = 0; i < n; i++) s[J + k * n + i] = ((y[i] - s[4 + i]) - s[rb + i]) / d;
    s[4 + k] = s[zb + k];
    if (k + 1 < n) {
        s[4 + k + 1] = s[zb + k + 1] + ALGDEL * (1.0 + fabs(s[zb + k + 1]));
        s[0] = s[0] + 1.0;
        return 0;
    }
    for (i = 0; i < n; i++) s[dz + i] = -s[rb + i];
    for (k = 0; k < n; k++) {
        p = k;
        for (i = k + 1; i < n; i++) if (fabs(s[J + k * n + i]) > fabs(s[J + k * n + p])) p = i;
        if (!(fabs(s[J + k * n + p]) > 1e-300)) { s[0] = 0.0; s[1] = -1.0; return 1; }
        if (p != k) {
            for (j = 0; j < n; j++) { v = s[J + j * n + k]; s[J + j * n + k] = s[J + j * n + p]; s[J + j * n + p] = v; }
            v = s[dz + k]; s[dz + k] = s[dz + p]; s[dz + p] = v;
        }
        for (i = k + 1; i < n; i++) {
            v = s[J + k * n + i] / s[J + k * n + k];
            for (j = k; j < n; j++) s[J + j * n + i] -= v * s[J + j * n + k];
            s[dz + i] -= v * s[dz + k];
        }
    }
    for (i = n - 1; i >= 0; i--) {
        for (j = i + 1; j < n; j++) s[dz + i] -= s[J + j * n + i] * s[dz + j];
        s[dz + i] /= s[J + i * n + i];
    }
    for (i = 0; i < n; i++) s[4 + i] = s[zb + i] + s[dz + i];
    s[0] = 0.0;
    return 0;`, INV = `
    INTD i, j, k, p;
    DBLD v;
    for (i = 0; i < n * n; i++) b[i] = 0.0;
    for (i = 0; i < n; i++) b[i * n + i] = 1.0;
    for (k = 0; k < n; k++) {
        p = k;
        for (i = k + 1; i < n; i++) if (fabs(a[k * n + i]) > fabs(a[k * n + p])) p = i;
        if (p != k) for (j = 0; j < n; j++) {
            v = a[j * n + k]; a[j * n + k] = a[j * n + p]; a[j * n + p] = v;
            v = b[j * n + k]; b[j * n + k] = b[j * n + p]; b[j * n + p] = v;
        }
        v = 1.0 / a[k * n + k];
        for (j = 0; j < n; j++) { a[j * n + k] *= v; b[j * n + k] *= v; }
        for (i = 0; i < n; i++) {
            if (i == k) continue;
            v = a[k * n + i];
            for (j = 0; j < n; j++) { a[j * n + i] -= v * a[j * n + k]; b[j * n + i] -= v * b[j * n + k]; }
        }
    }`;
  const jsf = q => q.replace(/\bINTD\b|\bDBLD\b/g, 'let').replace(/TOINT\((.*?)\)/g, 'Math.round($1)').replace(/ALGTOL/g, '1e-12').replace(/ALGDEL/g, '1e-7'), cf = q => q.replace(/\bINTD\b/g, 'int').replace(/\bDBLD\b/g, 'double').replace(/TOINT\((.*?)\)/g, '(int)($1 + 0.5)').replace(/ALGTOL/g, '1e-12').replace(/ALGDEL/g, '1e-7');
  SIM.HELP = {js: `const alg_next = (s, y, n) => {${jsf(ALG)}\n};\nconst mat_inv = (a, b, n) => {${jsf(INV)}\n};`,
    calg: `\n/* Cebirsel döngü: Newton yinelemesinin bir adımı. 1: bitti (s[1] < 0 ise çözülemedi), 0: devam */\nstatic int alg_next(double *s, const double *y, int n)\n{${cf(ALG)}\n}\n`, cinv: `\n/* Matris tersi (kısmi pivotlu Gauss–Jordan, sütun öncelikli). a bozulur. */\nstatic void mat_inv(double *a, double *b, int n)\n{${cf(INV)}\n}\n`};

  /* --- Hazır işlev blokları --- lf: {script(b, S) → MATLAB işlevi, par: [parametre adları]} */
  const LF = (name, tr, par, script) => { T[name] = {type: name, lf: {par: Object.keys(par), script: typeof script === 'function' ? script : () => script}}; D[name] = par; SIM.LFN[name] = tr; };
  SIM.LFN = {};
  const DCM = `R = [cos(b)*cos(c), cos(b)*sin(c), -sin(b); sin(a)*sin(b)*cos(c)-cos(a)*sin(c), sin(a)*sin(b)*sin(c)+cos(a)*cos(c), sin(a)*cos(b); cos(a)*sin(b)*cos(c)+sin(a)*sin(c), cos(a)*sin(b)*sin(c)-sin(a)*cos(c), cos(a)*cos(b)];`;
  const atm = (geo) => `function [T, a, P, rho] = atmosfer(h)
Hb = [0 11000 20000 32000 47000 51000 71000];
Tb = [288.15 216.65 216.65 228.65 270.65 270.65 214.65];
L = [-0.0065 0 0.001 0.0028 0 -0.0028 -0.002];
Pb = [101325 22632.0640 5474.88867 868.018685 110.906306 66.9388731 3.95642043];
T = zeros(size(h)); P = zeros(size(h));
for i = 1:numel(h)
  H = h(i);
  ${geo ? 'H = 6356766*H/(6356766 + H);' : ''}
  H = min(max(H, ${geo ? '-2000), 84852' : '0), 20000'});
  k = 1;
  for j = 2:7
    if H >= Hb(j), k = j; end
  end
  T(i) = Tb(k) + L(k)*(H - Hb(k));
  if L(k) == 0
    P(i) = Pb(k)*exp(-0.034163195*(H - Hb(k))/Tb(k));
  else
    P(i) = Pb(k)*(Tb(k)/T(i))^(0.034163195/L(k));
  end
end
a = sqrt(1.4*287.05287*T);
rho = P./(287.05287*T);
end`;
  LF('ISAAtmosphere', 'ISA atmosfer (0–20 km)', {}, atm(false)); LF('COESAAtmosphere', 'Standart atmosfer 1976 (0–85 km)', {}, atm(true));
  const axR = {X: 'R%d = [1 0 0; 0 c s; 0 -s c];', Y: 'R%d = [c 0 -s; 0 1 0; s 0 c];', Z: 'R%d = [c s 0; -s c 0; 0 0 1];'};
  LF('AnglesToDCM', 'Açılardan dönüşüm matrisi', {rotationOrder: 'ZYX'}, (b, S) => { const o = String((b.p && (b.p.rotationOrder || b.p.rot)) || 'ZYX').toUpperCase(); if (!/^[XYZ]{3}$/.test(o)) err('dönme sırası ZYX gibi üç harf olmalı', b); return `function R = dcm(u)\n${[...o].map((x, i) => `c = cos(u(${i + 1})); s = sin(u(${i + 1}));\n${axR[x].replace('%d', i + 1)}`).join('\n')}\nR = R3*R2*R1;\nend`; }); T.AnglesToDCM.lf.par = [];
  LF('DCMToAngles', 'Dönüşüm matrisinden açılar (ZYX)', {}, `function u = acilar(R)\nu = [atan2(R(1,2), R(1,1)); asin(min(max(-R(1,3), -1), 1)); atan2(R(2,3), R(3,3))];\nend`);
  LF('EulerToQuat', 'Euler → kuaterniyon', {}, `function q = e2q(e)\n% e: [yuvarlanma; yunuslama; sapma]\nc = cos(e/2); s = sin(e/2);\nq = [c(1)*c(2)*c(3) + s(1)*s(2)*s(3); s(1)*c(2)*c(3) - c(1)*s(2)*s(3); c(1)*s(2)*c(3) + s(1)*c(2)*s(3); c(1)*c(2)*s(3) - s(1)*s(2)*c(3)];\nend`);
  LF('QuatToEuler', 'Kuaterniyon → Euler', {}, `function e = q2e(q)\ne = [atan2(2*(q(3)*q(4) + q(1)*q(2)), q(1)^2 - q(2)^2 - q(3)^2 + q(4)^2); asin(min(max(-2*(q(2)*q(4) - q(1)*q(3)), -1), 1)); atan2(2*(q(2)*q(3) + q(1)*q(4)), q(1)^2 + q(2)^2 - q(3)^2 - q(4)^2)];\nend`);
  const Q2D = `R = [q(1)^2+q(2)^2-q(3)^2-q(4)^2, 2*(q(2)*q(3)+q(1)*q(4)), 2*(q(2)*q(4)-q(1)*q(3)); 2*(q(2)*q(3)-q(1)*q(4)), q(1)^2-q(2)^2+q(3)^2-q(4)^2, 2*(q(3)*q(4)+q(1)*q(2)); 2*(q(2)*q(4)+q(1)*q(3)), 2*(q(3)*q(4)-q(1)*q(2)), q(1)^2-q(2)^2-q(3)^2+q(4)^2];`;
  LF('QuatToDCM', 'Kuaterniyon → dönüşüm matrisi', {}, `function R = q2d(q)\nq = q/norm(q);\n${Q2D}\nend`);
  LF('DCMToQuat', 'Dönüşüm matrisi → kuaterniyon', {}, `function q = d2q(R)\nt = R(1,1) + R(2,2) + R(3,3);\nif t > 0\n  s = 2*sqrt(t + 1);\n  q = [s/4; (R(2,3)-R(3,2))/s; (R(3,1)-R(1,3))/s; (R(1,2)-R(2,1))/s];\nelseif R(1,1) > R(2,2) && R(1,1) > R(3,3)\n  s = 2*sqrt(1 + R(1,1) - R(2,2) - R(3,3));\n  q = [(R(2,3)-R(3,2))/s; s/4; (R(1,2)+R(2,1))/s; (R(1,3)+R(3,1))/s];\nelseif R(2,2) > R(3,3)\n  s = 2*sqrt(1 + R(2,2) - R(1,1) - R(3,3));\n  q = [(R(3,1)-R(1,3))/s; (R(1,2)+R(2,1))/s; s/4; (R(2,3)+R(3,2))/s];\nelse\n  s = 2*sqrt(1 + R(3,3) - R(1,1) - R(2,2));\n  q = [(R(1,2)-R(2,1))/s; (R(1,3)+R(3,1))/s; (R(2,3)+R(3,2))/s; s/4];\nend\nend`);
  LF('QuatMultiply', 'Kuaterniyon çarpımı', {}, `function t = qmul(q, r)\nt = [r(1)*q(1) - r(2)*q(2) - r(3)*q(3) - r(4)*q(4); r(1)*q(2) + r(2)*q(1) - r(3)*q(4) + r(4)*q(3); r(1)*q(3) + r(2)*q(4) + r(3)*q(1) - r(4)*q(2); r(1)*q(4) - r(2)*q(3) + r(3)*q(2) + r(4)*q(1)];\nend`);
  LF('QuatConj', 'Kuaterniyon eşleniği', {}, `function r = qconj(q)\nr = [q(1); -q(2); -q(3); -q(4)];\nend`); LF('QuatNormalize', 'Kuaterniyon normalle', {}, `function r = qn(q)\nr = q/norm(q);\nend`);
  LF('QuatRotate', 'Vektörü kuaterniyonla döndür', {}, `function v = qrot(q, u)\nq = q/norm(q);\n${Q2D}\nv = R*u(:);\nend`);
  LF('IncidenceAirspeed', 'Hücum, yana kayma açısı ve hız', {}, `function [alpha, beta, V] = ruzgar(Vb)\nV = sqrt(Vb(1)^2 + Vb(2)^2 + Vb(3)^2);\nalpha = atan2(Vb(3), Vb(1));\nbeta = 0;\nif V > 0, beta = asin(Vb(2)/V); end\nend`);
  LF('DynamicPressure', 'Dinamik basınç', {}, `function q = dinb(V, rho)\nq = 0.5*rho*sum(V(:).^2);\nend`); LF('MachNumber', 'Mach sayısı', {}, `function M = mach(V, a)\nM = sqrt(sum(V(:).^2))/a;\nend`);
  LF('WGS84Gravity', 'Yerçekimi (WGS84)', {}, `function g = agirlik(h, lat)\n% h: yükseklik (m), lat: enlem (derece)\ns2 = sin(lat*pi/180)^2; a = 6378137; f = 1/298.257223563; m = 0.00344978650684;\ng0 = 9.7803253359*(1 + 0.00193185265241*s2)/sqrt(1 - 0.00669437999014*s2);\ng = g0*(1 - 2*h*(1 + f + m - 2*f*s2)/a + 3*h^2/a^2);\nend`);
  LF('AeroForces', 'Aerodinamik kuvvet ve moment', {S: '1', b: '1', cbar: '1'}, `function [F, M] = aero(C, q, CG, CP, S, b, cbar)\n% C: [Cx Cy Cz Cl Cm Cn], q: dinamik basınç\nF = q*S*[C(1); C(2); C(3)];\nM = q*S*[b*C(4); cbar*C(5); b*C(6)] + cross(CP(:) - CG(:), F);\nend`);
  const NAV = `a = 6378137; f = 1/298.257223563; e2 = 2*f - f^2; `;
  LF('FlatToLLA', 'Düz yer → enlem, boylam, yükseklik', {LL0: '[0 0]', psi: '0'}, `function [ll, h] = f2lla(X, href, LL0, psi)\n${NAV}\nm0 = LL0(1)*pi/180; p = psi*pi/180;\nN = X(1)*cos(p) - X(2)*sin(p); E = X(1)*sin(p) + X(2)*cos(p);\nRn = a/sqrt(1 - e2*sin(m0)^2); Rm = Rn*(1 - e2)/(1 - e2*sin(m0)^2);\nll = [LL0(1) + atan2(1, Rm)*N*180/pi; LL0(2) + atan2(1, Rn*cos(m0))*E*180/pi];\nh = -X(3) - href;\nend`);
  LF('LLAToFlat', 'Enlem, boylam, yükseklik → düz yer', {LL0: '[0 0]', psi: '0'}, `function X = lla2f(ll, h, href, LL0, psi)\n${NAV}\nm0 = LL0(1)*pi/180; p = psi*pi/180;\nRn = a/sqrt(1 - e2*sin(m0)^2); Rm = Rn*(1 - e2)/(1 - e2*sin(m0)^2);\nN = (ll(1) - LL0(1))*pi/180/atan2(1, Rm); E = (ll(2) - LL0(2))*pi/180/atan2(1, Rn*cos(m0));\nX = [N*cos(p) + E*sin(p); -N*sin(p) + E*cos(p); -h - href];\nend`);
  LF('CreateMatrix33', '3×3 matris oluştur', {}, `function A = m33(a11, a12, a13, a21, a22, a23, a31, a32, a33)\nA = [a11 a12 a13; a21 a22 a23; a31 a32 a33];\nend`); LF('Determinant', 'Determinant (3×3)', {}, `function d = detm(A)\nd = det(A);\nend`); LF('MatrixInverse', 'Matris tersi', {}, `function B = tersm(A)\nB = inv(A);\nend`);
  LF('WrapAngle', 'Açıyı −180…180 aralığına sar', {Period: '360'}, `function y = sar(u, Period)\ny = u - Period*floor(u/Period + 0.5);\nend`);

  LF('EulerToDCM', 'Euler → dönüşüm matrisi', {}, `function R = e2d(e)\n% e: [yuvarlanma; yunuslama; sapma]\na = e(1); b = e(2); c = e(3);\n${DCM}\nend`);
  LF('AnglesToQuat', 'Açılardan (ZYX) kuaterniyon', {}, `function q = a2q(u)\n% u: [sapma; yunuslama; yuvarlanma]\nc = cos(u/2); s = sin(u/2);\nq = [c(3)*c(2)*c(1) + s(3)*s(2)*s(1); s(3)*c(2)*c(1) - c(3)*s(2)*s(1); c(3)*s(2)*c(1) + s(3)*c(2)*s(1); c(3)*c(2)*s(1) - s(3)*s(2)*c(1)];\nend`);
  LF('QuatToAngles', 'Kuaterniyondan açılar (ZYX)', {}, `function u = q2a(q)\nq = q/norm(q);\nu = [atan2(2*(q(2)*q(3) + q(1)*q(4)), q(1)^2 + q(2)^2 - q(3)^2 - q(4)^2); asin(min(max(-2*(q(2)*q(4) - q(1)*q(3)), -1), 1)); atan2(2*(q(3)*q(4) + q(1)*q(2)), q(1)^2 - q(2)^2 - q(3)^2 + q(4)^2)];\nend`);
  LF('QuatInverse', 'Kuaterniyon tersi', {}, `function r = qinv(q)\nn = q(1)^2 + q(2)^2 + q(3)^2 + q(4)^2;\nr = [q(1); -q(2); -q(3); -q(4)]/n;\nend`); LF('QuatNorm', 'Kuaterniyon normu', {}, `function n = qnorm(q)\nn = q(1)^2 + q(2)^2 + q(3)^2 + q(4)^2;\nend`);
  LF('IncidenceAirspeed2', 'Hücum açısı ve hız (düşey düzlem)', {}, `function [alpha, V] = ruzgar2(U)\nalpha = atan2(U(2), U(1)); V = sqrt(U(1)^2 + U(2)^2);\nend`);
  // --- sık kullanılan küçük standart bloklar
  LF('Difference', 'Fark (u − önceki u)', {ICPrevInput: '0'}, `function y = fark(u, ICPrevInput)\npersistent p\nif isempty(p), p = ICPrevInput*ones(size(u)); end\ny = u - p;\np = u;\nend`);
  LF('CounterLimited', 'Sayaç (sınırlı)', {uplimit: '7'}, `function y = sayac(uplimit)\npersistent k\nif isempty(k), k = 0; end\ny = k;\nk = k + 1;\nif k > uplimit, k = 0; end\nend`); LF('CounterFreeRunning', 'Sayaç (serbest)', {NumBits: '16'}, `function y = sayac(NumBits)\npersistent k\nif isempty(k), k = 0; end\ny = k;\nk = k + 1;\nif k >= 2^NumBits, k = 0; end\nend`);
  LF('RepeatingSequenceStair', 'Tekrarlayan basamaklı dizi', {OutValues: '[3 1 4 2 1]'}, `function y = dizi(OutValues)\npersistent k\nif isempty(k), k = 0; end\ny = OutValues(k + 1);\nk = k + 1;\nif k >= numel(OutValues), k = 0; end\nend`); for (const n of ['CounterLimited', 'CounterFreeRunning', 'RepeatingSequenceStair']) D[n].SampleTime = '1';
  LF('FirstOrderDiscrete', 'Birinci derece ayrık süzgeç', {PoleZ: '0.95', ICPrevOutput: '0'}, `function y = birinci(u, PoleZ, ICPrevOutput)\npersistent p\nif isempty(p), p = ICPrevOutput*ones(size(u)); end\ny = PoleZ*p + (1 - PoleZ)*u;\np = y;\nend`);
  LF('WrapToZero', 'Eşiği aşınca sıfır', {Threshold: '255'}, `function y = sar0(u, Threshold)\ny = u.*(u <= Threshold);\nend`); LF('DeadZoneDynamic', 'Ölü bölge (değişken sınırlı)', {}, `function y = olu(up, u, lo)\ny = max(u - up, 0) + min(u - lo, 0);\nend`);
  LF('HitCross', 'Eşik geçişi', {HitCrossingOffset: '0', HitCrossingDirection: 'either'}, (b, S) => { const d = String((b.p && b.p.HitCrossingDirection) || 'either'), up = 'p < 0 && e >= 0', dn = 'p > 0 && e <= 0'; return `function y = gecis(u, HitCrossingOffset)\npersistent p\ne = u - HitCrossingOffset;\nif isempty(p), p = e; end\ny = 0;\nif ${/ris/i.test(d) ? up : /fall/i.test(d) ? dn : `(${up}) || (${dn})`}, y = 1; end\np = e;\nend`; }); T.HitCross.lf.par = ['HitCrossingOffset'];
  D.InitialCondition = {Value: '1'}; def('InitialCondition', map1((u, c, g, i) => `(${g.t} <= T0 + TEPS ? ${lit(c.P('Value')[c.P('Value').length > 1 ? i : 0])} : ${u})`));

  /* --- If / Switch Case: seçilen dalın eylem çıkışı 1, diğerleri 0 --- */
  const splitTop = (s, sep) => { const o = []; let d = 0, q = '', inS = false; for (const ch of String(s || '')) { if (ch === "'") inS = !inS; if (!inS) { if ('([{'.includes(ch)) d++; else if (')]}'.includes(ch)) d--; } if (ch === (sep || ',') && !d && !inS) { o.push(q); q = ''; } else q += ch; } if (q.trim() || o.length) o.push(q); return o.map(z => z.trim()).filter(Boolean); }; SIM.splitTop = splitTop;
  LF('If', 'If (koşula göre alt sistem)', {NumInputs: '1', IfExpression: 'u1 > 0', ElseIfExpressions: '', ShowElse: 'on'}, (b, S) => { const g = k => b.p && b.p[k] != null ? b.p[k] : D.If[k], n = Math.max(1, +g('NumInputs') || 1), E = [g('IfExpression'), ...splitTop(g('ElseIfExpressions'))], els = !/off/.test(g('ShowElse')), m = E.length + (els ? 1 : 0), O = Array.from({length: m}, (_, i) => 'y' + (i + 1)); return `function [${O.join(', ')}] = secim(${Array.from({length: n}, (_, i) => 'u' + (i + 1)).join(', ')})\n${O.map(o => o + ' = 0;').join(' ')}\n${E.map((e, i) => `${i ? 'elseif' : 'if'} ${e}\n  ${O[i]} = 1;`).join('\n')}\n${els ? `else\n  ${O[m - 1]} = 1;\n` : ''}end\nend`; }); T.If.lf.par = [];
  LF('SwitchCase', 'Switch Case (değere göre alt sistem)', {CaseConditions: '{1}', ShowDefaultCase: 'on'}, (b, S) => { const g = k => b.p && b.p[k] != null ? b.p[k] : D.SwitchCase[k], C = splitTop(String(g('CaseConditions')).trim().replace(/^\{|\}$/g, '')), df = !/off/.test(g('ShowDefaultCase')), m = C.length + (df ? 1 : 0), O = Array.from({length: m}, (_, i) => 'y' + (i + 1)); return `function [${O.join(', ')}] = durum(u)\n${O.map(o => o + ' = 0;').join(' ')}\nswitch fix(u)\n${C.map((c, i) => `case {${c.replace(/[[\]{}]/g, ' ').trim().split(/[\s,]+/).join(', ')}}\n  ${O[i]} = 1;`).join('\n')}\n${df ? `otherwise\n  ${O[m - 1]} = 1;\n` : ''}end\nend`; }); T.SwitchCase.lf.par = [];
  // Merge: girişlerden o adımda çalışan koşullu alt sisteminki geçer, hiçbiri çalışmadıysa son değer kalır
  D.Merge = {Inputs: '2', InitialOutput: '[]'}; def('Merge', {nin: c => Math.max(1, +c.S('Inputs') || 2), majorOnly: true, out: c => { const w = Math.max(...c.w.in); if (c.w.in.some(v => v !== 1 && v !== w)) err('birleştirilen sinyallerin boyutları farklı', c.b); return [w]; }, b0: c => { const s = String(c.S('InitialOutput') || '').replace(/[[\]\s]/g, ''), v = s ? c.P('InitialOutput') : [0]; return Array.from({length: c.w.out[0]}, (_, i) => at(v, i) || 0); }, emit(c, g) { if (c.mg.every(q => q == null)) err('Merge girişleri koşullu (If, Switch Case, etkinleştirmeli) alt sistemlerden gelmeli', c.b); c.mg.forEach((q, k) => { if (!c.src[k]) return; if (q != null) g.w(`if (${g.guard(q)}) {`); for (let i = 0; i < c.w.out[0]; i++) g.w(`  ${g.y(i)} = ${U(c, g, k, i)};`); if (q != null) g.w('}'); }); }});
  // Data Store: yazma adım sonunda işler; aynı adımda okuyan blok önceki değeri görür
  D.DataStoreMemory = {DataStoreName: 'A', InitialValue: '0'}; D.DataStoreRead = {DataStoreName: 'A', SampleTime: '-1'}; D.DataStoreWrite = {DataStoreName: 'A', SampleTime: '-1'};
  def('DataStoreMemory', {nin: 0, nout: () => 0, out: () => [], nd: c => c.P('InitialValue').length, d0: c => Array.from(c.P('InitialValue')), emit() {}}); def('DataStoreRead', {nin: 0, out: c => [c.ds ? c.ds.P('InitialValue').length : 1], majorOnly: true, shape: c => { const m = c.ds && c.ds.M('InitialValue'); return [m && m.r > 1 && m.c > 1 ? [m.r, m.c] : null]; }, emit(c, g) { for (let i = 0; i < c.w.out[0]; i++) g.w(`${g.y(i)} = ${g.dOf(c.ds, i)};`); }});
  def('DataStoreWrite', {nout: () => 0, out: () => [], nofeed: false, majorOnly: true, emit() {}, update(c, g) { const n = c.ds.nd; if (c.w.in[0] !== 1 && c.w.in[0] !== n) err(`veri deposu ${n} elemanlı, giriş ${c.w.in[0]}`, c.b); for (let i = 0; i < n; i++) g.w(`${g.dOf(c.ds, i)} = ${U(c, g, 0, i)};`); }});
  D.BusAssignment = {AssignedSignals: 'signal1'}; def('BusAssignment', {nin: c => 1 + Math.max(1, (c.S('AssignedSignals') || '').split(',').filter(s => s.trim()).length), out: c => [c.w.in[0]], shape: () => [null], emit(c, g) { const put = new Map(); c.busSel().forEach((q, k) => { if (c.w.in[k + 1] !== q.w) err(`"${c.S('AssignedSignals').split(',')[k]}" ${q.w} elemanlı, atanan ${c.w.in[k + 1]}`, c.b); for (let i = 0; i < q.w; i++) put.set(q.off + i, g.u(k + 1, i)); }); for (let i = 0; i < c.w.out[0]; i++) g.w(`${g.y(i)} = ${put.has(i) ? put.get(i) : g.u(0, i)};`); }});

  /* --- Uçuş mekaniği (alt sistem olarak açılır) --- */
  const mac = () => { const bl = [], ln = []; let id = 0; return {bl, ln, B(type, name, p) { const b = {id: ++id, type, name, x: 0, y: 0, w: 40, h: 30, p: p || {}}; bl.push(b); return b; }, L(a, i, b, j) { ln.push({s: [a.id, i], d: [b.id, j]}); }, out(vars) { return {sub: {blocks: bl, lines: ln}, mask: {vars, init: ''}}; }}; };
  const EOMh = `Vbd = F(:)/mass - cross(w, V);\nIw = I*w;\nwd = I\\(M(:) - cross(w, Iw));\nVe = R'*V;\nAbe = F(:)/mass;`;
  const six = quat => b => { const k = mac(), g = n => b.p[n] != null ? b.p[n] : D[b.type][n], F = k.B('Inport', 'F', {Port: '1'}), M = k.B('Inport', 'M', {Port: '2'}), f = k.B('MATLABFunction', 'hareket', {Script: quat ? `function [Vbd, wd, qd, Ve, R, e, Abe] = eom(F, M, V, w, q, mass, I, kq)\n${Q2D.replace('R = ', 'n = norm(q); q = q/n; R = ')}\n${EOMh}\nep = kq*(1 - n^2);\nqd = 0.5*n*[-q(2)*w(1) - q(3)*w(2) - q(4)*w(3); q(1)*w(1) - q(4)*w(2) + q(3)*w(3); q(4)*w(1) + q(1)*w(2) - q(2)*w(3); -q(3)*w(1) + q(2)*w(2) + q(1)*w(3)] + ep*n*q;\ne = [atan2(R(2,3), R(3,3)); asin(min(max(-R(1,3), -1), 1)); atan2(R(1,2), R(1,1))];\nend` : `function [Vbd, wd, ed, Ve, R, Abe] = eom(F, M, V, w, e, mass, I)\na = e(1); b = e(2); c = e(3);\n${DCM}\n${EOMh}\ned = [w(1) + (w(2)*sin(a) + w(3)*cos(a))*tan(b); w(2)*cos(a) - w(3)*sin(a); (w(2)*sin(a) + w(3)*cos(a))/cos(b)];\nend`});
    f.params = quat ? ['mass', 'I', 'kq'] : ['mass', 'I']; const V = k.B('Integrator', 'Vb', {InitialCondition: 'Vm_0'}), W = k.B('Integrator', 'w', {InitialCondition: 'pm_0'}), E = k.B('Integrator', quat ? 'q' : 'euler', quat ? {InitialConditionSource: 'external'} : {InitialCondition: 'eul_0'}), X = k.B('Integrator', 'Xe', {InitialCondition: 'xme_0'}); k.L(F, 1, f, 1); k.L(M, 1, f, 2); if (quat) { const e0 = k.B('Constant', 'euler0', {Value: 'eul_0'}), q0 = k.B('EulerToQuat', 'q0'); k.L(e0, 1, q0, 1); k.L(q0, 1, E, 2); } k.L(V, 1, f, 3); k.L(W, 1, f, 4); k.L(E, 1, f, 5); k.L(f, 1, V, 1); k.L(f, 2, W, 1); k.L(f, 3, E, 1); k.L(f, 4, X, 1);
    const O = [['Ve', f, 4], ['Xe', X, 1], ['phi theta psi', quat ? f : E, quat ? 6 : 1], ['DCMbe', f, 5], ['Vb', V, 1], ['w', W, 1], ['dw', f, 2], ['Abb', f, 1]]; if (/on/.test(g('abi_flag'))) O.push(['Abe', f, quat ? 7 : 6]); O.forEach(([n, s, i], j) => k.L(s, i, k.B('Outport', n, {Port: String(j + 1)}), 1));
    const vars = [{n: 'mass', v: g('mass')}, {n: 'I', v: g('inertia')}, ...['Vm_0', 'eul_0', 'pm_0', 'xme_0'].map(n => ({n, v: g(n)}))], o = k.out(vars); for (const v of o.mask.vars) if (/_0$/.test(v.n)) v.v = `reshape(${v.v}, 3, 1)`; if (quat) { vars.push({n: 'kq', v: g('k_quat')}); } return o; };
  const D6 = {mass: '1', inertia: 'eye(3)', xme_0: '[0 0 0]', Vm_0: '[0 0 0]', eul_0: '[0 0 0]', pm_0: '[0 0 0]', abi_flag: 'off'};
  SIM.MACRO = {SixDOFEuler: six(false), SixDOFQuat: six(true), ThreeDOF: b => { const k = mac(), g = n => b.p[n] != null ? b.p[n] : D.ThreeDOF[n], P = ['Fx', 'Fz', 'My'].map((n, i) => k.B('Inport', n, {Port: String(i + 1)})), f = k.B('MATLABFunction', 'hareket', {Script: `function [sd, X, A, th, q, qd, Vb] = eom3(Fx, Fz, My, s, mass, Iyy, grav)\n% s: [theta; q; u; w; xe; ze]\ngx = -grav*sin(s(1)); gz = grav*cos(s(1));\nax = Fx/mass + gx - s(2)*s(4); az = Fz/mass + gz + s(2)*s(3); qd = My/Iyy;\nsd = [s(2); qd; ax; az; s(3)*cos(s(1)) + s(4)*sin(s(1)); -s(3)*sin(s(1)) + s(4)*cos(s(1))];\nX = [s(5); s(6)]; A = [ax; az]; th = s(1); q = s(2); Vb = [s(3); s(4)];\nend`}); f.params = ['mass', 'Iyy', 'grav']; const I = k.B('Integrator', 'durum', {InitialCondition: '[theta_0; q_0; v_0*cos(alpha_0); v_0*sin(alpha_0); reshape(pos_0, 2, 1)]'}); P.forEach((q, i) => k.L(q, 1, f, i + 1)); k.L(I, 1, f, 4); k.L(f, 1, I, 1); [['theta', 4], ['wy', 5], ['dwy', 6], ['Xe Ze', 2], ['Ubody Wbody', 7], ['Axb Azb', 3]].forEach(([n, i], j) => k.L(f, i, k.B('Outport', n, {Port: String(j + 1)}), 1)); return k.out(['mass', 'Iyy', 'grav', 'v_0', 'theta_0', 'alpha_0', 'q_0', 'pos_0'].map(n => ({n, v: g(n)}))); }};
  D.SixDOFEuler = D6; D.SixDOFQuat = Object.assign({}, D6, {k_quat: '1.0'}); D.ThreeDOF = {mass: '1', Iyy: '1', grav: '9.81', v_0: '100', theta_0: '0', alpha_0: '0', q_0: '0', pos_0: '[0 0]'}; for (const n in SIM.MACRO) T[n] = {type: n, macro: true};

  /* ---------- Yorumlayıcıyla çalışan bloklar (yalnız simülasyon) ---------- */
  const mk = (r, c, v) => new MLAB.M(r, c, v instanceof Float64Array ? v : Float64Array.from(v)), arr = v => { if (!v || !v.re) throw new Error('işlev sayısal değer döndürmedi'); return Array.from(v.re); };
  // çevrilemeyen MATLAB Function: aynı betik yorumlayıcıda çağrılır
  SIM.hostFn = (c, src, o, e0) => {
    const interp = !!c.b.interp, ast = (() => { try { return MLAB.parse(src); } catch (_) { return null; } })(); if (!ast || !ast.funcs[0]) return null; const f0 = ast.funcs[0], par = new Set(c.b.params || []), ins = f0.ins.filter(n => !par.has(n)); if (f0.ins.includes('varargin') || !o.ev.fresh) return null;
    const expr = interp ? src.split('\n')[1].replace(/^\s*y\s*=\s*/, '').replace(/;\s*$/, '') : null, h = {it: null, init() { h.it = o.ev.fresh(); if (!interp) h.it.load(src); h.pv = {}; for (const n of par) { const q = c.b.data && c.b.data[n]; h.it.run(`zp__ = ${q == null || q === '' ? n : q};`); h.pv[n] = h.it.getVar(h.it.base, 'zp__'); } }, call(L) { const it = h.it; let r; try { if (interp) { it.base.vars.set('u', L[0]); it.run(`zy__ = double(${expr});`); r = [it.getVar(it.base, 'zy__')]; } else { let k = 0; r = it.callNamed(f0.name, f0.ins.map(n => par.has(n) ? h.pv[n] : L[k++]), f0.outs.length); } } catch (e) { throw new Error(`${c.path}: ${e.message}`); } return r; }}; let W = null, SH = null, key = '';
    const me = {ins, outs: f0.outs, nd: 0, pers: /^\s*persistent\b/m.test(src), d0: () => [], host: h, get shapes() { return SH; }, widths(win, shin) { const k = win.join() + '|' + (shin || []).map(q => q ? q.join('x') : '').join(); if (k === key) return W; h.init(); let r; try { r = h.call(win.map((w, i) => { const q = shin && shin[i]; return mk(q ? q[0] : w, q ? q[1] : 1, Array(w).fill(0)); })); } catch (e) { err(`MATLAB işlevi çalışmadı: ${e.message}. (Çeviri: ${e0.message})`, c.b); } W = r.map(v => arr(v).length); SH = r.map(v => !interp && v.c > 1 ? [v.r, v.c] : null); key = k; return W; },
      emit(c2, g) { g.w(`{ const r_ = ${g.host()}.run(t, [${c2.w.in.map((w, k) => `[${Array.from({length: w}, (_, i) => g.u(k, i)).join(', ')}]`).join(', ')}]);`); W.forEach((w, k) => { for (let i = 0; i < w; i++) g.w(`${g.y(i, k)} = r_[${k}][${i}];`); }); g.w('}'); }};
    c.host = o.hosts.length; o.hosts.push({init: () => h.init(), run(t, L) { const sh = c.sh.in; const r = h.call(L.map((v, i) => mk(sh[i] ? sh[i][0] : v.length, sh[i] ? sh[i][1] : 1, v))); return r.map((v, k) => { const a = arr(v); if (a.length !== W[k]) throw new Error(`${c.path}: ${k + 1}. çıkışın boyutu değişti (${W[k]} → ${a.length})`); return a; }); }}); return me; };

  /* --- .m S-Function --- */
  T.SFunction = {type: 'SFunction', nin: c => c.b.nin == null ? 1 : c.b.nin, nout: c => c.b.nout == null ? 1 : c.b.nout, out: c => c.sf ? c.sf.out(c) : [1]}; D.SFunction = {FunctionName: '', Parameters: ''};
  const SIMSIZES = `function s = simsizes(z)\nif nargin == 0\n s = struct('NumContStates',0,'NumDiscStates',0,'NumOutputs',0,'NumInputs',0,'DirFeedthrough',0,'NumSampleTimes',0);\nelseif isstruct(z)\n s = [z.NumContStates z.NumDiscStates z.NumOutputs z.NumInputs 0 z.DirFeedthrough z.NumSampleTimes];\nelse\n s = struct('NumContStates',z(1),'NumDiscStates',z(2),'NumOutputs',z(3),'NumInputs',z(4),'DirFeedthrough',z(6),'NumSampleTimes',z(7));\nend\nend\n`;
  const PF = "p = struct('Dimensions', 1, 'DirectFeedthrough', true, 'DatatypeID', 0, 'Complexity', 'Real', 'SamplingMode', 'Sample', 'Data', 0, 'SampleTime', [0 0], 'DimensionsMode', 'Fixed', 'Name', '');";
  const RT = `classdef SFRT_ < handle
 properties
  NumInputPorts = 1; NumOutputPorts = 1; NumContStates = 0; NumDworks = 0; NumPWork = 0; NumDialogPrms = 0; NumRuntimePrms = 0; NumSampleTimes = 1; SampleTimes = [0 0]; DialogPrmsTunable = {}; SimStateCompliance = ''; OperatingPointCompliance = ''; AllowSignalsWithMoreThan2D = false; OutputsAreComplex = false; BlockHandle = 0; CurrentTime = 0; IsMajorTimeStep = true; NextTimeHit = 0; InputPort; OutputPort; Dwork; ContStates; Derivatives; DialogPrm; M_ = struct();
 end
 methods
  function o = SFRT_()
   ${PF}
   o.InputPort = repmat(p, 1, 16); o.OutputPort = repmat(p, 1, 16);
   o.Dwork = repmat(struct('Name', '', 'Dimensions', 1, 'DatatypeID', 0, 'Complexity', 'Real', 'UsedAsDiscState', false, 'Data', 0), 1, 32);
   o.ContStates = struct('Data', []); o.Derivatives = struct('Data', []); o.DialogPrm = repmat(struct('Data', 0), 1, 32);
  end
  function RegBlockMethod(o, n, f)
   o.M_.(n) = f;
  end
  function SetPreCompInpPortInfoToDynamic(o)
   for k = 1:16, o.InputPort(k).Dimensions = -1; end
  end
  function SetPreCompOutPortInfoToDynamic(o)
   for k = 1:16, o.OutputPort(k).Dimensions = -1; end
  end
  function SetPreCompPortInfoToDefaults(o)
  end
  function SetAccelRunOnTLC(o, x)
  end
  function SetSimViewingDevice(o, x)
  end
  function AutoRegRuntimePrms(o)
  end
  function AutoUpdateRuntimePrms(o)
  end
  function r = has_(o, n)
   r = isfield(o.M_, n);
  end
  function run_(o, n)
   if isfield(o.M_, n), f = o.M_.(n); f(o); end
  end
 end
end
`;
  /* o: {ev, num, withFiles, warn, forC, hosts}. c.sf: {nx, nd, x0, d0, ts, off, feed, out(c), emit, update, deriv, prep(c)} */
  SIM.sfunInit = (c, src, o) => {
    const b = c.b, nm = String(b.p.FunctionName || '').trim(); let ast; try { ast = MLAB.parse(src); } catch (e) { err(`S-Function ${nm}: ${e.message}`, b); } const f0 = ast.funcs[0]; if (!f0) err(`S-Function ${nm}: function satırı yok`, b); const fail = e => err(`S-Function ${nm}: ${e.message}`, b), P = splitTop(b.p.Parameters), full = o.withFiles(src), fresh = () => { if (!o.ev.fresh) err('S-Function için yorumlayıcı gerekli', b); return o.ev.fresh(); };
    const sts = (S, sf) => { S = S.length ? S : [0, 0]; if (S.length > 2) err(`S-Function ${nm}: birden çok örnekleme zamanı desteklenmiyor`, b); const [q, f] = [S[0], S[1] || 0]; if (q === -2) err(`S-Function ${nm}: değişken örnekleme zamanı desteklenmiyor`, b); sf.ts = q === -1 ? null : q; sf.off = q > 0 ? f : 0; if (q === 0 && f === 1) c.mo = true; if (sf.nd && !sf.nx && q <= 0) c.mo = true; };
    const inW = () => c.w.in.reduce((a, w) => a + w, 0), flatU = g => { const L = []; c.w.in.forEach((w, k) => { for (let i = 0; i < w; i++) L.push([k, i]); }); return i => L[i] ? g.u(L[i][0], L[i][1]) : '0.0'; }, pv = {};
    if (f0.ins.length !== 1) {   // Level-1: [sys, x0, str, ts] = f(t, x, u, flag, p1, …)
      const it = fresh(), pn = P.map((_, i) => 'zp' + (i + 1) + '__'); let R; const setP = z => P.forEach((q, i) => { try { z.run(`${pn[i]} = ${q};`); } catch (e) { err(`${nm} parametresi ${q}: ${e.message}`, b); } }), ld = z => { z.load(SIMSIZES); z.load(full); }, pvals = z => pn.map(n => z.getVar(z.base, n)); setP(it); ld(it); try { R = it.callNamed(f0.name, [mk(0, 0, []), mk(0, 0, []), mk(0, 0, []), mk(1, 1, [0]), ...pvals(it)], Math.min(4, f0.outs.length)); } catch (e) { fail(e); }
      const z = arr(R[0]), [nx, nd, no, ni] = z, x0 = R[1] ? arr(R[1]) : [], sf = c.sf = {nx, nd, feed: !!z[5], x0: Array.from({length: nx}, (_, i) => x0[i] || 0), d0: Array.from({length: nd}, (_, i) => x0[nx + i] || 0), update: nd > 0}; if (z.length < 7) err(`S-Function ${nm}: boyut bilgisi eksik`, b); sts(R[3] && R[3].re ? (R[3].r > 1 ? err(`S-Function ${nm}: birden çok örnekleme zamanı desteklenmiyor`, b) : arr(R[3])) : [0, 0], sf);
      sf.out = cc => { const w = inW(); if (ni >= 0 && w !== ni) err(`S-Function ${nm}: ${ni} elemanlı giriş bekliyor, ${w} bağlı`, b); return [no < 0 ? w : Math.max(1, no)]; };
      const parN = f0.ins.slice(4, 4 + P.length), mkF = (flag, name) => SIM.fnCompile(`function sys = ${name}(t_, x_, u_${parN.length ? ', ' + parN.join(', ') : ''})\nsys = ${f0.name}(t_, x_, u_, ${flag}${parN.length ? ', ' + parN.join(', ') : ''});\nend\n` + full, n => o.num(P[parN.indexOf(n.split('.')[0].replace(/^isstruct\(/, '').replace(/\)$/, ''))] === undefined ? n : n.replace(/^(isstruct\()?(\w+)/, (q, a, w) => (a || '') + (parN.includes(w) ? P[parN.indexOf(w)] : w)), n), {id: b.id, name: b.name, params: parN, data: {}}, false);
      const wrap = (g, us, ys) => Object.assign(Object.create(g), {u: (k, i) => k === 0 ? g.t : k === 1 ? (i < nx ? g.x(i) : g.d(i - nx)) : us(i), y: ys});
      sf.prep = () => { const wi = [1, nx + nd, inW()], want = (f, n) => { const w = f.widths(wi); if (f.nd || w[0] !== n) err(`S-Function ${nm}: beklenen ${n} değer, dönen ${w[0]}`, b); return f; };
        try { const fo = no !== 0 ? want(mkF(3, 'sfo_'), c.w.out[0]) : null, fd = nx ? want(mkF(1, 'sfd_'), nx) : null, fu = nd ? want(mkF(2, 'sfu_'), nd) : null; const em = (f, g, ys) => f.emit({w: {in: wi}, sh: {in: [null, null, null]}}, wrap(g, flatU(g), ys)); sf.emit = (cc, g) => em(fo, g, i => g.y(i)); sf.deriv = (cc, g) => em(fd, g, i => g.dx(i)); sf.update = nd ? (cc, g) => { const a = Array.from({length: nd}, (_, i) => g.tmp('0.0')); em(fu, g, i => a[i]); a.forEach((q, i) => g.w(`${g.d(i)} = ${q};`)); } : null; }
        catch (e) { if (!(e instanceof SimError)) throw e; if (o.forC) err(`S-Function ${nm} C koduna çevrilemedi: ${e.message.replace(/^MATLAB Function/, '')}`, b); o.warn.push(`${c.path}: S-Function yorumlayıcıyla çalışır (yavaştır, C'ye çevrilmez): ${e.message.replace(/^MATLAB Function/, '')}`);
          let z2 = null, pa = null; const H = {init() { z2 = fresh(); setP(z2); ld(z2); pa = pvals(z2); }, run(flag, t, x, u) { try { return arr(z2.callNamed(f0.name, [mk(1, 1, [t]), mk(x.length, 1, x), mk(u.length, 1, u), mk(1, 1, [flag]), ...pa], 1)[0]); } catch (e2) { throw new Error(`${c.path}: ${e2.message}`); } }}; c.host = o.hosts.length; o.hosts.push(H);
          const call = (g, flag) => { const us = flatU(g); return `${g.host()}.run(${flag}, t, [${Array.from({length: nx + nd}, (_, i) => i < nx ? g.x(i) : g.d(i - nx)).join(', ')}], [${Array.from({length: inW()}, (_, i) => us(i)).join(', ')}])`; }, put = (g, flag, n, f) => { g.w(`{ const r_ = ${call(g, flag)}; if (r_.length !== ${n}) throw new Error(${JSON.stringify(c.path + ': S-Function yanlış sayıda değer döndürdü')});`); for (let i = 0; i < n; i++) g.w(`${f(i)} = r_[${i}];`); g.w('}'); };
          sf.emit = (cc, g) => put(g, 3, c.w.out[0], i => g.y(i)); sf.deriv = (cc, g) => put(g, 1, nx, i => g.dx(i)); sf.update = nd ? (cc, g) => put(g, 2, nd, i => g.d(i)) : null; } }; return; }
    // Level-2: function f(block)
    const boot = z => { z.load(RT); z.load(full); z.run('b__ = SFRT_();'); P.forEach((q, i) => { try { z.run(`zq__ = ${q}; b__.DialogPrm(${i + 1}).Data = zq__;`); } catch (e) { err(`${nm} parametresi ${q}: ${e.message}`, b); } }); try { z.run(`${f0.name}(b__);`); } catch (e) { fail(e); } }, num = (z, e) => { z.run(`zn__ = double(${e});`); return arr(z.getVar(z.base, 'zn__')); };
    let it = fresh(); boot(it); const np = num(it, '[b__.NumInputPorts b__.NumOutputPorts b__.NumContStates]'), nI = np[0], nO = np[1], nx = np[2], dimI = [], dimO = [], feed = []; for (let i = 1; i <= nI; i++) { dimI.push(num(it, `b__.InputPort(${i}).Dimensions`)); feed.push(num(it, `b__.InputPort(${i}).DirectFeedthrough`)[0] !== 0); } for (let i = 1; i <= nO; i++) dimO.push(num(it, `b__.OutputPort(${i}).Dimensions`)); if (nO < 1) err(`S-Function ${nm}: çıkışı yok`, b);
    const pd = q => q.length === 1 ? q[0] : q[0] < 0 ? -1 : q[0] * q[1], sf = c.sf = {nx, nd: 0, feed: feed.some(Boolean), x0: Array(nx).fill(0), d0: [], update: false}; sts(num(it, 'b__.SampleTimes(1, :)'), sf); if (num(it, 'size(b__.SampleTimes, 1)')[0] > 1) err(`S-Function ${nm}: birden çok örnekleme zamanı desteklenmiyor`, b); if (nI !== c.src.length && c.src.length && b.nin != null && nI !== b.nin) err(`S-Function ${nm}: ${nI} giriş kapısı istiyor, blokta ${b.nin} var`, b);
    sf.out = () => { c.w.in.forEach((w, k) => { const q = dimI[k] ? pd(dimI[k]) : -1; if (q >= 0 && q !== w) err(`S-Function ${nm}: ${k + 1}. giriş ${q} elemanlı olmalı, ${w} bağlı`, b); }); return dimO.map(q => pd(q) < 0 ? c.w.in[0] || 1 : pd(q)); };
    const shp = (q, w) => q && q.length === 2 && q[0] > 0 ? [q[0], q[1]] : [w, 1], start = (z, wi, wo) => { boot(z); wi.forEach((w, i) => { const [r, k] = shp(dimI[i], w); z.run(`b__.InputPort(${i + 1}).Dimensions = ${w}; b__.InputPort(${i + 1}).Data = zeros(${r}, ${k});`); }); wo.forEach((w, i) => { const [r, k] = shp(dimO[i], w); z.run(`b__.OutputPort(${i + 1}).Dimensions = ${w}; b__.OutputPort(${i + 1}).Data = zeros(${r}, ${k});`); }); z.run(`b__.ContStates.Data = zeros(${nx}, 1); b__.Derivatives.Data = zeros(${nx}, 1);`); for (const m of ['CheckParameters', 'PostPropagationSetup', 'DoPostPropSetup']) z.run(`b__.run_('${m}');`); z.run('for k__ = 1:b__.NumDworks, b__.Dwork(k__).Data = zeros(b__.Dwork(k__).Dimensions, 1); end'); for (const m of ['Start', 'InitializeConditions']) z.run(`b__.run_('${m}');`); };
    sf.prep = () => { const z = fresh(); try { start(z, c.w.in, c.w.out); } catch (e) { if (e instanceof SimError) throw e; fail(e); } sf.x0 = nx ? num(z, 'b__.ContStates.Data') : []; const nW = num(z, 'b__.NumDworks')[0], dw = []; for (let i = 1; i <= nW; i++) dw.push(num(z, `b__.Dwork(${i}).Data`)); const has = m => num(z, `b__.has_('${m}')`)[0] !== 0, hasU = has('Update'), hasD = has('Derivatives'), hasO = has('Outputs'); if (nx && !hasD) err(`S-Function ${nm}: Derivatives yöntemi yok`, b); if (nW || hasU) c.mo = !nx;
      try { native(dw, {hasU, hasD, hasO}); } catch (e) { if (!(e instanceof SimError)) throw e; if (o.forC) err(`S-Function ${nm} C koduna çevrilemedi: ${e.message.replace(/^MATLAB Function/, '')}`, b); o.warn.push(`${c.path}: S-Function yorumlayıcıyla çalışır (yavaştır, C'ye çevrilmez): ${e.message.replace(/^MATLAB Function/, '')}`); hosted({hasU, hasD}); } };
    // Data erişimleri düz değişkene çevrilip sim3.js ile derlenir
    const native = (dw, h) => { const reg = {}; for (const m of full.matchAll(/RegBlockMethod\(\s*'(\w+)'\s*,\s*@(\w+)\s*\)/g)) reg[m[1]] = m[2]; const wD = dw.map(q => q.length), nd = wD.reduce((a, q) => a + q, 0), wo = c.w.out, fnOf = m => ast.funcs.find(f => f.name === reg[m]) || err(`${m} işlevi bulunamadı`, b), lines = full.split('\n');
      const body = m => { const f = fnOf(m), v = f.ins[0]; if (!v) err(`${m} işlevinin girişi yok`, b); const re = new RegExp('^\\s*function\\b[^\\n]*\\b' + f.name + '\\s*\\(', 'm'), i0 = lines.findIndex(l => re.test(l)); let i1 = i0 + 1; while (i1 < lines.length && !/^\s*function\b/.test(lines[i1])) i1++; let L = lines.slice(i0 + 1, i1); const used = ast.funcs.filter(q => q !== f).map(q => q.name); let s = L.join('\n').replace(/%.*$/gm, ''); const oe = (s.match(/\b(if|for|while|switch|try)\b/g) || []).length, ce = (s.match(/(^|[;,\s])end\b(?!\s*[\d)+\-*/:])/g) || []).length; if (ce > oe) s = s.replace(/\bend\s*;?\s*$/, '');
        s = s.replace(new RegExp(`\\b${v}\\.InputPort\\(\\s*(\\d+)\\s*\\)\\.Data\\b`, 'g'), 'u$1_').replace(new RegExp(`\\b${v}\\.OutputPort\\(\\s*(\\d+)\\s*\\)\\.Data\\b`, 'g'), 'y$1_').replace(new RegExp(`\\b${v}\\.Dwork\\(\\s*(\\d+)\\s*\\)\\.Data\\b`, 'g'), 'w$1_').replace(new RegExp(`\\b${v}\\.DialogPrm\\(\\s*(\\d+)\\s*\\)\\.Data\\b`, 'g'), 'p$1_').replace(new RegExp(`\\b${v}\\.ContStates\\.Data\\b`, 'g'), 'x_').replace(new RegExp(`\\b${v}\\.Derivatives\\.Data\\b`, 'g'), 'dx_').replace(new RegExp(`\\b${v}\\.CurrentTime\\b`, 'g'), 't_'); if (new RegExp(`\\b${v}\\b`).test(s)) err(`${m}: block nesnesi başka biçimde kullanılıyor`, b); return s; };
      const pn = P.map((_, i) => `p${i + 1}_`), IN = ['t_', 'x_', ...c.w.in.map((_, i) => `u${i + 1}_`), ...wD.map((_, i) => `w${i + 1}_`)], wi = [1, nx, ...c.w.in, ...wD], build = (m, outs, init) => { const s = body(m), Wo = outs.map(q => q[0]).filter(q => !/^w/.test(q) || new RegExp('\\b' + q + '\\s*(\\([^=]*\\))?\\s*=(?!=)').test(s)); return {o: Wo, f: Wo.length ? SIM.fnCompile(`function [${Wo.join(', ')}] = l2_(${IN.concat(pn).join(', ')})\n${init}\n${Wo.filter(q => /^w/.test(q)).map(q => `${q} = ${q} + 0;`).join(' ')}\n${s}\nend\n` + src.replace(/^/, ''), n => o.num(n.replace(/\bp(\d+)_/, (q, k) => `(${P[k - 1]})`), n), {id: b.id, name: b.name, params: pn, data: {}}, false) : null}; };
      const DW = wD.map((_, i) => [`w${i + 1}_`]), fo = h.hasO ? build('Outputs', [...wo.map((_, i) => [`y${i + 1}_`]), ...DW], wo.map((w, i) => { const [r, k] = shp(dimO[i], w); return `y${i + 1}_ = zeros(${r}, ${k});`; }).join(' ')) : null, fd = nx ? build('Derivatives', [['dx_']], `dx_ = zeros(${nx}, 1);`) : null, fu = h.hasU ? build('Update', DW, '') : null, sh = [null, null, ...c.w.in.map((w, i) => shp(dimI[i], w)[1] > 1 ? shp(dimI[i], w) : null), ...wD.map(() => null)];
      for (const q of [fo, fd, fu]) if (q && q.f) { const w = q.f.widths(wi, sh); if (q.f.nd) err('persistent kullanıyor', b); q.o.forEach((n, k) => { const e = n[0] === 'y' ? wo[parseInt(n.slice(1)) - 1] : n[0] === 'w' ? wD[parseInt(n.slice(1)) - 1] : nx; if (w[k] !== e) err(`${n} boyutu ${w[k]}, beklenen ${e}`, b); }); }
      const off = []; let q0 = 0; for (const w of wD) { off.push(q0); q0 += w; } sf.nd = nd; sf.d0 = dw.flat(); const nI2 = c.w.in.length, em = (q, g) => { if (!q || !q.f) return; const T0 = q.o.map((n, k) => n[0] === 'w' ? Array.from({length: wD[parseInt(n.slice(1)) - 1]}, () => g.tmp('0.0')) : null); q.f.emit({w: {in: wi}, sh: {in: sh}}, Object.assign(Object.create(g), {u: (k, i) => k === 0 ? g.t : k === 1 ? g.x(i) : k < 2 + nI2 ? g.u(k - 2, i) : g.d(off[k - 2 - nI2] + i), y: (i, k) => { const n = q.o[k || 0]; return n[0] === 'y' ? g.y(i, parseInt(n.slice(1)) - 1) : n[0] === 'w' ? T0[k || 0][i] : g.dx(i); }})); q.o.forEach((n, k) => { if (n[0] === 'w') T0[k].forEach((v, i) => g.w(`if (${g.major}) ${g.d(off[parseInt(n.slice(1)) - 1] + i)} = ${v};`)); }); };
      sf.emit = (cc, g) => em(fo, g); sf.deriv = (cc, g) => em(fd, g); sf.update = fu && fu.f ? (cc, g) => em(fu, g) : null; };
    const hosted = h => { let z2 = null, bo = null; const H = {init() { z2 = fresh(); start(z2, c.w.in, c.w.out); }, set(t, x, u, maj) { const V = (n, v, r, k) => { z2.base.vars.set(n, mk(r == null ? v.length : r, k == null ? 1 : k, v)); }; V('zt__', [t]); V('zx__', x); u.forEach((q, i) => { const [r, k] = shp(dimI[i], q.length); V(`zu${i + 1}__`, q, r, k); }); z2.run(`b__.CurrentTime = zt__; b__.IsMajorTimeStep = ${maj ? 'true' : 'false'}; b__.ContStates.Data = zx__; ${u.map((_, i) => `b__.InputPort(${i + 1}).Data = zu${i + 1}__;`).join(' ')}`); }, run(m, t, x, u, maj) { try { H.set(t, x, u, maj); z2.run(`b__.run_('${m}');`); if (m === 'Outputs') return c.w.out.map((_, i) => num(z2, `b__.OutputPort(${i + 1}).Data`)); if (m === 'Derivatives') return num(z2, 'b__.Derivatives.Data'); return null; } catch (e) { throw new Error(`${c.path}: ${e.message}`); } }}; c.host = o.hosts.length; o.hosts.push(H); const arg = g => `t, [${Array.from({length: nx}, (_, i) => g.x(i)).join(', ')}], [${c.w.in.map((w, k) => `[${Array.from({length: w}, (_, i) => g.u(k, i)).join(', ')}]`).join(', ')}]`;
      sf.emit = (cc, g) => { g.w(`{ const r_ = ${g.host()}.run('Outputs', ${arg(g)}, major);`); c.w.out.forEach((w, k) => { for (let i = 0; i < w; i++) g.w(`${g.y(i, k)} = r_[${k}][${i}];`); }); g.w('}'); }; sf.deriv = (cc, g) => { g.w(`{ const r_ = ${g.host()}.run('Derivatives', ${arg(g)}, 0);`); for (let i = 0; i < nx; i++) g.w(`${g.dx(i)} = r_[${i}];`); g.w('}'); }; sf.update = h.hasU ? (cc, g) => g.w(`${g.host()}.run('Update', ${arg(g)}, 1);`) : null; };
  };
})();
