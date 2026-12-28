/* EduPath AI 3D scenes: career matches (hiker), skills (penguin) and resume (rabbit).
   Each scene gets the kit (k) and the small JSON from the page (data). It returns:
   chars = characters, tags = labels that follow an object, picks = objects you can click,
   fit = [half width, half height, look height], update = every frame, act = something happened on the page. */
(function () {
  "use strict";
  const S = window.EP.scenes;

  /* Career matches: pick a sign and the hiker walks down that road */
  S.career = (k, data) => {
    const { root, C, put, group, cyl, to } = k,
      T = k.T,
      names = (data.items || []).slice(0, 3);
    const ends = [
        [-4.1, 0, -0.9],
        [0.35, 0, -2.4],
        [4.1, 0, -0.9],
      ],
      start = [-1.35, 0, 1.9];
    const curves = ends.map(
      (e, i) =>
        new T.CatmullRomCurve3([
          new T.Vector3(-2.2, 0, 4.6),
          new T.Vector3(...start),
          new T.Vector3([-2.7, -0.3, 1.6][i], 0, [0.6, 0.1, 0.7][i]),
          new T.Vector3(e[0], 0, e[2] + 0.75),
        ]),
    );
    const roads = curves.map((c) => {
      const pts = c.getPoints(40),
        g = new T.BufferGeometry(),
        pos = [],
        idx = [];
      pts.forEach((p, i) => {
        const d = c.getTangent(i / 40),
          w = 0.42;
        pos.push(p.x + d.z * w, 0.03, p.z - d.x * w, p.x - d.z * w, 0.03, p.z + d.x * w);
        if (i) idx.push(i * 2 - 2, i * 2 - 1, i * 2, i * 2 - 1, i * 2 + 1, i * 2);
      });
      g.setAttribute("position", new T.Float32BufferAttribute(pos, 3));
      g.setIndex(idx);
      g.computeVertexNormals();
      const m = put(
        root,
        g,
        k.mat(C.ice, {
          side: T.DoubleSide,
          emissive: C.hot,
          emissiveIntensity: 0,
          polygonOffset: true,
          polygonOffsetFactor: -1,
        }),
      );
      m.castShadow = false;
      return m;
    });
    const spots = ends.map((e) => {
      const g = group(root, e[0], 0, e[2]);
      const h = e[2] > -2 ? 0.4 : 2.3;
      put(g, cyl(1.05, 1.2, h, 20), C.white, [0, h / 2, 0]);
      put(g, cyl(1.12, 1.12, 0.12, 20), C.pine, [0, h + 0.03, 0]);
      return g;
    });
    const item = [
      k.bars(spots[0], [0, 0.4, 0], 1.25),
      group(spots[1], -0.2, 3.2, 0),
      k.lens(spots[2], 0.5, [-0.1, 1.45, 0]),
    ];
    k.gear(item[1], 0.72, C.hot, [0, 0, 0]);
    const g2 = k.gear(item[1], 0.42, C.sage, [0.95, 0.55, 0]);
    const post = group(root, 1.95, 0, 1.75);
    put(post, cyl(0.09, 0.11, 2.9), C.deep, [0, 1.45, 0]);
    put(post, k.ball(0.15), C.hot, [0, 2.95, 0]);
    const signs = [
      [-1, 2.55, C.white],
      [1, 2.02, C.sage],
      [1, 1.5, C.white],
    ].map(([s, y, c]) => {
      const g = group(post, 0, y, 0.08),
        p = new T.Shape();
      p.moveTo(-0.15, -0.2);
      p.lineTo(1.05, -0.2);
      p.lineTo(1.35, 0);
      p.lineTo(1.05, 0.2);
      p.lineTo(-0.15, 0.2);
      const b = put(
        g,
        new T.ExtrudeGeometry(p, {
          depth: 0.1,
          bevelEnabled: true,
          bevelSize: 0.03,
          bevelThickness: 0.02,
          bevelSegments: 2,
        }),
        c,
      );
      g.scale.x = s * 0.9;
      b.position.z = 0;
      return g;
    });
    const man = k.character(root, "human", start, 0.98);
    let on = -1,
      u = 0.32;
    const place = (i, q) => {
      const p = curves[i].getPoint(q);
      man.g.position.set(p.x, 0, p.z);
    };
    man.g.position.copy(curves[0].getPoint(0.333)).setY(0);
    return {
      fit: [5, 3.55, 2.2],
      chars: [man],
      picks: names.map((_, i) => ({ obj: spots[i], act: "pick", arg: i })),
      clear: (x, z) => z < 1.3 || Math.abs(x) > 1,
      tags: [{ obj: man.g, dy: 2.95 }].concat(
        names.map((o, i) => ({
          obj: spots[i],
          dy: i === 1 ? 4.35 : 2.45,
          label: o.label,
          act: "pick",
          arg: i,
        })),
      ),
      update(t, dt) {
        item[1].children[0].rotation.z = t * 0.6;
        g2.rotation.z = -t;
        item.forEach((o, i) => {
          const s = (i === 0 ? 1.25 : 1) * (on === i ? 1.18 + Math.sin(t * 4) * 0.03 : 1);
          o.scale.setScalar(o.scale.x + (s - o.scale.x) * Math.min(1, dt * 7 || 1));
        });
        item[2].rotation.y = Math.sin(t) * 0.4;
        roads.forEach((r, i) => {
          r.material.emissiveIntensity +=
            ((on === i ? 0.95 : 0) - r.material.emissiveIntensity) * Math.min(1, dt * 5 || 1);
          r.material.color.set(on === i ? C.hot : C.ice);
          r.position.y = on === i ? 0.03 : 0;
        });
        signs.forEach((s, i) => {
          s.rotation.z = on === i ? Math.sin(t * 5) * 0.05 : 0;
        });
      },
      act(name, i) {
        if (name !== "pick" || i === on || !names[i]) return;
        const old = on,
          from = u;
        on = i;
        const back = old >= 0 ? (from - 0.333) * 1.6 : 0;
        man.play("walk");
        if (old >= 0) {
          man.g.rotation.y = old === 0 ? 0.8 : old === 2 ? -0.8 : 0;
          to(back, (q) => place(old, from + (0.333 - from) * q));
        }
        to(
          1.5,
          (q) => {
            u = 0.333 + (0.86 - 0.333) * q;
            place(i, u);
            man.g.rotation.y = [-1.2, 2.6, 1.3][i] * (1 - q * q);
          },
          {
            delay: back,
            end() {
              man.g.rotation.y = 0;
              man.play("cheer", 1.4);
            },
          },
        );
      },
    };
  };

  /* Skills: the penguin packs one tool for every skill you learn */
  S.skills = (k, data) => {
    const { root, C, put, group, rbox, cyl, to } = k;
    const bag = group(root, 1.35, 0, -0.35);
    bag.rotation.y = -0.18;
    put(bag, rbox(3, 2.6, 1.7, 0.6), C.hot, [0, 1.35, 0]);
    put(bag, rbox(2.1, 1.05, 0.5, 0.28), C.white, [0, 0.85, 0.95]);
    put(bag, k.box(0.5, 0.1, 0.06), C.hot, [0, 1.12, 1.21]);
    [-1, 1].forEach((s) => {
      put(bag, rbox(0.55, 1.2, 1, 0.24), C.pine, [s * 1.62, 0.8, 0.05]);
      put(bag, rbox(0.22, 1.5, 0.1, 0.05), C.pine, [s * 0.85, 2, 0.87]);
    });
    put(bag, k.ring(1, 0.16), C.pine, [0, 2.62, 0], [Math.PI / 2, 0, 0], [1.3, 0.72, 1]);
    put(bag, cyl(1, 1, 0.05), C.deep, [0, 2.6, 0], 0, [1.25, 1, 0.7]);
    put(bag, k.cap(0.3, 2.3), C.sage, [0, 0.32, -1.05], [0, 0, Math.PI / 2]);
    k.book(bag, 0.75, 0.22, 0.95, C.pine, [-0.85, 3.02, -0.1], [0, 0, 1.35]);
    k.book(bag, 0.75, 0.2, 0.95, C.white, [-0.5, 3.1, -0.15], [0, 0, 1.65]);
    put(bag, cyl(0.17, 0.17, 1.3), C.white, [0.95, 3.1, -0.2], [0, 0, -0.25]);
    put(bag, cyl(0.19, 0.19, 0.16), C.pine, [1.1, 3.74, -0.2], [0, 0, -0.25]);
    k.gear(bag, 0.5, C.sage, [0.35, 3.05, -0.25]);
    const spots = [
        [-1.35, 0.02, 2],
        [0.35, 0.02, 2.45],
        [2.1, 0.02, 2.2],
        [3.85, 0.02, 1.5],
      ],
      names = (data.items || []).slice(0, 4),
      tools = spots.map((p) => group(root, ...p));
    const bot = tools[0];
    put(bot, cyl(0.26, 0.3, 0.55), C.white, [0, 0.3, 0]);
    put(bot, cyl(0.09, 0.16, 0.2), C.white, [0, 0.66, 0]);
    put(bot, rbox(0.42, 0.16, 0.18, 0.06), C.pine, [0.07, 0.82, 0]);
    k.bars(tools[1], [0, 0, 0], 0.72);
    [
      [0, 0.3, 0, C.white],
      [0.4, 0.21, 0.3, C.sage],
      [-0.05, 0.78, 0, C.hot],
    ].forEach(([x, y, z, c], i) =>
      put(
        tools[2],
        rbox(i ? 0.4 : 0.58, i ? 0.4 : 0.58, i ? 0.4 : 0.58, 0.1),
        c,
        [x, y, z],
        [0, i * 0.5, 0],
      ),
    );
    k.lens(tools[3], 0.36, [0, 0.85, 0]);
    const rings = spots.map((p) => {
      const r = put(
        root,
        k.ring(0.6, 0.035),
        k.glow(C.white, 0.4),
        [p[0], 0.06, p[2]],
        [Math.PI / 2, 0, 0],
      );
      r.castShadow = false;
      return r;
    });
    const pen = k.character(root, "penguin", [-2.75, 0, 0.5], 1.08);
    pen.g.rotation.y = 0.35;
    tools.forEach((g, i) => {
      g.visible = rings[i].visible = i < names.length;
    });
    let hop = -1,
      start = 0,
      now = 0;
    const gift = k.book(root, 0.9, 0.26, 1.1, C.pine, [1.35, 9, -0.35]);
    gift.visible = false;
    return {
      fit: [4.9, 3.6, 2.2],
      chars: [pen],
      picks: names.map((_, i) => ({ obj: tools[i], act: "pick", arg: i })),
      tags: [{ obj: pen.g, dy: 2.85 }].concat(
        names.map((o, i) => ({ obj: tools[i], dy: 1.35, label: o.label, act: "pick", arg: i })),
      ),
      update(t) {
        now = t;
        tools.forEach((g, i) => {
          const jump = hop === i ? Math.max(0, 1 - (t - start)) : 0;
          g.position.y =
            0.08 + Math.abs(Math.sin(t * 1.6 + i)) * 0.1 + Math.sin(jump * Math.PI) * 1.1;
          g.rotation.y = Math.sin(t * 0.8 + i) * 0.4 + jump * 6.28;
          rings[i].material.color.set(hop === i ? C.hot : C.white);
          rings[i].material.emissive.copy(rings[i].material.color);
        });
      },
      act(name, i) {
        if (name === "pick") {
          hop = i;
          start = now;
          pen.play("wave", 1.2);
        }
        /* A skill was saved: something new drops into the bag */
        if (name === "packed") {
          gift.visible = true;
          pen.play("cheer", 2.4);
          to(
            1.1,
            (q) => {
              gift.position.y = 7.5 - 4.6 * q;
              gift.rotation.y = q * 7;
            },
            {
              delay: 0.5,
              end() {
                gift.visible = false;
                bag.scale.set(1.06, 0.94, 1.06);
                to(0.35, (q) => bag.scale.set(1.06 - 0.06 * q, 0.94 + 0.06 * q, 1.06 - 0.06 * q));
              },
            },
          );
        }
      },
    };
  };

  /* Resume: the rabbit runs the mountain post office. The page goes through the scanner, then gets a stamp */
  S.resume = (k, data) => {
    const { root, C, put, group, rbox, cyl, sheet, to } = k;
    const belt = group(root, 1.2, 0, 0.7);
    put(belt, rbox(6.6, 0.34, 1.5, 0.16), C.deep, [0, 0.92, 0]);
    put(belt, rbox(6.4, 0.1, 1.3, 0.05), C.sage, [0, 1.09, 0]);
    [-2.7, 0, 2.7].forEach((x) => put(belt, rbox(0.3, 0.85, 1.1, 0.1), C.white, [x, 0.42, 0]));
    const lines = Array.from({ length: 11 }, (_, i) => {
      const l = put(belt, k.box(0.06, 0.02, 1.25), C.pine, [i * 0.57 - 3, 1.15, 0]);
      l.castShadow = false;
      return l;
    });
    const gate = group(root, 0.75, 1.08, 1.2);
    [-1, 1].forEach((s) => put(gate, rbox(0.3, 2.1, 0.4, 0.14), C.white, [s * 0.95, 0.95, 0]));
    put(gate, rbox(2.35, 0.55, 0.6, 0.2), C.pine, [0, 2.2, 0]);
    const lamp = put(gate, k.ball(0.17), k.glow(C.hot, 0.2), [0, 2.62, 0]);
    const ray = put(
      gate,
      k.box(1.6, 0.12, 0.05),
      k.mat(C.hot, {
        transparent: true,
        opacity: 0,
        depthWrite: false,
        emissive: C.hot,
        emissiveIntensity: 0.8,
      }),
      [0, 0.95, 0.1],
    );
    ray.castShadow = false;
    const press = group(root, 3.1, 0, 0.7);
    put(press, rbox(0.3, 3.4, 0.3, 0.1), C.pine, [0, 1.7, -1.05]);
    put(press, rbox(0.3, 0.3, 1.35, 0.1), C.pine, [0, 3.35, -0.5]);
    const stamp = group(press, 0, 2.85, 0);
    put(stamp, cyl(0.09, 0.09, 0.8), C.white, [0, 0.2, 0]);
    put(stamp, cyl(0.42, 0.48, 0.3), C.hot, [0, -0.3, 0]);
    put(stamp, k.ball(0.2), C.hot, [0, 0.62, 0]);
    const box2 = group(root, 4.3, 0, 2);
    put(box2, rbox(0.95, 1.35, 0.8, 0.3), C.hot, [0, 0.95, 0]);
    put(box2, k.box(0.55, 0.09, 0.05), C.deep, [0, 1.25, 0.41]);
    put(box2, cyl(0.12, 0.15, 0.4), C.deep, [0, 0.2, 0]);
    const rab = k.character(root, "rabbit", [-2.95, 0, 0.55], 1);
    rab.g.rotation.y = 0.35;
    put(root, rbox(1.5, 0.5, 0.9, 0.1), C.white, [-3.9, 0.25, -1.1], [0, 0.3, 0]);
    [0, 1, 2].forEach((i) =>
      put(
        root,
        rbox(0.85, 0.1, 0.55, 0.04),
        i % 2 ? C.sage : C.white,
        [-3.9, 0.56 + i * 0.11, -1.1],
        [0, 0.3 + i * 0.25, 0],
      ),
    );
    const page = group(root, -1.2, 1.2, 0.7),
      pg = sheet(page, [0, 0.72, 0], 1.3);
    pg.rotation.y = 0.12;
    const seal = put(
      pg,
      cyl(0.2, 0.2, 0.03),
      k.glow(C.hot, 0.3),
      [0.16, -0.3, 0.04],
      [Math.PI / 2, 0, 0],
    );
    seal.visible = false;
    let on = false;
    if (data.checked) {
      page.position.x = 3.1;
      seal.visible = true;
    }
    const move = (v) => {
      page.position.x = v;
    };
    return {
      fit: [4.95, 3.6, 2.25],
      chars: [rab],
      tags: [{ obj: rab.g, dy: 3.25 }],
      picks: [],
      update(t, dt) {
        lines.forEach((l, i) => {
          if (on) l.position.x = -3 + ((l.position.x + 3 + dt * 1.1) % 6.27);
        });
        ray.material.opacity = on && Math.abs(page.position.x - 0.75) < 1.3 ? 0.9 : 0;
        ray.position.y = 0.95 + Math.sin(t * 6) * 0.8;
        lamp.material.emissiveIntensity = on ? 0.5 + Math.sin(t * 12) * 0.4 : 0.2;
      },
      act(name) {
        /* The server is reading the file. The page moves through the scanner until the next page opens. */
        if (name === "send" && !on) {
          on = true;
          seal.visible = false;
          rab.play("point", 1.2);
          const again = () => {
            move(-1.2);
            to(2.8, (q) => move(-1.2 + 3.9 * q), { end: again });
          };
          if (!k.still()) again();
        }
        if (name === "done") {
          to(
            0.3,
            (q) => {
              stamp.position.y = 2.85 - 0.55 * q;
            },
            {
              delay: 0.9,
              end() {
                rab.play("cheer", 1.6);
              },
            },
          );
          to(
            0.5,
            (q) => {
              stamp.position.y = 2.3 + 0.55 * q;
            },
            { delay: 1.3 },
          );
        }
      },
    };
  };
})();
