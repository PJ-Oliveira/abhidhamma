import { describe, it, expect, vi, afterEach } from 'vitest';

type AnyObj = Record<string, any>;
interface Op {
  k: 'call' | 'set';
  n: string;
  a: any[];
}

const TWO_PI = Math.PI * 2;

function makeCtx() {
  const ops: Op[] = [];
  const ctx: AnyObj = {};
  for (const m of ['save', 'restore', 'clearRect', 'fillRect', 'translate', 'scale', 'beginPath', 'moveTo', 'lineTo', 'closePath', 'arc', 'roundRect', 'stroke', 'fill', 'fillText']) {
    ctx[m] = (...a: any[]) => {
      ops.push({ k: 'call', n: m, a });
    };
  }
  ctx.measureText = (s: string) => {
    ops.push({ k: 'call', n: 'measureText', a: [s] });
    return { width: s.length * 5 };
  };
  for (const p of ['fillStyle', 'strokeStyle', 'lineWidth', 'font', 'textAlign']) {
    let v: any = '';
    Object.defineProperty(ctx, p, {
      get: () => v,
      set: (x) => {
        v = x;
        ops.push({ k: 'set', n: p, a: [x] });
      },
    });
  }
  return { ctx, ops };
}

const calls = (ops: Op[], n: string) => ops.filter((o) => o.k === 'call' && o.n === n).map((o) => o.a);
const sets = (ops: Op[], n: string) => ops.filter((o) => o.k === 'set' && o.n === n).map((o) => o.a[0]);

const registeredWindow: Array<[string, any]> = [];
const origAdd = window.addEventListener.bind(window);

interface BootOpts {
  raw?: AnyObj;
  fetchImpl?: () => Promise<any>;
  rect?: { width: number; height: number; left?: number; top?: number };
  dpr?: number;
  nullCtx?: boolean;
  uiLang?: 'pt' | 'en' | 'es';
  trLang?: string;
}

async function boot(o: BootOpts = {}) {
  vi.resetModules();
  window.addEventListener = ((type: string, fn: any, opts?: any) => {
    registeredWindow.push([type, fn]);
    return origAdd(type, fn, opts);
  }) as any;
  document.body.innerHTML = '';
  const rect = { width: 600, height: 500, left: 0, top: 0, ...(o.rect ?? {}) };
  vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(
    () =>
      ({
        width: rect.width,
        height: rect.height,
        left: rect.left,
        top: rect.top,
        right: rect.left + rect.width,
        bottom: rect.top + rect.height,
        x: rect.left,
        y: rect.top,
        toJSON: () => ({}),
      }) as DOMRect
  );
  const { ctx, ops } = makeCtx();
  const getContext = vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation((() => (o.nullCtx ? null : ctx)) as any);
  const raf = { cb: null as null | FrameRequestCallback, count: 0 };
  vi.stubGlobal('requestAnimationFrame', (cb: FrameRequestCallback) => {
    raf.cb = cb;
    raf.count++;
    return 100 + raf.count;
  });
  const cancelRaf = vi.fn();
  vi.stubGlobal('cancelAnimationFrame', cancelRaf);
  vi.stubGlobal('devicePixelRatio', o.dpr ?? 1);
  const ro: { cb: ResizeObserverCallback | null; observed: Element[] } = { cb: null, observed: [] };
  vi.stubGlobal(
    'ResizeObserver',
    class {
      constructor(cb: ResizeObserverCallback) {
        ro.cb = cb;
      }
      observe(el: Element) {
        ro.observed.push(el);
      }
      disconnect() {}
      unobserve() {}
    }
  );
  vi.spyOn(Math, 'random').mockReturnValue(0.5);
  const fetchMock = vi.fn(
    o.fetchImpl ??
      (async () => ({
        ok: true,
        status: 200,
        json: async () => o.raw ?? RAW,
      }))
  );
  vi.stubGlobal('fetch', fetchMock);
  const { initGraphPanel } = await import('../../src/graph.js');
  const { settings } = await import('../../src/state.js');
  settings.uiLang = o.uiLang ?? 'en';
  settings.translationLang = (o.trLang ?? 'en') as any;
  const container = document.createElement('div');
  document.body.appendChild(container);
  const fire = (entries: Array<{ w: number; h: number }>) =>
    ro.cb!(entries.map((e) => ({ contentRect: { width: e.w, height: e.h } })) as any, {} as any);
  return { initGraphPanel, settings, container, ops, ctx, raf, cancelRaf, ro, fetchMock, rect, getContext, fire };
}
type Env = Awaited<ReturnType<typeof boot>>;

function frame(env: Env): Op[] {
  env.ops.length = 0;
  env.raf.cb!(0);
  return [...env.ops];
}
function settle(env: Env, n = 401): void {
  for (let i = 0; i < n; i++) frame(env);
}
function centers(ops: Op[]): Array<[number, number]> {
  return calls(ops, 'arc')
    .filter((a) => (a[2] === 18 || a[2] === 24) && a[3] === 0)
    .map((a) => [a[0], a[1]] as [number, number]);
}
const canvasOf = (env: Env) => env.container.querySelector('canvas')!;
function mouse(env: Env, type: string, x: number, y: number) {
  canvasOf(env).dispatchEvent(new MouseEvent(type, { clientX: x + env.rect.left!, clientY: y + env.rect.top! }));
}
/** Moves the node currently drawn at `from` to `to` by dragging, then releases with mouseleave (does not restart the simulation). */
function dragTo(env: Env, from: [number, number], to: [number, number]) {
  mouse(env, 'mousedown', from[0], from[1]);
  mouse(env, 'mousemove', to[0], to[1]);
  canvasOf(env).dispatchEvent(new MouseEvent('mouseleave'));
}
async function loaded(env: Env) {
  env.initGraphPanel(env.container);
  await vi.waitFor(() => expect(env.raf.count).toBeGreaterThan(0));
}

const RAW = {
  nodes: [
    { id: 'A', label: 'Citta', labelPt: 'Consciência', labelEn: 'Consciousness', labelEs: 'Conciencia', group: 'citta', subgroup: 's', khandha: 'vinnana', ayatana: 'mana', dhatu: 'm' },
    { id: 'B', label: 'Phassa', labelPt: 'Contato', labelEn: 'Contact', labelEs: 'Contacto', group: 'cetasika', subgroup: 's', khandha: 'sankhara', ayatana: 'dhamma', dhatu: 'd' },
    { id: 'C', label: 'Rūpa', labelPt: 'Matéria', labelEn: 'Matter', group: 'weird', subgroup: 's', khandha: 'rupa', ayatana: 'r', dhatu: 'r' },
  ],
  edges: [
    { from: 'A', to: 'B', type: 'sahajata', label: 'co', labelPt: 'co', dir: 'bi' },
    { from: 'B', to: 'C', type: 'arammana', label: 'ob', labelPt: 'ob', dir: 'uni' },
    { from: 'A', to: 'C', type: 'custom_edge', label: 'x', labelPt: 'x', dir: 'uni' },
  ],
  filters: {
    khandha: ['rupa', 'sankhara', 'vinnana', 'custom_khandha', 'vedana'],
    ayatana: [],
    dhatu: [],
    patthana: ['sahajata', 'arammana', 'custom_paccaya', 'hetu'],
  },
};

afterEach(() => {
  for (const [type, fn] of registeredWindow) window.removeEventListener(type, fn);
  registeredWindow.length = 0;
  window.addEventListener = origAdd as any;
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe('graph.ts: panel structure and data loading', () => {
  it('builds filter row, canvas wrapper and exact legend; re-init on the same container replaces previous content', async () => {
    const env = await boot({ uiLang: 'pt' });
    env.container.innerHTML = '<p id="stale">stale</p>';
    env.initGraphPanel(env.container);
    expect(env.container.querySelector('#stale')).toBeNull();
    expect(Array.from(env.container.children).map((c) => c.className)).toEqual(['graph-filters', 'graph-canvas-wrap', 'graph-legend']);
    const labels = Array.from(env.container.querySelectorAll('.graph-filter-label')).map((l) => l.textContent);
    expect(labels).toEqual(['Khandha', 'Paṭṭhāna']);
    expect(env.container.querySelectorAll('select.graph-select')).toHaveLength(2);
    expect(env.container.querySelector('.graph-canvas-wrap > canvas.graph-canvas')).not.toBeNull();
    expect(env.container.querySelector('.graph-legend')!.innerHTML).toBe(
      [
        '<span style="color:#c96b32">● Citta</span>',
        '<span style="color:#3a7ac2">● Cetasika</span>',
        '<span style="color:#4a8c50">● Rūpa</span>',
        '<span style="color:#c9a832">● Nibbāna</span>',
      ].join('  ')
    );
    expect(env.ro.observed).toEqual([env.container.querySelector('.graph-canvas-wrap')]);
    await vi.waitFor(() => expect(env.raf.count).toBeGreaterThan(0));
    env.initGraphPanel(env.container);
    expect(env.container.children).toHaveLength(3);
  });

  it('fetches data/graph/dhammas.json once per module (cached), logs node/edge counts', async () => {
    const info = vi.spyOn(console, 'info').mockImplementation(() => {});
    const env = await boot();
    await loaded(env);
    expect(env.fetchMock).toHaveBeenCalledTimes(1);
    expect(env.fetchMock).toHaveBeenCalledWith('data/graph/dhammas.json');
    expect(info).toHaveBeenCalledWith('[graph] Loaded graph: 3 nodes, 3 edges');
    const c2 = document.createElement('div');
    env.initGraphPanel(c2);
    await vi.waitFor(() => expect(c2.querySelectorAll('select option').length).toBeGreaterThan(2));
    expect(env.fetchMock).toHaveBeenCalledTimes(1);
    expect(info).toHaveBeenCalledTimes(1);
  });

  it('payload without nodes/edges/filters yields an empty graph: only "All" options, nothing drawn but no crash', async () => {
    const info = vi.spyOn(console, 'info').mockImplementation(() => {});
    const env = await boot({ raw: {} });
    await loaded(env);
    expect(info).toHaveBeenCalledWith('[graph] Loaded graph: 0 nodes, 0 edges');
    const [k, p] = Array.from(env.container.querySelectorAll('select'));
    expect(Array.from(k!.querySelectorAll('option')).map((o) => [o.value, o.textContent])).toEqual([['all', 'All']]);
    expect(Array.from(p!.querySelectorAll('option')).map((o) => [o.value, o.textContent])).toEqual([['all', 'All']]);
    const ops = frame(env);
    expect(centers(ops)).toEqual([]);
    expect(calls(ops, 'save')).toHaveLength(1);
    expect(calls(ops, 'restore')).toHaveLength(1);
    // filters present but without khandha/patthana arrays
    const env2 = await boot({ raw: { nodes: [], edges: [], filters: { ayatana: [] } } });
    await loaded(env2);
    expect(env2.container.querySelectorAll('select')[0]!.querySelectorAll('option')).toHaveLength(1);
    expect(env2.container.querySelectorAll('select')[1]!.querySelectorAll('option')).toHaveLength(1);
  });

  it('HTTP error is logged once as [graph] error, no data/simulation, selects stay empty, filter changes are harmless; later init retries the fetch', async () => {
    const err = vi.spyOn(console, 'error').mockImplementation(() => {});
    const env = await boot({ fetchImpl: async () => ({ ok: false, status: 500, json: async () => ({}) }) });
    env.initGraphPanel(env.container);
    await vi.waitFor(() => expect(err).toHaveBeenCalledTimes(1));
    expect(err.mock.calls[0]![0]).toBe('[graph] Failed to load graph data');
    expect((err.mock.calls[0]![1] as Error).message).toBe('HTTP 500');
    expect(env.raf.count).toBe(0);
    const [k, p] = Array.from(env.container.querySelectorAll<HTMLSelectElement>('select'));
    expect(k!.options).toHaveLength(0);
    expect(p!.options).toHaveLength(0);
    k!.dispatchEvent(new Event('change'));
    p!.dispatchEvent(new Event('change'));
    window.dispatchEvent(new Event('resize'));
    env.fire([{ w: 600, h: 500 }]);
    expect(env.raf.count).toBe(0);
    expect(env.cancelRaf).not.toHaveBeenCalled();
    // not cached -> retry
    env.initGraphPanel(env.container);
    await vi.waitFor(() => expect(err).toHaveBeenCalledTimes(2));
    expect(env.fetchMock).toHaveBeenCalledTimes(2);
  });

  it('network rejection is logged with the original error', async () => {
    const err = vi.spyOn(console, 'error').mockImplementation(() => {});
    const env = await boot({
      fetchImpl: async () => {
        throw new TypeError('offline');
      },
    });
    env.initGraphPanel(env.container);
    await vi.waitFor(() => expect(err).toHaveBeenCalledTimes(1));
    expect((err.mock.calls[0]![1] as Error).message).toBe('offline');
    expect(env.raf.count).toBe(0);
  });
});

describe('graph.ts: filter option labels per translation language', () => {
  const expectOptions = (env: Env) => {
    const [k, p] = Array.from(env.container.querySelectorAll('select'));
    return {
      k: Array.from(k!.querySelectorAll('option')).map((o) => [o.value, o.textContent]),
      p: Array.from(p!.querySelectorAll('option')).map((o) => [o.value, o.textContent]),
    };
  };
  it('en', async () => {
    const env = await boot({ uiLang: 'en', trLang: 'en' });
    await loaded(env);
    expect(expectOptions(env)).toEqual({
      k: [['all', 'All'], ['rupa', 'rupa — Materiality'], ['sankhara', 'sankhara — Formations'], ['vinnana', 'vinnana — Consciousness'], ['custom_khandha', 'custom_khandha'], ['vedana', 'vedana — Feeling']],
      p: [['all', 'All'], ['sahajata', 'sahajata-paccaya — Co-nascence'], ['arammana', 'arammana-paccaya — Object Condition'], ['custom_paccaya', 'custom_paccaya-paccaya'], ['hetu', 'hetu-paccaya — Root Condition']],
    });
  });
  it('pt (UI pt: "Todos")', async () => {
    const env = await boot({ uiLang: 'pt', trLang: 'pt' });
    await loaded(env);
    expect(expectOptions(env)).toEqual({
      k: [['all', 'Todos'], ['rupa', 'rupa — Materialidade'], ['sankhara', 'sankhara — Formações'], ['vinnana', 'vinnana — Consciência'], ['custom_khandha', 'custom_khandha'], ['vedana', 'vedana — Vedanā']],
      p: [['all', 'Todos'], ['sahajata', 'sahajata-paccaya — Co-nascença'], ['arammana', 'arammana-paccaya — Condição de Objeto'], ['custom_paccaya', 'custom_paccaya-paccaya'], ['hetu', 'hetu-paccaya — Condição de Raiz']],
    });
  });
  it('es', async () => {
    const env = await boot({ uiLang: 'es', trLang: 'es' });
    await loaded(env);
    expect(expectOptions(env)).toEqual({
      k: [['all', 'Todos'], ['rupa', 'rupa — Materialidad'], ['sankhara', 'sankhara — Formaciones'], ['vinnana', 'vinnana — Conciencia'], ['custom_khandha', 'custom_khandha'], ['vedana', 'vedana — Vedanā']],
      p: [['all', 'Todos'], ['sahajata', 'sahajata-paccaya — Conascencia'], ['arammana', 'arammana-paccaya — Condición de Objeto'], ['custom_paccaya', 'custom_paccaya-paccaya'], ['hetu', 'hetu-paccaya — Condición de Raíz']],
    });
  });
  it('unknown translation language falls back to English labels', async () => {
    const env = await boot({ trLang: 'xx' });
    await loaded(env);
    expect(expectOptions(env).k[1]).toEqual(['rupa', 'rupa — Materiality']);
    expect(expectOptions(env).p[2]).toEqual(['arammana', 'arammana-paccaya — Object Condition']);
  });
});

describe('graph.ts: sizing, ResizeObserver and window resize', () => {
  it('sizes the canvas from the wrapper rect (device pixel ratio scaled, CSS size unscaled) and scales the 2d context', async () => {
    const env = await boot({ rect: { width: 640, height: 480 }, dpr: 2 });
    await loaded(env);
    const c = canvasOf(env);
    expect(c.width).toBe(1280);
    expect(c.height).toBe(960);
    expect(c.style.width).toBe('640px');
    expect(c.style.height).toBe('480px');
    expect(calls(env.ops, 'scale')[0]).toEqual([2, 2]);
    // drawing uses CSS-pixel dimensions (canvas.width / dpr)
    const ops = frame(env);
    expect(calls(ops, 'clearRect')).toEqual([[0, 0, 640, 480]]);
    expect(calls(ops, 'fillRect')[0]).toEqual([0, 0, 640, 480]);
  });

  it('enforces a 200px minimum on each axis independently', async () => {
    const env = await boot({ rect: { width: 150, height: 900 }, dpr: 1 });
    env.initGraphPanel(env.container);
    env.fire([{ w: 600, h: 500 }]); // contentRect big -> resize() runs
    const c = canvasOf(env);
    expect(c.style.width).toBe('200px');
    expect(c.style.height).toBe('900px');
    expect(c.width).toBe(200);
    expect(c.height).toBe(900);
  });

  it('a missing 2d context neither throws on resize nor schedules animation frames', async () => {
    const env = await boot({ nullCtx: true });
    env.initGraphPanel(env.container);
    await vi.waitFor(() => expect(env.container.querySelectorAll('select')[0]!.options.length).toBeGreaterThan(1));
    await vi.waitFor(() => expect(env.fetchMock).toHaveBeenCalled());
    expect(canvasOf(env).style.width).toBe('600px');
    expect(env.raf.count).toBe(0);
    expect(env.getContext).toHaveBeenCalledWith('2d');
  });

  it('with a zero-size wrapper at load time nothing is initialised until the ResizeObserver reports a real size', async () => {
    const env = await boot({ rect: { width: 0, height: 0 } });
    env.initGraphPanel(env.container);
    await vi.waitFor(() => expect(env.container.querySelectorAll('select')[0]!.options.length).toBeGreaterThan(1));
    expect(env.raf.count).toBe(0);
    expect(Math.random).not.toHaveBeenCalled();
    expect(canvasOf(env).style.width).toBe('');
    // too small (either axis, boundary 100 is exclusive) -> ignored
    env.fire([{ w: 100, h: 500 }, { w: 600, h: 100 }, { w: 50, h: 50 }]);
    expect(env.raf.count).toBe(0);
    expect(canvasOf(env).style.width).toBe('');
    // real size
    env.rect.width = 600;
    env.rect.height = 500;
    env.fire([{ w: 600, h: 500 }]);
    expect(canvasOf(env).style.width).toBe('600px');
    expect(Math.random).toHaveBeenCalledTimes(6); // 3 nodes x (x, y)
    expect(env.raf.count).toBe(1);
    expect(env.cancelRaf).toHaveBeenCalledTimes(1);
    // second observation: restarts simulation but does NOT scatter nodes again
    env.fire([{ w: 610, h: 510 }]);
    expect(Math.random).toHaveBeenCalledTimes(6);
    expect(env.raf.count).toBe(2);
    expect(env.cancelRaf).toHaveBeenCalledTimes(2);
  });

  it('ResizeObserver firing before data arrives resizes the canvas but starts nothing; data arrival then initialises positions and animation', async () => {
    let release!: () => void;
    const gate = new Promise<void>((r) => (release = r));
    const env = await boot({
      rect: { width: 700, height: 300 },
      fetchImpl: async () => {
        await gate;
        return { ok: true, status: 200, json: async () => RAW };
      },
    });
    env.initGraphPanel(env.container);
    env.fire([{ w: 700, h: 300 }]);
    expect(canvasOf(env).style.width).toBe('700px');
    expect(env.raf.count).toBe(0);
    expect(Math.random).not.toHaveBeenCalled();
    release();
    await vi.waitFor(() => expect(env.raf.count).toBe(1));
    expect(Math.random).toHaveBeenCalledTimes(6);
  });

  it('multiple observer entries each trigger a resize/restart', async () => {
    const env = await boot();
    await loaded(env);
    const before = env.raf.count;
    env.fire([{ w: 600, h: 500 }, { w: 600, h: 500 }]);
    expect(env.raf.count).toBe(before + 2);
  });

  it('window resize re-measures the canvas and restarts the simulation when data is loaded', async () => {
    const env = await boot();
    await loaded(env);
    env.rect.width = 900;
    env.rect.height = 320;
    const before = env.raf.count;
    window.dispatchEvent(new Event('resize'));
    expect(canvasOf(env).style.width).toBe('900px');
    expect(canvasOf(env).style.height).toBe('320px');
    expect(env.raf.count).toBe(before + 1);
    expect(env.cancelRaf).toHaveBeenCalled();
  });

  it('initial load with a ready wrapper initialises once: 3 nodes scattered on an ellipse, one animation frame drawn immediately', async () => {
    const env = await boot();
    await loaded(env);
    expect(env.raf.count).toBe(1);
    expect(Math.random).toHaveBeenCalledTimes(6);
    expect(env.cancelRaf).toHaveBeenCalledTimes(1); // startSimulation cancels the previous frame (id 0)
    expect(env.cancelRaf).toHaveBeenCalledWith(0);
    // first frame was already drawn by startSimulation->tick
    expect(calls(env.ops, 'clearRect')).toEqual([[0, 0, 600, 500]]);
    expect(centers(env.ops)).toHaveLength(3);
  });
});

describe('graph.ts: force simulation (hand-computed physics)', () => {
  const TWO = {
    nodes: [
      { id: 'A', label: 'A', labelPt: 'A', labelEn: 'A', group: 'citta', subgroup: '', khandha: 'k', ayatana: '', dhatu: '' },
      { id: 'B', label: 'B', labelPt: 'B', labelEn: 'B', group: 'citta', subgroup: '', khandha: 'k', ayatana: '', dhatu: '' },
    ],
    edges: [] as AnyObj[],
    filters: { khandha: ['k', 'z'], patthana: ['hetu'] },
  };
  async function twoNodes(edges: AnyObj[], a: [number, number], b: [number, number]) {
    const env = await boot({ raw: { ...TWO, edges } });
    await loaded(env);
    settle(env);
    const [c1, c2] = centers(frame(env));
    // park A out of the way first so that picking B can never grab A (nodes may start within 24px of each other's targets)
    dragTo(env, c1!, [300, 60]);
    dragTo(env, c2!, b);
    dragTo(env, [300, 60], a);
    const placed = centers(frame(env));
    expect(placed).toEqual([a, b]); // simulation is finished (>=400 steps): positions untouched by tick
    return env;
  }
  /** window resize restarts the simulation: exactly one force step + one draw happen synchronously */
  async function oneStep(env: Env) {
    env.ops.length = 0;
    window.dispatchEvent(new Event('resize'));
    return centers(env.ops);
  }

  it('repulsion without edges: nodes 100px apart', async () => {
    const env = await twoNodes([], [200, 250], [300, 250]);
    const [a, b] = await oneStep(env);
    expect(a![0]).toBeCloseTo(194.064, 6);
    expect(b![0]).toBeCloseTo(306, 6);
    expect(a![1]).toBeCloseTo(250, 9);
    expect(b![1]).toBeCloseTo(250, 9);
  });

  it('nodes closer than 100px use the minimum-distance force (dist treated as 50)', async () => {
    const env = await twoNodes([], [285, 250], [315, 250]);
    const [a, b] = await oneStep(env);
    expect(a![0]).toBeCloseTo(270.6096, 6);
    expect(b![0]).toBeCloseTo(329.3904, 6);
  });

  it('a visible edge attracts toward a 180px rest length (nodes 400px apart)', async () => {
    const env = await twoNodes([{ from: 'A', to: 'B', type: 'hetu', label: '', labelPt: '', dir: 'uni' }], [100, 250], [500, 250]);
    const [a, b] = await oneStep(env);
    expect(a![0]).toBeCloseTo(100.105, 6);
    expect(b![0]).toBeCloseTo(499.895, 6);
  });

  it('coincident nodes do not produce NaN (distance falls back to 1, then to min distance)', async () => {
    const env = await twoNodes([{ from: 'A', to: 'B', type: 'hetu', label: '', labelPt: '', dir: 'uni' }], [300, 250], [330, 250]);
    // bring B on top of A
    dragTo(env, [330, 250], [300, 250]);
    const [a, b] = await oneStep(env);
    expect(a).toEqual([300, 250]);
    expect(b).toEqual([300, 250]);
  });

  it('canvas clamp: coordinates are limited to [40, size-40]', async () => {
    const env = await boot({ raw: { ...TWO, nodes: [TWO.nodes[0]], edges: [] } });
    await loaded(env);
    settle(env);
    const [c] = centers(frame(env));
    dragTo(env, c!, [10, 10]);
    expect((await oneStep(env))[0]).toEqual([40, 40]);
    dragTo(env, [40, 40], [595, 495]);
    expect((await oneStep(env))[0]).toEqual([560, 460]);
  });

  it('hidden nodes and edges touching them are excluded from forces', async () => {
    const env = await boot({
      raw: {
        nodes: [
          { ...TWO.nodes[0], khandha: 'k' },
          { ...TWO.nodes[1], khandha: 'k' },
          { id: 'H', label: 'H', labelPt: 'H', labelEn: 'H', group: 'citta', subgroup: '', khandha: 'z', ayatana: '', dhatu: '' },
        ],
        edges: [{ from: 'A', to: 'H', type: 'hetu', label: '', labelPt: '', dir: 'uni' }],
        filters: { khandha: ['k', 'z'], patthana: ['hetu'] },
      },
    });
    await loaded(env);
    const sel = env.container.querySelectorAll<HTMLSelectElement>('select')[0]!;
    sel.value = 'k';
    sel.dispatchEvent(new Event('change'));
    settle(env);
    const cs = centers(frame(env));
    expect(cs).toHaveLength(2); // hidden node 'H' not drawn
    dragTo(env, cs[0]!, [200, 250]);
    dragTo(env, cs[1]!, [300, 250]);
    const [a, b] = await oneStep(env);
    // same numbers as the unconnected 100px case: the A-H edge does not pull since H is invisible
    expect(a![0]).toBeCloseTo(194.064, 6);
    expect(b![0]).toBeCloseTo(306, 6);
  });

  it('simulation runs exactly 400 steps after (re)start and 50 more after a mouse release', async () => {
    const env = await boot({ raw: { ...TWO } });
    const sqrt = vi.spyOn(Math, 'sqrt');
    await loaded(env); // tick #1 already ran in startSimulation
    for (let i = 0; i < 449; i++) frame(env);
    // 1 sqrt per node pair per step (2 nodes, no edges) => steps == calls
    expect(sqrt).toHaveBeenCalledTimes(400);
    mouse(env, 'mouseup', 0, 0);
    sqrt.mockClear();
    for (let i = 0; i < 70; i++) frame(env);
    expect(sqrt).toHaveBeenCalledTimes(50);
  });
});

describe('graph.ts: drawing', () => {
  async function laidOut(over: BootOpts = {}) {
    const env = await boot(over);
    await loaded(env);
    settle(env);
    const cs = centers(frame(env));
    // A -> (150,150), B -> (450,150), C -> (450,400)
    dragTo(env, cs[0]!, [150, 150]);
    dragTo(env, cs[1]!, [450, 150]);
    dragTo(env, cs[2]!, [450, 400]);
    expect(centers(frame(env))).toEqual([[150, 150], [450, 150], [450, 400]]);
    return env;
  }

  it('paints background, applies pan/zoom transform and balances save/restore', async () => {
    const env = await laidOut();
    const ops = frame(env);
    expect(ops[0]).toEqual({ k: 'call', n: 'save', a: [] });
    expect(ops[ops.length - 1]).toEqual({ k: 'call', n: 'restore', a: [] });
    expect(calls(ops, 'clearRect')).toEqual([[0, 0, 600, 500]]);
    expect(sets(ops, 'fillStyle')[0]).toBe('#f8f0e5');
    expect(calls(ops, 'fillRect')[0]).toEqual([0, 0, 600, 500]);
    expect(calls(ops, 'translate')).toEqual([[0, 0]]);
    expect(calls(ops, 'scale')).toEqual([[1, 1]]);
  });

  it('draws only edges with both endpoints; known types use their colour (alpha-suffixed when not highlighted), arrowheads for "uni", midpoint dot for "bi", labels with ↔ for bi', async () => {
    const env = await laidOut();
    const ops = frame(env);
    // 3 edges -> 3 lines
    expect(calls(ops, 'moveTo').filter((a, i) => i < 3 + 0)).toBeTruthy();
    const strokes = ops.filter((o) => o.k === 'call' && o.n === 'stroke').length;
    // 3 edge lines + 3 node outlines
    expect(strokes).toBe(6);
    // A->B (sahajata, bi): horizontal; stops 18px from each centre
    const lineTos = calls(ops, 'lineTo');
    const moveTos = calls(ops, 'moveTo');
    expect(moveTos[0]).toEqual([168, 150]);
    expect(lineTos[0]).toEqual([432, 150]);
    const strokeStyles = sets(ops, 'strokeStyle');
    expect(strokeStyles[0]).toBe('#3a7ac266');
    const lw = sets(ops, 'lineWidth');
    expect(lw[0]).toBe(1.8);
    // bi: dot radius 3 at midpoint, colour with 88 alpha
    const dot = calls(ops, 'arc').find((a) => a[2] === 3)!;
    expect(dot).toEqual([300, 150, 3, 0, TWO_PI]);
    // B->C (arammana, uni): vertical down, arrowhead is a closed filled triangle in green+88
    expect(moveTos[1]![0]).toBeCloseTo(450, 9);
    expect(moveTos[1]![1]).toBeCloseTo(168, 9);
    expect(lineTos[1]![0]).toBeCloseTo(450, 9);
    expect(lineTos[1]![1]).toBeCloseTo(382, 9);
    expect(strokeStyles[1]).toBe('#4a8c5066');
    expect(sets(ops, 'fillStyle')).toContain('#4a8c5088');
    expect(calls(ops, 'closePath')).toHaveLength(2); // two uni edges (arammana, custom_edge)
    // arrow tip at the end point, wings 12px back at +-0.35 rad
    const angle = Math.PI / 2;
    expect(moveTos[2]![0]).toBeCloseTo(450, 9);
    expect(moveTos[2]![1]).toBeCloseTo(382, 9);
    expect(lineTos[2]![0]).toBeCloseTo(450 - 12 * Math.cos(angle - 0.35), 9);
    expect(lineTos[2]![1]).toBeCloseTo(382 - 12 * Math.sin(angle - 0.35), 9);
    expect(lineTos[3]![0]).toBeCloseTo(450 - 12 * Math.cos(angle + 0.35), 9);
    expect(lineTos[3]![1]).toBeCloseTo(382 - 12 * Math.sin(angle + 0.35), 9);
    // labels (always drawn): type, plus " ↔" for bidirectional
    const texts = calls(ops, 'fillText').map((a) => a[0]);
    expect(texts.slice(0, 3)).toEqual(['sahajata ↔', 'arammana', 'custom_edge']);
    // label box: width from measureText (5px/char) + 6, centred on midpoint
    const rects = calls(ops, 'fillRect');
    expect(rects[1]).toEqual([300 - 50 / 2 - 3, 150 - 12, 56, 14]);
    expect(calls(ops, 'fillText')[0]).toEqual(['sahajata ↔', 300, 149]);
    expect(sets(ops, 'font')[0]).toBe('9px Georgia');
    expect(sets(ops, 'textAlign')[0]).toBe('center');
  });

  it('unknown edge type: still drawn as a plain (arrowed) line with default width', async () => {
    const env = await laidOut();
    const ops = frame(env);
    // third edge A(150,150)->C(450,400), custom_edge, uni
    const lineTos = calls(ops, 'lineTo');
    const ang = Math.atan2(250, 300);
    expect(calls(ops, 'moveTo')[3]![0]).toBeCloseTo(150 + 18 * Math.cos(ang), 9);
    expect(lineTos.length).toBe(3 + 4);
    expect(sets(ops, 'lineWidth').slice(0, 5)).toEqual([1.8, 1.8, 1.8, 2, 2]);
  });

  it('edges referencing missing nodes or hidden nodes are skipped', async () => {
    const env = await boot({
      raw: {
        nodes: RAW.nodes.slice(0, 2),
        edges: [
          { from: 'A', to: 'B', type: 'hetu', label: '', labelPt: '', dir: 'uni' },
          { from: 'A', to: 'GHOST', type: 'hetu', label: '', labelPt: '', dir: 'uni' },
          { from: 'GHOST', to: 'B', type: 'hetu', label: '', labelPt: '', dir: 'bi' },
        ],
        filters: { khandha: [], patthana: [] },
      },
    });
    await loaded(env);
    const ops = frame(env);
    expect(calls(ops, 'fillText').map((a) => a[0]).filter((x) => x === 'hetu' || x === 'hetu ↔')).toEqual(['hetu']);
  });

  it('hovering a node highlights its edges (full colour, width 3, bold label, longer arrowhead), enlarges the node, adds glow and tooltip', async () => {
    const env = await laidOut();
    mouse(env, 'mousemove', 450, 150); // B
    expect(canvasOf(env).style.cursor).toBe('pointer');
    const ops = frame(env);
    const strokeStyles = sets(ops, 'strokeStyle');
    // A-B (touches B) highlighted, B-C highlighted, A-C not
    expect(strokeStyles[0]).toBe('#3a7ac2');
    expect(strokeStyles[1]).toBe('#4a8c50');
    expect(sets(ops, 'lineWidth').slice(0, 3)).toEqual([3, 3, 1.8]);
    expect(sets(ops, 'font').slice(0, 3)).toEqual(['bold 10px Georgia', 'bold 10px Georgia', '9px Georgia']);
    // highlighted uni arrow: length 16, full colour
    const lineTos = calls(ops, 'lineTo');
    const angle = Math.PI / 2;
    expect(lineTos[2]![0]).toBeCloseTo(450 - 16 * Math.cos(angle - 0.35), 9);
    expect(sets(ops, 'fillStyle')).toContain('#4a8c50');
    // glow + enlarged circle for B (cetasika): soft blue, r=30 then r=24
    const arcs = calls(ops, 'arc');
    expect(arcs).toContainEqual([450, 150, 30, 0, TWO_PI]);
    expect(arcs).toContainEqual([450, 150, 24, 0, TWO_PI]);
    expect(arcs).toContainEqual([150, 150, 18, 0, TWO_PI]);
    expect(sets(ops, 'fillStyle')).toContain('rgba(58,122,194,0.15)');
    // hovered label is full & bold and sits below the larger circle (y + 24 + 14)
    expect(calls(ops, 'fillText')).toContainEqual(['Contact', 450, 188]);
    expect(sets(ops, 'font')).toContain('bold 12px Georgia');
    // tooltip
    expect(calls(ops, 'roundRect')).toEqual([[468, 120, 160, 60, 4]]);
    const texts = calls(ops, 'fillText');
    expect(texts.slice(-3)).toEqual([
      ['Phassa', 476, 134],
      ['Group: cetasika', 476, 150],
      ['Khandha: sankhara', 476, 166],
    ]);
    expect(sets(ops, 'textAlign').slice(-1)).toEqual(['left']);
  });

  it('tooltip labels are localised by UI language; hovering an unknown group uses the grey fallback colours', async () => {
    const env = await laidOut({ uiLang: 'pt', trLang: 'pt' });
    mouse(env, 'mousemove', 450, 400); // C (group "weird")
    const ops = frame(env);
    expect(calls(ops, 'fillText').slice(-3)).toEqual([
      ['Rūpa', 476, 400 - 30 + 14],
      ['Grupo: weird', 476, 400 - 30 + 30],
      ['Khandha: rupa', 476, 400 - 30 + 46],
    ]);
    expect(sets(ops, 'fillStyle')).toContain('rgba(128,128,128,0.15)');
    expect(sets(ops, 'fillStyle')).toContain('#888');
  });

  it('node colours: citta orange, cetasika blue, unknown grey; circles get a white outline', async () => {
    const env = await laidOut();
    const ops = frame(env);
    const fills = sets(ops, 'fillStyle');
    expect(fills).toContain('#c96b32');
    expect(fills).toContain('#3a7ac2');
    expect(fills).toContain('#888');
    expect(sets(ops, 'strokeStyle').filter((s) => s === '#fff')).toHaveLength(3);
  });

  it('labels follow the translation language with fallback to the base label, and are truncated beyond 18 chars unless hovered', async () => {
    const raw = {
      nodes: [
        { id: 'A', label: 'Base A', labelPt: 'PT 18 chars exact!', labelEn: '', labelEs: 'ES nineteen chars!!', group: 'citta', subgroup: '', khandha: 'k', ayatana: '', dhatu: '' },
        { id: 'B', label: 'Base B', labelPt: '', labelEn: 'EN only', group: 'citta', subgroup: '', khandha: 'k', ayatana: '', dhatu: '' },
      ],
      edges: [],
      filters: { khandha: [], patthana: [] },
    };
    const labelsFor = async (lang: string) => {
      const env = await boot({ raw, trLang: lang });
      await loaded(env);
      return calls(frame(env), 'fillText').map((a) => a[0]);
    };
    expect('PT 18 chars exact!'.length).toBe(18);
    expect('ES nineteen chars!!'.length).toBe(19);
    expect(await labelsFor('pt')).toEqual(['PT 18 chars exact!', 'Base B']);
    expect(await labelsFor('es')).toEqual(['ES nineteen char…', 'Base B']);
    expect(await labelsFor('en')).toEqual(['Base A', 'EN only']);
    expect(await labelsFor('zz')).toEqual(['Base A', 'Base B']);
    // hovered truncated label is shown in full
    const env = await boot({ raw, trLang: 'es' });
    await loaded(env);
    settle(env);
    const cs = centers(frame(env));
    mouse(env, 'mousemove', cs[0]![0], cs[0]![1]);
    expect(calls(frame(env), 'fillText').map((a) => a[0])).toContain('ES nineteen chars!!');
  });

  it('label halo is sized from the measured text width and placed under the node', async () => {
    const env = await laidOut();
    const ops = frame(env);
    // node A label "Citta" (en label via translationLang=en -> labelEn "Consciousness" truncated? 13 chars -> full)
    const texts = calls(ops, 'fillText');
    expect(texts).toContainEqual(['Consciousness', 150, 150 + 18 + 14]);
    const rects = calls(ops, 'fillRect');
    const w = 'Consciousness'.length * 5;
    expect(rects).toContainEqual([150 - w / 2 - 2, 150 + 18 + 14 - 10, w + 4, 14]);
    expect(sets(ops, 'font')).toContain('10px Georgia');
  });

  it('zoom changes the draw transform; wheel is cancelled, zoom out/in steps are 0.9/1.1 and clamped to [0.3, 3]', async () => {
    const env = await laidOut();
    const canvas = canvasOf(env);
    const wheel = (dy: number) => {
      const ev = new WheelEvent('wheel', { deltaY: dy, cancelable: true });
      canvas.dispatchEvent(ev);
      return ev;
    };
    const scaleOf = () => {
      const s = calls(frame(env), 'scale');
      return s[0]![0] as number;
    };
    expect(wheel(100).defaultPrevented).toBe(true);
    expect(scaleOf()).toBeCloseTo(0.9, 12);
    wheel(-100);
    expect(scaleOf()).toBeCloseTo(0.99, 12);
    for (let i = 0; i < 60; i++) wheel(-1);
    expect(scaleOf()).toBe(3);
    for (let i = 0; i < 80; i++) wheel(1);
    expect(scaleOf()).toBeCloseTo(0.3, 12);
    // deltaY 0 counts as "zoom in"
    wheel(0);
    expect(scaleOf()).toBeCloseTo(0.33, 12);
  });
});

describe('graph.ts: mouse interaction', () => {
  async function ready(over: BootOpts = {}) {
    const env = await boot(over);
    await loaded(env);
    settle(env);
    const cs = centers(frame(env));
    return { env, cs };
  }

  it('hit test uses a strict 24px radius around node centres; cursor is pointer over a node and grab elsewhere', async () => {
    const { env, cs } = await ready();
    const [x, y] = cs[0]!;
    const c = canvasOf(env);
    mouse(env, 'mousemove', x + 23.9, y);
    expect(c.style.cursor).toBe('pointer');
    mouse(env, 'mousemove', x + 24, y);
    expect(c.style.cursor).toBe('grab');
    mouse(env, 'mousemove', x, y + 23.9);
    expect(c.style.cursor).toBe('pointer');
    mouse(env, 'mousemove', x, y - 24);
    expect(c.style.cursor).toBe('grab');
    // hover state is visible in the next frame (glow arc r=30)
    mouse(env, 'mousemove', x, y);
    expect(calls(frame(env), 'arc')).toContainEqual([x, y, 30, 0, TWO_PI]);
    mouse(env, 'mousemove', x + 100, y + 100);
    expect(calls(frame(env), 'arc').some((a) => a[2] === 30)).toBe(false);
  });

  it('pointer coordinates are relative to the canvas rect', async () => {
    const { env, cs } = await ready({ rect: { width: 600, height: 500, left: 30, top: 40 } });
    const [x, y] = cs[1]!;
    mouse(env, 'mousemove', x, y); // helper adds rect.left/top
    expect(canvasOf(env).style.cursor).toBe('pointer');
    canvasOf(env).dispatchEvent(new MouseEvent('mousemove', { clientX: x, clientY: y })); // raw, off by (30,40)
    expect(canvasOf(env).style.cursor).toBe('grab');
  });

  it('hit test honours zoom: screen coordinates are divided by the zoom factor', async () => {
    const { env, cs } = await ready();
    const [x, y] = cs[0]!;
    canvasOf(env).dispatchEvent(new WheelEvent('wheel', { deltaY: 100, cancelable: true })); // zoom 0.9
    mouse(env, 'mousemove', x * 0.9, y * 0.9);
    expect(canvasOf(env).style.cursor).toBe('pointer');
    mouse(env, 'mousemove', x, y); // unscaled coordinates now miss by > 24px in world space
    expect(canvasOf(env).style.cursor).toBe('grab');
  });

  it('mousedown on a node starts a drag (cursor grabbing); mousemove then moves it in world coordinates and zeroes its velocity; on empty space nothing happens', async () => {
    const { env, cs } = await ready();
    mouse(env, 'mousedown', 5, 5);
    expect(canvasOf(env).style.cursor).not.toBe('grabbing');
    mouse(env, 'mousemove', 5, 5);
    expect(centers(frame(env))).toEqual(cs); // nothing moved
    mouse(env, 'mousedown', cs[1]![0], cs[1]![1]);
    expect(canvasOf(env).style.cursor).toBe('grabbing');
    mouse(env, 'mousemove', 321, 123);
    // while dragging, cursor/hover are not recomputed
    expect(canvasOf(env).style.cursor).toBe('grabbing');
    expect(centers(frame(env))).toEqual([cs[0], [321, 123], cs[2]]);
  });

  it('dragging under zoom converts to world coordinates', async () => {
    const { env, cs } = await ready();
    canvasOf(env).dispatchEvent(new WheelEvent('wheel', { deltaY: -100, cancelable: true })); // zoom 1.1
    mouse(env, 'mousedown', cs[0]![0] * 1.1, cs[0]![1] * 1.1);
    mouse(env, 'mousemove', 220, 330);
    const moved = centers(frame(env))[0]!;
    expect(moved[0]).toBeCloseTo(200, 9);
    expect(moved[1]).toBeCloseTo(300, 9);
  });

  it('mouseup ends the drag and mouseleave clears hover and drag', async () => {
    const { env, cs } = await ready();
    mouse(env, 'mousedown', cs[0]![0], cs[0]![1]);
    mouse(env, 'mouseup', cs[0]![0], cs[0]![1]);
    mouse(env, 'mousemove', 100, 100); // no drag any more -> just hover logic
    settle(env, 60); // mouseup resumed 50 settling steps
    const after = centers(frame(env));
    expect(after[0]).not.toEqual([100, 100]);
    // mouseleave
    mouse(env, 'mousemove', after[0]![0], after[0]![1]);
    expect(calls(frame(env), 'arc').some((a) => a[2] === 30)).toBe(true);
    canvasOf(env).dispatchEvent(new MouseEvent('mouseleave'));
    expect(calls(frame(env), 'arc').some((a) => a[2] === 30)).toBe(false);
    // drag cleared by mouseleave
    mouse(env, 'mousedown', after[1]![0], after[1]![1]);
    canvasOf(env).dispatchEvent(new MouseEvent('mouseleave'));
    const before = centers(frame(env));
    mouse(env, 'mousemove', 77, 77);
    expect(centers(frame(env))).toEqual(before);
  });

  it('hidden nodes cannot be hovered or dragged', async () => {
    const { env, cs } = await ready();
    const sel = env.container.querySelectorAll<HTMLSelectElement>('select')[0]!;
    sel.value = 'rupa'; // only node C visible
    sel.dispatchEvent(new Event('change'));
    settle(env);
    const vis = centers(frame(env));
    expect(vis).toHaveLength(1);
    const [ax, ay] = cs[0]!;
    // A's old position is far from the only visible node unless coincidentally near
    const near = Math.hypot(vis[0]![0] - ax, vis[0]![1] - ay) < 24;
    expect(near).toBe(false);
    mouse(env, 'mousemove', ax, ay);
    expect(canvasOf(env).style.cursor).toBe('grab');
  });
});

describe('graph.ts: filters', () => {
  async function ready() {
    const env = await boot({ raw: RAW });
    await loaded(env);
    settle(env);
    const [k, p] = Array.from(env.container.querySelectorAll<HTMLSelectElement>('select'));
    return { env, k: k!, p: p! };
  }
  const edgeLabels = (ops: Op[]) => calls(ops, 'fillText').map((a) => a[0]).filter((t) => /sahajata|arammana|custom_edge/.test(t));
  const nodeLabels = (ops: Op[]) => calls(ops, 'fillText').map((a) => a[0]).filter((t) => ['Consciousness', 'Contact', 'Matter'].includes(t));

  it('khandha filter shows only matching nodes and edges between visible nodes, re-scatters visible nodes and restarts the simulation', async () => {
    const { env, k } = await ready();
    const before = env.raf.count;
    (Math.random as any).mockClear();
    k.value = 'sankhara';
    k.dispatchEvent(new Event('change'));
    expect(env.raf.count).toBe(before + 1);
    expect(env.cancelRaf).toHaveBeenCalled();
    expect(Math.random).toHaveBeenCalledTimes(2); // only the single visible node is re-scattered (x and y)
    const ops = frame(env);
    expect(nodeLabels(ops)).toEqual(['Contact']);
    expect(edgeLabels(ops)).toEqual([]);
    k.value = 'vinnana';
    k.dispatchEvent(new Event('change'));
    expect(nodeLabels(frame(env))).toEqual(['Consciousness']);
    k.value = 'all';
    (Math.random as any).mockClear();
    k.dispatchEvent(new Event('change'));
    expect(Math.random).toHaveBeenCalledTimes(6);
    const all = frame(env);
    expect(nodeLabels(all)).toEqual(['Consciousness', 'Contact', 'Matter']);
    expect(edgeLabels(all)).toEqual(['sahajata ↔', 'arammana', 'custom_edge']);
  });

  it('with two khandhas visible only their connecting edges remain', async () => {
    const { env, k } = await ready();
    k.value = 'rupa';
    k.dispatchEvent(new Event('change'));
    expect(nodeLabels(frame(env))).toEqual(['Matter']);
    expect(edgeLabels(frame(env))).toEqual([]);
  });

  it('paṭṭhāna filter keeps only edges of that type (and still only between visible nodes) without moving nodes', async () => {
    const { env, p, k } = await ready();
    (Math.random as any).mockClear();
    p.value = 'arammana';
    p.dispatchEvent(new Event('change'));
    expect(Math.random).not.toHaveBeenCalled();
    expect(edgeLabels(frame(env))).toEqual(['arammana']);
    expect(nodeLabels(frame(env))).toEqual(['Consciousness', 'Contact', 'Matter']);
    p.value = 'sahajata';
    p.dispatchEvent(new Event('change'));
    expect(edgeLabels(frame(env))).toEqual(['sahajata ↔']);
    // combined: khandha hides node B, so even a matching edge type disappears
    k.value = 'vinnana';
    k.dispatchEvent(new Event('change'));
    expect(edgeLabels(frame(env))).toEqual([]);
    p.value = 'all';
    p.dispatchEvent(new Event('change'));
    expect(edgeLabels(frame(env))).toEqual([]);
    k.value = 'all';
    k.dispatchEvent(new Event('change'));
    expect(edgeLabels(frame(env))).toEqual(['sahajata ↔', 'arammana', 'custom_edge']);
  });

  it('paṭṭhāna filter restarts the simulation (50-step settle is not enough: full 400 again)', async () => {
    const { env, p } = await ready();
    const before = env.raf.count;
    p.value = 'hetu';
    p.dispatchEvent(new Event('change'));
    expect(env.raf.count).toBe(before + 1);
    expect(edgeLabels(frame(env))).toEqual([]);
  });
});

describe('graph.ts: pointer events before data is available', () => {
  it('hover/press on the canvas while the dataset is still loading is ignored (cursor falls back to grab, nothing is dragged)', async () => {
    let release!: () => void;
    const gate = new Promise<void>((r) => (release = r));
    const env = await boot({
      fetchImpl: async () => {
        await gate;
        return { ok: true, status: 200, json: async () => RAW };
      },
    });
    env.initGraphPanel(env.container);
    mouse(env, 'mousemove', 300, 250);
    expect(canvasOf(env).style.cursor).toBe('grab');
    mouse(env, 'mousedown', 300, 250);
    expect(canvasOf(env).style.cursor).toBe('grab');
    mouse(env, 'mousemove', 310, 260);
    expect(canvasOf(env).style.cursor).toBe('grab');
    release();
    await vi.waitFor(() => expect(env.raf.count).toBe(1));
  });
});

describe('graph.ts: known defect (documented with it.fails)', () => {
  // graph.ts:239/252/262 build `edgeColor + "66"` / `+ "88"` for every edge type, but DEFAULT_EDGE_COLOR is
  // "rgba(100,80,60,0.5)" so unknown edge types get the invalid CSS colour "rgba(100,80,60,0.5)66";
  // canvas silently ignores it and keeps the previous strokeStyle/fillStyle.
  it.fails('every colour assigned while drawing an edge of unknown type is a valid CSS colour', async () => {
    const env = await boot({
      raw: {
        nodes: RAW.nodes.slice(0, 2),
        edges: [{ from: 'A', to: 'B', type: 'unknown_type', label: '', labelPt: '', dir: 'uni' }],
        filters: { khandha: [], patthana: [] },
      },
    });
    await loaded(env);
    const ops = frame(env);
    const edgeStroke = sets(ops, 'strokeStyle')[0] as string;
    const probe = document.createElement('div').style;
    probe.color = edgeStroke;
    expect(probe.color).not.toBe('');
  });
});
