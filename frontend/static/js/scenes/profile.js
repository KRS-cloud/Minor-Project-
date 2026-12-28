/* EduPath AI 3D scenes: your camp.
   Each scene gets the kit (k) and the small JSON from the page (data). It returns:
   chars = characters, tags = labels that follow an object, picks = objects you can click,
   fit = [half width, half height, look height], update = every frame, act = something happened on the page. */
(function () {
  "use strict";
  const S = window.EP.scenes;

  /* Profile: your camp. Each part of the profile you fill lights a lamp and makes the fire bigger */
  S.profile = (k, data) => {
    const { root, C, put, group, cyl, cap, ball, T } = k;
    const tent = group(root, 2.35, 0, -1);
    tent.rotation.y = -0.32;
    const s = new T.Shape();
    s.moveTo(-1.75, 0);
    s.lineTo(0, 2.6);
    s.lineTo(1.75, 0);
    s.lineTo(0.62, 0);
    s.lineTo(0, 1.75);
    s.lineTo(-0.62, 0);
    s.closePath();
    put(tent, new T.ExtrudeGeometry(s, { depth: 0.08, bevelEnabled: false }), C.white, [0, 0, 1.3]);
    [-1, 1].forEach((d) =>
      put(tent, k.box(3.13, 0.08, 2.7), C.hot, [d * 0.875, 1.3, 0], [0, 0, -d * 0.978]),
    );
    put(tent, k.box(3.3, 0.05, 2.6), C.deep, [0, 0.03, 0]);
    put(tent, new T.CircleGeometry(1.7, 3), C.deep, [0, 0.8, -1.25]);
    k.flag(tent, [0, 2.45, 1.2], C.pine, 0.62);
    const fire = group(root, 0.1, 0, 1.25);
    for (let i = 0; i < 9; i++) {
      const a = (i / 9) * 6.283;
      put(fire, new T.IcosahedronGeometry(0.17, 0), k.flat(i % 2 ? C.sage : C.white), [
        Math.cos(a) * 0.72,
        0.09,
        Math.sin(a) * 0.72,
      ]);
    }
    [0, 1.05, 2.1].forEach((a) =>
      put(fire, cap(0.09, 0.85), C.deep, [0, 0.15, 0], [0, a, Math.PI / 2]),
    );
    const flames = [
      [0, 0, 0.42, 1.25, C.hot],
      [0.2, 0.1, 0.26, 0.85, 0xff8a6e],
      [-0.2, 0.06, 0.24, 0.75, 0xffc1ad],
    ].map(([x, z, r, h, c]) => {
      const g = group(fire, x, 0.18, z);
      put(g, k.cone(r, h, 12), k.glow(c, 0.75), [0, h / 2, 0]).castShadow = false;
      return g;
    });
    const sparks = Array.from({ length: 8 }, () => {
      const d = put(fire, ball(0.04), k.glow(C.hot, 0.9));
      d.castShadow = false;
      return d;
    });
    const poles = [
        [-4.7, -0.6],
        [4.9, 0.9],
      ].map(([x, z]) => {
        put(root, cyl(0.07, 0.09, 3.7), C.deep, [x, 1.8, z]);
        return new T.Vector3(x, 3.6, z);
      }),
      rope = new T.QuadraticBezierCurve3(poles[0], new T.Vector3(0, 2.75, 1.1).setY(3.3), poles[1]);
    put(root, new T.TubeGeometry(rope, 40, 0.022, 6), C.white);
    const lamps = Array.from({ length: 6 }, (_, i) => {
      const p = rope.getPoint((i + 0.6) / 6.2),
        m = k.mat(C.white, { emissive: C.hot, emissiveIntensity: 0 });
      put(root, cyl(0.07, 0.07, 0.14), C.deep, [p.x, p.y - 0.08, p.z]);
      put(root, ball(0.2), m, [p.x, p.y - 0.3, p.z]);
      return m;
    });
    const me = k.character(root, "human", [-2.2, 0, 0.35], 1.02);
    me.g.rotation.y = 0.35;
    me.g.pack.visible = false;
    const p2 = group(root, -4, 0, 0.5);
    p2.rotation.y = 0.5;
    p2.add(me.g.pack.clone());
    p2.children[0].visible = true;
    p2.children[0].position.set(0, 0.5, 0);
    p2.children[0].rotation.y = 3.1;
    const pal = k.character(root, "fox", [1.75, 0, 1.75], 0.55);
    pal.g.rotation.y = -0.35;
    put(root, cap(0.24, 1.3), C.mid, [-1.2, 0.24, 2.6], [0, 0.5, Math.PI / 2]);
    let n = 0,
      size = 0.6;
    const on = [];
    return {
      fit: [5.05, 3.55, 2.15],
      chars: [me, pal],
      tags: [{ obj: me.g, dy: 2.95 }],
      picks: [],
      update(t, dt) {
        const e = Math.min(1, dt * 5 || 1);
        size += (0.5 + n * 0.13 - size) * e;
        flames.forEach((f, i) => {
          f.scale.set(
            size * (1 + Math.sin(t * 9 + i * 2) * 0.07),
            size * (1 + Math.sin(t * 12 + i) * 0.16),
            size,
          );
          f.rotation.z = Math.sin(t * 7 + i * 3) * 0.1;
        });
        sparks.forEach((d, i) => {
          const q = (t * 0.5 + k.hash(i, 1)) % 1;
          d.position.set(Math.sin(i * 3 + q * 4) * 0.3, 0.7 + q * 2 * size, Math.cos(i * 2) * 0.2);
          d.scale.setScalar(1 - q);
        });
        lamps.forEach((m, i) => {
          m.emissiveIntensity += ((on[i] ? 0.95 : 0) - m.emissiveIntensity) * e;
          m.color.set(on[i] ? C.hot : C.white);
        });
      },
      act(name, list) {
        if (name === "parts") {
          const a = list.filter(Boolean).length;
          if (a > n && n) {
            me.play("cheer", 1.2);
            pal.play("cheer", 1.2);
          }
          n = a;
          list.forEach((v, i) => {
            on[i] = v;
          });
        }
      },
    };
  };
})();
