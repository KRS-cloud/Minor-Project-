/* EduPath AI 3D scenes: library (owl), questions (robot) and practice (fox).
   Each scene gets the kit (k) and the small JSON from the page (data). It returns:
   chars = characters, tags = labels that follow an object, picks = objects you can click,
   fit = [half width, half height, look height], update = every frame, act = something happened on the page. */
(function () {
  "use strict";
  const S = window.EP.scenes;

  /* Documents: the owl looks after a small mountain library */
  S.library = (k, data) => {
    const { root, C, put, group, rbox, box, cyl, book, sheet, cloud, to } = k;
    const shelf = group(root, 1.5, 0, -1.3);
    shelf.rotation.y = -0.16;
    put(shelf, rbox(4.9, 3.9, 0.16, 0.1), C.pine, [0, 1.95, -0.42]);
    [-2.4, 0, 2.4].forEach((x) => put(shelf, rbox(0.16, 3.9, 0.95, 0.08), C.white, [x, 1.95, 0]));
    [0.1, 1.3, 2.5, 3.85].forEach((y) =>
      put(shelf, rbox(4.96, 0.15, 0.98, 0.07), C.white, [0, y, 0]),
    );
    const col = [C.white, C.sage, C.hot, C.leaf, C.mist, C.deep];
    [0.18, 1.38, 2.58].forEach((y, r) =>
      [-2.25, 0.15].forEach((x0, c) => {
        let x = x0;
        for (let i = 0; x < x0 + (r === 1 && c ? 1.05 : 1.75); i++) {
          const q = k.hash(i + r * 9, c + 3),
            w = 0.16 + q * 0.14,
            h = 0.66 + k.hash(i, r + c * 5) * 0.3;
          const b = group(shelf, x + w / 2, y, 0.08);
          put(b, rbox(w, h, 0.66, 0.04), col[Math.floor(k.hash(i * 3 + r, c * 7 + 1) * 6)], [
            0,
            h / 2,
            0,
          ]);
          if (q > 0.55) put(b, box(w * 1.02, 0.06, 0.67), C.white, [0, h * 0.75, 0]);
          x += w + 0.025;
        }
      }),
    );
    put(
      shelf,
      k.cone(3.3, 1, 4),
      k.flat(C.hot),
      [0, 4.4, -0.05],
      [0, Math.PI / 4, 0],
      [1.12, 1, 0.42],
    );
    const stack = group(root, -2.6, 0, 0.35);
    book(stack, 2.1, 0.42, 1.6, C.pine, [0, 0.21, 0], [0, 0.1, 0]);
    book(stack, 1.85, 0.36, 1.45, C.sage, [0.05, 0.6, 0], [0, -0.18, 0]);
    book(stack, 1.65, 0.32, 1.35, C.hot, [0, 0.94, 0], [0, 0.08, 0]);
    const owl = k.character(root, "owl", [-2.6, 1.1, 0.35], 0.92);
    owl.g.rotation.y = 0.2;
    book(root, 1.3, 0.28, 0.95, C.sage, [3.9, 0.14, 1.5], [0, 0.5, 0]);
    book(root, 1.1, 0.24, 0.85, C.hot, [3.85, 0.4, 1.5], [0, 0.2, 0]);
    const home = [
        [-0.65, 1.7, 1.25],
        [1.15, 2.35, 1.2],
        [2.95, 1.7, 1.3],
      ],
      names = data.items || [],
      pages = names.slice(0, 3).map((_, i) => sheet(root, home[names.length === 1 ? 1 : i], 1.12)),
      places = pages.map((p) => p.position.clone()),
      pop = [0, 0, 0];
    let open = -1;
    const extra = sheet(root, [0.2, 9, 1.2], 1.15),
      halo = put(root, k.ring(0.95, 0.05), k.glow(C.hot, 0.6), [0.2, 9, 1.2], [Math.PI / 2, 0, 0]);
    extra.visible = halo.visible = false;
    let checking = false,
      since = 0;
    return {
      fit: [4.75, 3.7, 2.45],
      chars: [owl],
      picks: pages.map((obj, i) => ({ obj, act: "open", arg: i })),
      tags: [{ obj: owl.g, dy: 2.7 }].concat(
        pages.map((obj, i) => ({ obj, dy: 0.72, label: names[i].label, act: "open", arg: i })),
      ),
      update(t, dt) {
        pages.forEach((p, i) => {
          pop[i] += ((open === i ? 1 : 0) - pop[i]) * Math.min(1, dt * 6 || 1);
          p.position.y = places[i].y + Math.sin(t * 1.3 + i * 2) * 0.09;
          p.position.z = places[i].z + pop[i] * 0.5;
          p.rotation.y = Math.sin(t * 0.8 + i) * 0.16 * (1 - pop[i]);
          p.rotation.x = -0.06;
          p.scale.setScalar(1.12 + pop[i] * 0.32);
        });
        if (checking) {
          since += dt;
          extra.position.y = 3.6 + 4 * Math.max(0, 1 - since) + Math.sin(t * 2) * 0.06;
          extra.rotation.y = Math.sin(t * 1.5) * 0.3;
          halo.position.y = 3.6 + Math.sin(t * 3) * 0.75;
        }
      },
      act(name, arg) {
        if (name === "open") {
          open = arg;
          owl.play("read", 1.4);
        }
        /* The file is being checked on the server. The ring moves until the next page opens. */
        if (name === "upload") {
          checking = true;
          since = 0;
          extra.visible = halo.visible = true;
          extra.position.set(0.2, 7.6, 1.4);
          halo.position.set(0.2, 4.3, 1.4);
          owl.play("wave", 1.5);
        }
        if (name === "cancel") {
          checking = extra.visible = halo.visible = false;
          owl.play("no", 1);
        }
        if (name === "done") owl.play("cheer", 1.6);
      },
    };
  };

  /* Ask: the robot reads a giant book and shines a light on the page with the answer */
  S.ask = (k, data) => {
    const { root, C, put, group, cyl, ball, sheet, to } = k;
    put(root, cyl(2.45, 2.75, 0.5, 9), k.flat(C.mid), [1.7, 0.2, 0.3]);
    const big = k.openBook(root, [1.7, 0.46, 0.35], 1.5);
    big.rotation.set(0.16, -0.14, 0);
    const bot = k.character(root, "robot", [-2.35, 0, 0.5], 1.12);
    bot.g.rotation.y = 0.35;
    const beam = put(
      root,
      k.cone(1.15, 3.2, 28),
      k.mat(0xfff0d8, {
        transparent: true,
        opacity: 0,
        side: k.T.DoubleSide,
        depthWrite: false,
        emissive: 0xffd9c0,
        emissiveIntensity: 0.7,
      }),
      [1.7, 2.35, 0.3],
      [Math.PI, 0, 0],
    );
    beam.castShadow = beam.receiveShadow = false;
    const found = sheet(root, [1.7, 1.2, 0.5], 1.5);
    found.visible = false;
    const dots = [0, 1, 2].map((i) => {
      const d = put(root, ball(0.16), k.glow(C.hot, 0.4), [0.9 + i * 0.8, 2.6, 0.9]);
      d.visible = false;
      return d;
    });
    const marks = [
      [-0.3, 3.6, -0.9, 0.55],
      [3.9, 3.1, -0.7, 0.7],
      [2.5, 4.5, -1.3, 0.45],
    ].map(([x, y, z, s]) => {
      const g = group(root, x, y, z);
      g.scale.setScalar(s);
      put(
        g,
        new k.T.TorusGeometry(0.42, 0.15, 12, 28, Math.PI * 1.3),
        C.hot,
        [0, 0.55, 0],
        [0, 0, -Math.PI / 2 + 0.25],
      );
      put(g, k.cap(0.15, 0.22), C.hot, [0.05, -0.05, 0]);
      put(g, ball(0.18), C.hot, [0.05, -0.55, 0]);
      return { g, y };
    });
    [
      [-4.4, 0.3],
      [4.75, 1.2],
    ].forEach(([x, z]) => {
      put(root, cyl(0.06, 0.08, 1.7), C.deep, [x, 0.85, z]);
      put(root, k.rbox(0.5, 0.62, 0.5, 0.14), k.glow(C.white, 0.35), [x, 1.85, z]);
      put(root, k.cone(0.45, 0.3, 4), C.pine, [x, 2.3, z], [0, 0.78, 0]);
    });
    let mode = "";
    return {
      fit: [4.9, 3.6, 2.35],
      chars: [bot],
      tags: [{ obj: bot.g, dy: 3.35 }],
      picks: [{ obj: big, act: "focus" }],
      update(t, dt) {
        marks.forEach((m, i) => {
          m.g.position.y = m.y + Math.sin(t * 1.1 + i * 2) * 0.16;
          m.g.rotation.y = Math.sin(t * 0.7 + i) * 0.5;
        });
        dots.forEach((d, i) => {
          d.visible = mode === "think";
          d.position.y = 2.6 + Math.max(0, Math.sin(t * 6 - i * 0.8)) * 0.4;
        });
        beam.material.opacity +=
          ((mode === "yes" ? 0.34 : 0) - beam.material.opacity) * Math.min(1, dt * 5 || 1);
        if (found.visible) found.rotation.y = Math.sin(t * 1.2) * 0.25;
      },
      act(name, arg) {
        const yes = arg === "yes";
        if (name === "send") {
          mode = "think";
          found.visible = false;
          bot.play("think");
        }
        if (name === "answer") {
          mode = yes ? "yes" : "";
          bot.play(yes ? "cheer" : "no", 1.3);
          found.visible = yes;
          if (yes)
            to(0.9, (q) => {
              found.position.y = 1.2 + 1.75 * q;
              found.scale.setScalar(0.4 + 1.1 * q);
            });
        }
      },
    };
  };

  /* Practice: every right answer lets the fox jump one stone further across the river */
  S.quiz = (k, data) => {
    const { root, C, put, group, cyl, ball, to } = k;
    const w = put(root, k.box(5.7, 0.1, 13), k.mat(C.water, { roughness: 0.25 }), [0, 0.03, 1.5]);
    w.castShadow = false;
    [
      [-5, 0],
      [5, 0],
    ].forEach(([x], i) => {
      put(root, cyl(2.5, 2.7, 0.62, 11), k.flat(C.leaf), [x, 0.3, 0.3], [0, i, 0]);
      for (let j = 0; j < 8; j++)
        put(
          root,
          new k.T.IcosahedronGeometry(0.2 + k.hash(j, i) * 0.22, 1),
          k.flat(j % 2 ? C.sage : C.mist),
          [(i ? 1 : -1) * (2.8 + k.hash(j, 5) * 0.25), 0.1, -4 + j * 1.15],
        );
    });
    const fall = group(root, 0, 0, -3.9);
    put(fall, new k.T.DodecahedronGeometry(2.6, 0), k.flat(C.mid), [-2.7, 0.9, -0.3], [0, 0.5, 0]);
    put(fall, new k.T.DodecahedronGeometry(2.5, 0), k.flat(C.mid), [2.7, 0.8, -0.3], [0, 1.4, 0.3]);
    put(fall, new k.T.DodecahedronGeometry(2.1, 0), k.flat(C.pine), [0, 1.2, -1.2], [0.2, 0.2, 0]);
    put(fall, k.rbox(1.9, 3.3, 0.5, 0.2), k.mat(C.water, { roughness: 0.3 }), [0, 1.6, 0.7]);
    const foam = Array.from({ length: 22 }, (_, i) => {
      const f = put(
        root,
        k.cap(0.045, 0.4 + k.hash(i, 3) * 0.5),
        k.glow(C.white, 0.3),
        [(k.hash(i, 1) - 0.5) * 4.6, 0.1, 0],
        [Math.PI / 2, 0, 0],
      );
      f.castShadow = false;
      return f;
    });
    const drops = Array.from({ length: 9 }, (_, i) => {
      const f = put(fall, k.cap(0.04, 0.5), k.glow(C.white, 0.4), [
        (k.hash(i, 9) - 0.5) * 1.5,
        0,
        0.97,
      ]);
      f.castShadow = false;
      return f;
    });
    /* One stone less than the number of questions: the last jump reaches the flag. */
    const n = Math.max(1, data.count || 0),
      size = Math.min(1, 4.6 / Math.max(1, n - 1) / 2.3),
      at = [[-3.75, 0.62, 0.5]];
    for (let i = 1; i < n; i++)
      at.push([
        -2.35 + (4.7 * (i - 0.5)) / (n - 1),
        0.42,
        0.5 + (n > 4 ? (i % 2 ? 0.45 : -0.45) : 0),
      ]);
    at.push([3.9, 0.62, 0.5]);
    const stones = at.slice(1, -1).map((p, j) => {
      const i = j + 1;
      const g = group(root, at[i][0], 0, at[i][2]);
      g.scale.set(size, 1, size);
      put(g, cyl(0.88, 1, 0.42, 9), k.flat(C.white), [0, 0.2, 0]);
      put(g, cyl(1.12, 1.12, 0.03, 24), k.glow(C.white, 0.2), [0, 0.09, 0]).castShadow = false;
      return g;
    });
    const goal = k.flag(root, [4.55, 0.6, -0.5], C.hot, 1.4),
      fox = k.character(root, "fox", at[0], 0.98);
    fox.g.rotation.y = 0.6;
    let pos = 0,
      shake = 0;
    const splash = Array.from({ length: 8 }, () => {
      const d = put(root, ball(0.09), k.glow(C.water, 0.3), [0, -1, 0]);
      d.visible = false;
      return d;
    });
    return {
      fit: [5.4, 3.6, 2.15],
      chars: [fox],
      tags: [{ obj: fox.g, dy: 2.75 }],
      picks: [],
      clear: (x) => Math.abs(x) > 3.6,
      update(t, dt) {
        foam.forEach((f, i) => {
          f.position.z = -3.2 + ((t * 0.75 + k.hash(i, 2) * 9) % 9);
        });
        drops.forEach((f, i) => {
          f.position.y = 3 - ((t * 2.2 + k.hash(i, 4) * 3) % 2.9);
        });
        goal.wave(t);
        shake = Math.max(0, shake - dt);
        const s = stones[Math.min(n - 2, pos)];
        stones.forEach((q) => {
          q.rotation.z = q === s ? Math.sin(t * 26) * shake * 0.16 : 0;
        });
      },
      act(name) {
        if (name === "right" && pos < n) {
          const a = at[pos],
            b = at[++pos];
          fox.g.rotation.y = 0.9;
          k.hop(fox, a, b, 1.5, 0.85, () => {
            fox.g.rotation.y = pos === n ? 0 : 0.6;
            if (pos === n) fox.play("cheer", 3);
          });
        }
        if (name === "wrong") {
          fox.play("no", 1);
          shake = 1;
          const x = at[Math.min(n, pos + 1)][0];
          splash.forEach((d, i) => {
            const a = (i / 8) * 6.28;
            d.visible = true;
            to(
              0.7,
              (q) =>
                d.position.set(
                  x + Math.cos(a) * q * 1.1,
                  0.2 + Math.sin(q * 3.14) * 1.1,
                  0.5 + Math.sin(a) * q * 1.1,
                ),
              {
                linear: true,
                end() {
                  d.visible = false;
                },
              },
            );
          });
        }
      },
    };
  };
})();
