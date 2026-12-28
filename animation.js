// animation.js - Petites animations des techniques marquées
// Deux personnages articulés dessinés en SVG : aucune image, aucune dépendance.
// yuko : coup de poing / waza-ari : coup de pied au corps / ippon : coup de pied à la tête
'use strict';

const TechniqueAnimation = (() => {
  const NS = 'http://www.w3.org/2000/svg';
  const FLOOR = 275;
  const DURATION = 2600; // ms
  const LENGTH = { leg: 48, torso: 58, arm: 28, neck: 20 };
  const COLORS = { aka: '#ff4040', ao: '#3d8bff' };

  // Angles en degrés : 0 = vers le bas, 90 = vers l'adversaire, 180 = vers le haut.
  // front / back : bras et jambe avant / arrière, [segment haut, segment bas]
  const pose = (x, lean, armFront, armBack, legFront, legBack) =>
    ({ x, v: [lean, ...armFront, ...armBack, ...legFront, ...legBack] });

  const GUARD = pose(105, 4, [45, 115], [15, 105], [35, 4], [-35, -20]);
  const TARGET = pose(260, 4, [45, 115], [15, 105], [35, 4], [-35, -20]); // adversaire (en miroir)

  const MOVES = {
    y: {
      name: 'YUKO +1',
      ready: pose(135, 6, [60, 100], [-45, 70], [42, 4], [-40, -28]),
      strike: pose(178, 14, [-35, 70], [86, 90], [52, 2], [-52, -50]),
      hit: pose(282, -16, [35, 80], [5, 70], [28, 0], [-42, -28]),
      impact: [250, 124]
    },
    w: {
      name: 'WAZA-ARI +2',
      ready: pose(145, -8, [50, 115], [20, 110], [6, -4], [88, -15]),
      strike: pose(158, -28, [40, 100], [-30, 40], [-4, -8], [98, 101]),
      hit: pose(284, 24, [40, 60], [30, 70], [30, 0], [-40, -26]),
      impact: [256, 162]
    },
    i: {
      name: 'IPPON +3',
      ready: pose(160, -14, [50, 115], [20, 110], [6, -4], [112, 5]),
      strike: pose(180, -46, [30, 80], [-40, 10], [-4, -8], [130, 138]),
      hit: pose(288, -32, [70, 95], [40, 60], [24, -4], [-46, -30]),
      impact: [256, 108]
    }
  };

  const svg = (tag, attributes, parent) => {
    const el = document.createElementNS(NS, tag);
    for (const [name, value] of Object.entries(attributes)) el.setAttribute(name, value);
    if (parent) parent.append(el);
    return el;
  };

  const move = ([x, y], angle, length) => {
    const a = angle * Math.PI / 180;
    return [x + Math.sin(a) * length, y + Math.cos(a) * length];
  };

  function createFighter(parent, color) {
    const g = svg('g', { 'stroke-linecap': 'round', 'stroke-linejoin': 'round', fill: 'none' }, parent);
    const line = (stroke, width) => svg('polyline', { stroke, 'stroke-width': width }, g);
    const limb = (shade, width) => ({ sleeve: line(shade, width), end: line(color, width - 1) });
    const parts = {
      armBack: limb('#c3cbd8', 13),
      legBack: limb('#c3cbd8', 17),
      torso: line('#ffffff', 27),
      legFront: limb('#ffffff', 17),
      belt: line(color, 7),
      hair: svg('circle', { r: 14, fill: '#6b4630' }, g),
      face: svg('circle', { r: 12, fill: '#e3b088' }, g),
      armFront: limb('#ffffff', 13)
    };

    return function draw({ x, v }) {
      const [lean, a1, a2, b1, b2, l1, l2, m1, m2] = v;
      const reach = (p, q) => move(move([0, 0], p, LENGTH.leg), q, LENGTH.leg)[1];
      // Le pied le plus bas touche toujours le sol
      const hip = [x, FLOOR - Math.max(reach(l1, l2), reach(m1, m2))];
      const chest = move(hip, 180 - lean, LENGTH.torso);
      const head = move(chest, 180 - lean * 0.8, LENGTH.neck + 8);
      const set = (el, points) => el.setAttribute('points', points.map(p => p.join()).join(' '));
      const setLimb = (part, from, p, q, length, foot) => {
        const middle = move(from, p, length);
        const end = move(middle, q, length);
        set(part.sleeve, [from, middle, end]);
        set(part.end, [end, foot ? move(end, q + 80, 9) : move(end, q, 5)]);
      };
      setLimb(parts.armBack, chest, b1, b2, LENGTH.arm);
      setLimb(parts.legBack, hip, m1, m2, LENGTH.leg, true);
      setLimb(parts.legFront, hip, l1, l2, LENGTH.leg, true);
      setLimb(parts.armFront, chest, a1, a2, LENGTH.arm);
      set(parts.torso, [chest, hip]);
      set(parts.belt, [[hip[0] - 11, hip[1] - 6], [hip[0] + 11, hip[1] - 6]]);
      const place = (el, dx, dy) => { el.setAttribute('cx', head[0] + dx); el.setAttribute('cy', head[1] + dy); };
      place(parts.hair, -2, -2);
      place(parts.face, 2, 1);
    };
  }

  const ease = t => t * t * (3 - 2 * t);

  // frames : [[temps, pose], ...]
  function poseAt(frames, t) {
    const next = frames.findIndex(([time]) => time > t);
    if (next < 0) return frames[frames.length - 1][1];
    if (next === 0) return frames[0][1];
    const [t0, a] = frames[next - 1];
    const [t1, b] = frames[next];
    const k = ease((t - t0) / (t1 - t0));
    const mix = (p, q) => p + (q - p) * k;
    return { x: mix(a.x, b.x), v: a.v.map((angle, i) => mix(angle, b.v[i])) };
  }

  let frame = 0;

  function stop(container) {
    cancelAnimationFrame(frame);
    container.replaceChildren();
  }

  // side : camp qui marque ; onRight : ce camp est à droite de l'écran
  function play(container, { side, type, onRight }) {
    stop(container);
    const technique = MOVES[type];
    const root = svg('svg', { viewBox: '0 0 400 290', role: 'img', 'aria-label': technique.name }, container);
    svg('text', { x: 200, y: 34, 'text-anchor': 'middle', class: 'fx-name' }, root).textContent = technique.name;
    const scene = svg('g', onRight ? { transform: 'translate(400 0) scale(-1 1)' } : {}, root);
    svg('line', { x1: 40, x2: 360, y1: 284, y2: 284, stroke: '#ffffff40', 'stroke-width': 3 }, scene);
    // L'adversaire regarde dans l'autre sens : même dessin, en miroir autour de x = 260
    const mirrored = svg('g', { transform: 'translate(520 0) scale(-1 1)' }, scene);
    const drawTarget = createFighter(mirrored, COLORS[side === 'aka' ? 'ao' : 'aka']);
    const drawAttacker = createFighter(scene, COLORS[side]);
    const flash = svg('path', {
      d: 'M0-30 7-9 28-12 11 3 20 24 0 12-20 24-11 3-28-12-7-9Z', fill: '#ffd23f'
    }, scene);

    const attacker = [[0, GUARD], [250, GUARD], [600, technique.ready], [760, technique.strike],
      [1500, technique.strike], [1800, technique.ready], [2200, GUARD]];
    // x est inversé dans le repère en miroir : reculer, c'est diminuer x
    const hit = { x: 520 - technique.hit.x, v: technique.hit.v };
    const target = [[0, TARGET], [730, TARGET], [900, hit], [1500, hit], [2100, TARGET]];

    const draw = t => {
      drawAttacker(poseAt(attacker, t));
      drawTarget(poseAt(target, t));
      const size = t < 740 || t > 1150 ? 0 : Math.sin((t - 740) / 410 * Math.PI) * 1.1;
      flash.setAttribute('transform', `translate(${technique.impact}) scale(${size})`);
      root.style.opacity = Math.min(1, t / 150, (DURATION - t) / 300);
    };

    const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
    const start = performance.now();
    const step = now => {
      const t = Math.max(0, now - start);
      if (t >= DURATION) return stop(container);
      draw(still ? 1000 : t);
      frame = requestAnimationFrame(step);
    };
    draw(still ? 1000 : 0);
    frame = requestAnimationFrame(step);
  }

  return { play, stop };
})();
