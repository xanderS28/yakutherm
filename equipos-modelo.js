/* Balances de flujo estacionario. Las propiedades solo se evalúan con IF97. */
globalThis.createEquipmentModel = ({ props, full, solvePX, Tsat, satProps, rg, PC, TC }) => {
  const range = (value, min, max, label) => {
    if (!Number.isFinite(value) || value < min || value > max) throw Error(`${label}: intervalo válido de ${min} a ${max}.`);
    return value;
  };
  const pressure = value => range(value, .01, 1000, 'Presión (bar)') / 10;
  const condensationPressure = value => {
    const p = pressure(value);
    if (p >= PC) throw Error('La condensación líquido-vapor requiere una presión inferior a 220,64 bar.');
    return p;
  };
  const saturation = (p, x) => {
    if (p >= PC) throw Error('La calidad solo existe por debajo de la presión crítica (220.64 bar).');
    range(x, 0, 1, 'Calidad');
    const S = satProps(Tsat(p));
    const mix = key => S.f[key] + x * (S.g[key] - S.f[key]);
    return full(p, S.T, { h: mix('h'), s: mix('s'), v: mix('v') }, rg(x), x);
  };
  const byTemperature = (p, celsius) => {
    const T = range(celsius, .01, 800, 'Temperatura (°C)') + 273.15;
    let region;
    if (p < PC) {
      const Ts = Tsat(p);
      if (Math.abs(T - Ts) < .001) throw Error('La temperatura coincide con la de saturación. Especifica el estado mediante calidad.');
      region = T < Ts ? 'Líquido comprimido' : 'Vapor sobrecalentado';
    } else {
      region = T >= TC ? 'Fluido supercrítico' : 'Líquido a alta presión';
    }
    return full(p, T, props(T, p), region);
  };
  const inverse = (p, property, target) => {
    const state = solvePX(p, property, target);
    if (!state || !['h', 's', 'v'].every(key => Number.isFinite(state[key])) || state.v <= 0 ||
        Math.abs(state[property] - target) > (property === 'h' ? .01 : .0001)) {
      throw Error('No se pudo resolver un estado IF97 dentro del intervalo de operación.');
    }
    return state;
  };
  function stateAt(p, config, position, saturatedQuality = 0) {
    const mode = config['modo' + position];
    if (mode === 'saturado') return saturation(p, saturatedQuality);
    if (mode === 'calidad') return saturation(p, config['calidad' + position]);
    if (mode === 'entalpia' || mode === 'entropia') {
      const amount = config[mode + position];
      if (!Number.isFinite(amount)) throw Error('Indica la propiedad que define el estado.');
      return inverse(p, mode === 'entalpia' ? 'h' : 's', amount);
    }
    return byTemperature(p, config['temperatura' + position]);
  }
  const liquid = (state, p) => state.x === 0 || (state.x == null && state.T < (p < PC ? Tsat(p) : TC));
  const isVapor = (state, p) => state.x != null ? state.x > 0 : !liquid(state, p);
  const metric = (label, value, unit, precision = 2) => ({ label, value, unit, precision });
  const point = (id, label, state, color) => ({ id, label, state, color });
  const colors = {
    inlet: 'var(--process-inlet)', ideal: 'var(--process-ideal)', actual: 'var(--process-real)',
    liquid: 'var(--process-liquid)', vapor: 'var(--process-vapor)'
  };

  function pressurePaths(inlet, p1, p2, efficiency, pump, samples = 24) {
    const ideal = [inlet], actual = [inlet];
    for (let index = 1; index <= samples; index++) {
      const p = index === samples ? p2 : p1 * (p2 / p1) ** (index / samples);
      const b = inverse(p, 's', inlet.s);
      const hReal = inlet.h + (b.h - inlet.h) * (pump ? 1 / efficiency : efficiency);
      const c = efficiency === 1 ? b : inverse(p, 'h', hReal);
      if (pump && (!liquid(b, p) || !liquid(c, p))) throw Error('La compresión sale del dominio de agua líquida de la bomba.');
      ideal.push(b);
      actual.push(c);
    }
    return { ideal, actual };
  }

  function isobaricStates(p, start, end, samples = 20) {
    const states = [start];
    for (let index = 1; index < samples; index++) {
      states.push(inverse(p, 'h', start.h + (end.h - start.h) * index / samples));
    }
    return states.concat(end);
  }

  function rankineIsobar(p, from, to) {
    const direction = Math.sign(to.h - from.h);
    const edges = (p >= PC ? [] : direction > 0 ? [0, 1] : [1, 0]).map(x => saturation(p, x))
      .filter(state => direction * (state.h - from.h) > .001 && direction * (to.h - state.h) > .001);
    return [...edges, to].flatMap((end, index) =>
      isobaricStates(p, index ? edges[index - 1] : from, end, 10).slice(index ? 1 : 0));
  }

  function pump(config, withPaths) {
    const p1 = pressure(config.presionEntrada), p2 = pressure(config.presionSalida);
    if (p2 <= p1) throw Error('La presión de descarga debe ser mayor que la presión de entrada.');
    const efficiency = range(config.eficiencia, 1, 100, 'Eficiencia isentrópica (%)') / 100;
    const a = stateAt(p1, config, 'Entrada');
    if (!liquid(a, p1)) throw Error('La bomba requiere agua líquida en la entrada.');
    const { ideal, actual } = pressurePaths(a, p1, p2, efficiency, true, withPaths ? 24 : 1);
    const b = ideal.at(-1), c = actual.at(-1);
    const idealDelta = b.h - a.h;
    const actualDelta = c.h - a.h;
    const entropy = c.s - a.s;
    if (!(idealDelta > 0 && actualDelta > 0) || entropy < -1e-5) throw Error('El estado no satisface el balance adiabático del equipo.');
    const metrics = [
      metric('Trabajo ideal consumido', idealDelta, 'kJ/kg'), metric('Trabajo real consumido', actualDelta, 'kJ/kg'),
      metric('Incremento real de entalpía', actualDelta, 'kJ/kg'), metric('Incremento real de temperatura', c.T - a.T, 'K'),
      metric('Entropía generada', Math.max(0, entropy), 'kJ/(kg·K)', 5)
    ];
    const interpretation = 'Flujo estacionario adiabático con cambios de energía cinética y potencial despreciables. El trabajo consumido es igual al incremento de entalpía. La eficiencia es el trabajo ideal dividido entre el real.';
    return {
      points: [point('e-in', 'Entrada', a, colors.inlet), point('e-ideal', 'Salida ideal', b, colors.ideal),
        point('e-out', 'Salida real', c, colors.actual)],
      paths: [{ states: ideal, color: colors.ideal, label: 'Ideal isentrópica' },
        ...(efficiency === 1 ? [] : [{ states: actual, color: colors.actual, label: 'Real (ilustrativa)', dashed: true }])],
      metrics, interpretation: interpretation + (efficiency === 1 ? ' Las trayectorias ideal y real coinciden.'
        : ' La trayectoria real es ilustrativa. Los estados intermedios se evalúan con IF97 aplicando la misma eficiencia a la diferencia de entalpía acumulada; la eficiencia de extremo a extremo no determina el recorrido interno.')
    };
  }

  function heatTransfer(kind, config, withPaths) {
    const heating = kind === 'caldera';
    const p = heating ? pressure(config.presionOperacion) : condensationPressure(config.presionOperacion);
    const a = stateAt(p, config, 'Entrada');
    const liquidSat = p < PC ? saturation(p, 0) : null;
    const vaporSat = p < PC ? saturation(p, 1) : null;
    const b = stateAt(p, config, 'Salida');
    if (!heating && (!isVapor(a, p) || !liquid(b, p))) throw Error('El condensador requiere vapor en la entrada y líquido saturado o subenfriado a la salida.');
    const heat = heating ? b.h - a.h : a.h - b.h;
    if (!(heat > .001)) throw Error(heating ? 'La salida debe tener mayor entalpía que la entrada.' : 'La salida debe tener menor entalpía que la entrada.');
    const between = state => state.h > Math.min(a.h, b.h) + .001 && state.h < Math.max(a.h, b.h) - .001;
    const boundaries = [
      point('e-liq', 'Líquido saturado', liquidSat, colors.liquid),
      point('e-vap', 'Vapor saturado', vaporSat, colors.vapor)
    ].filter(item => item.state && between(item.state));
    if (!heating) boundaries.reverse();
    const points = [point('e-in', 'Entrada', a, colors.inlet), ...boundaries, point('e-out', 'Salida', b, colors.actual)];
    const paths = points.slice(1).map((item, index) => {
      const lo = points[index].state, hi = item.state;
      const mid = (lo.h + hi.h) / 2;
      const [label, color] = !liquidSat ? ['Calentamiento a alta presión', colors.ideal] : mid < liquidSat.h
        ? [heating ? 'Calentamiento del líquido' : 'Subenfriamiento', colors.liquid]
        : mid > vaporSat.h
          ? [heating ? 'Sobrecalentamiento' : 'Desobrecalentamiento', colors.vapor]
          : [heating ? 'Evaporación' : 'Condensación', colors.ideal];
      return { states: withPaths ? isobaricStates(p, lo, hi) : [lo, hi], label, color };
    });
    const metrics = [metric(heating ? 'Calor suministrado' : 'Calor rechazado', heat, 'kJ/kg'),
      metric('Cambio de entropía del agua', b.s - a.s, 'kJ/(kg·K)', 5)];
    if (config.caudal != null) {
      const flow = range(config.caudal, .000001, 10000, 'Caudal másico (kg/s)');
      metrics.push(metric(heating ? 'Potencia térmica suministrada' : 'Potencia térmica rechazada', flow * heat, 'kW'));
    }
    return {
      points, paths, metrics,
      interpretation: `Flujo estacionario a presión constante, sin trabajo de eje y con cambios de energía cinética y potencial despreciables. El calor por unidad de masa es la diferencia de entalpía. Etapas: ${paths.map(path => path.label).join(' → ')}. El cambio de entropía del agua no equivale a la entropía generada; para evaluar esta última se necesita conocer el intercambio térmico con el entorno.`
    };
  }

  function rankineLoad(metrics, config, ideal, real) {
    if (config.modoCarga === 'potencia') {
      const power = range(config.potenciaNeta, .001, 1e8, 'Potencia neta objetivo (kW)');
      metrics.push(metric('Caudal requerido ideal', power / ideal.work, 'kg/s', 4),
        metric('Caudal requerido real', power / real.work, 'kg/s', 4));
    } else if (config.caudal != null) {
      const mass = range(config.caudal, .000001, 10000, 'Caudal másico (kg/s)');
      metrics.push(metric('Potencia neta ideal', mass * ideal.work, 'kW'),
        metric('Potencia neta real', mass * real.work, 'kW'));
    }
  }

  function regenerativeRankine(config, low, high, inletPump, inletTurbine, etaPump, etaTurbine, withPaths) {
    const open = config.variante === 'regenerativo_abierto';
    const bleed = condensationPressure(config.presionExtraccion);
    if (!(low < bleed && bleed < high)) throw Error('La presión de extracción debe quedar entre condensador y caldera.');
    const etaLow = range(config.eficienciaTurbinaBaja ?? config.eficienciaTurbina, 1, 100, 'Eficiencia de turbina de baja presión (%)') / 100;
    const etaCondensate = open ? range(config.eficienciaBombaCondensado ?? config.eficienciaBomba, 1, 100, 'Eficiencia de bomba de condensado (%)') / 100 : 1;
    const heaterLiquid = saturation(bleed, 0);
    const approach = open ? 0 : range(config.aproximacionTermica ?? 0, 0, 373.946, 'Diferencia terminal de temperatura (K)');
    const heatedWater = open ? heaterLiquid : byTemperature(high, heaterLiquid.T_C - approach);
    const drain = open ? null : inverse(low, 'h', heaterLiquid.h);
    const [a, c] = [inletPump, inletTurbine];
    const firstPump = pressurePaths(a, low, open ? bleed : high, open ? etaCondensate : etaPump, true, withPaths ? 12 : 1);
    const secondPump = open ? pressurePaths(heatedWater, bleed, high, etaPump, true, withPaths ? 12 : 1) : null;
    const firstTurbine = pressurePaths(c, high, bleed, etaTurbine, false, withPaths ? 16 : 1);
    const calculateBranch = (ideal) => {
      const branch = ideal ? 'ideal' : 'actual';
      const pumped = firstPump[branch].at(-1);
      const boilerInlet = open ? secondPump[branch].at(-1) : heatedWater;
      const extraction = firstTurbine[branch].at(-1);
      const expansion = pressurePaths(extraction, bleed, low, ideal ? 1 : etaLow, false, withPaths ? 16 : 1).actual;
      const exhaust = expansion.at(-1);
      const feedwaterRise = heatedWater.h - pumped.h;
      const heatAvailable = extraction.h - (open ? pumped.h : heaterLiquid.h);
      const fraction = feedwaterRise / heatAvailable;
      if (!isVapor(extraction, bleed) || !(feedwaterRise > 0 && heatAvailable > 0 && fraction > 0 && fraction < 1)) {
        throw Error('El calentador requiere vapor extraído y una fracción de extracción entre 0 y 1.');
      }
      const remaining = 1 - fraction;
      const heatRegenerated = open ? remaining * feedwaterRise : feedwaterRise;
      const workHigh = c.h - extraction.h, workLow = remaining * (extraction.h - exhaust.h);
      const workTurbine = workHigh + workLow;
      const workPump = (pumped.h - a.h) * (open ? remaining : 1) + (open ? boilerInlet.h - heatedWater.h : 0);
      const heatIn = c.h - boilerInlet.h;
      const heatOut = remaining * (exhaust.h - a.h) + (open ? 0 : fraction * (drain.h - a.h));
      const work = workTurbine - workPump;
      const entropyHeater = open ? heatedWater.s - remaining * pumped.s - fraction * extraction.s
        : heatedWater.s - pumped.s + fraction * (heaterLiquid.s - extraction.s);
      if (!(heatIn > 0 && heatOut > 0 && work > 0 && workPump > 0 && workHigh > 0 && workLow > 0) ||
          entropyHeater < -1e-5 || Math.abs(heatIn - heatOut - work) > .02) {
        throw Error('Estos parámetros no producen un ciclo regenerativo con balances válidos.');
      }
      const balances = {
        fraccionExtraccion: fraction, calorRegenerado_kJ_kg: heatRegenerated,
        trabajoBomba_kJ_kg: workPump, trabajoTurbina_kJ_kg: workTurbine,
        trabajoAlta_kJ_kg: workHigh, trabajoBaja_kJ_kg: workLow, calorCaldera_kJ_kg: heatIn,
        trabajoNeto_kJ_kg: work, calorCondensador_kJ_kg: heatOut,
        relacionTrabajoBomba_pct: 100 * workPump / workTurbine,
        consumoEspecificoVapor_kg_kWh: 3600 / work,
        consumoEspecificoCalor_kJ_kWh: 3600 * heatIn / work
      };
      return { pumped, boilerInlet, extraction, exhaust, expansion, fraction, balances, work, workPump,
        workTurbine, heatIn, heatOut, heatRegenerated, efficiency: work / heatIn * 100 };
    };
    const ideal = calculateBranch(true);
    const real = etaPump === 1 && etaCondensate === 1 && etaTurbine === 1 && etaLow === 1
      ? ideal : calculateBranch(false);
    const metrics = [
      metric('Eficiencia térmica ideal', ideal.efficiency, '%'), metric('Eficiencia térmica real', real.efficiency, '%'),
      metric('Vapor extraído ideal', ideal.fraction * 100, '%'), metric('Vapor extraído real', real.fraction * 100, '%'),
      metric('Trabajo neto ideal', ideal.work, 'kJ/kg'), metric('Trabajo neto real', real.work, 'kJ/kg'),
      metric('Calor suministrado ideal', ideal.heatIn, 'kJ/kg'), metric('Calor suministrado real', real.heatIn, 'kJ/kg'),
      metric('Calor rechazado ideal', ideal.heatOut, 'kJ/kg'), metric('Calor rechazado real', real.heatOut, 'kJ/kg'),
      metric('Trabajo real de bomba', real.workPump, 'kJ/kg'), metric('Trabajo real de turbina', real.workTurbine, 'kJ/kg'),
      metric('Calor recuperado ideal', ideal.heatRegenerated, 'kJ/kg'), metric('Calor recuperado real', real.heatRegenerated, 'kJ/kg')
    ];
    if (ideal.exhaust.x != null) metrics.push(metric('Calidad de escape ideal', ideal.exhaust.x, '', 4));
    if (real.exhaust.x != null) metrics.push(metric('Calidad de escape real', real.exhaust.x, '', 4));
    rankineLoad(metrics, config, ideal, real);
    const shared = (number, label, state) => ({ ...point('regen-' + number, label, state, colors.inlet), symbol: String(number) });
    const pair = (number, label, key) => [[ideal, 's', 'ideal', colors.ideal], [real, 'r', 'real', colors.actual]]
      .map(([cycle, suffix, type, color]) => {
        const symbol = number + suffix;
        return { ...point('regen-' + symbol, label + ' (' + type + ')', cycle[key], color), symbol };
      });
    const points = [shared(1, 'Salida del condensador', a), ...pair(2, 'Salida de la primera bomba', 'pumped'),
      shared(3, 'Agua a la salida del calentador', heatedWater),
      ...(open ? pair(4, 'Salida de la bomba de alimentación', 'boilerInlet') : []),
      shared(open ? 5 : 4, 'Admisión de turbina', c), ...pair(open ? 6 : 5, 'Extracción de turbina', 'extraction'),
      ...pair(open ? 7 : 6, 'Escape de turbina', 'exhaust'),
      ...(open ? [] : [shared(7, 'Drenaje líquido saturado', heaterLiquid), shared(8, 'Drenaje después de la válvula', drain)])];
    const valve = withPaths && !open ? Array.from({ length: 13 }, (_, index) => {
      if (index === 0) return heaterLiquid;
      if (index === 12) return drain;
      return inverse(bleed * (low / bleed) ** (index / 12), 'h', heaterLiquid.h);
    }) : null;
    const curve = (cycle, branch, color, dashed) => {
      const legs = [firstPump[branch], open ? secondPump[branch] : rankineIsobar(high, cycle.pumped, heatedWater),
        rankineIsobar(high, cycle.boilerInlet, c), firstTurbine[branch], cycle.expansion, rankineIsobar(low, cycle.exhaust, a)];
      const branches = open ? [[cycle.pumped, heatedWater], [cycle.extraction, heatedWater]]
        : [rankineIsobar(bleed, cycle.extraction, heaterLiquid), valve, rankineIsobar(low, drain, a)];
      const label = dashed ? 'Ciclo real · compresión y expansión ilustrativas' : 'Ciclo ideal';
      return { legs, animationLegs: legs, branches,
        states: [...legs, ...branches].flat(), color, label, dashed };
    };
    const paths = withPaths
      ? [curve(ideal, 'ideal', colors.ideal, false), ...(real === ideal ? [] : [curve(real, 'actual', colors.actual, true)])]
      : [];
    return {
      points, paths, metrics, balances: { ideal: ideal.balances, real: real.balances },
      interpretation: (open
        ? 'El calentador abierto mezcla el vapor extraído con el condensado bombeado. La mezcla sale como líquido saturado a la presión de extracción.'
        : 'El calentador cerrado transfiere calor al agua de alimentación sin mezclar las corrientes. El drenaje saturado pasa por una válvula isoentálpica antes de volver al condensador.') +
        ' Los balances se expresan por kilogramo de vapor que entra a la caldera.'
    };
  }

  function rankine(config, withPaths) {
    const low = condensationPressure(config.presionCondensador);
    const high = pressure(config.presionCaldera);
    if (high <= low) throw Error('La presión de caldera debe ser mayor que la del condensador.');
    const etaPump = range(config.eficienciaBomba, 1, 100, 'Eficiencia de bomba (%)') / 100;
    const etaTurbine = range(config.eficienciaTurbina, 1, 100, 'Eficiencia de turbina (%)') / 100;
    const a = stateAt(low, { ...config, modoCondensado: config.modoCondensado ?? 'saturado' }, 'Condensado');
    if (!liquid(a, low)) throw Error('La salida del condensador debe ser líquida antes de ingresar a la bomba.');
    const c = stateAt(high, config, 'Vapor', 1);
    if (!isVapor(c, high)) throw Error('La admisión de turbina requiere vapor, mezcla con vapor o fluido supercrítico.');
    if (['regenerativo_abierto', 'regenerativo_cerrado'].includes(config.variante)) {
      return regenerativeRankine(config, low, high, a, c, etaPump, etaTurbine, withPaths);
    }
    const reheat = config.variante === 'recalentamiento';
    const middle = reheat ? pressure(config.presionRecalentamiento) : low;
    if (reheat && !(low < middle && middle < high)) throw Error('La presión de recalentamiento debe estar entre las presiones de caldera y condensador.');
    const endReheat = reheat ? stateAt(middle, config, 'Recalentamiento', 1) : null;
    if (reheat && !isVapor(endReheat, middle)) throw Error('La segunda etapa requiere vapor a la salida del recalentador.');
    const etaLow = reheat ? range(config.eficienciaTurbinaBaja ?? config.eficienciaTurbina, 1, 100, 'Eficiencia de la etapa de baja presión (%)') / 100 : 1;
    const pump = pressurePaths(a, low, high, etaPump, true, withPaths ? 12 : 1);
    const turbine = pressurePaths(c, high, middle, etaTurbine, false, withPaths ? 16 : 1);
    const lowerTurbine = reheat ? pressurePaths(endReheat, middle, low, etaLow, false, withPaths ? 16 : 1) : null;
    const combinedHydraulics = cycle => {
      const b = pump[cycle].at(-1), d = turbine[cycle].at(-1);
      const exhaust = reheat ? lowerTurbine[cycle].at(-1) : d;
      const heatReheat = reheat ? endReheat.h - d.h : 0;
      if (reheat && heatReheat <= 0) throw Error('El recalentador debe elevar la entalpía en ambos ciclos.');
      const workPump = b.h - a.h, workHigh = c.h - d.h;
      const workLow = reheat ? endReheat.h - exhaust.h : 0;
      const workTurbine = workHigh + workLow;
      const heatBoiler = c.h - b.h;
      const heatIn = heatBoiler + heatReheat, heatOut = exhaust.h - a.h;
      const work = workTurbine - workPump;
      if (!(workPump > 0 && heatIn > 0 && heatOut > 0 && work > 0) ||
          c.h <= b.h || b.s < a.s - .00001 || d.s < c.s - .00001 ||
          (reheat && exhaust.s < endReheat.s - .00001)) {
        throw Error('Estos parámetros no producen un ciclo de potencia con balances válidos.');
      }
      const legs = withPaths ? [pump[cycle], rankineIsobar(high, b, c), turbine[cycle]] : [];
      if (withPaths && reheat) legs.push(rankineIsobar(middle, d, endReheat), lowerTurbine[cycle]);
      if (withPaths) legs.push(rankineIsobar(low, exhaust, a));
      return { b, d, exhaust, heatBoiler, heatReheat, workPump, workHigh, workLow, workTurbine, heatIn, heatOut,
        work, efficiency: work / heatIn * 100, legs };
    };
    const ideal = combinedHydraulics('ideal');
    const coincides = etaPump === 1 && etaTurbine === 1 && etaLow === 1;
    const real = coincides ? ideal : combinedHydraulics('actual');
    const metrics = [
      metric('Eficiencia térmica ideal', ideal.efficiency, '%'), metric('Eficiencia térmica real', real.efficiency, '%'),
      metric('Trabajo neto ideal', ideal.work, 'kJ/kg'), metric('Trabajo neto real', real.work, 'kJ/kg'),
      metric('Calor suministrado ideal', ideal.heatIn, 'kJ/kg'), metric('Calor suministrado real', real.heatIn, 'kJ/kg'),
      metric('Calor rechazado ideal', ideal.heatOut, 'kJ/kg'), metric('Calor rechazado real', real.heatOut, 'kJ/kg'),
      metric('Trabajo real de bomba', real.workPump, 'kJ/kg'), metric('Trabajo real de turbina', real.workTurbine, 'kJ/kg'),
      metric(reheat ? 'Entropía generada en bomba y turbinas' : 'Entropía generada en bomba y turbina', Math.max(0, real.b.s - a.s + real.d.s - c.s +
        (reheat ? real.exhaust.s - endReheat.s : 0)), 'kJ/(kg·K)', 5)
    ];
    if (reheat) metrics.push(metric('Calor de recalentamiento ideal', ideal.heatReheat, 'kJ/kg'),
      metric('Calor de recalentamiento real', real.heatReheat, 'kJ/kg'));
    if (ideal.exhaust.x != null) metrics.push(metric('Calidad de escape ideal', ideal.exhaust.x, '', 4));
    if (real.exhaust.x != null) metrics.push(metric('Calidad de escape real', real.exhaust.x, '', 4));
    rankineLoad(metrics, config, ideal, real);
    const curve = (cycle, color, label, dashed) => ({
      legs: cycle.legs, states: cycle.legs.flatMap((leg, index) => index ? leg.slice(1) : leg),
      color, label, dashed
    });
    const balance = cycle => ({
      trabajoBomba_kJ_kg: cycle.workPump, trabajoTurbina_kJ_kg: cycle.workTurbine,
      trabajoNeto_kJ_kg: cycle.work, calorCondensador_kJ_kg: cycle.heatOut,
      ...(reheat ? { trabajoAlta_kJ_kg: cycle.workHigh, trabajoBaja_kJ_kg: cycle.workLow } : {}),
      calorCaldera_kJ_kg: cycle.heatBoiler, ...(reheat ? { calorRecalentamiento_kJ_kg: cycle.heatReheat } : {}),
      relacionTrabajoBomba_pct: 100 * cycle.workPump / cycle.workTurbine,
      consumoEspecificoVapor_kg_kWh: 3600 / cycle.work,
      consumoEspecificoCalor_kJ_kWh: 3600 * cycle.heatIn / cycle.work
    });
    return {
      points: [
        point('r-1', '1 · Condensador', a, colors.inlet),
        point('r-2s', '2s · Bomba ideal', ideal.b, colors.ideal),
        point('r-2r', '2r · Bomba real', real.b, colors.actual),
        point('r-3', '3 · Caldera', c, colors.vapor),
        point('r-4s', '4s · Turbina ideal', ideal.d, colors.ideal),
        point('r-4r', '4r · Turbina real', real.d, colors.actual),
        ...(reheat ? [
          point('r-5', '5 · Recalentador', endReheat, colors.vapor),
          point('r-6s', '6s · Escape ideal', ideal.exhaust, colors.ideal),
          point('r-6r', '6r · Escape real', real.exhaust, colors.actual)
        ] : [])
      ],
      paths: [curve(ideal, colors.ideal, coincides ? 'Ideal y real coincidentes' : 'Ciclo ideal', false),
        ...(coincides ? [] : [curve(real, colors.actual, 'Ciclo real · compresión y expansión ilustrativas', true)])],
      metrics, balances: { ideal: balance(ideal), real: balance(real) },
      interpretation: `Rankine ${reheat ? 'con recalentamiento intermedio y dos etapas de expansión' : 'simple'}. El suministro y el rechazo de calor son isobáricos. La eficiencia térmica relaciona el trabajo neto y el calor total suministrado. La entropía generada indicada corresponde a los equipos adiabáticos.` +
        (coincides ? ' Las trayectorias coinciden al usar eficiencias isentrópicas del 100 %.' : ' Las trayectorias internas de compresión y expansión reales son ilustrativas; sus valores de salida cumplen las eficiencias seleccionadas.')
    };
  }

  return (kind, config, withPaths = true) => {
    if (kind === 'bomba') return pump(config, withPaths);
    if (['caldera', 'condensador'].includes(kind)) return heatTransfer(kind, config, withPaths);
    if (kind === 'rankine') return rankine(config, withPaths);
    throw Error('Equipo desconocido.');
  };
};
