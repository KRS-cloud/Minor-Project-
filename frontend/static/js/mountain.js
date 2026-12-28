/* EduPath AI – 3D career mountain (Three.js, stored locally).
   <div class="sky" data-mountain='{"progress":33,"flags":[{"id":1,"done":true}]}'> with one .flag-tag button per flag.
   - The climber stands at your real progress. Flags are roadmap stages. The last flag is the summit.
   - Clicking a flag sends a "stage:select" event. A "roadmap:update" event moves the climber.
   - Stops when hidden, stays still if the system asks for less motion, and lowers its quality on slow computers.
   - Without WebGL the page still works: a drawn mountain is shown and the flag buttons stay usable. */
(function () {
  "use strict";
  const PI = Math.PI, HOT = 0xff6242, PINE = 0x14503f, WHITE = 0xffffff;
  const calm = window.matchMedia("(prefers-reduced-motion: reduce)");

  /* Shape of the land. The same function places the path, flags and trees. */
  const hash = (a, b) => { const s = Math.sin(a * 127.1 + b * 311.7) * 43758.5; return s - Math.floor(s); };
  const bump = (x, z, cx, cz, h, w) => { const q = Math.hypot(x - cx, z - cz) / w; return q < 1 ? h * Math.pow(1 - q, 1.25) : 0; };
  const height = (x, z) => Math.max(bump(x, z, 0, -.4, 6.7, 5.6), bump(x, z, -4.6, -2.2, 3.5, 3.4), bump(x, z, 4.7, -1.9, 4.2, 3.6)) + .12 * Math.sin(x * 1.7) * Math.cos(z * 1.9);

  function build(host) {
    const T = window.THREE, data = JSON.parse(host.dataset.mountain);
    const tags = [...host.querySelectorAll(".flag-tag")];
    const wide = host.hasAttribute("data-shift");       // leave room for text on the left
    const canvas = document.createElement("canvas");
    canvas.setAttribute("aria-hidden", "true");
    let gl;
    try {
      if (!T) throw new Error("three.js missing");
      gl = new T.WebGLRenderer({ canvas, antialias: true, alpha: true });
    } catch (e) { host.classList.add("no-3d"); return; }
    host.prepend(canvas);
    gl.shadowMap.enabled = true; gl.shadowMap.type = T.PCFSoftShadowMap;

    const scene = new T.Scene(), root = new T.Group(), cam = new T.PerspectiveCamera(28, 1, .1, 200);
    scene.add(root, new T.HemisphereLight(0xffffff, 0x8fb8b0, 1.5));
    const sun = new T.DirectionalLight(0xffffff, 2.3);
    sun.position.set(-7, 9, 6); sun.castShadow = true;
    const map = window.innerWidth < 700 ? 1024 : 2048;
    sun.shadow.mapSize.set(map, map); sun.shadow.bias = -.0004; sun.shadow.normalBias = .03; sun.shadow.radius = 5;
    Object.assign(sun.shadow.camera, { left: -11.5, right: 11.5, top: 11.5, bottom: -11.5, near: .1, far: 60 });
    scene.add(sun);

    const mat = (color, o) => new T.MeshStandardMaterial(Object.assign({ color, roughness: .8 }, o));
    const lit = (color, k) => mat(color, { emissive: color, emissiveIntensity: k });
    function put(parent, geo, m, p, rot) {
      const o = new T.Mesh(geo, m);
      if (p) o.position.set(p[0], p[1], p[2]);
      if (rot) o.rotation.set(rot[0], rot[1], rot[2]);
      o.castShadow = o.receiveShadow = true; parent.add(o); return o;
    }
    const group = (parent, x, y, z) => { const g = new T.Group(); g.position.set(x || 0, y || 0, z || 0); parent.add(g); return g; };
    const cyl = (a, b, h, n) => new T.CylinderGeometry(a, b, h, n || 16);

    /* Land: low-poly mesh, coloured by height */
    let land = new T.PlaneGeometry(18, 13, 62, 46); land.rotateX(-PI / 2);
    const P = land.attributes.position;
    for (let i = 0; i < P.count; i++) {
      const x = P.getX(i) + (hash(i, 1) - .5) * .2, z = P.getZ(i) + (hash(i, 2) - .5) * .2;
      P.setXYZ(i, x, Math.hypot(x / 8.6, z / 6.1) > .94 ? -.5 : height(x, z) + (hash(i, 3) - .5) * .1, z);
    }
    land = land.toNonIndexed(); land.computeVertexNormals();
    const Q = land.attributes.position, colors = [], c = new T.Color();
    for (let i = 0; i < Q.count; i += 3) {
      const y = (Q.getY(i) + Q.getY(i + 1) + Q.getY(i + 2)) / 3, n = hash(i, 7);
      c.set(y > 4.2 + n * .7 ? WHITE : y > 2.7 + n * .8 ? 0x5f9486 : y > 1.2 + n * .6 ? 0x2f705e : PINE).multiplyScalar(.94 + n * .12);
      for (let k = 0; k < 3; k++) colors.push(c.r, c.g, c.b);
    }
    land.setAttribute("color", new T.Float32BufferAttribute(colors, 3));
    put(root, land, new T.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: .95 }));
    put(root, cyl(8.5, 7.2, 1, 40), mat(0x0d382c, { flatShading: true }), [0, -.95, 0]).scale.z = .71;

    /* Path: white, with the part you have climbed in coral */
    const at = (u) => { const R = 5 * (1 - u) + .08, a = Math.sin(u * PI * 3.5 + .5) * .82, x = Math.sin(a) * R, z = -.4 + Math.cos(a) * R; return new T.Vector3(x, height(x, z) + .1, z); };
    const line = new T.CatmullRomCurve3(Array.from({ length: 90 }, (_, i) => at(i / 89)));
    put(root, new T.TubeGeometry(line, 260, .085, 8), lit(WHITE, .15));
    const tube = new T.TubeGeometry(line, 260, .115, 8), full = tube.index.count;
    put(root, tube, lit(HOT, .25));

    /* Flags */
    const n = data.flags.length, where = (i) => n < 2 ? .5 : .1 + i * .88 / (n - 1);
    const flags = data.flags.map((f, i) => {
      const p = line.getPointAt(Math.min(.985, where(i))), g = group(root, p.x, p.y, p.z);
      put(g, cyl(.035, .035, 1.15, 10), mat(WHITE), [0, .57, 0]); put(g, cyl(.2, .24, .1), mat(WHITE), [0, .03, 0]);
      const cloth = new T.PlaneGeometry(.66, .4, 8, 1); cloth.translate(.33, 0, 0);
      const flag = put(g, cloth, mat(WHITE, { side: T.DoubleSide, emissiveIntensity: .35 }), [.03, .93, 0]);
      put(g, new T.BoxGeometry(1.2, 1.5, .8), new T.MeshBasicMaterial({ visible: false }), [.2, .7, 0]).castShadow = false;
      g.userData.id = f.id;
      return { g, flag, id: f.id, size: 1, paint(done) { const k = done || i === n - 1 ? HOT : WHITE; flag.material.color.set(k); flag.material.emissive.set(k); } };
    });
    flags.forEach((f, i) => f.paint(data.flags[i].done));

    /* Climber */
    const man = group(root), body = group(man);
    man.scale.setScalar(1.25);
    put(body, new T.CapsuleGeometry(.14, .2, 6, 14), mat(HOT), [0, .42, 0]); put(body, new T.SphereGeometry(.12, 16, 12), mat(0xffe1cf), [0, .74, 0]);
    put(body, new T.SphereGeometry(.135, 16, 10, 0, 7, 0, 1.5), mat(PINE), [0, .76, 0]); put(body, new T.BoxGeometry(.2, .26, .15), mat(WHITE), [0, .46, -.17]);
    const legs = [-.07, .07].map((x) => { const l = group(body, x, .28, 0); put(l, cyl(.045, .045, .26, 8), mat(0x0d382c), [0, -.13, 0]); return l; });
    put(body, cyl(.014, .014, .75, 6), mat(WHITE), [.24, .36, .08]);

    /* Trees, tent, clouds, balloon */
    const near = line.points, spots = [];
    for (let i = 0; spots.length < 95 && i < 900; i++) {
      const x = (hash(i, 11) - .5) * 15, z = (hash(i, 12) - .5) * 11, y = height(x, z);
      if (Math.hypot(x / 8, z / 5.6) < .95 && y < 1.9 && near.every((p) => Math.hypot(p.x - x, p.z - z) > .5)) spots.push([x, y, z, .6 + hash(i, 13) * .7]);
    }
    const m4 = new T.Matrix4();
    [[.42, .8, .55, 0x1e6550], [.32, .7, 1, 0x2f7f67]].forEach(([a, h, y, col]) => {
      const geo = new T.ConeGeometry(a, h, 7); geo.translate(0, y, 0);
      const im = new T.InstancedMesh(geo, mat(col, { flatShading: true }), spots.length); im.castShadow = im.receiveShadow = true;
      spots.forEach(([x, yy, z, s], i) => im.setMatrixAt(i, m4.makeScale(s, s, s).setPosition(x, yy - .1, z))); root.add(im);
    });
    put(root, new T.ConeGeometry(.6, .75, 4), mat(HOT, { flatShading: true }), [3.3, height(3.3, 4.1) + .35, 4.1], [0, .6, 0]);
    const clouds = [[-6.4, 1.9, 4.6, .7], [5.8, 6.1, -.5, .85], [1.8, 7.6, -3, .7], [-2.6, 7.4, -3, .6]].map(([x, y, z, s]) => {
      const k = group(root, x, y, z); k.scale.setScalar(s);
      [[0, 0, .62], [.7, -.08, .48], [-.7, -.1, .46], [.25, .3, .46], [1.2, -.18, .3]].forEach(([a, b, q]) => { put(k, new T.IcosahedronGeometry(q, 2), lit(WHITE, .2), [a, b, 0]).receiveShadow = false; });
      return { k, x };
    });
    const pic = document.createElement("canvas"); pic.width = 256; pic.height = 32;
    const ink = pic.getContext("2d"); for (let i = 0; i < 8; i++) { ink.fillStyle = i % 2 ? "#fff" : "#ff6242"; ink.fillRect(i * 32, 0, 32, 32); }
    const stripes = new T.CanvasTexture(pic); stripes.colorSpace = T.SRGBColorSpace;
    const balloon = group(root, 5.6, 6, 2);
    put(balloon, new T.SphereGeometry(.72, 32, 22), mat(WHITE, { map: stripes }), [0, 1, 0]).scale.y = 1.12; put(balloon, new T.BoxGeometry(.34, .26, .34), mat(PINE), [0, -.25, 0]);
    [[-.15, -.15], [.15, .15], [-.15, .15], [.15, -.15]].forEach(([a, b]) => put(balloon, cyl(.01, .01, .6, 5), mat(WHITE), [a, .1, b]));

    /* Camera */
    const look = new T.Vector3(0, 3.75, 0), dir = new T.Vector3(.12, .32, 1).normalize(), tan = Math.tan(14 * PI / 180);
    let W = 0, H = 0, ratio = Math.min(window.devicePixelRatio || 1, 1.75);
    function size() {
      W = host.clientWidth; H = host.clientHeight; if (!W || !H) return;
      gl.setPixelRatio(ratio); gl.setSize(W, H, false);
      cam.aspect = W / H; cam.position.copy(look).addScaledVector(dir, Math.max(5.5 / tan, 7.75 / tan / cam.aspect)); cam.lookAt(look);
      const sx = wide && window.innerWidth > 900 ? .17 : 0;
      cam.setViewOffset(W, H, -sx * W, -.02 * H, W, H); cam.updateProjectionMatrix();
      if (still()) draw(30, 0);
    }

    /* Animation */
    const still = () => calm.matches || window.__stillMountain;
    const spot = (pct) => (.1 + pct / 100 * .88) * (pct >= 100 ? 1 : .97);
    let goal = spot(data.progress), u = still() ? goal : 0, yaw = 0, want = 0, px = 0, hover = null, down = null;
    const a3 = new T.Vector3(), b3 = new T.Vector3(), v = new T.Vector3();
    function draw(t, dt) {
      if (!W) return;
      const k = (s) => dt ? Math.min(1, dt * s) : 1;
      if (t > .7) u += (goal - u) * k(1.5);
      const walking = Math.abs(goal - u) > .004;
      yaw += (want + px * .1 - yaw) * k(5); root.rotation.y = yaw;
      tube.setDrawRange(0, Math.floor(full * u / 6) * 6);
      line.getPointAt(Math.min(1, u), a3); line.getPointAt(Math.min(1, u + .01), b3); man.position.copy(a3);
      if (u < .985) man.rotation.y = Math.atan2(b3.x - a3.x, b3.z - a3.z);
      legs[0].rotation.x = walking ? Math.sin(t * 11) * .6 : 0; legs[1].rotation.x = -legs[0].rotation.x;
      body.position.y = walking ? Math.abs(Math.sin(t * 11)) * .05 : Math.sin(t * 2) * .015;
      flags.forEach((f, i) => {
        const q = f.flag.geometry.attributes.position;
        for (let j = 0; j < q.count; j++) q.setZ(j, Math.sin(q.getX(j) * 7 - t * 4 + i) * .1 * q.getX(j));
        q.needsUpdate = true;
        const s = Math.min(1, Math.max(0, (t - .3 - i * .12) / .6));
        f.size += ((hover === f.id ? 1.14 : 1) - f.size) * k(10);
        f.g.scale.setScalar(Math.max(.001, (1 + 2.2 * Math.pow(s - 1, 3) + 1.2 * Math.pow(s - 1, 2)) * f.size));
      });
      clouds.forEach((o, i) => { o.k.position.x = o.x + Math.sin(t * .12 + i * 2) * 1.3; });
      balloon.position.y = 5.2 + Math.sin(t * .6) * .35; balloon.rotation.y = t * .15;
      scene.updateMatrixWorld();
      const used = [];
      flags.forEach((f, i) => {
        const el = tags[i]; if (!el) return;
        const w = el.offsetWidth, h = el.offsetHeight;
        f.g.getWorldPosition(v); v.y += 1.28; v.project(cam);
        const x = Math.max(w / 2 + 6, Math.min(W - w / 2 - 6, (v.x * .5 + .5) * W)); let y = (-v.y * .5 + .5) * H;
        used.forEach((o) => { if (Math.abs(o.x - x) < (o.w + w) / 2 + 4 && Math.abs(o.y - y) < h + 4) y = o.y - h - 4; });
        y = Math.max(h + 4, y); used.push({ x, y, w });
        el.style.transform = "translate(" + x.toFixed(1) + "px," + y.toFixed(1) + "px) translate(-50%,-100%)";
      });
      gl.render(scene, cam);
    }
    let raf = 0, t0 = performance.now(), last = 0, seen = true, slow = 0, frames = 0;
    function loop(now) {
      raf = 0; if (!seen || document.hidden || still()) return;
      const t = (now - t0) / 1000, dt = t - last; last = t;
      /* Slow computer: draw fewer pixels first, then stop moving the shadows. */
      if (dt < .5 && ++frames > 20) { slow += dt > .036 ? 1 : -.5; slow = Math.max(0, slow); if (slow > 40) { slow = 0; if (ratio > 1) { ratio = 1; size(); } else if (ratio > .7) { ratio = .7; gl.shadowMap.autoUpdate = false; size(); } } }
      draw(t, Math.min(.05, dt)); raf = requestAnimationFrame(loop);
    }
    const run = () => { if (!raf) raf = requestAnimationFrame(loop); };
    const refresh = () => { if (still()) { u = goal; draw(30, 0); } };

    /* Mouse and touch: hover, click a flag, drag to turn */
    const ray = new T.Raycaster(), m2 = new T.Vector2();
    function flagAt(e) {
      const b = canvas.getBoundingClientRect();
      m2.set((e.clientX - b.left) / b.width * 2 - 1, 1 - (e.clientY - b.top) / b.height * 2); ray.setFromCamera(m2, cam);
      const hit = ray.intersectObjects(flags.map((f) => f.g), true)[0]; if (!hit) return null;
      let o = hit.object; while (o && !o.userData.id) o = o.parent; return o ? o.userData.id : null;
    }
    const select = (id) => host.dispatchEvent(new CustomEvent("stage:select", { bubbles: true, detail: { id } }));
    canvas.addEventListener("pointerdown", (e) => { down = { x: e.clientX, w: want, m: 0 }; });
    canvas.addEventListener("pointermove", (e) => {
      const b = canvas.getBoundingClientRect(); px = (e.clientX - b.left) / b.width * 2 - 1;
      if (down && e.buttons) { const d = e.clientX - down.x; down.m = Math.max(down.m, Math.abs(d)); want = Math.max(-.7, Math.min(.7, down.w + d * .006)); }
      else { hover = flagAt(e); canvas.style.cursor = hover ? "pointer" : "grab"; }
      refresh();
    });
    canvas.addEventListener("pointerleave", () => { hover = null; px = 0; refresh(); });
    canvas.addEventListener("click", (e) => { if (down && down.m > 6) return; const id = flagAt(e); if (id) select(id); });
    document.addEventListener("roadmap:update", (e) => {
      goal = spot(e.detail.progress);
      (e.detail.flags || []).forEach((s) => { const f = flags.find((o) => o.id === s.id); if (f) f.paint(s.done); });
      refresh();
    });
    new ResizeObserver(size).observe(host);
    new IntersectionObserver((es) => { seen = es[es.length - 1].isIntersecting; if (seen) run(); }).observe(host);
    document.addEventListener("visibilitychange", run);
    calm.addEventListener("change", () => { refresh(); run(); });
    host.mountain = { draw };
    size(); run();
  }
  document.addEventListener("DOMContentLoaded", () => document.querySelectorAll("[data-mountain]").forEach(build));
})();
