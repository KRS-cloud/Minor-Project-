/* EduPath AI 3D scenes, part 1: colors, simple shapes and small objects.
   Everything is built from code, so there are no model files to download. */
(function () {
  "use strict";
  const T = window.THREE,
    PI = Math.PI;
  const C = {
    hot: 0xff6242,
    pine: 0x14503f,
    deep: 0x0d382c,
    mid: 0x2f705e,
    leaf: 0x3d8a73,
    sage: 0x7fb0a3,
    mist: 0xc4dcd8,
    ice: 0xe3f1f3,
    water: 0x86c6d2,
    skin: 0xffe1cf,
    white: 0xffffff,
    ink: 0x0b2a21,
  };
  const EP = (window.EP = { scenes: {}, kit: null });
  if (!T) return; // the pages still work without 3D

  const hash = (a, b) => {
    const s = Math.sin(a * 127.1 + b * 311.7) * 43758.5;
    return s - Math.floor(s);
  }; // the same "random" number every time
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

  /* ---------- Basic shapes ---------- */
  const mats = {};
  const mat = (color, o) =>
    o
      ? new T.MeshStandardMaterial(Object.assign({ color, roughness: 0.78 }, o))
      : (mats[color] = mats[color] || new T.MeshStandardMaterial({ color, roughness: 0.78 }));
  const flat = (color) => mat(color, { flatShading: true, roughness: 0.95 });
  const glow = (color, k) => mat(color, { emissive: color, emissiveIntensity: k });
  function put(parent, geo, m, p, rot, scale) {
    const o = new T.Mesh(geo, typeof m === "number" ? mat(m) : m);
    if (p) o.position.set(p[0], p[1], p[2]);
    if (rot) o.rotation.set(rot[0], rot[1], rot[2]);
    if (scale) o.scale.set(scale[0], scale[1], scale[2]);
    o.castShadow = o.receiveShadow = true;
    parent.add(o);
    return o;
  }
  const group = (parent, x, y, z) => {
    const g = new T.Group();
    g.position.set(x || 0, y || 0, z || 0);
    if (parent) parent.add(g);
    return g;
  };
  const ball = (r) => new T.SphereGeometry(r, 28, 20);
  const cyl = (a, b, h, n) => new T.CylinderGeometry(a, b, h, n || 24);
  const cap = (r, l) => new T.CapsuleGeometry(r, l, 6, 16);
  const box = (w, h, d) => new T.BoxGeometry(w, h, d);
  const cone = (r, h, n) => new T.ConeGeometry(r, h, n || 20);
  const ring = (r, t) => new T.TorusGeometry(r, t, 12, 40);
  function rbox(w, h, d, r) {
    // box with round corners
    const a = w / 2 - r,
      b = h / 2 - r,
      s = new T.Shape();
    s.absarc(a, b, r * 0.5, 0, PI / 2);
    s.absarc(-a, b, r * 0.5, PI / 2, PI);
    s.absarc(-a, -b, r * 0.5, PI, PI * 1.5);
    s.absarc(a, -b, r * 0.5, PI * 1.5, PI * 2);
    const g = new T.ExtrudeGeometry(s, {
      depth: Math.max(0.001, d - r),
      bevelEnabled: true,
      bevelSize: r * 0.5,
      bevelThickness: r * 0.5,
      bevelSegments: 4,
      curveSegments: 6,
    });
    g.translate(0, 0, -(d - r) / 2);
    return g;
  }
  function paint(w, h, fn) {
    const c = document.createElement("canvas");
    c.width = w;
    c.height = h;
    fn(c.getContext("2d"), w, h);
    const t = new T.CanvasTexture(c);
    t.colorSpace = T.SRGBColorSpace;
    t.anisotropy = 4;
    return t;
  }

  /* ---------- Objects used in many scenes ---------- */
  let pageMat;
  function sheet(parent, p, s) {
    // a paper page with text lines
    pageMat =
      pageMat ||
      mat(C.white, {
        map: paint(128, 168, (g, w, h) => {
          g.fillStyle = "#fff";
          g.fillRect(0, 0, w, h);
          g.fillStyle = "#ff6242";
          g.fillRect(16, 18, 56, 12);
          g.fillStyle = "#7fb0a3";
          for (let i = 0; i < 8; i++) g.fillRect(16, 46 + i * 14, i % 3 === 2 ? 60 : 96, 5);
        }),
      });
    const g = group(parent, p[0], p[1], p[2]);
    put(
      g,
      box(0.78, 1.02, 0.05),
      [C.white, C.white, C.white, C.white, 0, 0].map((c, i) => (i > 3 ? pageMat : mat(c))),
    );
    g.scale.setScalar(s || 1);
    return g;
  }
  function book(parent, w, h, d, color, p, rot) {
    // lying flat: w wide, h thick, d deep
    const g = group(parent, p[0], p[1], p[2]);
    if (rot) g.rotation.set(rot[0], rot[1], rot[2]);
    put(g, box(w * 0.95, h * 0.72, d * 0.94), C.white, [w * 0.01, 0, 0]);
    put(g, box(w, h * 0.14, d), color, [0, h * 0.43, 0]);
    put(g, box(w, h * 0.14, d), color, [0, -h * 0.43, 0]);
    put(g, box(w * 0.05, h, d), color, [-w * 0.5, 0, 0]);
    return g;
  }
  function openBook(parent, p, s) {
    // big open book with curved pages
    const g = group(parent, p[0], p[1], p[2]);
    g.scale.setScalar(s || 1);
    put(g, rbox(3.1, 0.12, 2.1, 0.06), C.hot, [0, 0.06, 0]);
    [-1, 1].forEach((side) => {
      const geo = new T.PlaneGeometry(1.45, 1.95, 12, 1);
      geo.rotateX(-PI / 2);
      const q = geo.attributes.position;
      for (let i = 0; i < q.count; i++) {
        const u = (q.getX(i) * side + 0.725) / 1.45;
        q.setY(i, 0.16 + Math.sin(Math.min(1, u * 1.15) * PI) * 0.2 * (1 - u * 0.4));
      }
      geo.computeVertexNormals();
      put(g, geo, mat(C.white, { side: T.DoubleSide }), [side * 0.73, 0, 0]);
      for (let i = 0; i < 6; i++)
        put(g, box(i % 3 === 2 ? 0.55 : 0.95, 0.012, 0.05), C.sage, [
          side * 0.78,
          0.3 - Math.abs(0.0),
          -0.65 + i * 0.25,
        ]).castShadow = false;
    });
    return g;
  }
  function gear(parent, r, color, p) {
    const s = new T.Shape(),
      n = 9;
    for (let i = 0; i < n * 4; i++) {
      const a = (i / (n * 4)) * PI * 2,
        q = i % 4 < 2 ? r : r * 0.78;
      s[i ? "lineTo" : "moveTo"](Math.cos(a) * q, Math.sin(a) * q);
    }
    const h = new T.Path();
    h.absarc(0, 0, r * 0.34, 0, PI * 2, true);
    s.holes.push(h);
    const g = new T.ExtrudeGeometry(s, {
      depth: r * 0.35,
      bevelEnabled: true,
      bevelSize: 0.02,
      bevelThickness: 0.02,
      bevelSegments: 2,
    });
    g.translate(0, 0, -r * 0.17);
    return put(parent, g, color, p);
  }
  function lens(parent, r, p) {
    // magnifying glass
    const g = group(parent, p[0], p[1], p[2]);
    put(g, ring(r, r * 0.15), C.hot);
    put(g, cyl(r * 0.13, r * 0.16, r * 1.4), C.deep, [r * 1.15, -r * 1.15, 0], [0, 0, PI / 4]);
    put(
      g,
      new T.CircleGeometry(r, 30),
      mat(C.ice, { transparent: true, opacity: 0.55, side: T.DoubleSide }),
    ).castShadow = false;
    return g;
  }
  function bars(parent, p, s) {
    const g = group(parent, p[0], p[1], p[2]);
    g.scale.setScalar(s || 1);
    [
      [0.5, C.white],
      [0.85, C.sage],
      [1.25, C.hot],
    ].forEach(([h, c], i) => put(g, rbox(0.3, h, 0.3, 0.08), c, [(i - 1) * 0.4, h / 2, 0]));
    return g;
  }
  function flag(parent, p, color, s) {
    const g = group(parent, p[0], p[1], p[2]);
    g.scale.setScalar(s || 1);
    put(g, cyl(0.04, 0.04, 1.7, 10), C.white, [0, 0.85, 0]);
    const c = new T.PlaneGeometry(0.85, 0.52, 8, 1);
    c.translate(0.425, 0, 0);
    const f = put(
      g,
      c,
      mat(color, { side: T.DoubleSide, emissive: color, emissiveIntensity: 0.25 }),
      [0.03, 1.4, 0],
    );
    g.wave = (t) => {
      const q = f.geometry.attributes.position;
      for (let j = 0; j < q.count; j++)
        q.setZ(j, Math.sin(q.getX(j) * 6 - t * 4) * 0.12 * q.getX(j));
      q.needsUpdate = true;
    };
    g.cloth = f;
    return g;
  }
  function cloud(parent, p, s, color) {
    const g = group(parent, p[0], p[1], p[2]),
      m = glow(color || C.white, 0.2);
    g.scale.setScalar(s);
    [
      [0, 0, 0.62],
      [0.7, -0.08, 0.48],
      [-0.7, -0.1, 0.46],
      [0.25, 0.3, 0.46],
      [1.2, -0.18, 0.3],
    ].forEach(([a, b, r]) => {
      put(g, new T.IcosahedronGeometry(r, 3), m, [a, b, 0]).receiveShadow = false;
    });
    g.mat = m;
    return g;
  }

  EP.kit = {
    T,
    C,
    PI,
    hash,
    clamp,
    mat,
    flat,
    glow,
    put,
    group,
    ball,
    cyl,
    cap,
    box,
    cone,
    ring,
    rbox,
    paint,
    sheet,
    book,
    openBook,
    gear,
    lens,
    bars,
    flag,
    cloud,
  };
})();
