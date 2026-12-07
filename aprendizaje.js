(() => {
  const guide = $('learning-tour');
  const trigger = $('learning-open');
  const next = $('learning-next');
  const entry = $('yt-entry');
  const seenKey = 'yakutherm.guide.v1';
  const steps = [
    { pane: 'params', target: 'pLeft', title: 'Define el punto de partida',
      description: 'Elige un caso de estudio o ajusta los parámetros para definir las condiciones del proceso.' },
    { pane: 'plot', target: 'mid', title: 'Sigue el proceso',
      description: 'Usa la leyenda para mostrar u ocultar curvas y trayectorias. Pulsa Iniciar para ver cómo avanza el proceso.' },
    { pane: 'results', target: 'pRight', title: 'Consulta los resultados',
      description: 'En Resumen encuentras los resultados principales. En Estados puedes consultar los valores de cada punto del proceso.' }
  ];
  let step = 0;
  let highlighted;
  let seen = false;
  try { seen = localStorage.getItem(seenKey) === '1'; } catch {}

  function markSeen() {
    seen = true;
    try { localStorage.setItem(seenKey, '1'); } catch {}
  }

  function render() {
    const current = steps[step];
    highlighted?.classList.remove('learning-highlight');
    highlighted = $(current.target);
    highlighted.classList.add('learning-highlight');
    showPane(current.pane);
    if (current.pane === 'results') $('tab-summary').click();
    $('learning-step').textContent = `${step + 1} de ${steps.length}`;
    $('learning-title').textContent = current.title;
    $('learning-description').textContent = current.description;
    next.textContent = step === steps.length - 1 ? 'Terminar' : 'Siguiente';
  }

  function launch() {
    if (guide.open) return;
    $('yaku-panel').close();
    markSeen();
    step = 0;
    render();
    guide.show();
    next.focus();
  }

  trigger.addEventListener('click', launch);
  next.addEventListener('click', () => {
    step++;
    if (step === steps.length) guide.close();
    else render();
  });
  guide.addEventListener('keydown', event => { if (event.key === 'Escape') guide.close(); });
  guide.addEventListener('close', () => {
    highlighted?.classList.remove('learning-highlight');
    if (entry.hidden && !$('yaku-panel').open) trigger.focus();
  });
  $('yt-back').addEventListener('click', () => guide.close());
  $('yaku-open').addEventListener('click', () => guide.close());
  new MutationObserver(() => {
    if (entry.hidden && !seen && !$('yaku-panel').open && !entry.hasAttribute('data-direct-simulation')) launch();
  })
    .observe(entry, { attributes: true, attributeFilter: ['hidden'] });
})();

(() => {
  const form = $('water-form');
  const mode = $('water-mode');
  const input = $('water-value');
  const pressureField = $('water-pressure-field');
  const pressureInput = $('water-pressure');
  const columns = $('water-columns');
  const table = $('water-table');
  const reading = $('water-reading');
  const values = $('water-values');
  const result = $('water-result');
  const explanation = $('water-explanation');
  const panel = $('yt-resources-panel');
  const format = (number, digits, minimum = digits) => new Intl.NumberFormat('es-ES', {
    maximumFractionDigits: digits, minimumFractionDigits: minimum
  }).format(number);
  const criticalCelsius = Number((TC - 273.15).toFixed(3));
  const criticalBar = PC * 10;
  const saturationMinBar = psat(273.15) * 10;
  const tripleTemperature = 273.16;
  const highTemperaturePressureMPa = 50;
  const region5BoundaryCelsius = 800;
  const temperatureLabel = 'Temperatura (°C)';
  const pressureLabel = 'Presión absoluta (bar)';
  const choices = {
    pressure: { label: pressureLabel, min: saturationMinBar, max: criticalBar, value: 1, limit: 'De aproximadamente 0,00611213 a 220,64 bar absolutos. El límite superior corresponde al punto crítico.' },
    temperature: { label: temperatureLabel, min: 0, max: criticalCelsius, value: 100, limit: 'De 0 a 373,946 °C. Entre 0 y 0,01 °C, IF97 extrapola la curva de saturación por debajo del punto triple.' },
    superheated: { label: temperatureLabel, min: 0, max: 2000, value: 200, limit: 'Hasta 800 °C, el límite de presión es 100 MPa. Por encima de 800 °C y hasta 2000 °C, el límite es 50 MPa.' }
  };
  input.min = saturationMinBar;
  const internalEnergy = (state, p) => state.h - 1000 * p * state.v;
  const rows = [
    ['Volumen específico, v (m³/kg)', state => state.v, 6],
    ['Energía interna específica, u (kJ/kg)', internalEnergy, 2],
    ['Entalpía específica, h (kJ/kg)', state => state.h, 2],
    ['Entropía específica, s (kJ/(kg·K))', state => state.s, 4]
  ];

  function hideResults() {
    reading.hidden = table.hidden = explanation.hidden = true;
    result.textContent = '';
    result.removeAttribute('data-error');
  }

  mode.addEventListener('change', () => {
    const choice = choices[mode.value];
    pressureField.hidden = pressureInput.disabled = mode.value !== 'superheated';
    input.min = choice.min;
    input.max = choice.max;
    input.value = choice.value;
    $('water-value-label').textContent = choice.label;
    $('water-limit').textContent = choice.limit;
    hideResults();
  });
  form.addEventListener('input', hideResults);

  function saturatedStates(T, p) {
    // Usar el estado solicitado sin el redondeo de la caché de los diagramas.
    const states = T <= 623.15 ? [r1(T, p), r2(T, p)] : [r3_PT(p, T, 'liquid'), r3_PT(p, T, 'vapor')];
    if (!(states[0].v < states[1].v && states[0].h < states[1].h)) {
      throw Error('El cálculo no pudo distinguir las dos fases tan cerca del punto crítico. Prueba el punto crítico exacto o un valor de saturación ligeramente menor.');
    }
    return states;
  }

  function showState(headers, states, p, summary, details) {
    const headings = headers.map(label => {
      const heading = document.createElement('th');
      heading.scope = 'col';
      heading.textContent = label;
      return heading;
    });
    const body = document.createDocumentFragment();
    for (const state of states) {
      if (!(state.v > 0) || Math.abs(state.p - p) > 1e-8 || state.dp_drho < -1e-10) {
        throw Error('No se pudo verificar el estado a esa presión y temperatura. Prueba una condición menos cercana al punto crítico.');
      }
    }
    for (const [label, property, digits] of rows) {
      const row = document.createElement('tr');
      const heading = document.createElement('th');
      heading.scope = 'row';
      heading.textContent = label;
      row.append(heading);
      for (const state of states) {
        const number = property(state, p);
        if (!Number.isFinite(number)) throw Error('No se pudieron verificar todas las propiedades de este estado.');
        row.insertCell().textContent = format(number, digits);
      }
      body.append(row);
    }
    columns.replaceChildren(columns.firstElementChild, ...headings);
    values.replaceChildren(body);
    $('water-reading-heading').textContent = 'Resultado';
    reading.hidden = false;
    result.textContent = summary;
    explanation.textContent = details;
    table.hidden = explanation.hidden = false;
    return {
      fuente: 'IAPWS-IF97', presion_MPa: p,
      estados: states.map((state, index) => ({
        estado: headers[index], temperatura_C: state.T - 273.15, volumen_m3_kg: state.v,
        energiaInterna_kJ_kg: internalEnergy(state, p), entalpia_kJ_kg: state.h, entropia_kJ_kg_K: state.s
      }))
    };
  }

  const pressureReading = pressure => pressure > 0 && pressure < 1e-8
    ? pressure.toExponential(6).replace('.', ',')
    : format(pressure, 8, 0);

  function showCritical() {
    return showState(['Estado crítico'], [r3_rhoT(RHOC, TC)], PC,
      'Punto crítico del agua: 373,946 °C y 220,64 bar absolutos (22,064 MPa).',
      'En el punto crítico desaparece la distinción entre líquido y vapor, y el calor latente de vaporización llega a cero.');
  }

  function showSaturation(T, p) {
    const states = saturatedStates(T, p);
    const [liquid, vapor] = states;
    const heat = vapor.h - liquid.h;
    const condition = `Con una presión absoluta de ${pressureReading(p * 10)} bar, la temperatura de saturación es ${format(T - 273.15, 6, 0)} °C.`;
    const details = T < tripleTemperature - 1e-8
      ? 'Por debajo del punto triple, IAPWS-IF97 extrapola el equilibrio líquido-vapor. El hielo queda fuera de esta formulación.'
      : `A esta temperatura y presión, convertir 1 kg de líquido saturado en vapor saturado requiere ${format(heat, 2)} kJ de calor.`;
    return showState(['Agua líquida saturada', 'Vapor saturado'], states, p, condition, details);
  }

  function showSuperheated(p, celsius) {
    const T = celsius + 273.15;
    if (p <= 0) throw Error('Ingresa una presión absoluta mayor que cero.');
    if (celsius > region5BoundaryCelsius && p > highTemperaturePressureMPa) {
      throw Error('Por encima de 800 °C, IAPWS-IF97 admite hasta 50 MPa absolutos. Reduce la presión o usa una temperatura de 800 °C o inferior.');
    }
    const condition = `a ${pressureReading(p)} MPa absolutos y ${format(celsius, 6, 0)} °C.`;
    if (p >= PC && celsius <= criticalCelsius) {
      throw Error('A partir de 22,064 MPa absolutos, ingresa una temperatura superior a 373,946 °C. El punto crítico se consulta en las opciones de saturación.');
    }
    if (T < TC && p >= psat(T)) {
      throw Error(`A esta presión, ingresa una temperatura mayor que la de saturación (${format(Tsat(p) - 273.15, 6, 0)} °C).`);
    }
    const label = p > PC ? 'Fluido supercrítico'
      : p === PC ? 'Fluido en la isóbara crítica'
        : 'Vapor sobrecalentado';
    const state = props(T, p);
    const details = `Propiedades calculadas en la región ${state.region} de IAPWS-IF97.`;
    return showState([label], [state], p, `${label} ${condition}`, details);
  }

  function runLookup() {
    hideResults();
    const value = input.valueAsNumber;
    try {
      if (!form.checkValidity()) throw Error('Revisa los valores. ' + choices[mode.value].limit);
      if (!pressureInput.disabled) return showSuperheated(pressureInput.valueAsNumber, value);
      const byPressure = mode.value === 'pressure';
      if (value === choices[mode.value].max) return showCritical();
      const T = byPressure ? Math.max(273.15, Tsat(value / 10)) : value + 273.15;
      const p = byPressure ? value / 10 : psat(T);
      return showSaturation(T, p);
    } catch (error) {
      $('water-reading-heading').textContent = 'Revisa la consulta';
      reading.hidden = false;
      result.dataset.error = '';
      result.textContent = error.message;
      return { error: error.message };
    }
  }

  form.addEventListener('submit', event => {
    event.preventDefault();
    runLookup();
  });

  window.consultarPropiedadesAgua = (lookup, pressureMPa, temperatureC) => {
    if (!Object.hasOwn(choices, lookup)) return { error: 'Tipo de consulta no válido.' };
    if ((lookup !== 'temperature' && !Number.isFinite(pressureMPa)) ||
        (lookup !== 'pressure' && !Number.isFinite(temperatureC))) {
      return { error: 'Indica la presión en MPa o la temperatura en °C que requiere esta consulta.' };
    }
    mode.value = lookup;
    mode.dispatchEvent(new Event('change'));
    input.value = lookup === 'pressure' ? pressureMPa * 10 : temperatureC;
    if (lookup === 'superheated') pressureInput.value = pressureMPa;
    return runLookup();
  };

  new MutationObserver(() => {
    if (panel.hidden) hideResults();
  }).observe(panel, { attributes: true, attributeFilter: ['hidden'] });
})();
