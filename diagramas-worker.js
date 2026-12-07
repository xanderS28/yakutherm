importScripts('./if97.js');

let base;
self.onmessage = ({ data: view }) => {
  try {
    base ??= buildDiagram();
    const data = view === 'tv' ? buildDiagramTV(base) : view === 'ts' ? buildDiagramTS(base) : base;
    self.postMessage({ view, data });
  } catch (error) {
    self.postMessage({ view, error: error.message });
  }
};
