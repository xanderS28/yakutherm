(() => {
  const open = $('yaku-open');
  const panel = $('yaku-panel');
  const panelHome = panel.parentNode;
  const panelAnchor = panel.nextElementSibling;
  const page = $('yaku-page');
  const pageStage = $('yaku-page-stage');
  const pageSimulation = $('yaku-page-simulation');
  const status = $('yaku-status');
  const messages = $('yaku-messages');
  const form = $('yaku-form');
  const input = $('yaku-input');
  const send = $('yaku-send');
  const undo = $('yaku-undo');
  const clear = $('yaku-clear');
  const expand = $('yaku-expand');
  const quotaLabel = $('yaku-quota');
  const welcome = $('yaku-welcome');
  const study = $('study-case');
  const history = [];
  const undoStack = [];
  const delay = ms => new Promise(resolve => setTimeout(resolve, ms));
  const inputIds = { presionEntrada: 'p1', temperatura: 'T1', calidad: 'x1', presionEscape: 'p2', eficiencia: 'eta' };
  const limits = { presionEntrada: [0.02, 1000], temperatura: [0.01, 800], calidad: [0, 1], presionEscape: [0.01, 1000], eficiencia: [1, 100] };
  const viewLabels = { hs: 'h–s (Mollier)', ts: 'T–s', tv: 'T–v' };
  const resultTabs = { resumen: 'tab-summary', estados: 'tab-states' };
  const playbackActions = { iniciar: 'play', pausar: 'pause', reiniciar: 'reset' };
  const panels = { parametros: ['params', 'pLeft'], diagrama: ['plot', 'mid'], resultados: ['results', 'pRight'] };
  const diagramViews = { proceso: 'fit', completa: 'home', acercar: 'zin', alejar: 'zout' };
  const curves = { campana: 'sat', calidad: 'x', isobaras: 'p', isotermas: 'T', isocoras: 'v', isentropicas: 's' };
  const waterQueries = { saturacion_presion: 'pressure', saturacion_temperatura: 'temperature', sobrecalentado: 'superheated' };
  const destinations = { menu: 'Menú principal', propiedades: 'Propiedades del agua', asistente: 'Página de Yaku AI' };
  let busy = false;
  let lastExercise;
  let quotaRequest;
  let quotaTimer;

  function results() {
    if (window.equipos?.active) return window.equipos.result ? window.equipos.read() : null;
    if (!R || $('err').style.display !== 'none') return null;
    const state = value => ({
      presion_bar: value.P, temperatura_C: value.T_C, entalpia_kJ_kg: value.h,
      entropia_kJ_kg_K: value.s, volumen_m3_kg: value.v, calidad: value.x, region: value.region
    });
    return {
      fuente: 'IAPWS-IF97', modoEntrada: mode === 'T' ? 'temperatura' : 'calidad',
      eficiencia_pct: R.eta * 100, entrada: state(R.s1),
      salidaIdeal: state(R.s2s), salidaReal: state(R.s2r),
      trabajoIdeal_kJ_kg: R.ws, trabajoReal_kJ_kg: R.wr, trabajoPerdido_kJ_kg: R.dw,
      entropiaGenerada_kJ_kg_K: R.ds, alertaCondensacion: R.lowQualityWarning
    };
  }

  function snapshot() {
    return {
      equipment: window.equipos?.snapshot(),
      values: Object.fromEntries(Object.values(inputIds).map(id => [id, $(id).value])),
      mode, view: VIEW, viewport: { ...V }, probe, pane: document.body.dataset.pane,
      progress: anim.t, playing: anim.id !== null, speed: $('spd').value, study: study.value,
      scheme: Boolean(window.esquemaEquipo?.active), fill: $('rankine-fill-toggle').getAttribute('aria-pressed'),
      tab: document.querySelector('.results-tabs [aria-selected="true"]')?.id,
      theme: curTheme(), curves: { ...hid }, trajectories: { ...hiddenTrajectories }
    };
  }

  async function diagram(view) {
    if (!Object.hasOwn(viewLabels, view)) throw new Error('Diagrama inválido.');
    if (VIEW === view && $('busy').style.display === 'none' && !window.esquemaEquipo?.active) return;
    if (!await setView(view)) throw new Error('No se pudo cargar el diagrama.');
  }

  function applyValues(values, inputMode) {
    for (const [id, value] of Object.entries(values)) $(id).value = value;
    setMode(inputMode);
    Object.keys(FD).forEach(syncR);
    calc(true);
    fillAll();
  }

  async function restore(saved) {
    pause();
    if (saved.equipment) window.equipos.restore(saved.equipment);
    else window.equipos?.select(null);
    if (!saved.equipment?.kind && (mode !== saved.mode || Object.entries(saved.values).some(([id, value]) => $(id).value !== value))) {
      applyValues(saved.values, saved.mode);
    }
    await diagram(saved.view);
    const fill = $('rankine-fill-toggle');
    if (!fill.hidden && fill.getAttribute('aria-pressed') !== saved.fill) fill.click();
    if (saved.scheme && !$('schematic-toggle').hidden && !window.esquemaEquipo?.active) $('schematic-toggle').click();
    if (curTheme() !== saved.theme) $('theme').click();
    hid = { ...saved.curves };
    hiddenTrajectories = { ...saved.trajectories };
    legend();
    if (document.body.dataset.pane !== saved.pane) showPane(saved.pane);
    V = { ...saved.viewport };
    probe = saved.probe;
    study.value = saved.study;
    $('spd').value = saved.speed;
    if (saved.tab) $(saved.tab).click();
    anim.t = saved.progress;
    $('prog').value = Math.round(saved.progress * 1000);
    draw();
    fillAll();
    if (saved.playing) play();
  }

  function adjustedValues(args, previous) {
    const entries = Object.entries(args);
    if (!entries.length || (Object.hasOwn(args, 'temperatura') && Object.hasOwn(args, 'calidad'))) {
      throw new Error('Especifica los parámetros y elige temperatura o calidad para la entrada.');
    }
    const values = { ...previous.values };
    for (const [name, value] of entries) {
      if (!Object.hasOwn(limits, name) || !Number.isFinite(value) ||
          value < limits[name][0] || value > limits[name][1]) {
        throw new Error('Un parámetro está fuera del intervalo del simulador.');
      }
      values[inputIds[name]] = String(value);
    }
    if (+values.p2 >= +values.p1) throw new Error('La presión de escape debe ser menor que la presión de entrada.');
    return values;
  }

  function turbineParameters(args, saved) {
    const { entalpia, entropia, ...native } = args;
    const inlet = [native.temperatura, native.calidad, entalpia, entropia].filter(value => value !== undefined);
    if (inlet.length > 1) throw new Error('Indica una sola propiedad independiente para la entrada.');
    if (entalpia !== undefined || entropia !== undefined) {
      const pressure = native.presionEntrada ?? Number(saved?.values.p1);
      const property = entalpia ?? entropia;
      const key = entalpia !== undefined ? 'h' : 's';
      if (!(pressure >= limits.presionEntrada[0] && pressure <= limits.presionEntrada[1]) || !Number.isFinite(property)) {
        throw new Error('Indica una presión de entrada válida y una propiedad numérica.');
      }
      const inletState = solvePX(pressure / 10, key, property);
      if (!inletState || Math.abs(inletState[key] - property) > (key === 'h' ? 0.01 : 0.0001)) {
        throw new Error('La propiedad de entrada queda fuera del dominio del simulador.');
      }
      if (inletState.x != null) native.calidad = inletState.x;
      else native.temperatura = inletState.T_C;
    }
    return native;
  }

  function evaluateTurbine(args, saved) {
    const native = turbineParameters(args, saved);
    if (!saved && (['presionEntrada', 'presionEscape', 'eficiencia'].some(key => native[key] === undefined) ||
        (native.temperatura === undefined && native.calidad === undefined))) {
      throw new Error('Indica las presiones de entrada y salida, el estado de entrada y la eficiencia isentrópica.');
    }
    const values = Object.keys(native).length ? adjustedValues(native, saved ?? { values: {} }) : saved.values;
    const byQuality = native.calidad !== undefined || (native.temperatura === undefined && saved?.mode === 'x');
    const cycle = expansion(+values.p1 / 10, +values.p2 / 10, +values.eta / 100,
      byQuality ? null : +values.T1 + 273.15, byQuality ? +values.x1 : null);
    const states = [['Entrada', cycle.s1], ['Salida ideal', cycle.s2s], ['Salida real', cycle.s2r]];
    const metrics = [
      ['Trabajo ideal', cycle.ws, 'kJ/kg'], ['Trabajo real', cycle.wr, 'kJ/kg'],
      ['Trabajo perdido', cycle.dw, 'kJ/kg'], ['Entropía generada', cycle.ds, 'kJ/(kg·K)']
    ];
    return {
      equipo: 'turbina', fuente: 'IAPWS-IF97',
      parámetros: {
        presionEntrada: Number(values.p1), presionEscape: Number(values.p2), eficiencia: Number(values.eta),
        ...(byQuality ? { calidad: Number(values.x1) } : { temperatura: Number(values.T1) })
      },
      estados: states.map(([nombre, state]) => ({ nombre, ...state })),
      resultados: metrics.map(([nombre, valor, unidad]) => ({ nombre, valor, unidad }))
    };
  }

  async function runTool({ name, args = {} }, turn) {
    const previous = snapshot();
    let attemptedChange = false;
    let label;
    try {
      if (name === 'leer_simulacion') {
        turn.read = true;
        return { actual: results(), anterior: turn.results };
      }
      if (name === 'consultar_propiedades') {
        if (!Object.hasOwn(waterQueries, args.modo) || !window.consultarPropiedadesAgua) throw new Error('Consulta de propiedades no disponible.');
        const water = window.consultarPropiedadesAgua(waterQueries[args.modo], args.presion_MPa, args.temperatura_C);
        if (water.error) throw new Error(water.error);
        turn.water = water;
        return { aplicado: true, agua: water };
      }
      if (name === 'evaluar_ejercicio') {
        const { equipo, parametros, usarValoresActuales } = args;
        if (!parametros || typeof parametros !== 'object' || Array.isArray(parametros)) throw new Error('Indica los datos del ejercicio.');
        const reuse = usarValoresActuales === true;
        if (reuse && (window.equipos?.active ?? 'turbina') !== equipo) throw new Error('La configuración actual pertenece a otro equipo.');
        const evaluation = equipo === 'turbina'
          ? evaluateTurbine(parametros, reuse ? previous : null)
          : window.equipos.evaluate(equipo, parametros, reuse);
        turn.exercise = evaluation;
        turn.exercises.push(evaluation);
        return { aplicado: true, ejercicio: evaluation, índice: turn.exercises.length - 1 };
      }
      if (name === 'seleccionar_equipo') {
        if (!window.equipos || !['turbina', ...Object.keys(window.equipos.list)].includes(args.equipo)) {
          throw new Error('Ese equipo no está disponible.');
        }
        attemptedChange = (window.equipos.active ?? 'turbina') !== args.equipo ||
          (isMob() && document.body.dataset.pane !== 'plot');
        window.equipos.select(args.equipo === 'turbina' ? null : args.equipo);
        if (isMob()) showPane('plot');
        label = `Equipo seleccionado: ${window.equipos.label ?? 'Turbina ideal y real'}`;
      } else if (name === 'ajustar_equipo') {
        if (!window.equipos?.active) throw new Error('Selecciona un equipo distinto de la turbina.');
        window.equipos.update(args);
        attemptedChange = true;
        label = 'Parámetros del equipo actualizados';
      } else if (name === 'ajustar_parametros') {
        if (window.equipos?.active) throw new Error('Para el equipo activo usa ajustar_equipo.');
        const native = turbineParameters(args, previous);
        const values = adjustedValues(native, previous);
        const inputMode = Object.hasOwn(native, 'calidad') ? 'x' : Object.hasOwn(native, 'temperatura') ? 'T' : mode;
        attemptedChange = true;
        applyValues(values, inputMode);
        study.value = '';
        if (!results()) throw new Error($('err').textContent || 'El motor no pudo calcular ese estado.');
        label = 'Parámetros actualizados';
      } else if (name === 'seleccionar_diagrama') {
        if (!Object.hasOwn(viewLabels, args.diagrama)) throw new Error('Diagrama inválido.');
        attemptedChange = true;
        if (isMob()) showPane('plot');
        await diagram(args.diagrama);
        label = `Diagrama ${viewLabels[VIEW]} seleccionado`;
      } else if (name === 'controlar_animacion') {
        const { accion, avance, velocidad } = args;
        if (accion !== undefined && !Object.hasOwn(playbackActions, accion)) throw new Error('Acción de animación inválida.');
        if (velocidad !== undefined && !['0.5', '1', '2'].includes(velocidad)) throw new Error('Velocidad de animación inválida.');
        if (avance !== undefined && (!Number.isFinite(avance) || avance < 0 || avance > 100)) throw new Error('El avance debe estar entre 0 y 100 %.');
        if (accion === undefined && avance === undefined && velocidad === undefined) throw new Error('Indica una acción, un avance o una velocidad.');
        if (!results()) throw new Error('Calcula un estado válido antes de animar el proceso.');
        attemptedChange = true;
        if (isMob()) showPane('plot');
        if (velocidad !== undefined) $('spd').value = velocidad;
        if (accion === 'reiniciar') $(playbackActions.reiniciar).click();
        if (avance !== undefined) {
          $('prog').value = Math.round(avance * 10);
          $('prog').dispatchEvent(new Event('input', { bubbles: true }));
        }
        if (accion === 'iniciar') play();
        if (accion === 'pausar') pause();
        label = [
          { iniciar: 'Animación iniciada', pausar: 'Animación pausada', reiniciar: 'Animación reiniciada' }[accion],
          avance !== undefined ? `Avance: ${avance} %` : '',
          velocidad !== undefined ? `Velocidad: ${velocidad}×` : ''
        ].filter(Boolean).join(' · ');
      } else if (name === 'mostrar_resultados') {
        if (!Object.hasOwn(resultTabs, args.pestana)) throw new Error('Pestaña de resultados inválida.');
        if (!results()) throw new Error('Calcula primero un estado válido.');
        attemptedChange = true;
        const tab = $(resultTabs[args.pestana]);
        tab.click();
        if (isMob()) showPane('results');
        label = `Resultados: ${tab.textContent.trim()}`;
      } else if (name === 'mostrar_panel') {
        if (!Object.hasOwn(panels, args.panel)) throw new Error('Panel no disponible.');
        const [pane, target] = panels[args.panel];
        attemptedChange = document.body.dataset.pane !== pane;
        if (attemptedChange) showPane(pane);
        if (page.hidden && !isMob()) window.focusSection(target);
        label = `Panel de ${{ parametros: 'parámetros', diagrama: 'diagrama', resultados: 'resultados' }[args.panel]}`;
      } else if (name === 'encuadrar_diagrama') {
        const view = args.vista ?? 'proceso';
        if (!Object.hasOwn(diagramViews, view)) throw new Error('Vista no disponible.');
        if (view === 'proceso' && !results()) throw new Error('Calcula primero un estado válido.');
        await diagram(VIEW);
        attemptedChange = true;
        if (isMob()) showPane('plot');
        $(diagramViews[view]).click();
        label = { proceso: 'Diagrama ajustado al proceso', completa: 'Vista completa del diagrama', acercar: 'Diagrama ampliado', alejar: 'Diagrama alejado' }[view];
      } else if (name === 'mostrar_curvas') {
        const trajectory = ['ideal', 'real'].includes(args.familia);
        if ((!trajectory && !Object.hasOwn(curves, args.familia)) || typeof args.visible !== 'boolean') throw new Error('Indica qué curvas mostrar u ocultar.');
        await diagram(VIEW);
        const entry = trajectory && (!window.equipos?.active || ['bomba', 'rankine'].includes(window.equipos.active))
          ? trajectoryEntries()[args.familia === 'ideal' ? 0 : 1] : null;
        const family = trajectory ? entry?.id : curves[args.familia];
        const option = $(trajectory ? 'trajectory-legend' : 'legend').querySelector(`[data-g="${family}"]`);
        if (!option) throw new Error('Esta familia de curvas no aparece en el diagrama activo.');
        const change = (option.getAttribute('aria-pressed') === 'true') !== args.visible;
        attemptedChange = change || (isMob() && document.body.dataset.pane !== 'plot');
        if (change) option.click();
        if (isMob()) showPane('plot');
        label = `${option.textContent.trim()}: ${args.visible ? 'visible' : 'oculta'}`;
      } else if (name === 'mostrar_esquema' || name === 'colorear_ciclos') {
        if (typeof args.visible !== 'boolean') throw new Error('Indica si quieres mostrarlo u ocultarlo.');
        const isScheme = name === 'mostrar_esquema';
        const control = $(isScheme ? 'schematic-toggle' : 'rankine-fill-toggle');
        if (control.hidden) throw new Error('Ese control no está disponible para esta variante.');
        if (!isScheme && window.esquemaEquipo?.active) {
          attemptedChange = true;
          window.esquemaEquipo.hide();
        }
        if ((control.getAttribute('aria-pressed') === 'true') !== args.visible) {
          attemptedChange = true;
          control.click();
        }
        if (isMob() && document.body.dataset.pane !== 'plot') {
          attemptedChange = true;
          showPane('plot');
        }
        label = isScheme ? (args.visible ? 'Esquema del proceso abierto' : 'Diagrama termodinámico abierto')
          : (args.visible ? 'Relleno de los ciclos activado' : 'Relleno de los ciclos oculto');
      } else if (name === 'cambiar_tema') {
        if (!['claro', 'oscuro'].includes(args.tema)) throw new Error('Elige modo claro u oscuro.');
        attemptedChange = curTheme() !== (args.tema === 'oscuro' ? 'dark' : 'light');
        if (attemptedChange) $('theme').click();
        label = `Modo ${args.tema}`;
      } else if (name === 'restablecer_parametros') {
        attemptedChange = true;
        $(window.equipos?.active ? 'equipment-reset' : 'restore').click();
        if (!window.equipos?.active) { calc(true); fillAll(); }
        if (!results()) throw new Error('No se pudieron restablecer los parámetros.');
        label = 'Parámetros iniciales restablecidos';
      } else if (name === 'abrir_simulador') {
        turn.openCase = args.origen === 'ejercicio_anterior' ? turn.previousExercise
          : args.origen === 'simulacion_actual' ? null : turn.exercise;
        if (args.origen === 'ejercicio_anterior' && !turn.openCase) throw new Error('Todavía no hay un ejercicio calculado en esta conversación.');
        turn.destination = 'simulador';
        return { aplicado: true, accion: turn.openCase
          ? 'Se cargará el ejercicio calculado al terminar la respuesta.'
          : 'Se mostrará la simulación actual al terminar la respuesta.' };
      } else if (name === 'navegar_aplicacion') {
        if (!Object.hasOwn(destinations, args.seccion)) throw new Error('Sección no disponible.');
        turn.destination = args.seccion;
        return { aplicado: true, accion: `Se abrirá ${destinations[args.seccion]} al terminar el mensaje.` };
      } else if (name === 'exportar_pdf') {
        if (!results() || $('export-pdf').disabled) throw new Error('Calcula un estado válido antes de preparar el informe.');
        turn.exportReport = true;
        return { aplicado: true, accion: 'Se solicitará preparar el informe. El usuario elegirá si guardarlo desde el diálogo de impresión.' };
      } else if (name === 'seleccionar_caso') {
        const equipment = window.equipos?.active ? window.equipos : null;
        const cases = equipment ? equipment.list[equipment.active] : PRE.map(preset => preset[0]);
        if (!Number.isInteger(args.caso) || args.caso < 1 || args.caso > cases.length) throw new Error('Ese caso no existe.');
        attemptedChange = true;
        if (equipment) {
          equipment.setCase(args.caso - 1);
          if (!equipment.result) throw new Error($('err').textContent);
        } else {
          study.value = String(args.caso - 1);
          study.dispatchEvent(new Event('change', { bubbles: true }));
          calc(true);
          fillAll();
          if (!results()) throw new Error($('err').textContent || 'El caso no se pudo calcular.');
        }
        label = cases[args.caso - 1];
      } else if (name === 'deshacer') {
        if (turn.changed) throw new Error('Termina este turno y usa el botón Deshacer para revertir sus cambios.');
        await undoLast();
        turn.read = true;
        label = 'Cambios de Yaku AI deshechos';
      } else {
        throw new Error('Herramienta desconocida.');
      }
      if (attemptedChange && !turn.changed) {
        turn.changed = true;
        undoStack.push(turn.snapshot);
        if (undoStack.length > 12) undoStack.shift();
      }
      turn.actions.push(label);
      return { aplicado: true, accion: label, diagrama: VIEW, reproduciendo: anim.id !== null,
        velocidad: Number($('spd').value), avance_pct: anim.t * 100, actual: results(), anterior: turn.results };
    } catch (error) {
      if (attemptedChange) {
        try { await restore(previous); }
        catch { return { aplicado: false, error: 'No se pudo completar ni restaurar esta acción. Revisa el estado actual.', actual: results() }; }
      }
      return { aplicado: false, error: error.message, actual: results() };
    }
  }

  async function undoLast() {
    const saved = undoStack.at(-1);
    if (!saved) throw new Error('Todavía no hay cambios de Yaku AI para deshacer.');
    await restore(saved);
    undoStack.pop();
  }

  function atLatestMessage() {
    return messages.scrollHeight - messages.scrollTop - messages.clientHeight < 48;
  }

  function append(kind, text = '', follow = atLatestMessage()) {
    welcome.hidden = true;
    const message = document.createElement('div');
    message.className = `yaku-message yaku-${kind}`;
    message.textContent = text;
    messages.append(message);
    if (follow) messages.scrollTop = messages.scrollHeight;
    return message;
  }

  const mathNamespace = 'http://www.w3.org/1998/Math/MathML';
  const mathDelimiters = /(\$\$[^$]+\$\$|\\\[[\s\S]+?\\\]|\$[^$\n]+\$|\\\([^\n]+?\\\))/g;
  const mathSymbols = new Map(Object.entries({
    Delta: 'Δ', delta: 'δ', eta: 'η', rho: 'ρ', pi: 'π', lambda: 'λ', mu: 'μ',
    alpha: 'α', beta: 'β', gamma: 'γ', sigma: 'σ', theta: 'θ', tau: 'τ', phi: 'φ',
    cdot: '·', times: '×', div: '÷', le: '≤', leq: '≤', ge: '≥', geq: '≥',
    lt: '<', gt: '>', neq: '≠', approx: '≈', pm: '±', to: '→', rightarrow: '→',
    infty: '∞', degree: '°', percent: '%'
  }));

  function mathNode(name, ...children) {
    const node = document.createElementNS(mathNamespace, name);
    node.append(...children);
    return node;
  }

  function renderMath(source, display) {
    const tokens = source.match(/\\[a-z]+|\\[^a-z]|\d+(?:[.,]\d+)?|\p{L}+|\s+|./giu) ?? [];
    let position = 0;
    const skipSpace = () => { while (position < tokens.length && /^\s+$/.test(tokens[position])) position++; };
    const row = (depth, group = false) => {
      const node = mathNode('mrow');
      skipSpace();
      while (position < tokens.length && !(group && tokens[position] === '}')) {
        const atom = term(depth);
        skipSpace();
        let sub, sup;
        while (tokens[position] === '_' || tokens[position] === '^') {
          const script = tokens[position++];
          if (script === '_') sub = term(depth + 1);
          else sup = term(depth + 1);
          skipSpace();
        }
        node.append(sub && sup ? mathNode('msubsup', atom, sub, sup) : sub ? mathNode('msub', atom, sub) : sup ? mathNode('msup', atom, sup) : atom);
      }
      if (group && tokens[position] === '}') position++;
      return node;
    };
    function term(depth) {
      skipSpace();
      const token = tokens[position++] ?? '';
      if (depth > 12) return mathNode('mtext', '');
      if (token === '{') return row(depth + 1, true);
      if (token === '}') return mathNode('mtext', '');
      if (token === '\\frac' || token === '\\dfrac' || token === '\\tfrac') return mathNode('mfrac', term(depth + 1), term(depth + 1));
      if (token === '\\sqrt') return mathNode('msqrt', term(depth + 1));
      if (token === '\\left' || token === '\\right' || token === '\\displaystyle') return term(depth + 1);
      if (/^\\(?:text|mathrm|mathbf|mathit|operatorname)$/.test(token) && tokens[position] === '{') {
        const start = ++position;
        while (position < tokens.length && tokens[position] !== '}') position++;
        const label = tokens.slice(start, position).join('').replace(/[\\{}]/g, '');
        if (tokens[position] === '}') position++;
        return mathNode('mtext', label);
      }
      if (/^\\[,;! ]$/.test(token)) return mathNode('mtext', ' ');
      const symbol = token.startsWith('\\') ? mathSymbols.get(token.slice(1)) ?? token.slice(1) : token;
      if (/^\d/.test(symbol)) return mathNode('mn', symbol);
      if (/^\p{L}+$/u.test(symbol)) return mathNode('mi', symbol);
      return mathNode('mo', symbol === '-' ? '−' : symbol);
    }
    const math = mathNode('math', row(0));
    if (display) math.setAttribute('display', 'block');
    return math;
  }

  function inlineNodes(text) {
    return text.split(/(\*\*[^*\n]+\*\*)/g).flatMap(token => {
      if (token.startsWith('**') && token.endsWith('**') && token.length > 4) {
        const emphasis = document.createElement('strong');
        emphasis.append(...inlineNodes(token.slice(2, -2)));
        return [emphasis];
      }
      return token.split(mathDelimiters).map((part, index) => {
        if (index % 2 === 0) return document.createTextNode(part.replace(/\\([()[\]])|\$\$?/g, ''));
        const wide = part.startsWith('$$') || part.startsWith('\\[');
        const width = wide || part.startsWith('\\(') ? 2 : 1;
        return renderMath(part.slice(width, -width), wide);
      });
    });
  }

  function verifiedText(text, turn) {
    const sources = { actual: results(), anterior: turn?.results, agua: turn?.water,
      ejercicio: turn?.exercise, ejercicios: turn?.exercises, ejercicioAnterior: turn?.previousExercise };
    return text.replace(/\[\[((?:actual|anterior|agua|ejercicio|ejercicios|ejercicioAnterior)(?:\.[\p{L}\p{N}_]+)+)\]\]/gu, (_, key) => {
      const value = key.split('.').reduce((data, field) => data && Object.hasOwn(data, field) ? data[field] : undefined, sources);
      if (!Number.isFinite(value)) return 'dato no disponible';
      return new Intl.NumberFormat('es-ES', { maximumSignificantDigits: 7 }).format(value);
    });
  }

  function streamingText(text) {
    const mask = token => ' '.repeat(token.length);
    const unmatched = text.replace(mathDelimiters, mask).replace(/\[\[[^\]\n]+\]\]/g, mask)
      .search(/\$|\\[(\[]|\[\[/);
    return unmatched < 0 ? text : text.slice(0, unmatched);
  }

  function formatAnswer(message, text) {
    const body = document.createDocumentFragment();
    let list;
    let paragraph;
    const normalized = text.replace(mathDelimiters, token => token.replace(/\s+/g, ' '));
    for (const raw of normalized.split('\n')) {
      const line = raw.trim();
      const bullet = /^(?:([-*])|(\d+)\.) +(.+)$/.exec(line);
      if (bullet) {
        paragraph = null;
        const kind = bullet[2] ? 'ol' : 'ul';
        if (list?.localName !== kind) {
          list = document.createElement(kind);
          if (bullet[2]) list.start = Number(bullet[2]);
          body.append(list);
        }
        const item = document.createElement('li');
        item.append(...inlineNodes(bullet[3]));
        list.append(item);
        continue;
      }
      list = null;
      if (!line) {
        paragraph = null;
        continue;
      }
      const heading = /^#{1,4} +(.+)$/.exec(line);
      if (heading) {
        const title = document.createElement('p');
        title.className = 'yaku-answer-title';
        title.append(...inlineNodes(heading[1]));
        body.append(title);
        paragraph = null;
        continue;
      }
      if (!paragraph) {
        paragraph = document.createElement('p');
        body.append(paragraph);
      } else paragraph.append(' ');
      paragraph.append(...inlineNodes(line));
    }
    message.replaceChildren(body);
  }

  function resetChat() {
    for (const item of messages.querySelectorAll('.yaku-message')) item.remove();
    history.length = 0;
    lastExercise = undefined;
    pageSimulation.textContent = 'Abrir simulador →';
    welcome.hidden = false;
    input.value = '';
    resizeComposer();
    status.textContent = '';
    clear.disabled = true;
    messages.scrollTop = 0;
  }

  function showSimulator(exercise = false) {
    if (exercise) window.esquemaEquipo?.hide();
    if (!page.hidden) {
      document.dispatchEvent(new CustomEvent('yakutherm:open-simulator', { detail: { exercise } }));
    } else if (exercise) {
      closePanel();
      showPane('plot');
      $('yt-back').focus({ preventScroll: true });
    }
  }

  async function openExercise(exercise) {
    if (busy) return;
    const saved = snapshot();
    setBusy(true);
    let loaded = false;
    try {
      if (exercise.equipo === 'turbina') {
        window.equipos.select(null);
        const args = exercise.parámetros;
        applyValues(adjustedValues(args, snapshot()), args.calidad == null ? 'T' : 'x');
        study.value = '';
        if (!results()) throw new Error($('err').textContent);
      } else {
        window.equipos.loadExercise(exercise.equipo, exercise.parámetros);
      }
      undoStack.push(saved);
      if (undoStack.length > 12) undoStack.shift();
      loaded = true;
    } catch (error) {
      try { await restore(saved); }
      catch { append('error', 'Revisa la configuración actual del simulador.'); }
      append('error', error.message || 'El ejercicio no se pudo abrir.');
    } finally {
      setBusy(false);
    }
    if (loaded) showSimulator(true);
    return loaded;
  }

  pageSimulation.addEventListener('click', () => {
    if (lastExercise) openExercise(lastExercise);
    else showSimulator();
  });

  function navigate(destination, exercise) {
    if (!destination) return;
    if (destination === 'simulador') {
      if (exercise) return openExercise(exercise);
      else showSimulator();
      return;
    }
    if (destination === 'asistente' && !page.hidden) return;
    $(page.hidden ? 'yt-back' : 'yaku-page-menu').click();
    if (destination === 'propiedades') $('yt-tab-resources').click();
    if (destination === 'asistente') $('yt-open-assistant').click();
  }

  function clearLegacyHistory() {
    for (const store of ['sessionStorage', 'localStorage']) {
      try {
        window[store].removeItem('yakutherm.yaku.history.v1');
        window[store].removeItem('yakutherm.yaku.history.v2');
      } catch {
        // El navegador puede tener el almacenamiento desactivado.
      }
    }
  }

  function showQuota(state) {
    quotaLabel.textContent = state.configured
      ? `Consultas API disponibles: ${state.remaining}`
      : 'Gemini sin configurar';
  }

  function refreshQuota() {
    if (location.protocol === 'file:' || quotaRequest) return quotaRequest;
    quotaRequest = fetch('/api/yaku/status', { signal: AbortSignal.timeout(5000) })
      .then(response => {
        if (!response.ok) throw new Error('Cuota no disponible');
        return response.json();
      })
      .then(showQuota)
      .catch(() => { quotaLabel.textContent = 'Cuota no disponible'; })
      .finally(() => { quotaRequest = undefined; });
    return quotaRequest;
  }

  function showData(lines, heading = 'Resultados del simulador · IAPWS-IF97', exercise) {
    if (!lines.length) return;
    const follow = atLatestMessage();
    const card = append('data');
    const details = document.createElement('details');
    const title = document.createElement('summary');
    title.textContent = heading;
    const rows = document.createElement('dl');
    for (const line of lines) {
      const delimiter = line.indexOf(': ');
      const name = document.createElement('dt');
      const value = document.createElement('dd');
      name.textContent = line.slice(0, delimiter);
      value.textContent = line.slice(delimiter + 2);
      rows.append(name, value);
    }
    details.append(title, rows);
    card.append(details);
    if (exercise) {
      const openCase = document.createElement('button');
      openCase.type = 'button';
      openCase.className = 'yaku-open-case';
      openCase.textContent = 'Simular este ejercicio →';
      openCase.addEventListener('click', () => openExercise(exercise));
      card.append(openCase);
    }
    if (follow) messages.scrollTop = messages.scrollHeight;
  }

  function showWaterData(water) {
    const format = new Intl.NumberFormat('es-ES', { maximumSignificantDigits: 7 });
    const lines = [`Presión absoluta: ${format.format(water.presion_MPa)} MPa`];
    for (const state of water.estados) {
      lines.push(`Estado: ${state.estado}`,
        `Temperatura: ${format.format(state.temperatura_C)} °C`,
        `Volumen específico: ${format.format(state.volumen_m3_kg)} m³/kg`,
        `Energía interna específica: ${format.format(state.energiaInterna_kJ_kg)} kJ/kg`,
        `Entalpía específica: ${format.format(state.entalpia_kJ_kg)} kJ/kg`,
        `Entropía específica: ${format.format(state.entropia_kJ_kg_K)} kJ/(kg·K)`);
    }
    showData(lines, 'Propiedades del agua · IAPWS-IF97');
  }
  function comparison(before, after) {
    if (!after) return;
    const format = (value, digits) => new Intl.NumberFormat('es-PE', {
      maximumFractionDigits: digits, minimumFractionDigits: digits
    }).format(value);
    if (after.equipo) {
      const previous = before?.equipo === after.equipo ? before.resultados : [];
      const lines = after.resultados.map(item => {
        const old = previous.find(value => value.nombre === item.nombre);
        const digits = item.unidad === 'kJ/(kg·K)' ? 5 : item.unidad ? 2 : 4;
        const prefix = old && old.valor !== item.valor ? `${format(old.valor, digits)} → ` : '';
        return `${item.nombre}: ${prefix}${format(item.valor, digits)} ${item.unidad}`.trimEnd();
      });
      const finalState = after.estados.at(-1);
      if (finalState) lines.push(`Salida: ${finalState.region}`);
      showData(lines);
      return;
    }
    if (before?.equipo) before = null;
    const lines = [
      ['Eficiencia', 'eficiencia_pct', '%', 1],
      ['Trabajo ideal', 'trabajoIdeal_kJ_kg', 'kJ/kg', 1],
      ['Trabajo real', 'trabajoReal_kJ_kg', 'kJ/kg', 1],
      ['Entropía generada', 'entropiaGenerada_kJ_kg_K', 'kJ/(kg·K)', 4]
    ].map(([label, field, unit, precision]) => {
      const current = format(after[field], precision);
      const old = before && format(before[field], precision);
      return `${label}: ${old && old !== current ? `${old} → ` : ''}${current} ${unit}`;
    });
    const stateLine = (label, state, field, unit, precision) => {
      const current = after[state][field];
      const previous = before?.[state][field];
      const start = previous != null && previous !== current ? `${format(previous, precision)} → ` : '';
      return `${label}: ${start}${format(current, precision)}${unit ? ` ${unit}` : ''}`;
    };
    lines.unshift(stateLine('Presión de entrada', 'entrada', 'presion_bar', 'bar', 2));
    if (after.modoEntrada === 'calidad' && after.entrada.calidad != null) {
      lines.push(stateLine('Calidad de entrada', 'entrada', 'calidad', '', 4));
    }
    lines.push(
      stateLine('Temperatura de entrada', 'entrada', 'temperatura_C', '°C', 1),
      stateLine('Presión de escape', 'salidaReal', 'presion_bar', 'bar', 2),
      stateLine('Temperatura real de salida', 'salidaReal', 'temperatura_C', '°C', 1)
    );
    if (after.salidaReal.calidad != null) lines.push(stateLine('Calidad de salida real', 'salidaReal', 'calidad', '', 4));
    showData([...lines, `Salida real: ${after.salidaReal.region}`]);
  }

  async function request(body, onText) {
    const response = await fetch('/api/yaku', {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body),
      signal: AbortSignal.timeout(45_000)
    });
    if (!response.ok) {
      const failure = await response.json().catch(() => ({}));
      throw new Error(failure.error || 'No se pudo conectar con el servidor local de Yaku AI.');
    }
    let buffer = '', next, done = false;
    for await (const chunk of response.body.pipeThrough(new TextDecoderStream())) {
      buffer += chunk;
      let newline;
      while ((newline = buffer.indexOf('\n')) >= 0) {
        const event = JSON.parse(buffer.slice(0, newline));
        buffer = buffer.slice(newline + 1);
        if (event.error) throw new Error(event.error);
        if (event.text) onText(event.text);
        if (event.quota) showQuota(event.quota);
        if (event.session) next = event;
        if (event.done) done = true;
      }
    }
    if (!done) throw new Error('La respuesta se interrumpió.');
    return next;
  }

  function setBusy(active) {
    busy = active;
    $('app').inert = active || !$('yt-entry').hidden;
    $('tabbar').inert = active || !$('yt-entry').hidden;
    $('yt-back').disabled = active;
    $('learning-open').disabled = active;
    send.disabled = active || !input.value.trim();
    clear.disabled = active || !welcome.hidden;
    pageSimulation.disabled = active;
    $('yaku-page-menu').disabled = active;
    undo.disabled = active || !undoStack.length;
  }

  function resizeComposer() {
    input.style.height = '';
    input.style.height = `${input.scrollHeight + input.offsetHeight - input.clientHeight}px`;
    send.disabled = busy || !input.value.trim();
  }

  input.addEventListener('input', resizeComposer);
  input.addEventListener('keydown', event => {
    if (event.key !== 'Enter' || event.shiftKey || event.isComposing || event.keyCode === 229) return;
    event.preventDefault();
    if (!busy && input.value.trim()) form.requestSubmit();
  });

  form.addEventListener('submit', async event => {
    event.preventDefault();
    const message = input.value.trim();
    if (busy || !message) return;
    if (location.protocol === 'file:') {
      append('error', 'Abre YAKUTHERM desde http://127.0.0.1:3000 después de ejecutar node server.mjs.', true);
      clear.disabled = false;
      return;
    }
    input.value = '';
    resizeComposer();
    append('user', message, true);
    setBusy(true);
    status.textContent = 'Consultando Yaku AI…';
    let answer;
    let answerText = '';
    let renderFrame;
    let turn;
    const renderAnswer = () => {
      if (renderFrame !== undefined) cancelAnimationFrame(renderFrame);
      renderFrame = undefined;
      if (!answer) return;
      const follow = atLatestMessage();
      const readable = streamingText(answerText);
      formatAnswer(answer, verifiedText(readable, turn));
      if (follow) messages.scrollTop = messages.scrollHeight;
    };
    try {
      await quotaRequest;
      // Deja que el simulador termine cualquier edición manual pendiente.
      await delay(75);
      window.equipos?.settle();
      turn = { snapshot: snapshot(), results: results(), changed: false, actions: [], exercises: [], previousExercise: lastExercise };
      let payload = {
        message, history, context: {
          resultados: turn.results, diagrama: VIEW, reproduciendo: anim.id !== null,
          ejercicioAnterior: turn.previousExercise,
          equipoActivo: window.equipos?.active ?? 'turbina',
          camposDisponibles: window.equipos?.active ? window.equipos.fields(window.equipos.active) : undefined,
          casos: window.equipos?.active ? window.equipos.list[window.equipos.active] : PRE.map(preset => preset[0]),
          equiposDisponibles: ['turbina', ...Object.keys(window.equipos?.list ?? {})],
          interfaz: page.hidden ? 'simulador' : 'página de Yaku AI',
          panel: document.body.dataset.pane, tema: curTheme() === 'dark' ? 'oscuro' : 'claro',
          curvas: FAM.map(([id, label]) => ({ familia: label, visible: !hid[id] })),
          trayectorias: trajectoryEntries().map(({ id, label }) => ({ nombre: label, visible: !hiddenTrajectories[id] })),
          avance_pct: anim.t * 100, velocidadAnimacion: Number($('spd').value),
          puedeDeshacer: undoStack.length > 0
        }
      };
      for (let round = 0; round <= 4; round++) {
        answer = null;
        answerText = '';
        const next = await request(payload, text => {
          if (!answer) answer = append('assistant');
          answerText += text;
          if (renderFrame === undefined) renderFrame = requestAnimationFrame(renderAnswer);
        });
        if (!next) break;
        answer?.remove();
        answer = null;
        renderAnswer();
        status.textContent = 'Aplicando acciones en el simulador…';
        const outputs = [];
        for (const call of next.calls) outputs.push(await runTool(call, turn));
        payload = { session: next.session, results: outputs };
        status.textContent = 'Interpretando los resultados…';
      }
      if (answerText.trim()) {
        history.push({ role: 'user', text: message }, { role: 'model', text: verifiedText(streamingText(answerText), turn) });
        renderAnswer();
        if (history.length > 6) history.splice(0, history.length - 6);
      }
    } catch (error) {
      renderAnswer();
      append('error', error.message || 'No se pudo completar la consulta.');
    } finally {
      if (turn) {
        const after = results();
        if (turn.actions.length) append('action', turn.actions.join('\n'));
        if (turn.read || (turn.changed && JSON.stringify(turn.results) !== JSON.stringify(after))) comparison(turn.results, after);
        if (turn.water) showWaterData(turn.water);
        if (turn.exercises.length) {
          const format = new Intl.NumberFormat('es-ES', { maximumSignificantDigits: 7 });
          for (const exercise of turn.exercises) {
            showData(exercise.resultados.map(({ nombre, valor, unidad }) =>
              `${nombre}: ${format.format(valor)} ${unidad}`.trim()), 'Resultados del ejercicio · IAPWS-IF97', exercise);
          }
          lastExercise = turn.exercise;
        }
      }
      if (turn?.changed) pageSimulation.textContent = 'Ver simulación configurada →';
      if (lastExercise) pageSimulation.textContent = 'Simular último ejercicio →';
      status.textContent = '';
      setBusy(false);
      const opened = await navigate(turn?.destination, turn?.openCase);
      if (turn?.exportReport && opened !== false) $('export-pdf').click();
      refreshQuota();
    }
  });

  undo.addEventListener('click', async () => {
    if (busy) return;
    setBusy(true);
    try {
      const before = results();
      await undoLast();
      pageSimulation.textContent = lastExercise ? 'Simular último ejercicio →' : 'Abrir simulador →';
      append('action', 'Cambios de Yaku AI deshechos');
      comparison(before, results());
    } catch (error) {
      append('error', error.message);
    } finally {
      setBusy(false);
    }
  });

  function setExpanded(expanded) {
    document.body.classList.toggle('yaku-expanded', expanded);
    expand.setAttribute('aria-pressed', String(expanded));
    expand.setAttribute('aria-label', expanded ? 'Restaurar tamaño de Yaku AI' : 'Ampliar Yaku AI');
    expand.title = expanded ? 'Restaurar tamaño' : 'Ampliar';
  }

  function minimize() {
    document.body.classList.add('yaku-minimized');
    panel.close();
    open.focus();
  }

  function closePanel() {
    setExpanded(false);
    document.body.classList.remove('yaku-minimized');
    panel.close();
  }

  function showChatPage(visible) {
    closePanel();
    document.body.classList.remove('yaku-docked');
    if (visible) {
      pageStage.append(panel);
      panel.setAttribute('aria-labelledby', 'yaku-page-title');
      $('yaku-welcome-title').textContent = `Hola, ${page.dataset.name}. ¿Qué quieres explorar?`;
      panel.show();
      $('yaku-page-title').focus({ preventScroll: true });
      refreshQuota();
      if (quotaTimer === undefined) quotaTimer = setInterval(refreshQuota, 15_000);
    } else {
      panelHome.insertBefore(panel, panelAnchor);
      panel.setAttribute('aria-labelledby', 'yaku-title');
      $('yaku-welcome-title').textContent = 'Explora tu simulación';
    }
  }

  document.addEventListener('yaku:page', event => showChatPage(event.detail.visible));
  open.addEventListener('click', () => {
    if (panel.open) minimize();
    else {
      document.body.classList.remove('yaku-minimized');
      document.body.classList.add('yaku-docked');
      panel.show();
      open.setAttribute('aria-expanded', 'true');
      $('yaku-close').focus({ preventScroll: true });
      refreshQuota();
      if (quotaTimer === undefined) quotaTimer = setInterval(refreshQuota, 15_000);
    }
  });
  $('yaku-minimize').addEventListener('click', minimize);
  expand.addEventListener('click', () => setExpanded(expand.getAttribute('aria-pressed') !== 'true'));
  $('yaku-close').addEventListener('click', () => { closePanel(); open.focus(); });
  panel.addEventListener('keydown', event => {
    if (event.key === 'Escape' && page.hidden) { closePanel(); open.focus(); }
  });
  panel.addEventListener('close', () => {
    if (panel.open) return;
    clearInterval(quotaTimer);
    quotaTimer = undefined;
    document.body.classList.remove('yaku-docked');
    open.setAttribute('aria-expanded', 'false');
  });
  $('yt-back').addEventListener('click', closePanel);
  $('learning-open').addEventListener('click', closePanel);
  clear.addEventListener('click', () => {
    if (busy) return;
    resetChat();
    input.focus();
  });
  welcome.querySelectorAll('button').forEach(button => button.addEventListener('click', () => {
    if (busy) return;
    input.value = button.textContent.trim();
    resizeComposer();
    input.focus();
  }));

  clearLegacyHistory();
  if (!page.hidden) showChatPage(true);
  open.hidden = false;
})();
