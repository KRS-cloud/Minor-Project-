/* EduPath AI 3D scenes: marks (goat) and prediction (bear).
   Each scene gets the kit (k) and the small JSON from the page (data). It returns:
   chars = characters, tags = labels that follow an object, picks = objects you can click,
   fit = [half width, half height, look height], update = every frame, act = something happened on the page. */
(function () {
  "use strict";
  const S = window.EP.scenes;

  /* Marks: each cliff is a semester. Its height is the SGPA, measured from zero */
  S.marks = (k, data) => {
    const { root, C, put, group, cyl } = k,
      v = (data.items || []).map((o) => o.sgpa),
      n = v.length,
      wide = Math.min(1, 4 / Math.max(1, n)),
      gap = 2.3 * wide,
      H = 0.34,
      color = [C.sage, C.leaf, C.sage, C.leaf];
    const cliffs = v.map((s, i) => {
      const h = Math.max(0.15, s * H),
        g = group(root, (i - (n - 1) / 2) * gap, 0, i % 2 ? 0.1 : 0.35);
      g.scale.set(wide, 1, wide);
      put(g, cyl(1.02, 1.16, h, 8), k.flat(color[i % 4]), [0, h / 2, 0], [0, 0.4 + i, 0]);
      put(g, cyl(1.08, 1.02, 0.2, 8), k.flat(C.white), [0, h - 0.05, 0], [0, 0.4 + i, 0]);
      for (let j = 1; j < 4; j++)
        put(
          g,
          new k.T.IcosahedronGeometry(0.16 + k.hash(i, j) * 0.16, 0),
          k.flat(j % 2 ? C.mid : C.mist),
          [Math.cos(j * 2 + i) * 1.15, 0.08, Math.abs(Math.sin(j * 2 + i)) * 1.1],
        );
      g.h = h + 0.05;
      return g;
    });
    const band = put(
      root,
      k.ring(1.08, 0.085),
      k.glow(C.hot, 0.35),
      [0, 0, 0],
      [Math.PI / 2, 0, 0],
    );
    const first = cliffs[n - 1],
      goat = k.character(
        root,
        "goat",
        first ? [first.position.x, first.h, first.position.z] : [0, 0, 0.5],
        first ? 0.72 : 1.05,
      );
    let on = n - 1;
    band.visible = n > 0;
    band.scale.setScalar(wide);
    const bird = group(root, 0, 5, -1);
    put(bird, k.ball(0.17), C.white, 0, 0, [1.7, 1, 1]);
    const wings = [-1, 1].map((s) => {
      const g = group(bird, 0, 0.05, 0);
      put(g, k.box(0.3, 0.03, 0.62), C.white, [0, 0, s * 0.34]);
      return [g, s];
    });
    put(bird, k.cone(0.06, 0.18, 8), C.hot, [0.34, 0, 0], [0, 0, -Math.PI / 2]);
    const jump = (i) => {
      const a = cliffs[on],
        b = cliffs[i];
      if (i === on) return goat.play("cheer", 0.9);
      goat.g.rotation.y = i > on ? 0.9 : -0.9;
      on = i;
      k.hop(
        goat,
        [a.position.x, a.h, a.position.z],
        [b.position.x, b.h, b.position.z],
        1.1,
        0.8,
        () => {
          goat.g.rotation.y = 0;
        },
      );
    };
    return {
      fit: [4.9, 3.85, 2.65],
      chars: [goat],
      picks: cliffs.map((obj, i) => ({ obj, act: "pick", arg: i })),
      tags: [{ obj: goat.g, dy: first ? 2.05 : 2.9 }].concat(
        cliffs.map((g, i) => ({
          obj: g,
          dy: 1,
          dz: 1.2,
          label: (n > 4 ? "S" : "Sem ") + data.items[i].semester + ": " + v[i].toFixed(1),
          act: "pick",
          arg: i,
        })),
      ),
      update(t, dt) {
        const c = cliffs[on];
        if (c) {
          band.position.x += (c.position.x - band.position.x) * Math.min(1, dt * 6 || 1);
          band.position.y += (c.h - band.position.y) * Math.min(1, dt * 6 || 1);
          band.position.z = c.position.z;
        }
        bird.position.set(
          Math.cos(t * 0.4) * 5,
          5.5 + Math.sin(t) * 0.2,
          -1.5 + Math.sin(t * 0.4) * 1.5,
        );
        bird.rotation.y = -t * 0.4 - Math.PI / 2;
        wings.forEach(([g, s]) => {
          g.rotation.x = Math.sin(t * 9) * 0.55 * s;
        });
      },
      act(name, i) {
        if (name === "pick" && cliffs[i]) jump(i);
      },
    };
  };

  /* Prediction: the bear reads the weather station. Sun = low risk, clouds = watch, rain = high risk */
  S.predict = (k, data) => {
    const { root, C, put, group, cyl, ball, rbox } = k;
    const hut = group(root, 1.9, 0, -1);
    put(hut, cyl(1.55, 1.7, 2, 24), C.white, [0, 1, 0]);
    put(hut, cyl(1.72, 1.72, 0.18, 24), C.pine, [0, 2.05, 0]);
    put(hut, new k.T.SphereGeometry(1.5, 32, 16, 0, 6.29, 0, 1.57), C.sage, [0, 2.1, 0]);
    put(hut, k.box(0.5, 1.35, 0.3), C.deep, [-0.28, 2.85, 1.02], [-0.62, -0.25, 0]);
    const scope = group(hut, -0.35, 2.95, 0.9);
    scope.rotation.set(-0.55, -0.4, 0);
    put(scope, cyl(0.24, 0.3, 1.7), C.hot, [0, 0.2, 0.55], [Math.PI / 2, 0, 0]);
    put(scope, cyl(0.35, 0.33, 0.28), C.white, [0, 0.2, 1.45], [Math.PI / 2, 0, 0]);
    put(hut, rbox(0.75, 1.25, 0.1, 0.1), C.pine, [0.8, 0.65, 1.42], [0, 0.5, 0]);
    const dial = group(root, 0.3, 0, 1.35);
    dial.rotation.y = -0.05;
    put(dial, cyl(0.09, 0.12, 1.1), C.deep, [0, 0.5, 0]);
    put(dial, cyl(1.02, 1.02, 0.22, 40), C.white, [0, 1.65, 0], [Math.PI / 2, 0, 0]);
    put(dial, k.ring(1.02, 0.1), C.pine, [0, 1.65, 0.05]);
    [C.sage, C.mist, C.hot].forEach(
      (c, i) =>
        (put(
          dial,
          new k.T.TorusGeometry(0.72, 0.1, 8, 20, 0.92),
          c,
          [0, 1.5, 0.13],
          [0, 0, Math.PI - 0.98 - i * 1.02 - 0.02],
        ).castShadow = false),
    );
    const needle = group(dial, 0, 1.5, 0.2);
    put(needle, k.cone(0.075, 0.68, 10), C.ink, [0, 0.32, 0]);
    put(needle, ball(0.12), C.ink);
    const vane = group(root, 4.4, 0, 0.3);
    put(vane, cyl(0.05, 0.07, 2.9), C.white, [0, 1.45, 0]);
    const cups = group(vane, 0, 2.9, 0);
    [0, 1, 2].forEach((i) => {
      const a = group(cups);
      a.rotation.y = i * 2.094;
      put(a, cyl(0.025, 0.025, 0.6), C.white, [0.3, 0, 0], [0, 0, 1.57]);
      put(
        a,
        new k.T.SphereGeometry(0.19, 14, 10, 0, 6.29, 0, 1.6),
        k.mat(C.hot, { side: k.T.DoubleSide }),
        [0.62, 0, 0],
        [1.57, 0, 0],
      );
    });
    const bear = k.character(root, "bear", [-2.45, 0, 0.7], 1.12);
    bear.g.rotation.y = 0.25;
    const um = group(bear.body, 0.98, 1.25, 0.5);
    put(um, cyl(0.035, 0.035, 2.3), C.deep, [0, 0.75, 0]);
    const top = put(
      um,
      new k.T.ConeGeometry(1.45, 0.7, 8, 1, true),
      k.mat(C.hot, { side: k.T.DoubleSide, flatShading: true }),
      [-0.45, 1.95, 0],
      [0, 0, 0.12],
    );
    um.scale.setScalar(0.001);
    top.name = "top";
    const sun = group(root, -0.3, 5.2, -1.2),
      sunMat = k.glow(C.hot, 0.45);
    put(sun, ball(0.68), sunMat).castShadow = false;
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * 6.283;
      put(
        sun,
        k.cone(0.13, 0.36, 8),
        sunMat,
        [Math.cos(a) * 1.02, Math.sin(a) * 1.02, 0],
        [0, 0, a - 1.57],
      ).castShadow = false;
    }
    const clouds = [
      [-2.2, 5, -0.5, 1.05],
      [0.4, 5.35, -0.8, 1.2],
      [2.7, 4.95, -0.6, 0.9],
    ].map(([x, y, z, s]) => {
      const g = k.cloud(root, [x, y, z], s);
      return { g, x, s };
    });
    const rain = Array.from({ length: 60 }, (_, i) => {
      const d = put(root, k.cap(0.022, 0.26), k.glow(C.water, 0.2), [
        -3.6 + k.hash(i, 1) * 7.6,
        0,
        -1.2 + k.hash(i, 2) * 2.2,
      ]);
      d.castShadow = false;
      d.visible = false;
      return d;
    });
    const tag = {
      obj: bear.g,
      dy: 2.95,
    }; /* Level 0 = low risk, 1 = some risk, 2 = high risk, 3 = no result yet */
    let lvl = 3,
      a = 1.7,
      wet = 0,
      gray = 0;
    const c1 = new k.T.Color(C.white),
      c2 = new k.T.Color(0x8fa9a8);
    return {
      fit: [5.15, 3.75, 2.6],
      chars: [bear],
      tags: [tag],
      picks: [],
      update(t, dt) {
        const e = (s) => Math.min(1, dt * s || 1);
        a += ([1.05, 0, -1.05, 1.7][lvl] + Math.sin(t * 3) * 0.03 - a) * e(4);
        needle.rotation.z = a;
        cups.rotation.y -= dt * [1.4, 3, 7, 0.6][lvl];
        sun.rotation.z = t * 0.25;
        sun.position.y += ([5.2, 5, 7.9, 7.9][lvl] - sun.position.y) * e(3);
        sun.position.x += ([-0.3, -2, -2, -0.3][lvl] - sun.position.x) * e(3);
        clouds.forEach((c, i) => {
          const s =
            [i === 2 ? 0.55 : 0.001, i === 0 ? 0.001 : 0.85, 1, i === 2 ? 0.55 : 0.001][lvl] * c.s;
          c.g.scale.setScalar(c.g.scale.x + (s - c.g.scale.x) * e(4));
          c.g.position.x = c.x + Math.sin(t * 0.5 + i) * 0.15;
        });
        gray += ((lvl === 2 ? 1 : 0) - gray) * e(3);
        clouds.forEach((c) => {
          c.g.mat.color.copy(c1).lerp(c2, gray);
          c.g.mat.emissive.copy(c.g.mat.color);
        });
        rain.forEach((d, i) => {
          d.visible = lvl === 2;
          d.position.y = 4.6 - ((t * 5 + k.hash(i, 3) * 4.6) % 4.6);
        });
        wet += ((lvl === 2 ? 1 : 0) - wet) * e(5);
        um.scale.setScalar(Math.max(0.001, wet));
        tag.dy = 2.95 + wet * 1.1;
        sun.scale.setScalar(sun.scale.x + ((lvl < 2 ? 1 : 0.001) - sun.scale.x) * e(5));
        if (lvl === 2 && bear.mood === "idle") bear.arms[1].rotation.x = -0.9;
      },
      act(name, i) {
        const item = (data.items || [])[i];
        if (name === "pick" && item) {
          lvl = item.level;
          bear.play(["cheer", "think", "idle"][lvl], 1.6);
        }
      },
    };
  };
})();
