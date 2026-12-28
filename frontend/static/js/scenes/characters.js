/* EduPath AI 3D scenes, part 2: the characters.
   character(parent, kind, [x, y, z], size) returns an object with play(mood, seconds).
   Kinds: owl, fox, goat, bear, penguin, rabbit, squirrel, robot, human.
   Moods: idle, wave, cheer, walk, think, read, point, no. */
(function () {
  "use strict";
  const kit = window.EP && window.EP.kit;
  if (!kit) return;
  const { T, C, PI, clamp, mat, glow, put, group, ball, cyl, cap, box, cone, ring, rbox } = kit;

  /* ---------- Characters ---------- */
  function eyes(head, x, y, z, r) {
    return [-1, 1].map((s) => {
      const e = group(head, s * x, y, z);
      put(e, ball(r), C.ink).castShadow = false;
      put(e, ball(r * 0.36), glow(C.white, 0.6), [r * 0.32, r * 0.4, r * 0.78]).castShadow = false;
      return e;
    });
  }
  /* kinds: owl, fox, goat, bear, penguin, rabbit, squirrel, robot, human */
  function character(parent, kind, p, scale) {
    const g = group(parent, p[0], p[1], p[2]),
      body = group(g),
      head = group(body, 0, 1.5, 0);
    g.scale.setScalar(scale || 1);
    const L = {
      owl: [C.sage, C.white],
      fox: [C.hot, C.white],
      goat: [0xeef4f2, C.white],
      bear: [C.white, 0xeaf3f3],
      penguin: [C.pine, C.white],
      rabbit: [0xb9d3cd, C.white],
      squirrel: [0x8fb5aa, C.white],
      robot: [C.white, C.white],
      human: [C.hot, C.hot],
    }[kind];
    let e,
      foot = C.deep,
      armColor = L[0],
      scarf = kind === "fox" ? C.pine : C.hot;
    if (kind === "robot") {
      put(body, rbox(1.12, 1.05, 0.82, 0.3), C.white, [0, 0.9, 0]);
      put(body, cyl(0.2, 0.2, 0.08), glow(C.hot, 0.35), [0, 1, 0.42], [PI / 2, 0, 0]);
      put(body, box(0.5, 0.06, 0.03), C.sage, [0, 0.66, 0.42]);
      put(head, rbox(1.45, 1.08, 0.95, 0.42), C.white, [0, 0.62, 0]);
      put(head, rbox(1.12, 0.72, 0.12, 0.1), C.deep, [0, 0.62, 0.46]);
      e = [-1, 1].map((s) => {
        const q = group(head, s * 0.25, 0.66, 0.55);
        put(q, cap(0.075, 0.1), glow(0xd3f4ef, 0.9)).castShadow = false;
        return q;
      });
      put(
        head,
        new T.TorusGeometry(0.12, 0.025, 8, 16, PI),
        glow(0xd3f4ef, 0.9),
        [0, 0.47, 0.54],
        [0, 0, PI],
      ).castShadow = false;
      put(head, cyl(0.03, 0.03, 0.36), C.sage, [0, 1.3, 0]);
      g.lamp = put(head, ball(0.12), glow(C.hot, 0.5), [0, 1.52, 0]);
      [-1, 1].forEach((s) =>
        put(head, cyl(0.18, 0.18, 0.12), C.pine, [s * 0.77, 0.6, 0], [0, 0, PI / 2]),
      );
      armColor = C.sage;
      foot = C.pine;
    } else if (kind === "human") {
      put(body, cap(0.44, 0.5), C.hot, [0, 1.02, 0]);
      put(body, cyl(0.445, 0.445, 0.1), C.deep, [0, 0.72, 0]);
      put(head, ball(0.47), C.skin, [0, 0.5, 0]);
      put(
        head,
        new T.SphereGeometry(0.51, 28, 16, 0, PI * 2, 0, PI * 0.46),
        C.pine,
        [0, 0.56, -0.02],
      );
      put(head, ring(0.5, 0.07), C.leaf, [0, 0.6, -0.02], [PI / 2, 0, 0]);
      put(head, ball(0.13), C.white, [0, 1.12, 0]);
      e = eyes(head, 0.17, 0.42, 0.42, 0.062);
      put(head, ball(0.05), 0xf6bfa5, [0, 0.33, 0.47]);
      put(
        head,
        new T.TorusGeometry(0.09, 0.018, 8, 14, PI),
        C.ink,
        [0, 0.25, 0.43],
        [0.2, 0, PI],
      ).castShadow = false;
      const pack = group(body, 0, 1.05, -0.52);
      put(pack, rbox(0.78, 0.95, 0.42, 0.2), C.white);
      put(pack, rbox(0.5, 0.36, 0.16, 0.1), C.sage, [0, -0.16, -0.26]);
      put(pack, cap(0.14, 0.62), C.pine, [0, 0.6, 0], [0, 0, PI / 2]);
      g.pack = pack;
      scarf = C.white;
    } else {
      put(body, ball(0.64), L[0], [0, 0.86, 0], 0, [1, 1.12, 0.92]);
      put(body, ball(0.5), L[1], [0, 0.8, 0.2], 0, [0.95, 1.1, 0.86]);
      const round = { owl: 1.12, penguin: 1.02, bear: 1.1 }[kind] || 1;
      put(head, ball(0.56), L[0], [0, 0.48, 0], 0, [round, 0.94, 0.95]);
      if (kind === "owl") {
        [-1, 1].forEach((s) => {
          put(
            head,
            cyl(0.27, 0.27, 0.05),
            C.white,
            [s * 0.235, 0.52, 0.47],
            [PI / 2 - 0.05, 0, -s * 0.3],
          );
          put(head, ring(0.275, 0.03), C.pine, [s * 0.235, 0.52, 0.51], [0, s * 0.3, 0]);
          put(head, cone(0.14, 0.34, 8), C.sage, [s * 0.4, 0.97, 0], [0, 0, -s * 0.4]);
        });
        put(head, cone(0.1, 0.24, 8), C.hot, [0, 0.36, 0.6], [PI / 2 + 0.7, 0, 0]);
        e = eyes(head, 0.22, 0.53, 0.53, 0.1);
        put(head, box(0.95, 0.05, 0.95), C.deep, [0, 1.09, 0], [0, 0.3, 0]);
        put(head, cyl(0.36, 0.4, 0.2), C.deep, [0, 0.98, 0]);
        put(head, cyl(0.012, 0.012, 0.4), C.hot, [0.45, 0.93, 0.32]);
        put(head, ball(0.05), C.hot, [0.45, 0.73, 0.32]);
        foot = C.hot;
      } else if (kind === "penguin") {
        [-1, 1].forEach((s) =>
          put(head, ball(0.29), C.white, [s * 0.18, 0.42, 0.3], 0, [1, 1.1, 0.8]),
        );
        put(head, cone(0.12, 0.28, 10), C.hot, [0, 0.36, 0.62], [PI / 2, 0, 0], [1.3, 1, 0.7]);
        e = eyes(head, 0.2, 0.52, 0.5, 0.066);
        foot = C.hot;
        put(
          head,
          new T.SphereGeometry(0.58, 28, 14, 0, PI * 2, 0, PI * 0.36),
          C.white,
          [0, 0.53, -0.02],
          [-0.12, 0, 0],
        );
        put(head, ball(0.12), C.hot, [0, 1.13, -0.08]);
      } else {
        const m = {
          fox: [0.3, 0.27, 0.4],
          goat: [0.27, 0.25, 0.42],
          bear: [0.29, 0.22, 0.4],
          rabbit: [0.24, 0.2, 0.4],
          squirrel: [0.25, 0.21, 0.42],
        }[kind];
        put(head, ball(m[0]), L[1], [0, 0.33, m[2]], 0, [
          1,
          m[1] / m[0],
          kind === "fox" ? 1.25 : 1,
        ]);
        put(
          head,
          ball(0.075),
          kind === "rabbit" ? C.hot : C.ink,
          [0, 0.4, m[2] + (kind === "fox" ? 0.37 : 0.27)],
          0,
          [1.25, 0.85, 0.8],
        );
        e = eyes(head, 0.22, 0.55, 0.47, 0.072);
        [-1, 1].forEach((s) => {
          if (kind === "fox") {
            put(
              head,
              cone(0.2, 0.42, 12),
              C.hot,
              [s * 0.34, 1.02, 0],
              [0, 0, -s * 0.3],
              [1, 1, 0.6],
            );
            put(
              head,
              cone(0.11, 0.26, 12),
              C.deep,
              [s * 0.345, 1, 0.08],
              [0, 0, -s * 0.3],
              [1, 1, 0.6],
            );
          }
          if (kind === "bear") {
            put(head, ball(0.18), C.white, [s * 0.42, 0.92, -0.02], 0, [1, 1, 0.6]);
            put(head, ball(0.1), C.mist, [s * 0.42, 0.92, 0.07], 0, [1, 1, 0.5]);
          }
          if (kind === "squirrel") {
            put(head, cone(0.15, 0.4, 12), L[0], [s * 0.34, 1.02, 0], [0, 0, -s * 0.25], [1, 1, 0.6]);
            put(head, ball(0.05), C.pine, [s * 0.4, 1.23, 0]);
          }
          if (kind === "goat") {
            put(
              head,
              new T.TorusGeometry(0.26, 0.075, 10, 18, PI * 1.05),
              C.sage,
              [s * 0.24, 0.98, -0.22],
              [0, PI / 2, 0],
            );
            put(head, ball(0.16), L[0], [s * 0.6, 0.6, -0.05], [0, 0, -s * 0.4], [1.5, 0.55, 0.6]);
          }
          if (kind === "rabbit") {
            const r = group(head, s * 0.2, 0.9, -0.02);
            r.rotation.z = -s * 0.14;
            put(r, cap(0.12, 0.55), L[0], [0, 0.35, 0], 0, [1, 1, 0.6]);
            put(r, cap(0.06, 0.42), 0xffb7a6, [0, 0.35, 0.055], 0, [1, 1, 0.5]);
            (g.ears = g.ears || []).push(r);
          }
          if (kind !== "goat")
            put(
              head,
              ball(0.07),
              kind === "fox" ? 0xffa58f : 0xffc3b4,
              [s * 0.37, 0.37, 0.39],
              0,
              [1.2, 0.8, 0.5],
            ).castShadow = false;
        });
        if (kind === "goat") put(head, cone(0.11, 0.34, 10), C.white, [0, 0.02, 0.42], [PI, 0, 0]);
        if (kind === "fox") {
          const t = (g.tail = group(body, 0, 0.55, -0.45));
          put(t, ball(0.3), C.hot, [0, 0.35, -0.35], [-0.6, 0, 0], [1, 1.8, 1]);
          put(t, ball(0.2), C.white, [0, 0.82, -0.62], [-0.6, 0, 0], [1, 1.35, 1]);
        } else if (kind === "squirrel") {
          // a big tail that curls up behind the back, to one side so you can see it
          const t = (g.tail = group(body, 0, 0.5, -0.45));
          [
            [-0.12, 0.1, -0.2, 0.3],
            [-0.36, 0.42, -0.38, 0.39],
            [-0.58, 0.85, -0.42, 0.45],
            [-0.72, 1.32, -0.36, 0.44],
            [-0.88, 1.7, -0.24, 0.33],
          ].forEach(([x, y, z, r], i) => put(t, ball(r), i === 4 ? C.white : L[0], [x, y, z]));
        } else
          put(
            body,
            ball(kind === "rabbit" ? 0.2 : 0.13),
            kind === "rabbit" ? C.white : L[0],
            [0, 0.5, -0.6],
          );
      }
    }
    if (kind !== "robot") {
      put(
        body,
        ring(kind === "human" ? 0.33 : 0.42, 0.11),
        scarf,
        [0, 1.47, 0.02],
        [PI / 2, 0, 0],
        [1, 1, 0.9],
      );
      put(
        body,
        rbox(0.2, 0.5, 0.08, 0.06),
        scarf,
        [0.24, 1.22, kind === "human" ? 0.42 : 0.56],
        [-0.1, 0, 0.12],
      );
    }
    const wing = kind === "owl" || kind === "penguin";
    const arms = [-1, 1].map((s) => {
      const a = group(body, s * (kind === "robot" ? 0.66 : kind === "human" ? 0.47 : 0.56), 1.3, 0);
      if (wing) put(a, ball(0.22), armColor, [0, -0.36, 0], 0, [0.55, 2, 1.1]);
      else {
        put(a, cap(0.13, 0.42), armColor, [0, -0.3, 0]);
        put(
          a,
          ball(0.15),
          kind === "human" ? C.pine : kind === "robot" ? C.white : L[1],
          [0, -0.6, 0],
        );
      }
      return a;
    });
    const legs = [-1, 1].map((s) => {
      const l = group(g, s * 0.27, 0.38, 0);
      if (kind === "human" || kind === "robot" || kind === "goat")
        put(l, cyl(0.13, 0.14, 0.4), kind === "goat" ? L[0] : foot, [0, -0.12, 0]);
      put(
        l,
        ball(0.2),
        kind === "bear" || kind === "rabbit" ? L[0] : foot,
        [0, -0.27, 0.08],
        0,
        [0.95, 0.58, 1.4],
      );
      return l;
    });
    const ch = {
      g,
      body,
      head,
      arms,
      legs,
      kind,
      mood: "idle",
      until: 0,
      seed: p[0] * 3 + 1,
      turn: 0,
    };
    ch.play = (mood, secs) => {
      ch.mood = mood;
      ch.until = secs ? ch.now + secs : Infinity;
    };
    ch.now = 0;
    ch.tick = (t, dt, look) => {
      ch.now = t;
      if (t > ch.until) {
        ch.mood = "idle";
        ch.until = Infinity;
      }
      const k = dt ? Math.min(1, dt * 9) : 1,
        m = ch.mood,
        s = ch.seed,
        w = Math.sin(t * 9),
        go = m === "walk",
        yay = m === "cheer";
      const ease = (o, a, v) => {
        o[a] += (v - o[a]) * k;
      };
      ease(
        arms[1].rotation,
        "z",
        m === "wave" || yay
          ? 2.55 + w * 0.3
          : m === "think"
            ? 0.1
            : m === "hold"
              ? 0.5
              : 0.28 + Math.sin(t * 1.7 + s) * 0.05,
      );
      ease(
        arms[0].rotation,
        "z",
        yay ? -2.55 - w * 0.3 : m === "hold" ? -0.5 : -0.28 - Math.sin(t * 1.7 + s) * 0.05,
      );
      ease(
        arms[1].rotation,
        "x",
        m === "think" ? -2.25 : m === "point" ? -1.5 : m === "hold" ? -1.1 : go ? w * 0.7 : 0,
      );
      ease(arms[0].rotation, "x", m === "hold" ? -1.1 : go ? -w * 0.7 : 0);
      ease(legs[0].rotation, "x", go ? w * 0.7 : 0);
      ease(legs[1].rotation, "x", go ? -w * 0.7 : 0);
      body.position.y = go ? Math.abs(w) * 0.07 : yay ? Math.abs(Math.sin(t * 7)) * 0.22 : 0;
      const b = 1 + Math.sin(t * 2.1 + s) * 0.014;
      body.scale.set(2 - b, b, 2 - b);
      ease(head.rotation, "y", clamp((look ? look.x * 0.75 : 0) - g.rotation.y * 0.6, -0.8, 0.8));
      ease(head.rotation, "x", m === "read" ? 0.4 : look ? clamp(-look.y * 0.22, -0.2, 0.25) : 0);
      ease(
        head.rotation,
        "z",
        m === "think" ? 0.2 : m === "no" ? Math.sin(t * 13) * 0.16 : Math.sin(t * 0.9 + s) * 0.035,
      );
      const bl = (t * 0.31 + s * 0.37) % 1 > 0.965 ? 0.12 : yay ? 0.55 : 1;
      e.forEach((q) => {
        q.scale.y = bl;
      });
      if (g.tail) g.tail.rotation.z = Math.sin(t * 3 + s) * 0.3;
      if (g.ears)
        g.ears.forEach((r, i) => {
          r.rotation.x = Math.sin(t * 1.3 + i * 2) * 0.1 - (yay ? 0.3 : 0);
        });
      if (g.lamp) g.lamp.material.emissiveIntensity = m === "think" ? 0.6 + w * 0.5 : 0.45;
    };
    return ch;
  }

  kit.character = character;
})();
