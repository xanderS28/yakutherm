(() => {
  const caseSelect = document.getElementById('study-case');
  const presetButtons = [...document.querySelectorAll('#presets button')];
  PRE.forEach((preset, index) => caseSelect.add(new Option(preset[0], String(index))));
  caseSelect.addEventListener('change', () => {
    if (caseSelect.value !== '') presetButtons[Number(caseSelect.value)].click();
  });
  document.getElementById('restore').addEventListener('click', () => { caseSelect.value = ''; });
  document.getElementById('app').addEventListener('input', event => {
    if (event.target.matches('#pLeft input, #etaQ')) caseSelect.value = '';
  });
  for (const id of ['mT', 'mx']) {
    document.getElementById(id).addEventListener('click', () => { caseSelect.value = ''; });
  }

  const tabs = [...document.querySelectorAll('.results-tabs [role="tab"]')];
  function selectTab(selected) {
    for (const tab of tabs) {
      const active = tab === selected;
      tab.setAttribute('aria-selected', String(active));
      tab.tabIndex = active ? 0 : -1;
      document.getElementById(tab.getAttribute('aria-controls')).hidden = !active;
    }
    document.getElementById('pRight').scrollTop = 0;
  }

  tabs.forEach((tab, index) => {
    tab.addEventListener('click', () => selectTab(tab));
    tab.addEventListener('keydown', event => {
      const destinations = {
        ArrowLeft: (index + tabs.length - 1) % tabs.length,
        ArrowRight: (index + 1) % tabs.length,
        Home: 0,
        End: tabs.length - 1
      };
      const destination = destinations[event.key];
      if (!Number.isInteger(destination)) return;
      event.preventDefault();
      selectTab(tabs[destination]);
      tabs[destination].focus();
    });
  });

  const exportButton = document.getElementById('export-pdf');
  const error = document.getElementById('err');
  const report = document.getElementById('technical-report');
  const reportTemplate = document.getElementById('report-template');
  let resultMode = mode;
  let exporting = false;
  const syncExport = () => {
    const result = window.equipos?.active ? window.equipos.result : R;
    exportButton.disabled = exporting || !result || error.style.display !== 'none';
  };
  const exportObserver = new MutationObserver(syncExport);
  exportObserver.observe(error, { attributes: true, attributeFilter: ['style'] });
  new MutationObserver(() => {
    resultMode = mode;
    if (caseSelect.value !== '') {
      const [, pressure, temperature, escape, efficiency, quality] = PRE[Number(caseSelect.value)];
      const matches = +$('p1').value === pressure && +$('p2').value === escape && +$('eta').value === efficiency &&
        (mode === 'x' ? quality !== null && +$('x1').value === quality : quality === null && +$('T1').value === temperature);
      if (!matches) caseSelect.value = '';
    }
  }).observe(document.getElementById('kpi'), { childList: true });
  syncExport();

  function reportDiagrams() {
    const views = [
      ['hs', 'Entalpía frente a entropía (h–s)', SERHS, FAM_HS, V0HS],
      ['ts', 'Temperatura frente a entropía (T–s)', SERTS, FAM_TS, V0TS],
      ['tv', 'Temperatura frente a volumen específico (T–v)', SERTV, FAM_TV, V0TV]
    ];
    const plot = document.getElementById('plot');
    const progress = document.getElementById('prog');
    const caption = document.getElementById('progtxt');
    const screenPlot = [...plot.childNodes];
    const screenState = [VIEW, SER, FAM, V, hid, G, hv, probe, dragging, anim.t, progress.value, caption.innerHTML];
    const diagrams = document.createDocumentFragment();
    document.body.classList.add('capture-diagrams');
    try {
      hv = -1;
      probe = null;
      dragging = false;
      anim.t = 0;
      for (const [view, title, seriesData, families, viewport] of views) {
        [VIEW, SER, FAM, V] = [view, seriesData, families, viewport];
        if (window.equipos?.active) V = window.equipos.viewport();
        draw();
        const svg = plot.querySelector('svg').cloneNode(true);
        svg.setAttribute('viewBox', `0 0 ${G.W} ${G.H}`);
        svg.removeAttribute('width');
        svg.removeAttribute('height');
        svg.setAttribute('aria-label', title);
        for (const node of svg.querySelectorAll('[id]')) {
          if (node.id === 'cp') node.id = `report-clip-${view}`;
          else node.removeAttribute('id');
        }
        for (const node of svg.querySelectorAll('[clip-path="url(#cp)"]')) {
          node.setAttribute('clip-path', `url(#report-clip-${view})`);
        }
        const figure = document.createElement('figure');
        const heading = document.createElement('figcaption');
        heading.textContent = title;
        figure.append(heading, svg);
        const legend = document.createElement('div');
        legend.className = 'report-legend';
        for (const [id, label, color] of families) {
          if (hid[id]) continue;
          const item = document.createElement('span');
          item.style.setProperty('--swatch', color);
          item.textContent = label;
          legend.append(item);
        }
        for (const { id, label, color, dashed } of trajectoryEntries()) {
          if (hiddenTrajectories[id]) continue;
          const item = document.createElement('span');
          item.style.setProperty('--swatch', color);
          item.classList.toggle('is-dashed', Boolean(dashed));
          item.textContent = label;
          legend.append(item);
        }
        figure.append(legend);
        diagrams.append(figure);
      }
    } finally {
      [VIEW, SER, FAM, V, hid, G, hv, probe, dragging, anim.t, progress.value, caption.innerHTML] = screenState;
      plot.replaceChildren(...screenPlot);
      plot.classList.toggle('is-tracing', anim.t > 0);
      document.body.classList.remove('capture-diagrams');
    }
    return diagrams;
  }

  function buildReport() {
    const content = reportTemplate.content.cloneNode(true);
    const field = key => content.querySelector(`[data-report="${key}"]`);
    const date = new Date();
    field('date').dateTime = date.toISOString();
    field('date').textContent = new Intl.DateTimeFormat('es-PE', {
      dateStyle: 'long', timeStyle: 'short'
    }).format(date);
    field('user').textContent = document.getElementById('yt-simulator-workspace').textContent;
    const equipment = window.equipos?.active ? window.equipos : null;
    report.dataset.module = equipment?.active ?? 'turbina';
    if (equipment) content.querySelector('.report-heading h1 + p').textContent = equipment.label;
    const inlet = resultMode === 'x'
      ? ['Calidad de vapor', f(R.s1.x, 4)]
      : ['Temperatura inicial', `${f(R.s1.T_C, 2)} °C`];
    const parameters = equipment ? equipment.reportParameters() : [
      ['Presión inicial', `${f(R.s1.P, 2)} bar`],
      inlet,
      ['Presión de escape', `${f(R.s2r.P, 2)} bar`],
      ['Eficiencia isentrópica', `${f(R.eta * 100, 1)} %`]
    ];
    for (const [label, value] of parameters) {
      const term = document.createElement('dt');
      const definition = document.createElement('dd');
      term.textContent = label;
      definition.textContent = value;
      field('parameters').append(term, definition);
    }
    const copy = (id, key) => {
      const source = document.getElementById(id);
      field(key).append(...Array.from(source.childNodes, node => node.cloneNode(true)));
    };
    copy('kpi', 'energy');
    // Los números de pantalla pueden estar interpolándose durante la animación.
    if (!equipment) {
      const energy = [f(R.ws, 1), f(R.wr, 1), f(R.dw, 1), f(R.ds, 4)];
      field('energy').querySelectorAll('.kpi b').forEach((value, index) => {
        value.textContent = energy[index];
      });
    }
    copy('tbl', 'states');
    field('diagrams').append(reportDiagrams());
    return content;
  }

  exportButton.addEventListener('click', async () => {
    if (exporting || exportButton.disabled || error.style.display !== 'none') return;
    exporting = true;
    syncExport();
    exportButton.setAttribute('aria-busy', 'true');
    try {
      await Promise.all(['hs', 'ts', 'tv'].map(loadDiagram));
      if (error.style.display !== 'none') return;
      report.replaceChildren(buildReport());
      document.body.classList.add('printing-report');
      window.print();
    } catch (failure) {
      document.body.classList.remove('printing-report');
      console.error('Error al preparar el informe', failure);
      window.alert('No se pudo preparar el informe PDF.');
    } finally {
      exporting = false;
      exportButton.removeAttribute('aria-busy');
      syncExport();
    }
  });
  window.addEventListener('afterprint', () => {
    document.body.classList.remove('printing-report');
    report.replaceChildren();
  });
})();
