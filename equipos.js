(() => {
  const solve = createEquipmentModel({ props, full, solvePX, Tsat, satProps, rg, PC, TC });
  const temperature = ['temperatura', 'Temperatura'];
  const quality = ['calidad', 'Calidad del vapor'];
  const saturated = ['saturado', 'Líquido saturado'];
  const enthalpy = ['entalpia', 'Entalpía específica'];
  const entropy = ['entropia', 'Entropía específica'];
  const numeric = (id, label, unit, min, max, visible = () => true, optional = false) =>
    ({ id, label, unit, min, max, visible, optional });
  const options = (id, label, choices) => ({ id, label, choices, visible: () => true });
  const entryPressure = numeric('presionEntrada', 'Presión de entrada', 'bar', .01, 1000);
  const exitPressure = numeric('presionSalida', 'Presión de salida', 'bar', .01, 1000);
  const efficiency = numeric('eficiencia', 'Eficiencia isentrópica', '%', 1, 100);
  const inletTemperature = numeric('temperaturaEntrada', 'Temperatura de entrada', '°C', .01, 800, v => v.modoEntrada === 'temperatura');
  const inletQuality = numeric('calidadEntrada', 'Calidad de entrada', '0–1', 0, 1, v => v.modoEntrada === 'calidad');
  const outletTemperature = numeric('temperaturaSalida', 'Temperatura de salida', '°C', .01, 800, v => v.modoSalida === 'temperatura');
  const outletQuality = numeric('calidadSalida', 'Calidad de salida', '0–1', 0, 1, v => v.modoSalida === 'calidad');
  const flow = numeric('caudal', 'Caudal másico opcional', 'kg/s', .000001, 10000, undefined, true);
  const thermodynamicFields = (position, visible = () => true) => [
    numeric('entalpia' + position, 'Entalpía específica', 'kJ/kg', -1, 4500, v => visible(v) && v['modo' + position] === 'entalpia'),
    numeric('entropia' + position, 'Entropía específica', 'kJ/(kg·K)', -.01, 15, v => visible(v) && v['modo' + position] === 'entropia')
  ];
  const reheated = v => v.variante === 'recalentamiento';
  const regenerative = v => ['regenerativo_abierto', 'regenerativo_cerrado'].includes(v.variante);
  const openHeater = v => v.variante === 'regenerativo_abierto';
  const closedHeater = v => v.variante === 'regenerativo_cerrado';
  const inletMode = choices => options('modoEntrada', 'Estado de entrada', choices);
  const outletMode = choices => options('modoSalida', 'Estado de salida', choices);
  const pumpCase = (name, P, T, P2, eta) => [name, {
    modoEntrada: T == null ? 'saturado' : 'temperatura', presionEntrada: P,
    temperaturaEntrada: T ?? 25, presionSalida: P2, eficiencia: eta
  }];
  const thermalCase = (name, P, T, T2, mass = null, x1 = null, x2 = null, condenser = false) => [name, {
    presionOperacion: P, modoEntrada: x1 == null ? 'temperatura' : 'calidad',
    temperaturaEntrada: T ?? 100, calidadEntrada: x1 ?? 1,
    modoSalida: x2 != null ? 'calidad' : T2 == null && condenser ? 'saturado' : 'temperatura',
    temperaturaSalida: T2 ?? 25, calidadSalida: x2 ?? 1, caudal: mass
  }];
  const rankineCase = (name, low, high, T, pump, turbine, mass = null) => [name, {
    variante: 'simple', modoCondensado: 'saturado', temperaturaCondensado: 30,
    presionExtraccion: 6,
    modoRecalentamiento: 'temperatura', presionRecalentamiento: 10, temperaturaRecalentamiento: 480,
    modoCarga: 'caudal',
    presionCondensador: low, presionCaldera: high, modoVapor: T == null ? 'saturado' : 'temperatura',
    temperaturaVapor: T ?? 500, eficienciaBomba: pump, eficienciaTurbina: turbine, caudal: mass
  }];
  const definitions = {
    bomba: {
      label: 'Bomba ideal y real', action: 'Compresión', limits: 'Agua líquida en la entrada y la descarga. P₂ > P₁.',
      fields: [entryPressure, inletMode([temperature, saturated, enthalpy, entropy]), inletTemperature,
        ...thermodynamicFields('Entrada'), exitPressure, efficiency],
      cases: [
        pumpCase('Alimentación de caldera', 1, 30, 60, 80),
        pumpCase('Líquido saturado desde el condensador', .12, null, 80, 82),
        pumpCase('Elevación de presión moderada', 2, 55, 12, 75),
        pumpCase('Bomba de alimentación de alta presión', 10, 135, 220, 86),
        pumpCase('Compresión isentrópica de referencia', 3, 65, 100, 100)
      ]
    },
    caldera: {
      label: 'Caldera', action: 'Suministro de calor', limits: 'De 0,01 a 1000 bar y hasta 800 °C. La calidad solo se admite por debajo de la presión crítica.',
      fields: [numeric('presionOperacion', 'Presión de operación', 'bar', .01, 1000),
        inletMode([temperature, quality, saturated, enthalpy, entropy]), inletTemperature, inletQuality,
        ...thermodynamicFields('Entrada'),
        outletMode([temperature, quality, enthalpy, entropy]), outletTemperature, outletQuality, ...thermodynamicFields('Salida'), flow],
      cases: [
        thermalCase('Calentamiento, evaporación y sobrecalentamiento', 30, 70, 380, 4),
        thermalCase('Producción de vapor saturado', 10, 50, null, 2, null, 1),
        thermalCase('Economizador de agua líquida', 20, 45, 165, 2.5),
        thermalCase('Evaporación parcial de agua saturada', 5, null, null, null, 0, .75),
        thermalCase('Sobrecalentamiento de vapor saturado', 50, null, 480, 6, 1)
      ]
    },
    condensador: {
      label: 'Condensador', action: 'Rechazo de calor', limits: 'Desde 0,01 bar y por debajo de 220,64 bar. La salida debe ser líquida.',
      fields: [numeric('presionOperacion', 'Presión de condensación', 'bar', .01, PC * 10),
        inletMode([temperature, quality, enthalpy, entropy]), inletTemperature, inletQuality, ...thermodynamicFields('Entrada'),
        outletMode([saturated, ['temperatura', 'Líquido subenfriado'], enthalpy, entropy]), outletTemperature, ...thermodynamicFields('Salida'), flow],
      cases: [
        thermalCase('Condensación al vacío con subenfriamiento', .12, 85, 35, 5, null, null, true),
        thermalCase('Escape húmedo de turbina', .1, null, null, 4, .91, null, true),
        thermalCase('Condensación de vapor saturado seco', .5, null, null, 2, 1, null, true),
        thermalCase('Desobrecalentamiento y condensación', 2, 180, null, 2.5, null, null, true),
        thermalCase('Condensación a presión moderada', 8, 250, 120, null, null, null, true)
      ]
    },
    rankine: {
      label: 'Ciclo Rankine ideal y real', action: 'Ciclo Rankine', limits: 'Caldera hasta 1000 bar y 800 °C. Condensador por debajo de 220,64 bar. La presión de recalentamiento o extracción debe quedar entre ambas. La extracción es subcrítica.',
      fields: [
        options('variante', 'Tipo de ciclo', [['simple', 'Rankine simple'], ['recalentamiento', 'Rankine con recalentamiento'],
          ['regenerativo_abierto', 'Rankine regenerativo · calentador abierto'],
          ['regenerativo_cerrado', 'Rankine regenerativo · calentador cerrado']]),
        numeric('presionCondensador', 'Presión del condensador', 'bar', .01, PC * 10),
        options('modoCondensado', 'Salida del condensador', [saturated, ['temperatura', 'Líquido subenfriado'], enthalpy, entropy]),
        numeric('temperaturaCondensado', 'Temperatura del condensado', '°C', .01, 373.946, v => v.modoCondensado === 'temperatura'),
        ...thermodynamicFields('Condensado'),
        numeric('presionCaldera', 'Presión de caldera', 'bar', .01, 1000),
        options('modoVapor', 'Admisión a la turbina', [temperature, ['saturado', 'Vapor saturado seco'], quality, enthalpy, entropy]),
        numeric('temperaturaVapor', 'Temperatura de admisión', '°C', .01, 800, v => v.modoVapor === 'temperatura'),
        numeric('calidadVapor', 'Calidad de admisión', '0–1', 0, 1, v => v.modoVapor === 'calidad'),
        ...thermodynamicFields('Vapor'),
        numeric('presionExtraccion', 'Presión de extracción', 'bar', .01, PC * 10, regenerative),
        numeric('aproximacionTermica', 'Diferencia terminal del calentador (opcional)', 'K', 0, 373.946, closedHeater, true),
        numeric('presionRecalentamiento', 'Presión de recalentamiento', 'bar', .01, 1000, reheated),
        { ...options('modoRecalentamiento', 'Salida del recalentador', [temperature, ['saturado', 'Vapor saturado seco'], quality, enthalpy, entropy]), visible: reheated },
        numeric('temperaturaRecalentamiento', 'Temperatura de recalentamiento', '°C', .01, 800, v => reheated(v) && v.modoRecalentamiento === 'temperatura'),
        numeric('calidadRecalentamiento', 'Calidad al salir del recalentador', '0–1', 0, 1, v => reheated(v) && v.modoRecalentamiento === 'calidad'),
        ...thermodynamicFields('Recalentamiento', reheated),
        numeric('eficienciaBomba', 'Eficiencia isentrópica de bomba', '%', 1, 100),
        numeric('eficienciaBombaCondensado', 'Eficiencia de bomba de condensado (opcional)', '%', 1, 100, openHeater, true),
        numeric('eficienciaTurbina', 'Eficiencia isentrópica de turbina', '%', 1, 100),
        numeric('eficienciaTurbinaBaja', 'Eficiencia de turbina de baja presión (opcional)', '%', 1, 100, v => reheated(v) || regenerative(v), true),
        options('modoCarga', 'Datos de potencia', [['caudal', 'Caudal másico'], ['potencia', 'Potencia neta objetivo']]),
        { ...flow, visible: v => v.modoCarga !== 'potencia' },
        numeric('potenciaNeta', 'Potencia neta objetivo', 'kW', .001, 1e8, v => v.modoCarga === 'potencia')
      ],
      cases: [
        rankineCase('Central de vapor sobrecalentado', .1, 80, 500, 82, 87, 12),
        rankineCase('Ciclo ideal de referencia', .1, 80, 500, 100, 100),
        rankineCase('Admisión como vapor saturado seco', .15, 20, null, 80, 85, 5),
        rankineCase('Mayor presión de condensación', .5, 60, 460, 78, 84),
        rankineCase('Caldera subcrítica de alta presión', .08, 160, 570, 85, 90, 18),
        rankineCase('Caldera supercrítica', .1, 250, 600, 85, 90, 18),
        ['Recalentamiento entre dos turbinas', { ...rankineCase('', .1, 150, 560, 85, 89, 20)[1], variante: 'recalentamiento',
          presionRecalentamiento: 30, temperaturaRecalentamiento: 550, eficienciaTurbinaBaja: 88 }],
        ['Regeneración con calentador abierto', { ...rankineCase('', .1, 100, 520, 84, 89, 15)[1],
          variante: 'regenerativo_abierto', eficienciaBombaCondensado: 82, eficienciaTurbinaBaja: 88 }],
        ['Regeneración con calentador cerrado', { ...rankineCase('', .1, 100, 520, 84, 89, 15)[1],
          variante: 'regenerativo_cerrado', aproximacionTermica: 4, eficienciaTurbinaBaja: 88 }]
      ]
    }
  };

  const form = document.createElement('section');
  form.id = 'equipment-controls';
  form.className = 'card';
  form.hidden = true;
  $('pLeft').prepend(form);
  const values = new Map();
  const validValues = new Map();
  let active = null, result = null, savedTurbine, selectedCase = '';
  let editTimer;
  let coordinates;
  const controls = new Map();
  const figure = (target, text) => { $(target).textContent = text; };
  const symbols = { 'e-in': '1', 'e-ideal': '2s', 'e-out': '2', 'e-liq': 'L', 'e-vap': 'V',
    'r-1': '1', 'r-2s': '2s', 'r-2r': '2r', 'r-3': '3', 'r-4s': '4s', 'r-4r': '4r', 'r-5': '5', 'r-6s': '6s', 'r-6r': '6r' };
  const formatMetric = item => f(item.value, item.precision);
  const current = () => values.get(active);
  const definition = () => definitions[active];
  const regenerativeActive = () => active === 'rankine' && regenerative(current());
  const sliderNumber = new Intl.NumberFormat('es-PE', { maximumSignificantDigits: 8 });
  const fillToggle = $('rankine-fill-toggle');
  let fillCycles = true;

  fillToggle.addEventListener('click', () => {
    const showingSchematic = window.esquemaEquipo?.active;
    window.esquemaEquipo?.hide();
    fillCycles = showingSchematic || !fillCycles;
    fillToggle.setAttribute('aria-pressed', String(fillCycles));
    draw();
  });

  function numericSlider(field, input) {
    const slider = document.createElement('input');
    const logarithmic = ['bar', 'kg/s', 'kW'].includes(field.unit);
    const scale = logarithmic ? lm(field.min, field.max) : null;
    const offset = field.optional && logarithmic ? 1 : 0;
    const step = { '0–1': 0.01, '%': 0.5, '°C': 1, 'm/s': 1 };
    Object.assign(slider, {
      type: 'range',
      id: `${input.id}-slider`,
      min: logarithmic || field.optional || field.unit === '°C' ? 0 : field.min,
      max: logarithmic ? 1000 + offset : field.max,
      step: logarithmic ? 1 : (step[field.unit] ?? 'any')
    });
    slider.setAttribute('aria-label', `Ajustar ${field.label.toLowerCase()}`);

    function sync() {
      const value = input.valueAsNumber;
      slider.value = Number.isFinite(value) ? (scale ? scale.to(value) + offset : value) : slider.min;
      const unit = field.unit === '0–1' ? '' : ` ${field.unit}`;
      slider.setAttribute('aria-valuetext', Number.isFinite(value)
        ? `${sliderNumber.format(value)}${unit}`
        : field.id === 'caudal' ? 'Sin caudal' : 'Sin valor');
      fillR(slider);
    }

    slider.addEventListener('input', () => {
      const position = slider.valueAsNumber;
      input.value = field.optional && position === 0 ? ''
        : Math.max(field.min, Math.min(field.max, scale ? +scale.from(position - offset).toPrecision(4) : position));
      input.dispatchEvent(new Event('input', { bubbles: true }));
    });
    return { slider, sync };
  }

  function addField(field) {
    const wrap = document.createElement('div');
    wrap.className = 'fld';
    const label = document.createElement('label');
    label.textContent = field.label;
    label.htmlFor = `equipment-${field.id}`;
    wrap.append(label);
    let input;
    if (field.choices) {
      input = document.createElement('select');
      input.className = 'workspace-select';
      for (const [value, text] of field.choices) input.add(new Option(text, value));
      wrap.append(input);
    } else {
      const group = document.createElement('div');
      group.className = 'ig';
      input = document.createElement('input');
      Object.assign(input, { type: 'number', inputMode: 'decimal', step: 'any', min: field.min, max: field.max });
      const unit = document.createElement('span');
      unit.textContent = field.unit;
      group.append(input, unit);
      wrap.append(group);
    }
    input.id = label.htmlFor;
    const range = field.choices ? null : numericSlider(field, input);
    if (range) wrap.append(range.slider);
    input.addEventListener(field.choices ? 'change' : 'input', () => {
      range?.sync();
      current()[field.id] = field.choices ? input.value : input.value === '' ? null : input.valueAsNumber;
      selectedCase = '';
      $('equipment-case').value = '';
      refreshVisibility();
      if (field.choices) calculate(false);
      else {
        clearTimeout(editTimer);
        $('export-pdf').disabled = true;
        editTimer = setTimeout(() => calculate(false), 140);
      }
    });
    controls.set(field.id, { input, wrap, range });
    form.append(wrap);
  }

  function refreshVisibility() {
    for (const field of definition().fields) controls.get(field.id).wrap.hidden = !field.visible(current());
  }

  function populate() {
    for (const [name, { input, range }] of controls) {
      input.value = current()[name] ?? '';
      range?.sync();
    }
    $('equipment-case').value = selectedCase;
    refreshVisibility();
  }

  function renderControls() {
    form.replaceChildren();
    controls.clear();
    const title = document.createElement('h3');
    title.textContent = definition().label;
    const label = document.createElement('label');
    label.htmlFor = 'equipment-case';
    label.textContent = 'Casos de estudio';
    const select = document.createElement('select');
    select.id = label.htmlFor;
    select.className = 'workspace-select';
    select.add(new Option('Selecciona un caso', ''));
    definition().cases.forEach(([text], index) => select.add(new Option(text, String(index))));
    select.addEventListener('change', () => { if (select.value !== '') setCase(Number(select.value)); });
    const help = document.createElement('p');
    help.className = 'note';
    help.textContent = definition().limits;
    form.append(title, label, select, help);
    definition().fields.forEach(addField);
    const reset = document.createElement('button');
    reset.className = 'b alt';
    reset.type = 'button';
    reset.id = 'equipment-reset';
    reset.textContent = 'Restablecer valores';
    reset.addEventListener('click', () => { setCase(0); selectedCase = ''; populate(); });
    form.append(reset);
    populate();
  }

  function renderResults() {
    $('kpi').replaceChildren();
    $('tbl').replaceChildren();
    figure('live', result?.interpretation ?? '');
    trajectoryLegend();
    if (!result) return;
    for (const item of result.metrics) {
      const tile = document.createElement('div');
      tile.className = 'kpi';
      for (const [tag, text] of [['span', item.label], ['b', formatMetric(item)], ['em', item.unit]]) {
        const node = document.createElement(tag);
        node.textContent = text;
        tile.append(node);
      }
      $('kpi').append(tile);
    }
    renderStates(result.points.map(point => ({ ...point, symbol: point.symbol ?? symbols[point.id] })), false, regenerativeActive());
  }

  function calculate(reframe, verified) {
    clearTimeout(editTimer);
    editTimer = undefined;
    coordinates = undefined;
    pause();
    const regenerating = regenerativeActive();
    const schematicUnavailable = active === 'rankine' && (regenerating || reheated(current()));
    if (schematicUnavailable) window.esquemaEquipo?.hide();
    $('schematic-toggle').hidden = schematicUnavailable;
    const branchNote = $('regenerative-branch-note');
    branchNote.hidden = !regenerating;
    if (regenerating) branchNote.textContent = openHeater(current())
      ? 'Líneas finas discontinuas: conexión de las corrientes en el calentador abierto. La mezcla se representa por sus estados de entrada y salida.'
      : 'Líneas finas: vapor extraído, enfriamiento del drenaje y retorno al condensador por la válvula.';
    anim.t = 0;
    probe = null;
    clearProbeReading();
    try {
      result = verified ?? solve(active, current());
      validValues.set(active, { ...current() });
      $('err').style.display = 'none';
      if (reframe) V = viewport();
    } catch (error) {
      result = null;
      figure('err', error.message);
      $('err').style.display = 'block';
    }
    $('export-pdf').disabled = !result;
    renderResults();
    fillToggle.hidden = active !== 'rankine' || !result;
    $('prog').value = 0;
    figure('progtxt', 'Arrastra para recorrer el proceso.');
    draw();
    fillAll();
  }

  function setCase(index) {
    const preset = definition()?.cases[index];
    if (!preset) throw Error('Ese caso no existe para este equipo.');
    selectedCase = String(index);
    values.set(active, { ...preset[1] });
    populate();
    calculate(true);
  }

  function select(kind) {
    if (kind === active) return;
    if (kind && !Object.hasOwn(definitions, kind)) throw Error('Equipo no disponible.');
    if (!active && kind) savedTurbine = {
      view: VIEW, viewport: { ...V }, probe, time: anim.t,
      speed: $('spd').value, error: $('err').style.display || 'none', errorText: $('err').textContent
    };
    if (editTimer !== undefined) calculate(false);
    pause();
    active = kind;
    document.body.toggleAttribute('data-rankine', kind === 'rankine');
    if (!kind) {
      $('schematic-toggle').hidden = false;
      $('regenerative-branch-note').hidden = true;
      fillToggle.hidden = true;
    }
    document.body.toggleAttribute('data-equipment-simulator', Boolean(kind));
    form.hidden = !kind;
    figure('equipment-name', kind ? definition().label : 'Turbina de vapor ideal y real');
    figure('expansion-title', kind ? `Dinámica · ${definition().action}` : 'Dinámica de expansión');
    $('prog').setAttribute('aria-label', kind ? 'Avance del proceso' : 'Avance de la expansión');
    $('fit').title = kind ? 'Zoom al proceso' : 'Zoom a la expansión';
    $('fit').setAttribute('aria-label', $('fit').title);
    if (kind) {
      values.set(kind, { ...(validValues.get(kind) ?? definition().cases[0][1]) });
      selectedCase = '';
      renderControls();
      calculate(true);
    } else if (savedTurbine) {
      result = null;
      $('err').style.display = savedTurbine.error;
      figure('err', savedTurbine.errorText);
      if (savedTurbine.view !== VIEW) setView(savedTurbine.view);
      V = savedTurbine.viewport;
      probe = savedTurbine.probe;
      legend();
      $('spd').value = savedTurbine.speed;
      anim.t = savedTurbine.time;
      clearProbeReading();
      if (R) { render(); draw(); }
      $('export-pdf').disabled = !R || $('err').style.display !== 'none';
      fillAll();
      savedTurbine = null;
    }
    document.dispatchEvent(new CustomEvent('yakutherm:simulator', { detail: kind }));
  }

  function viewport() {
    const coordinates = result.paths.flatMap(path => path.states.map(ptc));
    const bound = axis => {
      const values = coordinates.map(pair => pair[axis]);
      const min = Math.min(...values), max = Math.max(...values);
      const scale = axis === 0 ? (VIEW === 'tv' ? .004 : .008) : (VIEW === 'hs' ? 4 : 1.5);
      const padding = Math.max(scale, (max - min) * .21);
      return [min - padding, max + padding];
    };
    const [x0, x1] = bound(0), [y0, y1] = bound(1);
    return { x0, x1, y0, y1 };
  }

  function plotOverlay(arrow, X, Y) {
    const plotted = plotCoordinates();
    const fills = fillCycles ? plotted.fills.filter(({ id }) => !hiddenTrajectories[id]) : [];
    let svg = fills.map(({ color, points }) => {
      const polygon = points.map(([x, y]) => X(x).toFixed(1) + ',' + Y(y).toFixed(1)).join(' ');
      return `<polygon class="rankine-cycle-fill" points="${polygon}" fill="${color}" fill-rule="evenodd"/>`;
    }).join('');
    svg += plotted.lines.filter(({ id }) => !hiddenTrajectories[id])
      .map(({ points, color, dashed, branch }) => arrow(points, color, dashed, branch)).join('');
    const end = result.points.at(-1);
    const coincide = result.points.some(item => item.id === 'e-ideal' && item.state === end.state);
    const rankineOffsets = {
      'r-1': [-8, 14], 'r-2s': [-8, -10], 'r-2r': [8, -10],
      'r-4s': [-8, 14], 'r-4r': [8, 14]
    };
    for (const item of result.points) {
      if (coincide && item.id === 'e-ideal') continue;
      const rankinePair = active === 'rankine' && /\d[sr]$/.test(item.id);
      const partner = item.id.slice(0, -1) + (item.id.endsWith('s') ? 'r' : 's');
      const sameState = rankinePair && result.points.some(other => other.id === partner && other.state === item.state);
      if (sameState && item.id.endsWith('s')) continue;
      const [x, y] = ptc(item.state);
      const [dx, dy] = rankineOffsets[item.id] ?? (rankinePair && item.id.endsWith('s') ? [-8, -7] : [8, -7]);
      const code = item.symbol ?? symbols[item.id];
      const symbol = sameState ? code.slice(0, -1) : coincide && item === end ? '2s = 2' : code;
      svg += `<circle data-id="${item.id}" cx="${X(x)}" cy="${Y(y)}" r="6" fill="${item.color}" stroke="var(--plotbg)" stroke-width="2" style="cursor:pointer"><title>${item.label}</title></circle>` +
        `<text class="lb" x="${X(x) + dx}" y="${Y(y) + dy}" text-anchor="${dx < 0 ? 'end' : 'start'}" font-size="12" fill="${item.color}">${symbol}</text>`;
    }
    return svg + plotted.tracks.filter(({ pathId }) => !hiddenTrajectories[pathId])
      .map(({ id, color, dashed }) => processVisual(id, color, dashed)).join('');
  }

  function trajectories() {
    const multipleStages = active === 'caldera' || active === 'condensador';
    return result?.paths.map((path, index) => ({
      ...path,
      id: multipleStages ? `${active}-${path.label.normalize('NFD').replace(/[^a-z]/gi, '').toLowerCase()}` : `${active}-${index}`,
      label: !multipleStages && result.paths.length === 1 ? 'Ideal y real coincidentes' : path.label
    })) ?? [];
  }

  function plotCoordinates() {
    if (coordinates?.view === VIEW) return coordinates;
    const paths = trajectories();
    const lines = paths.flatMap(path => [
      ...(path.legs ?? [path.states]).map(states => ({
        id: path.id, points: states.map(ptc), color: path.color, dashed: path.dashed
      })),
      ...(path.branches ?? []).map(states => ({
        id: path.id, points: states.map(ptc), color: path.color, dashed: path.dashed || openHeater(current()), branch: true
      }))
    ]);
    const sequential = active === 'caldera' || active === 'condensador';
    const total = paths.reduce((size, path) => size + path.states.length - 1, 0);
    let offset = 0;
    const tracks = paths.flatMap(({ id, states, color, dashed, label, animationLegs }, index) => {
      if (animationLegs) {
        const name = paths.length === 1 ? label : index === 0 ? 'Ideal' : 'Real';
        const length = animationLegs.length;
        return animationLegs.map((leg, segment) => ({
          id: `${id}-leg-${segment}`, pathId: id, points: leg.map(ptc), color, dashed, name,
          start: segment / length, end: (segment + 1) / length
        }));
      }
      const start = sequential ? offset / total : 0;
      offset += states.length - 1;
      const end = sequential ? offset / total : 1;
      const name = sequential || paths.length === 1 ? label : index === 0 ? 'Ideal' : 'Real';
      return { id, pathId: id, points: states.map(ptc), color, dashed, name, start, end };
    });
    const fills = active === 'rankine' ? paths.map(({ id, color, legs }) => ({
      id, color, points: legs.flatMap(leg => leg.map(ptc))
    })) : [];
    coordinates = { view: VIEW, lines, tracks, fills };
    return coordinates;
  }

  function step() {
    if (!result || !G.X) return;
    const { tracks } = plotCoordinates();
    const [quantity, unit] = VIEW === 'hs' ? ['h', 'kJ/kg'] : ['T', '°C'];
    const readings = [];
    for (const { id, pathId, points, color, name, start, end } of tracks) {
      if (hiddenTrajectories[pathId]) continue;
      const local = Math.max(0, Math.min(1, (anim.t - start) / (end - start)));
      const current = anim.t >= start && (anim.t < end || end === 1);
      const [, y] = updateProcessVisual(id, points, local, current);
      if (current) readings.push(`<span style="--process-reading:${color}">${name} · ${quantity} <b>${f(y, 1)} ${unit}</b></span>`);
    }
    $('prog').value = Math.round(anim.t * 1000);
    $('progtxt').innerHTML = anim.t ? `Avance ${Math.round(anim.t * 100)} % ${readings.join('')}`
      : 'Inicia la animación o arrastra para recorrer el proceso.';
  }

  function inspect(id) {
    const point = result?.points.find(item => item.id === id);
    if (!point) return false;
    showProbeReading(point.state, point.label, point.color);
    return true;
  }

  const activeFields = () => definition().fields.filter(field => field.visible(current()) && current()[field.id] != null);
  const reportParameters = () => activeFields()
    .map(field => [field.label, field.choices ? field.choices.find(choice => choice[0] === current()[field.id])[1]
      : `${current()[field.id]}${field.unit === '0–1' ? '' : ` ${field.unit}`}`]);

  function snapshot() {
    return {
      kind: active, config: active ? { ...current() } : null, selectedCase,
      valid: [...validValues].map(([kind, config]) => [kind, { ...config }])
    };
  }

  function restore(snapshot) {
    validValues.clear();
    for (const [kind, config] of snapshot.valid) validValues.set(kind, { ...config });
    select(snapshot.kind);
    if (!active) return;
    values.set(active, { ...snapshot.config });
    selectedCase = snapshot.selectedCase;
    populate();
    calculate(true);
  }

  function configured(kind, base, patch) {
    if (!Object.hasOwn(definitions, kind) || !patch || typeof patch !== 'object' || Array.isArray(patch)) throw Error('Especifica el equipo y sus parámetros.');
    const { fields } = definitions[kind];
    const next = { ...base };
    for (const [id, value] of Object.entries(patch)) {
      const field = fields.find(item => item.id === id);
      if (!field) throw Error(`Parámetro no disponible para este equipo: ${id}.`);
      if (field.choices ? !field.choices.some(choice => choice[0] === value)
        : value === null ? !field.optional : !Number.isFinite(value) || value < field.min || value > field.max) {
        throw Error(`Valor fuera de rango: ${field.label}.`);
      }
      next[id] = value;
    }
    for (const position of ['Entrada', 'Salida', 'Vapor', 'Condensado', 'Recalentamiento']) {
      const selected = ['temperatura', 'calidad', 'entalpia', 'entropia']
        .filter(property => Object.hasOwn(patch, property + position));
      if (!selected.length) continue;
      const mode = 'modo' + position;
      if (selected.length > 1 || (Object.hasOwn(patch, mode) && patch[mode] !== selected[0])) {
        throw Error('Indica una sola propiedad independiente para cada estado y un modo compatible.');
      }
      next[mode] = selected[0];
    }
    if (kind === 'rankine') {
      const reheating = Object.keys(patch).some(id => id.endsWith('Recalentamiento'));
      if ((reheating && patch.variante && !reheated(patch)) || (reheating && regenerative(next) && !patch.variante)) {
        throw Error('Esta variante no admite recalentamiento.');
      }
      if (reheating) next.variante = 'recalentamiento';
      if ((patch.presionExtraccion != null && !regenerative(next)) ||
          (patch.aproximacionTermica != null && !closedHeater(next)) ||
          (patch.eficienciaBombaCondensado != null && !openHeater(next)) ||
          (patch.eficienciaTurbinaBaja != null && !regenerative(next) && !reheated(next))) {
        throw Error('Selecciona una variante de Rankine compatible con los parámetros indicados.');
      }
      const hasMass = patch.caudal != null;
      const hasPower = Object.hasOwn(patch, 'potenciaNeta');
      if ((hasMass && hasPower) || (hasPower && patch.modoCarga === 'caudal') ||
          (hasMass && patch.modoCarga === 'potencia')) throw Error('Elige caudal o potencia neta objetivo.');
      if (hasPower || hasMass) next.modoCarga = hasPower ? 'potencia' : 'caudal';
    }
    return next;
  }

  function update(patch) {
    const next = configured(active, current(), patch);
    const verified = solve(active, next);
    values.set(active, next);
    selectedCase = '';
    populate();
    calculate(true, verified);
  }

  function exerciseConfig(kind, patch, reuse) {
    if (!Object.hasOwn(definitions, kind)) throw Error('Equipo no disponible para esta evaluación.');
    if (reuse && active !== kind) throw Error('Selecciona primero el equipo para reutilizar sus parámetros actuales.');
    const { fields, cases } = definitions[kind];
    const defaults = Object.fromEntries(fields.filter(field => field.choices).map(field => [field.id, cases[0][1][field.id]]));
    const config = configured(kind, reuse ? current() : defaults, patch);
    const visible = fields.filter(field => field.visible(config));
    const missing = visible.filter(field => !field.optional && config[field.id] == null);
    if (missing.length) throw Error('Faltan datos: ' + missing.map(field => field.label).join(', ') + '.');
    return config;
  }

  function evaluate(kind, patch, reuse) {
    const config = exerciseConfig(kind, patch, reuse);
    return reportData(kind, config, solve(kind, config, false));
  }

  function loadExercise(kind, parameters) {
    const config = exerciseConfig(kind, parameters, false);
    const verified = solve(kind, config);
    select(kind);
    values.set(kind, config);
    selectedCase = '';
    populate();
    calculate(true, verified);
  }

  function reportData(kind, config, calculation) {
    const visible = definitions[kind].fields.filter(field => field.visible(config) && config[field.id] != null);
    return {
      equipo: kind, fuente: 'IAPWS-IF97', parámetros: Object.fromEntries(visible.map(field => [field.id, config[field.id]])),
      estados: calculation?.points.map(item => ({ nombre: item.label, ...item.state })) ?? [],
      resultados: calculation?.metrics.map(({ label, value, unit }) => ({ nombre: label, valor: value, unidad: unit })) ?? [],
      ...(calculation?.balances ? { balances: calculation.balances } : {}),
      casos: definitions[kind].cases.map(item => item[0]),
      interpretación: calculation?.interpretation ?? $('err').textContent
    };
  }

  function read() {
    return active ? reportData(active, current(), result) : null;
  }

  window.equipos = {
    get active() { return active; }, get result() { return result; }, get label() { return definition()?.label; },
    select, read, snapshot, restore, update, evaluate, loadExercise, setCase, viewport, plotOverlay, step, inspect, reportParameters, trajectories,
    fields: kind => definitions[kind]?.fields.map(({ visible, ...field }) => field) ?? [],
    settle: () => { if (editTimer !== undefined) calculate(false); },
    list: Object.fromEntries(Object.entries(definitions).map(([id, data]) => [id, data.cases.map(item => item[0])]))
  };
  for (const button of document.querySelectorAll('[data-equipment]')) {
    button.disabled = false;
  }
})();
