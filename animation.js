// animation.js - Animations des techniques marquées
// Deux combattants en karategi, dessinés en SVG et animés par leurs articulations :
// aucune image, aucune dépendance.
// yuko : gyaku-tsuki / waza-ari : mawashi-geri chudan / ippon : mawashi-geri jodan
'use strict';

const TechniqueAnimation = (() => {
  const NS = 'http://www.w3.org/2000/svg';
  const DURATION = 3000; // ms
  const HIT = 860;       // instant de l'impact, ms
  const FLOOR = 262;     // hauteur des chevilles au sol
  const CENTER = 200;
  const L = { thigh: 46, shin: 44, torso: 54, upperArm: 27, forearm: 25 };
  const KIT = {
    aka: { main: '#d81e26', dark: '#97101a' },
    ao: { main: '#1763d6', dark: '#0c3f94' }
  };
  const SKIN = '#d9a27c';
  const SKIN_DARK = '#b57f5c';
  const OUTLINE = '#7d899b';

  // ---------- Postures ----------
  // Angles en degrés : 0 = vers le bas, 90 = vers l'adversaire, 180 = vers le haut.
  // Bras et jambes : [segment haut, segment bas]. x : position du bassin.
  const pose = (x, lean, head, armFront, armBack, legFront, legBack) =>
    [x, lean, head, ...armFront, ...armBack, ...legFront, ...legBack];

  const guard = x => pose(x, 6, 2, [38, 112], [22, 122], [34, -4], [-30, -34]);

  const MOVES = {
    y: {
      name: 'YUKO', points: '+1', limb: 'hand',
      attack: [
        [520, pose(118, 8, 2, [44, 104], [-28, 84], [40, 0], [-34, -36])],
        [700, pose(148, 14, 4, [58, 96], [-46, 74], [58, 2], [-40, -44])],
        [HIT, pose(171, 20, 6, [-38, 78], [86, 89], [62, 0], [-42, -50])],
        [1350, pose(171, 20, 6, [-38, 78], [86, 89], [62, 0], [-42, -50])],
        [1650, pose(150, 10, 3, [30, 108], [-10, 100], [46, -2], [-40, -42])]
      ],
      hurt: pose(138, -14, 10, [44, 92], [20, 88], [34, -16], [-30, -28])
    },
    w: {
      name: 'WAZA-ARI', points: '+2', limb: 'foot',
      attack: [
        [480, pose(122, 2, 2, [44, 114], [20, 118], [26, -8], [10, -50])],
        [700, pose(150, -12, -4, [40, 118], [16, 112], [4, -6], [84, -38])],
        [HIT, pose(168, -30, -14, [34, 104], [-34, 10], [-4, -9], [96, 99])],
        [1280, pose(168, -30, -14, [34, 104], [-34, 10], [-4, -9], [96, 99])],
        [1500, pose(158, -14, -6, [40, 116], [10, 104], [2, -8], [82, -30])]
      ],
      hurt: pose(134, 24, 26, [30, 74], [22, 80], [38, -14], [-30, -30])
    },
    i: {
      name: 'IPPON', points: '+3', limb: 'foot',
      attack: [
        [480, pose(128, 2, 2, [44, 114], [20, 118], [26, -8], [12, -50])],
        [700, pose(168, -22, -8, [40, 118], [10, 104], [2, -7], [112, -18])],
        [HIT, pose(188, -50, -26, [22, 92], [-44, -8], [-5, -10], [129, 134])],
        [1320, pose(188, -50, -26, [22, 92], [-44, -8], [-5, -10], [129, 134])],
        [1540, pose(176, -24, -10, [38, 114], [8, 100], [2, -8], [108, -14])]
      ],
      hurt: pose(130, -24, -36, [58, 78], [34, 66], [40, -20], [-34, -30])
    }
  };

  // ---------- Géométrie ----------
  const rad = a => a * Math.PI / 180;
  const move = ([x, y], angle, length) => [x + Math.sin(rad(angle)) * length, y + Math.cos(rad(angle)) * length];
  // Décalage perpendiculaire à un segment d'angle donné, positif vers l'avant
  const side = ([x, y], angle, width) => [x + Math.cos(rad(angle)) * width, y - Math.sin(rad(angle)) * width];
  const lerp = (a, b, k) => a + (b - a) * k;
  const clamp = (v, min, max) => Math.min(max, Math.max(min, v));
  const mid = (p, q, k) => [lerp(p[0], q[0], k), lerp(p[1], q[1], k)];
  const P = ([x, y]) => `${x.toFixed(1)} ${y.toFixed(1)}`;
  const polygon = points => `M${points.map(P).join('L')}Z`;

  function skeleton([x, lean, tilt, a1, a2, b1, b2, l1, l2, m1, m2], lift = 0) {
    const leg = (p, q) => Math.cos(rad(p)) * L.thigh + Math.cos(rad(q)) * L.shin;
    // Le pied le plus bas repose toujours sur le tatami
    const hip = [x, FLOOR - Math.max(leg(l1, l2), leg(m1, m2)) - lift];
    const up = 180 - lean;
    const chest = move(hip, up, L.torso);
    const limb = (from, p, q, s1, s2) => {
      const joint = move(from, p, s1);
      return { from, joint, end: move(joint, q, s2), p, q };
    };
    const shoulder = move(hip, up, L.torso - 7);
    return {
      hip, up, chest, tilt,
      armFront: limb(side(shoulder, up, -5), a1, a2, L.upperArm, L.forearm),
      armBack: limb(side(shoulder, up, 3), b1, b2, L.upperArm, L.forearm),
      legFront: limb(side(hip, 0, 3), l1, l2, L.thigh, L.shin),
      legBack: limb(side(hip, 0, -3), m1, m2, L.thigh, L.shin)
    };
  }

  // Segment de tissu, plus ou moins évasé
  const tube = (from, to, angle, w1, w2) =>
    polygon([side(from, angle, w1), side(to, angle, w2), side(to, angle, -w2), side(from, angle, -w1)]);
  // Cercle tracé dans le même sens que tube(), pour que les formes fusionnent
  const disc = ([x, y], r) => `M${P([x - r, y])}A${r} ${r} 0 1 1 ${P([x + r, y])}A${r} ${r} 0 1 1 ${P([x - r, y])}Z`;

  // ---------- Dessin ----------
  const svg = (tag, attributes, parent) => {
    const el = document.createElementNS(NS, tag);
    for (const [name, value] of Object.entries(attributes)) el.setAttribute(name, value);
    if (parent) parent.append(el);
    return el;
  };

  function createFighter(parent, kit) {
    const shadow = svg('ellipse', { cy: FLOOR + 10, rx: 50, ry: 5, fill: '#000', opacity: 0.35 }, parent);
    const g = svg('g', { 'stroke-linecap': 'round', 'stroke-linejoin': 'round' }, parent);
    const path = (fill, extra = {}) => svg('path', { fill, ...extra }, g);
    const stroke = (color, width) => path('none', { stroke: color, 'stroke-width': width });
    const set = (el, d) => el.setAttribute('d', d);
    // Tissu : contour, matière, ombre puis plis
    const cloth = fill => {
      const layers = [path(OUTLINE, { stroke: OUTLINE, 'stroke-width': 2 }), path(fill)];
      const shade = path('#5b6b85', { opacity: 0.2 });
      const folds = stroke('#8d99ab', 1);
      return (d, shadeD, foldsD) => {
        layers.forEach(el => set(el, d));
        set(shade, shadeD);
        set(folds, foldsD);
      };
    };

    const createArm = fill => {
      const skin = path(SKIN, { stroke: SKIN_DARK, 'stroke-width': 0.8 });
      const glove = path(kit.main, { stroke: kit.dark, 'stroke-width': 1.2 });
      const strap = stroke(kit.dark, 2.4);
      const sleeve = cloth(fill);
      return ({ from, joint, end, p, q }) => {
        const cuff = mid(joint, end, 0.62);
        set(skin, tube(cuff, end, q, 4.2, 3.6));
        const wrist = move(end, q, -3);
        const knuckles = move(end, q, 9);
        set(glove, `M${P(side(wrist, q, 4.6))}Q${P(side(end, q, 7.4))} ${P(side(knuckles, q, 5.4))}` +
          `Q${P(move(knuckles, q, 3.5))} ${P(side(knuckles, q, -4.6))}Q${P(side(end, q, -6.4))} ${P(side(wrist, q, -4.6))}Z`);
        set(strap, `M${P(side(wrist, q, 4.4))}L${P(side(wrist, q, -4.4))}`);
        sleeve(
          tube(from, joint, p, 9.5, 8.2) + disc(from, 9.5) + disc(joint, 8.2) + tube(joint, cuff, q, 8.2, 9.6),
          polygon([side(from, p, -3), side(joint, p, -2.5), side(joint, p, -8.2), side(from, p, -9.5)]) +
            polygon([side(joint, q, -2.5), side(cuff, q, -3), side(cuff, q, -9.6), side(joint, q, -8.2)]),
          `M${P(side(joint, p, 6))}L${P(side(mid(from, joint, 0.72), p, -1))}` +
            `M${P(side(joint, q, 5))}L${P(side(mid(joint, cuff, 0.5), q, -3))}`
        );
      };
    };

    const createLeg = fill => {
      const guard = path(kit.main, { stroke: kit.dark, 'stroke-width': 1.2 });
      const foot = path(kit.main, { stroke: kit.dark, 'stroke-width': 1.2 });
      const toes = path(SKIN, { stroke: SKIN_DARK, 'stroke-width': 0.8 });
      const trousers = cloth(fill);
      return ({ from, joint, end, p, q }) => {
        const cuff = mid(joint, end, 0.76);
        set(guard, tube(cuff, end, q, 6, 4.8) + disc(end, 4.8));
        // Pied à plat au sol, tendu dans l'axe du tibia en l'air
        const airborne = clamp((FLOOR - end[1]) / 36, 0, 1);
        const f = lerp(90, q + 22, airborne);
        const heel = move(end, f, -7);
        const ball = move(end, f, 13);
        const tip = move(end, f, 20);
        // Côté semelle : normale opposée au tibia
        set(toes, `M${P(side(ball, f, 1))}Q${P(side(tip, f, -1))} ${P(side(tip, f, -5))}Q${P(side(tip, f, -7.5))} ${P(side(ball, f, -7.5))}Z`);
        set(foot, `M${P(side(end, f, 4.5))}Q${P(side(ball, f, 3))} ${P(side(ball, f, -1))}L${P(side(ball, f, -7.5))}` +
          `L${P(side(heel, f, -7.5))}Q${P(side(move(heel, f, -3), f, -2))} ${P(side(heel, f, 3))}Z`);
        trousers(
          tube(from, joint, p, 13, 11) + disc(from, 13) + disc(joint, 11) + tube(joint, cuff, q, 11, 11.8),
          polygon([side(from, p, -4), side(joint, p, -3), side(joint, p, -11), side(from, p, -13)]) +
            polygon([side(joint, q, -3), side(cuff, q, -3.5), side(cuff, q, -11.8), side(joint, q, -11)]),
          `M${P(side(joint, p, 8))}Q${P(side(mid(from, joint, 0.85), p, 0))} ${P(side(mid(from, joint, 0.62), p, -5))}` +
            `M${P(side(mid(joint, cuff, 0.1), q, 8))}L${P(side(mid(joint, cuff, 0.42), q, -4))}` +
            `M${P(side(mid(joint, cuff, 0.62), q, 7))}L${P(side(mid(joint, cuff, 0.85), q, 0))}`
        );
      };
    };

    // De l'arrière vers l'avant
    const armBack = createArm('#dfe4ec');
    const legBack = createLeg('#dfe4ec');
    const legFront = createLeg('#fbfcfe');
    const neck = path(SKIN, { stroke: SKIN_DARK, 'stroke-width': 0.8 });
    const skirt = cloth('#fbfcfe');
    const jacket = cloth('#fbfcfe');
    const opening = path(SKIN);
    const lapelEdge = stroke(OUTLINE, 5.6);
    const lapel = stroke('#eef1f6', 3.8);
    const tails = stroke(kit.main, 4);
    const belt = path(kit.main, { stroke: kit.dark, 'stroke-width': 1 });
    const knot = path(kit.dark);
    const head = svg('g', {}, g);
    const part = (d, attributes) => svg('path', { d, ...attributes }, head);
    part('M-9 2C-10-8-4-13 2-13C8-13 10.5-8 10.5-3.5L13 1L10.8 2.4L11 5.5C11 9.5 8 12.5 4.5 12.5C0 12.5-5 10-7 6Z',
      { fill: SKIN, stroke: SKIN_DARK, 'stroke-width': 0.8 });
    part('M-8.5 7C-13.5-3-10-15.5 1.5-16C9-16 12.5-11.5 11-7C7-9.5 4-8.5 2.5-4.5L1-0.5L-1.5-2L-4 1.5L-4.5 7Z', { fill: '#3a2a24', stroke: '#8a7468', 'stroke-width': 0.8 });
    part('M-3.2 1.5A2.4 2.8 0 1 1 0.6 3.6', { fill: SKIN, stroke: SKIN_DARK, 'stroke-width': 0.9 });
    part('M5.5-4.2L9.8-3.8', { stroke: '#241a17', 'stroke-width': 1.3, fill: 'none' });
    part('M7.6-1.3L9.4-1.2', { stroke: '#241a17', 'stroke-width': 1.9, fill: 'none' });
    part('M7.4 7.2L10.2 6.9', { stroke: '#8a4f3b', 'stroke-width': 1.1, fill: 'none' });
    const armFront = createArm('#fbfcfe');

    return function draw(s, swing) {
      // Repère du buste : u vers l'avant, v vers le haut depuis le bassin
      const T = (u, v) => side(move(s.hip, s.up, v), s.up, -u);
      shadow.setAttribute('cx', (s.hip[0] + s.legFront.end[0] + s.legBack.end[0]) / 3);
      armBack(s.armBack);
      legBack(s.legBack);
      legFront(s.legFront);
      armFront(s.armFront);

      // Pans de la veste, qui suivent les cuisses
      const front = clamp(Math.max(s.legFront.p, s.legBack.p), 0, 62);
      const back = clamp(Math.min(s.legFront.p, s.legBack.p), -40, 0);
      const hemFront = side(move(s.hip, front, 21), front, 13);
      const hemBack = side(move(s.hip, back, 21), back, -13);
      const slit = move(s.hip, (front + back) / 2, 17);
      skirt(polygon([T(-13, 9), T(13, 9), hemFront, slit, hemBack]),
        polygon([T(-13, 9), T(-5, 9), mid(hemBack, slit, 0.45), hemBack]),
        `M${P(T(3, 6))}L${P(slit)}`);

      jacket(
        `M${P(T(-13, 7))}Q${P(T(-17, 32))} ${P(T(-14, 47))}Q${P(T(-11, 55))} ${P(T(-4, 56))}L${P(T(6, 55))}` +
          `Q${P(T(14, 52))} ${P(T(15.5, 42))}Q${P(T(17, 28))} ${P(T(13, 7))}Z`,
        polygon([T(-13, 8), T(-15.5, 30), T(-13, 48), T(-7, 46), T(-8, 28), T(-5, 8)]),
        `M${P(T(-11, 14))}L${P(T(-3, 22))}M${P(T(11, 13))}L${P(T(5, 21))}M${P(T(-12, 40))}L${P(T(-6, 34))}`
      );
      set(neck, tube(move(s.chest, s.up, -4), move(s.chest, s.up, 8), s.up, 5.2, 4.8));
      set(opening, polygon([T(-2, 55), T(9, 54), T(8.5, 36)]));
      const collar = `M${P(T(11, 53))}Q${P(T(12, 42))} ${P(T(6.5, 30))}M${P(T(-3, 56))}Q${P(T(3, 38))} ${P(T(12, 14))}`;
      set(lapelEdge, collar);
      set(lapel, collar);

      // Ceinture nouée, dont les extrémités flottent
      set(belt, `M${P(T(-14, 12.5))}Q${P(T(0, 9))} ${P(T(14, 11.5))}L${P(T(14, 5.5))}Q${P(T(0, 3))} ${P(T(-14, 6.5))}Z`);
      const k = T(8, 7.5);
      set(knot, disc(k, 3.8));
      set(tails, `M${P(k)}Q${P(move(k, 4 + swing * 0.5, 10))} ${P(move(k, 12 + swing, 21))}` +
        `M${P(k)}Q${P(move(k, -12 + swing * 0.5, 9))} ${P(move(k, -14 + swing, 18))}`);

      const [hx, hy] = move(s.chest, s.up, 18);
      head.setAttribute('transform', `translate(${hx.toFixed(1)} ${hy.toFixed(1)}) rotate(${s.tilt.toFixed(1)})`);
    };
  }

  // ---------- Mouvement ----------
  const smooth = t => t * t * (3 - 2 * t);
  const snap = t => t * t * t; // accélération jusqu'à l'impact

  function poseAt(frames, t) {
    const next = frames.findIndex(([time]) => time > t);
    if (next < 0) return frames[frames.length - 1][1];
    if (next === 0) return frames[0][1];
    const [t0, a] = frames[next - 1];
    const [t1, b] = frames[next];
    const k = (t1 === HIT ? snap : smooth)((t - t0) / (t1 - t0));
    return a.map((value, i) => lerp(value, b[i], k));
  }

  // Petits sautillements de la garde
  const bounce = t => Math.abs(Math.sin(t / 150)) * 3.5 * clamp(1 - (t - 250) / 150, 0, 1)
    + Math.abs(Math.sin((t - 2100) / 150)) * 3.5 * clamp((t - 2100) / 150, 0, 1);

  function drawTatami(parent) {
    const top = FLOOR + 2;
    const bottom = FLOOR + 20;
    svg('path', { d: `M52 ${top}H348L372 ${bottom}H28Z`, fill: '#2f6f9f' }, parent);
    svg('path', { d: `M28 ${bottom}H372V${bottom + 4}H28Z`, fill: '#1d4a6e' }, parent);
    svg('path', { d: `M126 ${top}L114 ${bottom}M200 ${top}V${bottom}M274 ${top}L286 ${bottom}`, stroke: '#1d4a6e', 'stroke-width': 1.2 }, parent);
  }

  // Construit la scène et renvoie la fonction qui la dessine à l'instant t
  function build(container, { side: scorer, type, onRight }) {
    const technique = MOVES[type];
    const root = svg('svg', { viewBox: '20 42 360 246', role: 'img', 'aria-label': `${technique.name} ${technique.points}` }, container);
    const title = svg('text', { x: CENTER, y: 73, 'text-anchor': 'middle', class: 'fx-name' }, root);
    title.textContent = `${technique.name} ${technique.points}`;

    const scene = svg('g', onRight ? { transform: `translate(${CENTER * 2} 0) scale(-1 1)` } : {}, root);
    drawTatami(scene);
    const opponent = svg('g', { transform: `translate(${CENTER * 2} 0) scale(-1 1)` }, scene);
    const drawOpponent = createFighter(opponent, KIT[scorer === 'aka' ? 'ao' : 'aka']);
    const trail = svg('path', { fill: '#fff' }, scene);
    const drawAttacker = createFighter(scene, KIT[scorer]);
    const impact = svg('g', { fill: 'none', stroke: '#ffd23f', 'stroke-linecap': 'round' }, scene);
    const ring = svg('circle', { r: 10, 'stroke-width': 2.5 }, impact);
    const rays = svg('path', { d: 'M0-15V-24M13-8L21-13M13 8L21 13M0 15V24M-13 8L-21 13M-13-8L-21-13', 'stroke-width': 3 }, impact);

    const attack = [[0, guard(108)], [260, guard(108)], ...technique.attack, [2050, guard(112)]];
    const defence = [[0, guard(118)], [HIT - 20, guard(122)], [HIT + 150, technique.hurt], [1450, technique.hurt], [2050, guard(118)]];

    // Extrémité qui frappe : gant ou cou-de-pied
    const striking = t => {
      const s = skeleton(poseAt(attack, t), bounce(t));
      return technique.limb === 'hand' ? move(s.armBack.end, s.armBack.q, 9) : move(s.legBack.end, s.legBack.q, 10);
    };
    const [ix, iy] = striking(HIT);

    return t => {
      const a = poseAt(attack, t);
      const o = poseAt(defence, t);
      // Les bouts de ceinture réagissent avec un léger retard
      const swing = (frames, now) => clamp((poseAt(frames, t - 90)[0] - now[0]) * 2.2, -55, 55);
      drawAttacker(skeleton(a, bounce(t)), swing(attack, a));
      drawOpponent(skeleton(o, bounce(t + 70)), swing(defence, o));

      // Traînée derrière la frappe
      if (t > 700 && t < HIT + 160) {
        const upper = [];
        const lower = [];
        for (let i = 0; i <= 10; i++) {
          const [x, y] = striking(clamp(t - i * 11, 700, HIT));
          const w = 5.5 * (1 - i / 10);
          upper.push([x, y - w]);
          lower.unshift([x, y + w]);
        }
        trail.setAttribute('d', polygon([...upper, ...lower]));
        trail.setAttribute('opacity', 0.45 * clamp((HIT + 160 - t) / 160, 0, 1));
      } else {
        trail.setAttribute('opacity', 0);
      }

      const k = (t - HIT) / 340;
      const visible = k >= 0 && k <= 1;
      impact.setAttribute('opacity', visible ? 1 - k * k : 0);
      if (visible) {
        impact.setAttribute('transform', `translate(${ix} ${iy})`);
        ring.setAttribute('r', 5 + k * 17);
        rays.setAttribute('transform', `scale(${0.5 + k * 0.7})`);
      }
      root.style.opacity = clamp(Math.min(t / 150, (DURATION - t) / 300), 0, 1);
    };
  }

  let frame = 0;

  function stop(container) {
    cancelAnimationFrame(frame);
    container.replaceChildren();
  }

  // side : camp qui marque ; onRight : ce camp est à droite de l'écran
  function play(container, event) {
    stop(container);
    const draw = build(container, event);
    // Image fixe si l'ordinateur est réglé pour réduire les animations
    const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
    const start = performance.now();
    const step = now => {
      const t = Math.max(0, now - start);
      if (t >= DURATION) return stop(container);
      draw(still ? 1200 : t);
      frame = requestAnimationFrame(step);
    };
    draw(still ? 1200 : 0);
    frame = requestAnimationFrame(step);
  }

  return { play, stop, build };
})();
