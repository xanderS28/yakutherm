(() => {
  const panel = $('schematic-panel');
  const toggle = $('schematic-toggle');
  const column = $('mid');
  const names = { turbina: 'Turbina', bomba: 'Bomba', caldera: 'Caldera', condensador: 'Condensador' };
  const drawings = {
    turbina: '<path d="M-46-18 45-33V33L-46 18Z"/><path d="M-27-21v42M-10-24v48m18-51v54m18-57v60M-46 0h91"/>',
    bomba: '<path d="M-50 0h22m54 0h24"/><circle r="28"/><circle r="5"/><path d="M3-4q16-15 20-5M3 4q8 20-6 20M-5 0q-21-4-15-16"/>',
    caldera: '<rect x="-57" y="-29" width="114" height="58" rx="17"/><path d="M-48 10q8-7 16 0t16 0 16 0 16 0 16 0 16 0M-12 1q-5-7 0-13m14 13q-5-7 0-13m14 13q-5-7 0-13"/>',
    condensador: '<rect x="-58" y="-26" width="116" height="52" rx="13"/><path d="M-37-26v52m74-52v52M-28-12h56m-56 12h56m-56 12h56"/>'
  };
  const namesOfPoints = ['Entrada', 'Salida'];
  const rankinePoints = [
    ['r-1', 'Entrada de la bomba'],
    ['r-2r', 'Salida de la bomba'],
    ['r-3', 'Salida de la caldera'],
    ['r-4r', 'Salida de la turbina']
  ];
  const subscript = ['', '₁', '₂', '₃', '₄'];
  let source;
  let lastKind;
  let flow;
  let cursor;
  let length;

  function equipment(kind, x, y, rotation = 0) {
    return `<g class="schematic-machine" transform="translate(${x} ${y}) rotate(${rotation})">${drawings[kind]}</g>`;
  }

  function point(number, x, y) {
    return `<g class="schematic-point" transform="translate(${x} ${y})"><circle r="13"/>
      <text text-anchor="middle" dy=".35em">${number}</text></g>`;
  }

  function direction(x, y, rotation = 0) {
    return `<path class="schematic-direction" d="M-8-6 8 0-8 6-4 0Z" transform="translate(${x} ${y}) rotate(${rotation})"/>`;
  }

  function transfer(path, x, y, label, kind, anchor = 'start') {
    return `<g class="schematic-transfer ${kind}"><path d="${path}" marker-end="url(#schematic-${kind})"/>
      <text x="${x}" y="${y}" text-anchor="${anchor}">${label}</text></g>`;
  }

  function diagram(kind, count) {
    const cycle = kind === 'rankine';
    const intermediate = count > 2;
    const route = cycle
      ? 'M94 274V107Q94 76 125 76H436Q468 76 468 107V281Q468 313 436 313H125Q94 313 94 281Z'
      : 'M46 108H514';
    const singleTransfer = {
      caldera: ['M280 20v55', 295, 45, 'Entra calor', 'heat'],
      condensador: ['M280 81V20', 295, 45, 'Sale calor', 'heat'],
      bomba: ['M280 20v58', 295, 45, 'Entra trabajo', 'work'],
      turbina: ['M280 77V20', 295, 45, 'Sale trabajo', 'work']
    };
    const transferSpec = singleTransfer[kind];
    const pointsInside = count === 4 ? [243, 317] : intermediate ? [280] : [];
    const content = cycle ? [
      equipment('caldera', 281, 76), equipment('bomba', 94, 202, -90),
      equipment('turbina', 468, 189, 90), equipment('condensador', 281, 313),
      '<text x="280" y="125" text-anchor="middle">Caldera</text>',
      '<text x="136" y="207">Bomba</text>',
      '<text x="408" y="194" text-anchor="end">Turbina</text>',
      '<text x="281" y="274" text-anchor="middle">Condensador</text>',
      transfer('M280 8V45', 296, 28, 'Entra calor', 'heat'),
      transfer('M281 340v27', 299, 362, 'Sale calor', 'heat'),
      direction(94, 145, -90), direction(357, 76), direction(468, 245, 90), direction(172, 313, 180),
      point(1, 94, 274), point(2, 164, 76), point(3, 415, 76), point(4, 468, 279)
    ].join('') : [
      equipment(kind, 280, 108),
      `<text x="280" y="${intermediate ? 182 : 162}" text-anchor="middle">${names[kind]}</text>`,
      transferSpec ? transfer(...transferSpec) : '',
      direction(154, 108), direction(411, 108), point(1, 74, 108), point(count, 486, 108),
      ...pointsInside.map((x, index) => `<path class="schematic-leader" d="M${x} 130v20"/>${point(index + 2, x, 149)}`)
    ].join('');
    return `<svg class="schematic-svg" viewBox="0 0 560 ${cycle ? 375 : intermediate ? 194 : 170}" role="img" aria-label="${cycle ? 'Recorrido del fluido en el ciclo Rankine' : 'Recorrido del fluido en ' + names[kind]}">
      <defs><marker id="schematic-heat" markerUnits="userSpaceOnUse" markerWidth="8" markerHeight="8" refX="7" refY="4" orient="auto">
        <path d="M0 0 8 4 0 8Z" class="schematic-heat-tip"/></marker>
        <marker id="schematic-work" markerUnits="userSpaceOnUse" markerWidth="8" markerHeight="8" refX="7" refY="4" orient="auto">
        <path d="M0 0 8 4 0 8Z" class="schematic-work-tip"/></marker></defs>
      <path class="schematic-pipe" d="${route}"/><path class="schematic-flow" d="${route}"/>
      ${content}
      <g class="schematic-cursor" visibility="hidden" aria-hidden="true"><path d="M-11-8 12 0-11 8-6 0Z"/></g>
    </svg>`;
  }

  function compare(points, key, from, to, symbol) {
    const first = points[from - 1]?.state[key];
    const second = points[to - 1]?.state[key];
    if (!Number.isFinite(first) || !Number.isFinite(second)) return '—';
    const close = Math.abs(first - second) <= Math.max(1, Math.abs(first), Math.abs(second)) * 1e-7;
    const order = close ? '=' : first > second ? '>' : '<';
    return `${symbol}${subscript[from]} ${order} ${symbol}${subscript[to]}`;
  }

  function stateList(points) {
    const list = document.createElement('ol');
    list.className = 'schematic-states';
    for (const [index, { label, state }] of points.entries()) {
      const item = document.createElement('li');
      const number = document.createElement('span');
      number.className = 'schematic-state-id';
      number.textContent = index + 1;
      const name = document.createElement('strong');
      name.textContent = label;
      const phase = document.createElement('span');
      phase.className = 'schematic-phase';
      phase.textContent = state.region.replace(/\s+\(x\s*=\s*[01]\)$/, '');
      item.append(number, name, phase);
      list.append(item);
    }
    return list;
  }

  function relationList(points, kind) {
    const list = document.createElement('dl');
    list.className = 'schematic-relations';
    const stages = kind === 'rankine'
      ? [['Bomba', 1, 2], ['Caldera', 2, 3], ['Turbina', 3, 4], ['Condensador', 4, 1]]
      : [[names[kind], 1, points.length]];
    if (kind === 'caldera' || kind === 'condensador') {
      const liquid = points.findIndex(point => point.state.x === 0) + 1;
      const vapor = points.findIndex(point => point.state.x === 1) + 1;
      const from = kind === 'caldera' ? liquid : vapor;
      const to = kind === 'caldera' ? vapor : liquid;
      if (from > 0 && to > from && (from !== 1 || to !== points.length)) {
        stages.push([kind === 'caldera' ? 'Evaporación' : 'Condensación', from, to]);
      }
    }
    for (const [label, from, to] of stages) {
      const item = document.createElement('div');
      const name = document.createElement('dt');
      name.textContent = label;
      const relation = document.createElement('dd');
      relation.textContent = `${compare(points, 'P', from, to, 'P')} · ${compare(points, 'T_C', from, to, 'T')}`;
      item.append(name, relation);
      list.append(item);
    }
    return list;
  }

  function step() {
    $('prog').value = Math.round(anim.t * 1000);
    if (cursor) {
      const position = anim.t * length;
      const p = flow.getPointAtLength(position);
      const a = flow.getPointAtLength(Math.max(0, position - 1));
      const b = flow.getPointAtLength(Math.min(length, position + 1));
      const angle = Math.atan2(b.y - a.y, b.x - a.x) * 180 / Math.PI;
      cursor.setAttribute('transform', `translate(${p.x} ${p.y}) rotate(${angle})`);
      cursor.setAttribute('visibility', anim.t > 0 ? 'visible' : 'hidden');
    }
    const caption = !cursor ? 'Ajusta los parámetros para recorrer el proceso.'
      : anim.t >= 1 ? 'Recorrido completado.'
        : anim.t > 0 ? 'Sigue la flecha del fluido.' : 'Pulsa Iniciar para seguir el recorrido.';
    if ($('progtxt').textContent !== caption) $('progtxt').textContent = caption;
  }

  function processPoints(kind, data) {
    if (!data) return [];
    if (kind === 'rankine') {
      return rankinePoints.map(([id, label]) => ({ label, state: data.points.find(point => point.id === id).state }));
    }
    if (kind === 'caldera' || kind === 'condensador') return data.points;
    const states = kind === 'turbina' ? [data.s1, data.s2r] : [data.points[0].state, data.points.at(-1).state];
    return states.map((state, index) => ({ label: namesOfPoints[index], state }));
  }

  function render() {
    if (toggle.hidden) return;
    const equipment = window.equipos;
    const kind = equipment?.active ?? 'turbina';
    const data = kind === 'turbina' ? ($('err').style.display === 'none' ? R : null) : equipment.result;
    if (source === data && lastKind === kind) { step(); return; }
    source = data;
    lastKind = kind;
    const points = processPoints(kind, data);
    panel.dataset.equipment = kind;
    const board = document.createElement('div');
    board.className = 'schematic-board';
    board.innerHTML = diagram(kind, points.length || 2);
    panel.replaceChildren(board);
    flow = panel.querySelector('.schematic-flow');
    cursor = data ? panel.querySelector('.schematic-cursor') : null;
    length = cursor ? flow.getTotalLength() : 0;
    if (data) {
      const context = document.createElement('div');
      context.className = 'schematic-context';
      const legend = document.createElement('p');
      legend.textContent = 'P = presión · T = temperatura';
      const statesHeading = document.createElement('h3');
      statesHeading.textContent = ['caldera', 'condensador'].includes(kind) ? 'Estados del fluido' : 'Estados del proceso real';
      const relationsHeading = document.createElement('h3');
      relationsHeading.textContent = 'Cambios de presión y temperatura';
      context.append(statesHeading, stateList(points), relationsHeading, relationList(points, kind), legend);
      panel.append(context);
    }
    step();
  }

  function hide() {
    if (panel.hidden) return;
    panel.hidden = true;
    column.removeAttribute('data-schematic');
    toggle.setAttribute('aria-pressed', 'false');
    toggle.textContent = 'Ver esquema';
  }

  toggle.addEventListener('click', () => {
    if (toggle.hidden) return;
    if (!panel.hidden) {
      hide();
      draw();
      step();
      return;
    }
    panel.hidden = false;
    column.setAttribute('data-schematic', '');
    toggle.setAttribute('aria-pressed', 'true');
    toggle.textContent = 'Volver al diagrama';
    render();
  });

  new MutationObserver(() => { if (!panel.hidden) render(); })
    .observe($('err'), { attributes: true, attributeFilter: ['style'] });
  window.esquemaEquipo = { get active() { return !panel.hidden; }, render, step, hide };
})();
