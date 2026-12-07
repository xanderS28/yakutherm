// ===== MOTOR TERMODINÁMICO IAPWS-IF97 COMPLETO (Regiones 1, 2, 3, 4 y 5) =====
// Constantes físicas del estándar IAPWS-IF97
const RG = 0.461526, TC = 647.096, PC = 22.064, RHOC = 322.0;
const TCR = TC, PCR = PC; // Aliases para compatibilidad completa

// ----- REGIÓN 1: Líquido comprimido (273.15 K <= T <= 623.15 K, Psat <= p <= 100 MPa) -----
const I1 = [0, 0, 0, 0, 0, 0, 0, 0, 1, 1, 1, 1, 1, 1, 2, 2, 2, 2, 2, 3, 3, 3, 4, 4, 4, 5, 8, 8, 21, 23, 29, 30, 31, 32];
const J1 = [-2, -1, 0, 1, 2, 3, 4, 5, -9, -7, -1, 0, 1, 3, -3, 0, 1, 3, 17, -4, 0, 6, -5, -2, 10, -8, -11, -6, -29, -31, -38, -39, -40, -41];
const N1 = [0.14632971213167, -0.84548187169114, -3.756360367204, 3.3855169168385, -0.95791963387872, 0.15772038513228, -0.016616417199501, 8.1214629983568e-4, 2.8319080123804e-4, -6.0706301565874e-4, -0.018990068218419, -0.032529748770505, -0.021841717175414, -5.283835796993e-5, -4.7184321073267e-4, -3.0001780793026e-4, 4.7661393906987e-5, -4.4141845330846e-6, -7.2694996297594e-16, -3.1679644845054e-5, -2.8270797985312e-6, -8.5205128120103e-10, -2.2425281908e-6, -6.5171222895601e-7, -1.4341729937924e-13, -4.0516996860117e-7, -1.2734301741641e-9, -1.7424871230634e-10, -6.8762131295531e-19, 1.4478307828521e-20, 2.6335781662795e-23, -1.1947622640071e-23, 1.8228094581404e-24, -9.3537087292458e-26];

function r1(T, p) {
  const pi = p / 16.53, tau = 1386 / T;
  let g = 0, gp = 0, gt = 0;
  for (let i = 0; i < 34; i++) {
    const a = 7.1 - pi, b = tau - 1.222, n = N1[i], I = I1[i], J = J1[i];
    g += n * (a ** I) * (b ** J);
    if (I > 0) gp -= n * I * (a ** (I - 1)) * (b ** J);
    if (J !== 0) gt += n * (a ** I) * J * (b ** (J - 1));
  }
  return {
    h: RG * T * tau * gt,
    s: RG * (tau * gt - g),
    v: RG * T * gp / (16.53 * 1000),
    T, p, region: 1
  };
}

// ----- REGIÓN 2: Vapor sobrecalentado -----
const J0 = [0, 1, -5, -4, -3, -2, -1, 2, 3];
const N0 = [-9.6927686500217, 10.086655968018, -0.005608791128302, 0.071452738081455, -0.40710498223928, 1.4240819171444, -4.383951131945, -0.28408632460772, 0.021268463753307];
const I2 = [1, 1, 1, 1, 1, 2, 2, 2, 2, 2, 3, 3, 3, 3, 3, 4, 4, 4, 5, 6, 6, 6, 7, 7, 7, 8, 8, 9, 10, 10, 10, 16, 16, 18, 20, 20, 20, 21, 22, 23, 24, 24, 24];
const J2 = [0, 1, 2, 3, 6, 1, 2, 4, 7, 36, 0, 1, 3, 6, 35, 1, 2, 3, 7, 3, 16, 35, 0, 11, 25, 8, 36, 13, 4, 10, 14, 29, 50, 57, 20, 35, 48, 21, 53, 39, 26, 40, 58];
const N2 = [-1.7731742473213e-3, -0.017834862292358, -0.045996013696365, -0.057581259083432, -0.05032527872793, -3.3032641670203e-5, -1.8948987516315e-4, -3.9392777243355e-3, -0.043797295650573, -2.6674547914087e-5, 2.0481737692309e-8, 4.3870667284435e-7, -3.227767723857e-5, -1.5033924542148e-3, -0.040668253562649, -7.8847309559367e-10, 1.2790717852285e-8, 4.8225372718507e-7, 2.2922076337661e-6, -1.6714766451061e-11, -2.1171472321355e-3, -23.895741934104, -5.905956432427e-18, -1.2621808899101e-6, -0.038946842435739, 1.1256211360459e-11, -8.2311340897998, 1.9809712802088e-8, 1.0406965210174e-19, -1.0234747095929e-13, -1.0018179379511e-9, -8.0882908646985e-11, 0.10693031879409, -0.33662250574171, 8.9185845355421e-25, 3.0629316876232e-13, -4.2002467698208e-6, -5.9056029685639e-26, 3.7826947613457e-6, -1.2768608934681e-15, 7.3087610595061e-29, 5.5414715350778e-17, -9.436970724121e-7];

function r2(T, p) {
  const tau = 540 / T;
  let g0 = Math.log(p), g0t = 0, g = 0, gp = 0, gt = 0;
  for (let i = 0; i < 9; i++) {
    g0 += N0[i] * (tau ** J0[i]);
    if (J0[i] !== 0) g0t += N0[i] * J0[i] * (tau ** (J0[i] - 1));
  }
  for (let i = 0; i < 43; i++) {
    const n = N2[i], I = I2[i], J = J2[i], b = tau - 0.5;
    g += n * (p ** I) * (b ** J);
    gp += n * I * (p ** (I - 1)) * (b ** J);
    if (J !== 0) gt += n * (p ** I) * J * (b ** (J - 1));
  }
  return {
    h: RG * T * tau * (g0t + gt),
    s: RG * (tau * (g0t + gt) - (g0 + g)),
    v: RG * T * (1 + p * gp) / (p * 1000),
    T, p, region: 2
  };
}

// ----- REGIÓN 3: Zona crítica y alta densidad (Ecuación fundamental de Helmholtz) -----
const N3 = [-15.732845290239, 20.944396974307, -7.6867707878716, 2.6185947787954, -2.808078114862, 1.2053369696517, -0.0084566812812502, -1.2654315477714, -1.1524407806681, 0.88521043984318, -0.64207765181607, 0.38493460186671, -0.85214708824206, 4.8972281541877, -3.0502617256965, 0.039420536879154, 0.12558408424308, -0.2799932969871, 1.389979956946, -2.018991502357, -0.0082147637173963, -0.47596035734923, 0.0439840744735, -0.44476435428739, 0.90572070719733, 0.70522450087967, 0.10770512626332, -0.32913623258954, -0.50871062041158, -0.022175400873096, 0.094260751665092, 0.16436278447961, -0.013503372241348, -0.014834345352472, 0.00057922953628084, 0.0032308904703711, 8.0964802996215e-05, -0.00016557679795037, -4.4923899061815e-05];
const I3 = [0, 0, 0, 0, 0, 0, 0, 1, 1, 1, 1, 2, 2, 2, 2, 2, 2, 3, 3, 3, 3, 3, 4, 4, 4, 4, 5, 5, 5, 6, 6, 6, 7, 8, 9, 9, 10, 10, 11];
const J3 = [0, 1, 2, 7, 10, 12, 23, 2, 6, 15, 17, 0, 2, 6, 7, 22, 26, 0, 2, 4, 16, 26, 0, 2, 4, 26, 1, 3, 26, 0, 2, 26, 2, 26, 2, 26, 0, 1, 26];

function r3_rhoT(rho, T) {
  const d = rho / RHOC, tau = TC / T;
  let phi = 1.0658070028513 * Math.log(d);
  let phid = 1.0658070028513 / d;
  let phidd = -1.0658070028513 / (d * d);
  let phit = 0;
  for (let i = 0; i < 39; i++) {
    const n = N3[i], I = I3[i], J = J3[i];
    const dI = d ** I, tauJ = tau ** J;
    phi += n * dI * tauJ;
    if (I > 0) {
      phid += n * I * (d ** (I - 1)) * tauJ;
      if (I > 1) phidd += n * I * (I - 1) * (d ** (I - 2)) * tauJ;
    }
    if (J > 0) phit += n * J * dI * (tau ** (J - 1));
  }
  const p = d * phid * RG * T * rho / 1000; // MPa
  const h = RG * T * (tau * phit + d * phid);
  const s = RG * (tau * phit - phi);
  const dp_drho = (RG * T / 1000) * (2 * d * phid + d * d * phidd);
  return { p, T, rho, v: 1 / rho, h, s, dp_drho, region: 3 };
}

function r3_PT(p, T, hintPhase = 'auto') {
  let rho = hintPhase === 'liquid' ? 560 : hintPhase === 'vapor' ? 120 : (p >= PC ? (T >= TC ? 322 : 460) : 250);
  for (let iter = 0; iter < 45; iter++) {
    const st = r3_rhoT(rho, T);
    const diff = st.p - p;
    if (Math.abs(diff) < 1e-9) return st;
    const deriv = st.dp_drho;
    if (!isFinite(deriv) || Math.abs(deriv) < 1e-12) break;
    let step = diff / deriv;
    if (Math.abs(step) > 60) step = Math.sign(step) * 60;
    rho -= step;
    if (rho < 15) rho = 15;
    if (rho > 920) rho = 920;
  }
  return r3_rhoT(rho, T);
}

// ----- REGIÓN 4: Curva de saturación IAPWS-IF97 -----
const N4 = [1167.0521452767, -724213.16703206, -17.073846940092, 12020.82470247, -3232555.0322333, 14.91510861353, -4823.2657361591, 405113.40542057, -0.23855557567849, 650.17534844798];
const psat = T => {
  if (T >= TC) return PC;
  const th = T + N4[8] / (T - N4[9]),
    A = th * th + N4[0] * th + N4[1],
    B = N4[2] * th * th + N4[3] * th + N4[4],
    C = N4[5] * th * th + N4[6] * th + N4[7];
  return (2 * C / (-B + Math.sqrt(B * B - 4 * A * C))) ** 4;
};
const Tsat = p => {
  if (p >= PC) return TC;
  const b = p ** 0.25,
    E = b * b + N4[2] * b + N4[5],
    F = N4[0] * b * b + N4[3] * b + N4[6],
    G = N4[1] * b * b + N4[4] * b + N4[7],
    D = 2 * G / (-F - Math.sqrt(F * F - 4 * E * G));
  return (N4[9] + D - Math.sqrt((N4[9] + D) ** 2 - 4 * (N4[8] + N4[9] * D))) / 2;
};

// Frontera B23 (separación entre Región 2 y Región 3)
const B23p = T => 348.05185628969 - 1.1671859879975 * T + 1.0192970039326e-3 * T * T;
const TB23 = p => 572.54459862746 + Math.sqrt((p - 13.91883977887) / 1.0192970039326e-3);

// ----- REGIÓN 5: Alta temperatura (1073.15 K <= T <= 2273.15 K, p <= 50 MPa) -----
const N5_0 = [-13.179983674201, 6.8540841634434, -0.024805148933466, 0.36901534980333, -3.1161318213925, -0.32961626538917];
const J5_0 = [0, 1, -3, -2, -1, 2];
const N5 = [0.0015736404855259, 0.00090153761673944, -0.0050270077677648, 2.2440037409485e-06, -4.1163275453471e-06, 3.7919454822955e-08];
const I5 = [1, 1, 1, 2, 2, 3], J5 = [1, 2, 3, 3, 9, 7];

function r5(T, p) {
  const tau = 1000 / T, pi = p / 1.0;
  let g0 = Math.log(pi), g0t = 0;
  for (let i = 0; i < 6; i++) {
    g0 += N5_0[i] * (tau ** J5_0[i]);
    if (J5_0[i] !== 0) g0t += N5_0[i] * J5_0[i] * (tau ** (J5_0[i] - 1));
  }
  let gr = 0, grp = 0, grt = 0;
  for (let i = 0; i < 6; i++) {
    gr += N5[i] * (pi ** I5[i]) * (tau ** J5[i]);
    grp += N5[i] * I5[i] * (pi ** (I5[i] - 1)) * (tau ** J5[i]);
    if (J5[i] !== 0) grt += N5[i] * J5[i] * (pi ** I5[i]) * (tau ** (J5[i] - 1));
  }
  return {
    h: RG * T * tau * (g0t + grt),
    s: RG * (tau * (g0t + grt) - (g0 + gr)),
    v: RG * T * (1 + pi * grp) / (p * 1000),
    T, p, region: 5
  };
}

// Bisección numérica de alta convergencia
function bis(f, a, b, n = 65) {
  let fa = f(a);
  for (let i = 0; i < n; i++) {
    const m = (a + b) / 2, fm = f(m);
    if ((fa < 0) === (fm < 0)) { a = m; fa = fm; } else b = m;
  }
  return (a + b) / 2;
}

// Evaluación unificada de propiedades (T [K], p [MPa])
function props(T, p) {
  if (T <= 623.15) {
    const ps = psat(T);
    return p >= ps ? r1(T, p) : r2(T, p);
  }
  if (T <= 863.15) {
    if (p > B23p(T)) {
      const hint = T >= TC ? 'auto' : (p > psat(T) ? 'liquid' : 'vapor');
      return r3_PT(p, T, hint);
    }
    return r2(T, p);
  }
  if (T <= 1073.15) return r2(T, p);
  if (T <= 2273.15 && p <= 50) return r5(T, p);
  throw Error('Por encima de 800 °C, IF97 admite como máximo 50 MPa y 2000 °C.');
}

// Propiedades de saturación continuas (273.16 K a 647.096 K) con caché
const SC_CACHE = new Map();
function satProps(T) {
  if (T > TC) T = TC;
  const key = T.toFixed(5);
  if (SC_CACHE.has(key)) return SC_CACHE.get(key);
  const p = psat(T);
  let f, g;
  if (T <= 623.15) {
    f = r1(T, p);
    g = r2(T, p);
  } else if (T >= TC - 1e-5) {
    const crit = r3_rhoT(RHOC, TC);
    f = { h: crit.h, s: crit.s, v: crit.v, T: TC, p: PC, region: 4 };
    g = { h: crit.h, s: crit.s, v: crit.v, T: TC, p: PC, region: 4 };
  } else {
    f = r3_PT(p, T, 'liquid');
    g = r3_PT(p, T, 'vapor');
  }
  const res = { p, T, f, g };
  SC_CACHE.set(key, res);
  return res;
}

// Textos informativos de región termodinámica
const rg = x => x <= 1e-9 ? 'Líquido saturado (x = 0)' : x >= 1 - 1e-9 ? 'Vapor saturado (x = 1)' : 'Mezcla líquido-vapor (vapor húmedo)';
const full = (p, T, o, region, x = null, nota = '') => ({
  P: p * 10, // bar
  p_MPa: p,
  T,
  T_C: T - 273.15,
  h: o.h,
  s: o.s,
  v: o.v,
  rho: 1 / o.v,
  region,
  x,
  nota
});

// Resolución inversa para Presión y Propiedad (h o s) con delimitación exacta de regiones
function solvePX(p, key, val) {
  if (p < PC) {
    const Ts = Tsat(p), S = satProps(Ts);
    if (val >= S.f[key] && val <= S.g[key]) {
      const x = (val - S.f[key]) / (S.g[key] - S.f[key]),
        m = k => S.f[k] + x * (S.g[k] - S.f[k]);
      return full(p, Ts, { h: m('h'), s: m('s'), v: m('v') }, rg(x), x);
    }
    const liq = val < S.f[key];
    if (liq) {
      const vMin = props(273.15, p)[key];
      if (val < vMin - 1e-4) return null;
      const T = bis(t => props(t, p)[key] - val, 273.15, Ts, 50);
      const o = props(T, p);
      if (Math.abs(o[key] - val) > 0.05) return null;
      return full(p, T, o, 'Líquido comprimido', null,
        'Por debajo de hf: líquido subenfriado monofásico; título no definido.');
    } else {
      const vMax = props(1073.15, p)[key];
      if (val > vMax + 1e-4) return null;
      const T = bis(t => props(t, p)[key] - val, Ts + 1e-5, 1073.15, 50);
      const o = props(T, p);
      if (Math.abs(o[key] - val) > 0.05) return null;
      return full(p, T, o, 'Vapor sobrecalentado', null,
        'Por encima de hg: vapor sobrecalentado monofásico; título no aplica.');
    }
  }
  // p >= PC (p >= 22.064 MPa / 220.64 bar)
  const vMin = props(273.15, p)[key];
  const vMax = props(1073.15, p)[key];
  if (val < vMin - 1e-4 || val > vMax + 1e-4) return null;
  const T = bis(t => props(t, p)[key] - val, 273.15, 1073.15, 50);
  const o = props(T, p);
  if (Math.abs(o[key] - val) > 0.05) return null;
  const isSupercritical = (T >= TC);
  const regionLabel = isSupercritical ? 'Fluido supercrítico' : (T <= 623.15 ? 'Líquido comprimido (alta presión)' : 'Líquido denso (Región 3)');
  const nota = isSupercritical
    ? 'P ≥ Pc (220.64 bar) y T ≥ Tc (373.95 °C): fluido supercrítico homogéneo sin transición de fase.'
    : 'P ≥ Pc (220.64 bar) pero T < Tc: líquido a alta presión (por encima de la presión crítica).';
  return full(p, T, o, regionLabel, null, nota);
}

// ===== SIMULACIÓN CIENTÍFICA DE LA TURBINA DE VAPOR =====
function expansion(p1, p2, eta, T1, x1) {
  if (!(p2 >= 0.001 && p2 < p1 && p1 <= 100)) throw new Error('Se requiere 0.01 bar ≤ P2 < P1 ≤ 1000 bar (rango IAPWS-IF97).');
  if (!(eta > 0 && eta <= 1)) throw new Error('La eficiencia isentrópica debe encontrarse en el rango (0, 100] %.');

  let a;
  let isCompressedLiquid = false;

  if (x1 != null) {
    if (p1 >= PC) throw new Error('Con P1 ≥ 220.64 bar no existe estado bifásico; use temperatura T1.');
    if (x1 < 0 || x1 > 1) throw new Error('El título de vapor x1 debe estar estrictamente entre 0 y 1.');
    const S = satProps(Tsat(p1)), m = k => S.f[k] + x1 * (S.g[k] - S.f[k]);
    a = full(p1, S.T, { h: m('h'), s: m('s'), v: m('v') }, rg(x1), x1);
  } else {
    if (!(T1 >= 273.16 && T1 <= 1073.15)) throw new Error('Temperatura T1 fuera del rango IAPWS-IF97 (0.01–800 °C).');
    if (p1 < PC && Math.abs(T1 - Tsat(p1)) < 0.001) {
      throw Error('La temperatura coincide con la de saturación. Especifica la calidad de entrada.');
    }
    const st1 = props(T1, p1);
    a = solvePX(p1, 'h', st1.h);
    if (p1 < PC && T1 < Tsat(p1) - 0.05) {
      isCompressedLiquid = true;
    }
  }

  // Expansión isentrópica ideal: s2s = s1
  const b = solvePX(p2, 's', a.s);
  const ws = a.h - b.h; // Trabajo isentrópico específico [kJ/kg]

  // Expansión real: h2r = h1 - eta * ws
  const wr = eta * ws;
  const h2r = a.h - wr;
  const c = solvePX(p2, 'h', h2r);
  const ds = c.s - a.s; // Generación de entropía por irreversibilidad [kJ/(kg·K)]

  return {
    s1: a,
    s2s: b,
    s2r: c,
    ws,
    wr,
    dw: ws - wr, // Trabajo perdido
    eta,
    ds,
    isCompressedLiquid,
    lowQualityWarning: (c.x !== null && c.x < 0.88)
  };
}

// ===== CONSTRUCCIÓN DEL DIAGRAMA DE MOLLIER (h–s) =====
const TMAXK = 1073.15, TMINK = 273.16, TB = 623.15;
const lin = (a, b, n) => Array.from({ length: n + 1 }, (_, i) => a + (b - a) * i / n);
const logs = (a, b, n) => lin(Math.log(a), Math.log(b), n).map(Math.exp);

function crv(fns) {
  const c = { s: [], h: [] };
  for (const f of fns) {
    try {
      const [s, h] = f();
      if (isFinite(s) && isFinite(h)) {
        c.s.push(s);
        c.h.push(h);
      } else throw 0;
    } catch (e) {
      if (c.s.length && c.s[c.s.length - 1] !== null) {
        c.s.push(null);
        c.h.push(null);
      }
    }
  }
  return c;
}

const PT = (p, t) => () => { const o = props(t, p); return [o.s, o.h]; };
const TP = (t, p) => PT(p, t);
const fg = (S, k) => () => [S[k].s, S[k].h];

function stateTv(T, v) {
  if (T < 273.16 || T > 1073.15 || v <= 0) return null;
  if (T < TC) {
    const S = satProps(T);
    if (v >= S.f.v && v <= S.g.v) {
      const x = (v - S.f.v) / (S.g.v - S.f.v);
      return [S.f.s + x * (S.g.s - S.f.s), S.f.h + x * (S.g.h - S.f.h)];
    }
    if (v < S.f.v) {
      // Líquido comprimido subcrítico
      if (T > 623.15) {
        const rho = 1 / v;
        if (rho > 800) return null;
        const o3 = r3_rhoT(rho, T);
        if (o3.p <= 100) return [o3.s, o3.h];
        return null;
      }
      const vMin = r1(T, 100).v;
      if (v < vMin * 0.9995) return null;
      const p = bis(q => r1(T, q).v - v, S.p, 100, 45);
      const o = r1(T, p);
      if (Math.abs(o.v - v) / v > 0.02) return null;
      return [o.s, o.h];
    }
    // Vapor sobrecalentado subcrítico (v > S.g.v)
    const vMax = r2(T, 1e-4).v;
    if (v > vMax * 1.005) return null;
    const p = bis(q => r2(T, q).v - v, 1e-4, S.p, 45);
    const o = r2(T, p);
    if (Math.abs(o.v - v) / v > 0.02) return null;
    return [o.s, o.h];
  }
  // Supercrítico T >= TC
  const rho = 1 / v;
  if (rho > 800) return null;
  if (T <= 863.15) {
    const b23 = B23p(T);
    const o3 = r3_rhoT(rho, T);
    if (o3.p >= b23 && o3.p <= 100) return [o3.s, o3.h];
    if (o3.p < b23) {
      const vMax = r2(T, 1e-4).v;
      if (v > vMax * 1.005) return null;
      const p = bis(q => r2(T, q).v - v, 1e-4, b23, 45);
      const o = r2(T, p);
      if (Math.abs(o.v - v) / v > 0.02) return null;
      return [o.s, o.h];
    }
    return null;
  }
  const fn = T > 1073.15 ? r5 : r2;
  const vMin = fn(T, 100).v;
  const vMax = fn(T, 1e-4).v;
  if (v < vMin * 0.9995 || v > vMax * 1.005) return null;
  const p = bis(q => fn(T, q).v - v, 1e-4, 100, 45);
  const o = fn(T, p);
  if (Math.abs(o.v - v) / v > 0.02) return null;
  return [o.s, o.h];
}

function buildDiagram() {
  // 1. Campana de saturación continua y exacta (IF97)
  const Ts1 = lin(TMINK, TB, 130);
  const Ts2 = lin(TB, TC - 0.03, 50);
  const Ts = [...Ts1, ...Ts2.slice(1)];
  const F = Ts.map(t => satProps(t).f);
  const G = Ts.map(t => satProps(t).g);
  const TT = Ts.slice();

  // Punto crítico oficial IF97
  const CP = satProps(TC);
  const CRIT = { s: CP.f.s, h: CP.f.h, T: TC - 273.15, p: PC * 10, v: 1 / RHOC };
  F.push({ s: CRIT.s, h: CRIT.h, v: CRIT.v });
  G.push({ s: CRIT.s, h: CRIT.h, v: CRIT.v });
  TT.push(TC);

  const D = {
    crit: CRIT,
    satT: TT,
    satF: F,
    satG: G,
    sat: { sf: F.map(o => o.s), hf: F.map(o => o.h), sg: G.map(o => o.s), hg: G.map(o => o.h) }
  };

  // 2. Líneas de título o calidad de vapor x (0.1 a 0.95)
  D.x = [0.1, 0.2, 0.3, 0.4, 0.5, 0.6, 0.7, 0.8, 0.85, 0.9, 0.95].map(x => ({
    x,
    s: F.map((f, i) => f.s + x * (G[i].s - f.s)),
    h: F.map((f, i) => f.h + x * (G[i].h - f.h))
  }));

  // 3. Isóbaras P = const (0.01 bar a 1000 bar)
  const pbList = [0.01, 0.05, 0.1, 0.5, 1, 2, 5, 10, 20, 50, 100, 150, 220.64, 300, 600, 1000];
  D.p = pbList.map(pb => {
    const p = pb / 10;
    const Tg = lin(TMINK, TMAXK, 150);
    let fns;
    if (p < PC) {
      const Tsx = Tsat(p), S = satProps(Tsx);
      fns = [
        ...Tg.filter(t => t < Tsx - 0.08).map(t => PT(p, t)),
        fg(S, 'f'),
        fg(S, 'g'),
        ...Tg.filter(t => t > Tsx + 0.08).map(t => PT(p, t))
      ];
    } else {
      fns = Tg.map(t => PT(p, t));
    }
    const c = crv(fns);
    c.p = pb;
    return c;
  });

  // 4. Isotermas T = const (50 °C a 800 °C)
  const tcList = [50, 100, 150, 200, 250, 300, 350, 373.95, 400, 500, 600, 700, 800];
  D.T = tcList.map(tc => {
    const t = tc + 273.15;
    let fns;
    if (t < TC) {
      const S = satProps(t);
      fns = [
        ...logs(S.p * 1.002, 100, 36).reverse().map(p => TP(t, p)),
        fg(S, 'f'),
        fg(S, 'g'),
        ...logs(1e-4, S.p * 0.998, 60).reverse().map(p => TP(t, p))
      ];
    } else {
      fns = logs(1e-4, 100, 95).reverse().map(p => TP(t, p));
    }
    const c = crv(fns);
    c.T = tc;
    return c;
  });

  // 5. Líneas de volumen específico v = const
  const vList = [0.001, 0.002, 0.005, 0.01, 0.02, 0.05, 0.1, 0.2, 0.5, 1, 2, 5, 10, 50, 100];
  D.v = vList.map(v => {
    const c = crv(lin(TMINK, TMAXK, 160).map(t => () => {
      const pt = stateTv(t, v);
      if (!pt) throw 0;
      return pt;
    }));
    c.v = v;
    return c;
  });

  return D;
}

// ===== DIAGRAMA T–v (Temperatura vs Volumen Específico) =====
const lg10 = Math.log10, fmtTick = v => String(+v.toPrecision(2)), fmtV = v => v >= 100 ? v.toFixed(1) : v >= 1 ? v.toFixed(3) : v.toPrecision(4);
const PV = (p, t) => () => { const o = props(t, p); return [lg10(o.v), t - 273.15]; };

function buildDiagramTV(base) {
  const F = base.satF, G = base.satG, TT = base.satT, T = TT.map(t => t - 273.15), Q = {};
  Q.sat = { vf: F.map(o => lg10(o.v)), vg: G.map(o => lg10(o.v)), T };
  Q.x = [0.1, 0.2, 0.3, 0.4, 0.5, 0.6, 0.7, 0.8, 0.85, 0.9, 0.95].map(x => ({
    x,
    s: F.map((f, i) => lg10(f.v + x * (G[i].v - f.v))),
    h: T
  }));
  Q.p = [0.01, 0.05, 0.1, 0.5, 1, 2, 5, 10, 20, 50, 100, 150, 220.64, 300, 600, 1000].map(pb => {
    const p = pb / 10, Tg = lin(TMINK, TMAXK, 150);
    let fns;
    if (p < PC) {
      const Tsx = Tsat(p), S = satProps(Tsx), Tc = Tsx - 273.15;
      fns = [
        ...Tg.filter(t => t < Tsx - 0.08).map(t => PV(p, t)),
        () => [lg10(S.f.v), Tc],
        () => [lg10(S.g.v), Tc],
        ...Tg.filter(t => t > Tsx + 0.08).map(t => PV(p, t))
      ];
    } else {
      fns = Tg.map(t => PV(p, t));
    }
    const c = crv(fns);
    c.p = pb;
    return c;
  });
  Q.T = [50, 100, 150, 200, 250, 300, 350, 373.95, 400, 500, 600, 700, 800].map(tc => {
    const t = tc + 273.15;
    let vlo = 0.0009, vhi = 100;
    try { vlo = Math.max(0.0008, props(t, 100).v); } catch (e) { }
    try { vhi = Math.min(300, props(t, 0.001).v); } catch (e) { }
    let vs = [];
    if (t < TC) {
      const S = satProps(t);
      vs = [...logs(vlo, S.f.v, 24), ...logs(S.f.v, S.g.v, 30), ...logs(S.g.v, vhi, 40)];
    } else {
      vs = logs(vlo, vhi, 90);
    }
    return { T: tc, s: vs.map(lg10), h: vs.map(() => tc) };
  });
  Q.v = [0.001, 0.01, 0.1, 1, 10, 100].map(v => {
    let tmin = null, tmax = null;
    for (let t = TMINK; t <= TMAXK; t += 4) {
      if (stateTv(t, v)) {
        if (tmin === null) tmin = t;
        tmax = t;
      }
    }
    if (tmin === null) return { v, s: [], h: [] };
    return { v, s: [lg10(v), lg10(v)], h: [tmin - 273.15, tmax - 273.15] };
  });
  Q.s = [1, 2, 3, 4, 5, 6, 7, 8, 9].map(s => {
    const c = { sv: s, s: [], h: [] };
    for (const p of logs(0.001, 100, 100).reverse()) {
      let ok = false;
      try {
        const st = solvePX(p, 's', s);
        if (st && isFinite(st.v) && st.T_C <= 800.2) {
          c.s.push(lg10(st.v));
          c.h.push(st.T_C);
          ok = true;
        }
      } catch (e) { }
      if (!ok && c.s.length && c.s[c.s.length - 1] !== null) {
        c.s.push(null); c.h.push(null);
      }
    }
    return c;
  });
  Q.crit = { x: lg10(1 / RHOC), y: TC - 273.15 };
  return Q;
}

function buildDiagramTS(base) {
  const F = base.satF, G = base.satG, TT = base.satT, T = TT.map(t => t - 273.15), Q = {};
  Q.sat = {
    sf: F.map(o => o.s),
    sg: G.map(o => o.s),
    T: T
  };
  Q.crit = { x: base.crit.s, y: base.crit.T };
  Q.x = [0.1, 0.2, 0.3, 0.4, 0.5, 0.6, 0.7, 0.8, 0.85, 0.9, 0.95].map(x => ({
    x,
    s: F.map((f, i) => f.s + x * (G[i].s - f.s)),
    h: T
  }));
  Q.p = [0.01, 0.05, 0.1, 0.5, 1, 2, 5, 10, 20, 50, 100, 150, 220.64, 300, 600, 1000].map(pb => {
    const p = pb / 10, Tg = lin(TMINK, TMAXK, 150);
    let fns;
    if (p < PC) {
      const Tsx = Tsat(p), S = satProps(Tsx), Tc = Tsx - 273.15;
      fns = [
        ...Tg.filter(t => t < Tsx - 0.08).map(t => () => [props(t, p).s, t - 273.15]),
        () => [S.f.s, Tc],
        () => [S.g.s, Tc],
        ...Tg.filter(t => t > Tsx + 0.08).map(t => () => [props(t, p).s, t - 273.15])
      ];
    } else {
      fns = Tg.map(t => () => [props(t, p).s, t - 273.15]);
    }
    const c = crv(fns);
    c.p = pb;
    return c;
  });
  Q.T = [50, 100, 150, 200, 250, 300, 350, 373.95, 400, 500, 600, 700, 800].map(tc => {
    const t = tc + 273.15;
    let sMin = 0, sMax = 9.5;
    try { sMin = Math.max(0, props(t, 100).s); } catch (e) { }
    try { sMax = Math.min(10.5, props(t, 1e-4).s); } catch (e) { }
    return { T: tc, s: [sMin, sMax], h: [tc, tc] };
  });
  Q.v = [0.001, 0.002, 0.005, 0.01, 0.02, 0.05, 0.1, 0.2, 0.5, 1, 2, 5, 10, 50, 100].map(v => {
    const c = crv(lin(TMINK, TMAXK, 160).map(t => () => {
      const pt = stateTv(t, v);
      if (!pt) throw 0;
      return [pt[0], t - 273.15];
    }));
    c.v = v;
    return c;
  });
  Q.s = [1, 2, 3, 4, 5, 6, 7, 8, 9].map(s => {
    let tmin = null, tmax = null;
    for (const p of logs(0.001, 100, 100).reverse()) {
      try {
        const st = solvePX(p, 's', s);
        if (st && isFinite(st.T_C) && st.T_C <= 800.2) {
          if (tmin === null || st.T_C < tmin) tmin = st.T_C;
          if (tmax === null || st.T_C > tmax) tmax = st.T_C;
        }
      } catch (e) { }
    }
    if (tmin === null) return { sv: s, s: [], h: [] };
    return { sv: s, s: [s, s], h: [tmin, tmax] };
  });
  return Q;
}
