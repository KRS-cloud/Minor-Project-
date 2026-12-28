/* EduPath AI 3D scenes, part 3: the land, the light, the camera and the drawing loop.
   EP.mount(host, name, data, onPick) shows one scene inside the host element.
   It pauses when hidden, stays still when the system asks for less motion, and lowers its quality on slow computers. */
(function () {
  "use strict";
  const EP = window.EP,
    kit = EP && EP.kit;
  if (!kit) return;
  const { T, PI, hash, clamp, flat, put, cloud, C } = kit;
  const calm = window.matchMedia("(prefers-reduced-motion: reduce)");

  /* ---------- The land that every section shares ---------- */
  function ground(x, z) {
    const q = Math.max(0, Math.hypot(x / 6.4, (z - 0.4) / 3.7) - 1);
    const back = clamp(-z * 0.32 + 0.1, -0.35, 1);
    return (
      Math.min(q, 1.6) * (1.7 * back) +
      Math.min(1, q * 2) * 0.3 * Math.sin(x * 0.9 + 1) * Math.cos(z * 0.8)
    );
  }
  function land(root, opt) {
    let g = new T.PlaneGeometry(60, 30, 92, 46);
    g.rotateX(-PI / 2);
    g.translate(-2, 0, -4);
    const P = g.attributes.position;
    for (let i = 0; i < P.count; i++) {
      const x = P.getX(i) + (hash(i, 1) - 0.5) * 0.3,
        z = P.getZ(i) + (hash(i, 2) - 0.5) * 0.3,
        far = Math.min(1, Math.max(0, Math.hypot(x / 6.4, (z - 0.4) / 3.7) - 1) * 2);
      P.setXYZ(i, x, ground(x, z) + (hash(i, 3) - 0.5) * 0.22 * far - 0.012, z);
    }
    g = g.toNonIndexed();
    g.computeVertexNormals();
    const Q = g.attributes.position,
      col = [],
      c = new T.Color();
    for (let i = 0; i < Q.count; i += 3) {
      const y = (Q.getY(i) + Q.getY(i + 1) + Q.getY(i + 2)) / 3,
        n = hash(i, 7);
      c.set(y > 1.3 + n * 0.5 ? 0x5f9d8d : y > 0.35 ? 0x86b9ac : 0xb9d9d1).multiplyScalar(
        0.95 + n * 0.1,
      );
      for (let k = 0; k < 3; k++) col.push(c.r, c.g, c.b);
    }
    g.setAttribute("color", new T.Float32BufferAttribute(col, 3));
    put(
      root,
      g,
      new T.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.95 }),
    ).castShadow = false;
    /* pale mountains far away */
    [
      [-13, 7.5, 5.6, -13],
      [-6.5, 5.6, 4.6, -15],
      [0.8, 8.6, 6.2, -16],
      [8, 6.4, 5, -14],
      [15, 8, 6, -17],
    ].forEach(([x, h, r, z], i) => {
      const a = new T.ConeGeometry(r, h, 7, 5),
        q = a.attributes.position;
      for (let j = 0; j < q.count; j++)
        if (Math.abs(q.getY(j)) < h / 2 - 0.01) {
          q.setX(
            j,
            q.getX(j) *
              (1 + (hash(Math.round(q.getX(j) * 9), i + Math.round(q.getY(j) * 5)) - 0.5) * 0.28),
          );
        }
      let b = a.toNonIndexed();
      b.computeVertexNormals();
      const w = b.attributes.position,
        cc = [],
        k = new T.Color();
      for (let j = 0; j < w.count; j += 3) {
        const y = (w.getY(j) + w.getY(j + 1) + w.getY(j + 2)) / 3;
        k.set(y > h * 0.17 ? 0xffffff : y > -h * 0.1 ? 0xb9d8d4 : 0xa3cac4);
        for (let n = 0; n < 3; n++) cc.push(k.r, k.g, k.b);
      }
      b.setAttribute("color", new T.Float32BufferAttribute(cc, 3));
      const m = put(
        root,
        b,
        new T.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 1 }),
        [x, h / 2 - 0.8, z],
        [0, i * 1.3, 0],
      );
      m.castShadow = m.receiveShadow = false;
    });
    /* trees */
    const spots = [],
      keep = opt.clear || (() => true);
    for (let i = 0; spots.length < 84 && i < 1500; i++) {
      const x = -2 + (hash(i, 11) - 0.5) * 34,
        z = -9 + hash(i, 12) * 13,
        q = Math.hypot(x / 6.4, (z - 0.4) / 3.7);
      if (q > 1.14 && z < 1.6 && keep(x, z))
        spots.push([x, ground(x, z), z, 0.8 + hash(i, 13) * 0.9]);
    }
    const m4 = new T.Matrix4();
    [
      [0.52, 1, 0.7, 0x1e6550],
      [0.4, 0.9, 1.25, 0x2f7f67],
    ].forEach(([a, h, y, color]) => {
      const geo = new T.ConeGeometry(a, h, 7);
      geo.translate(0, y, 0);
      const im = new T.InstancedMesh(geo, flat(color), spots.length);
      im.castShadow = im.receiveShadow = true;
      spots.forEach(([x, yy, z, s], i) =>
        im.setMatrixAt(i, m4.makeScale(s, s, s).setPosition(x, yy - 0.12, z)),
      );
      root.add(im);
    });
    /* small stones and flowers near the front */
    for (let i = 0; i < 16; i++) {
      const x = (hash(i, 21) - 0.5) * 15 - 1,
        z = 1.9 + hash(i, 22) * 2;
      if (keep(x, z))
        put(
          root,
          new T.IcosahedronGeometry(0.09 + hash(i, 23) * 0.13, 0),
          flat(i % 3 ? C.white : C.leaf),
          [x, 0.04, z],
        );
    }
    return [
      cloud(root, [-7.5, 6, -5], 0.95),
      cloud(root, [4.4, 6.6, -5], 0.8),
      cloud(root, [-1, 7.3, -7], 0.75),
    ];
  }

  /* ---------- Engine: one canvas, one light, one camera ---------- */
  EP.mount = function (host, name, data, onPick) {
    const canvas = document.createElement("canvas");
    canvas.setAttribute("aria-hidden", "true");
    let gl;
    try {
      gl = new T.WebGLRenderer({ canvas, antialias: true, alpha: true });
    } catch (e) {
      return null;
    }
    host.prepend(canvas);
    gl.shadowMap.enabled = true;
    gl.shadowMap.type = T.PCFSoftShadowMap;
    const scene = new T.Scene(),
      cam = new T.PerspectiveCamera(28, 1, 0.1, 200);
    scene.add(new T.HemisphereLight(0xffffff, 0x8fb8b0, 1.5));
    const sun = new T.DirectionalLight(0xffffff, 2.3);
    sun.position.set(-7, 10, 8);
    sun.castShadow = true;
    const ms = window.innerWidth < 700 ? 1024 : 2048;
    sun.shadow.mapSize.set(ms, ms);
    sun.shadow.bias = -0.0004;
    sun.shadow.normalBias = 0.03;
    sun.shadow.radius = 5;
    Object.assign(sun.shadow.camera, {
      left: -11,
      right: 10,
      top: 10,
      bottom: -9,
      near: 0.1,
      far: 45,
    });
    scene.add(sun);
    const still = () => calm.matches || window.__still3d,
      v = new T.Vector3(),
      ray = new T.Raycaster(),
      m2 = new T.Vector2();
    let cur = null,
      W = 0,
      H = 0,
      ratio = Math.min(window.devicePixelRatio || 1, 1.75),
      t = 0,
      enter = 0,
      look = null,
      tweens = [],
      yaw = 0,
      want = 0,
      down = null,
      hot = null;
    /* Every movement in a scene goes through "to", so it also works when motion is turned off. */
    const to = (dur, fn, o) => {
      o = o || {};
      if (still()) {
        fn(1);
        if (o.end) o.end();
        return;
      }
      tweens.push({ a: t + (o.delay || 0), dur, fn, end: o.end, linear: o.linear });
    };
    const K = Object.assign({}, kit, { ground, to, still });
    K.hop = (ch, a, b, h, dur, end) => {
      ch.play("cheer", dur);
      to(
        dur,
        (q) => {
          ch.g.position.set(
            a[0] + (b[0] - a[0]) * q,
            a[1] + (b[1] - a[1]) * q + Math.sin(q * PI) * h,
            a[2] + (b[2] - a[2]) * q,
          );
        },
        { linear: true, end },
      );
    };
    function size() {
      W = host.clientWidth;
      H = host.clientHeight;
      if (!W || !H) return;
      gl.setPixelRatio(ratio);
      gl.setSize(W, H, false);
      cam.aspect = W / H;
      if (still()) shot(0);
    }
    function camera() {
      const wide = window.innerWidth > 991,
        a = cam.aspect,
        tan = Math.tan((14 * PI) / 180),
        f = cur.fit || [4.9, 3.75, 2.5],
        q = 1 - Math.pow(1 - Math.min(1, enter / 1.3), 3);
      const d = Math.max(f[1] / tan, f[0] / tan / (a * (wide ? 0.57 : 0.98))) * (1.14 - 0.14 * q),
        an = yaw + (1 - q) * 0.4;
      cam.position.set(Math.sin(an) * d, f[2] + d * 0.2, Math.cos(an) * d);
      cam.lookAt(0, f[2], 0);
      cam.setViewOffset(W, H, wide ? -0.185 * W : 0, 0, W, H);
      cam.updateProjectionMatrix();
      cam.updateMatrixWorld();
    }
    function step(dt) {
      t += dt;
      enter += dt;
      yaw += (want + (look && !down ? look.x * 0.06 : 0) - yaw) * Math.min(1, dt * 5 || 1);
      tweens = tweens.filter((w) => {
        if (t < w.a) return true;
        const q = Math.min(1, (t - w.a) / w.dur);
        w.fn(w.linear ? q : q * q * (3 - 2 * q));
        if (q >= 1) {
          if (w.end) w.end();
          return false;
        }
        return true;
      });
      cur.chars.forEach((c) => c.tick(t, dt, look));
      cur.sky.forEach((c, i) => {
        c.position.x += Math.sin(t * 0.12 + i * 2) * dt * 0.16;
      });
      if (cur.update) cur.update(t, dt);
    }
    function render() {
      camera();
      scene.updateMatrixWorld();
      const used = [];
      cur.tags.forEach((a) => {
        const el = a.el;
        if (!el || el.hidden) return;
        const w = el.offsetWidth,
          h = el.offsetHeight;
        a.obj.getWorldPosition(v);
        v.y += a.dy || 0;
        v.z += a.dz || 0;
        v.project(cam);
        const min = window.innerWidth > 991 ? W * 0.4 : 0,
          x = clamp((v.x * 0.5 + 0.5) * W, min + w / 2 + 6, W - w / 2 - 6);
        let y = (-v.y * 0.5 + 0.5) * H;
        used.forEach((o) => {
          if (Math.abs(o.x - x) < (o.w + w) / 2 + 4 && y > o.y - o.h - 4 && y - h < o.y + 4)
            y = o.y - o.h - 4;
        });
        y = clamp(y, h + 6, H - 4);
        used.push({ x, y, w, h });
        el.style.transform =
          "translate(" + x.toFixed(1) + "px," + y.toFixed(1) + "px) translate(-50%,-100%)";
      });
      gl.render(scene, cam);
    }
    function shot(sec) {
      if (!cur || !W) return;
      for (let s = 0; s < sec; s += 1 / 30) step(1 / 30);
      if (still()) {
        enter = 9;
        step(0);
      }
      render();
    }
    let raf = 0,
      last = 0,
      seen = true,
      slow = 0;
    function loop(now) {
      raf = 0;
      if (!cur || !seen || document.hidden || still() || window.__stop3d) return;
      const dt = Math.min(0.05, (now - last) / 1000 || 0),
        real = (now - last) / 1000;
      last = now;
      if (enter > 1 && real < 0.5) {
        slow = Math.max(0, slow + (real > 0.036 ? 1 : -0.5));
        if (slow > 40) {
          slow = 0;
          if (ratio > 1) {
            ratio = 1;
            size();
          } else if (ratio > 0.7) {
            ratio = 0.7;
            size();
          } else gl.shadowMap.autoUpdate = false;
        }
      }
      if (W) {
        step(dt);
        render();
      }
      raf = requestAnimationFrame(loop);
    }
    const run = () => {
      if (!raf) raf = requestAnimationFrame(loop);
    };
    function find(e) {
      const b = canvas.getBoundingClientRect();
      m2.set(((e.clientX - b.left) / b.width) * 2 - 1, 1 - ((e.clientY - b.top) / b.height) * 2);
      ray.setFromCamera(m2, cam);
      const list = cur.picks.map((p) => p.obj).concat(cur.chars.map((c) => c.g)),
        hit = ray.intersectObjects(list, true)[0];
      if (!hit) return null;
      let o = hit.object;
      while (o && !list.includes(o)) o = o.parent;
      const i = list.indexOf(o);
      return i < cur.picks.length ? cur.picks[i] : { ch: cur.chars[i - cur.picks.length] };
    }
    canvas.addEventListener("pointerdown", (e) => {
      down = { x: e.clientX, w: want, m: 0 };
    });
    window.addEventListener("pointerup", () => {
      setTimeout(() => {
        down = null;
      }, 0);
    });
    window.addEventListener("pointermove", (e) => {
      if (!cur || !W) return;
      const b = canvas.getBoundingClientRect();
      look = {
        x: clamp(((e.clientX - b.left) / b.width) * 2 - 1.3, -1, 1),
        y: clamp(1 - ((e.clientY - b.top) / b.height) * 2, -1, 1),
      };
      if (down && e.buttons) {
        const d = e.clientX - down.x;
        down.m = Math.max(down.m, Math.abs(d));
        want = clamp(down.w - d * 0.004, -0.5, 0.5);
      } else if (e.target === canvas) {
        hot = find(e);
        canvas.style.cursor = hot ? "pointer" : "grab";
      }
      if (still()) render();
    });
    canvas.addEventListener("click", (e) => {
      if (down && down.m > 6) return;
      const p = find(e);
      if (!p) return;
      if (p.ch) {
        p.ch.play("wave", 1.8);
        if (still()) shot(0);
      } else onPick(p.act, p.arg);
    });
    new ResizeObserver(size).observe(host);
    new IntersectionObserver((es) => {
      seen = es[es.length - 1].isIntersecting;
      if (seen) run();
    }).observe(host);
    document.addEventListener("visibilitychange", run);
    calm.addEventListener("change", () => {
      shot(0);
      run();
    });

    /* Build the scene and its labels. A label with an action is a button, the other one is the speech bubble. */
    const root = new T.Group();
    cur = Object.assign(
      { picks: [], tags: [], chars: [] },
      EP.scenes[name](Object.assign({ root }, K), data),
    );
    cur.root = root;
    cur.sky = land(root, cur);
    scene.add(root);
    host.dataset.scene = name;
    cur.tags.forEach((a) => {
      const b = (a.el = document.createElement(a.act ? "button" : "span"));
      if (a.act) {
        b.type = "button";
        b.addEventListener("click", () => onPick(a.act, a.arg));
      }
      b.className = "flag-tag wide" + (a.act ? "" : " bubble");
      b.textContent = a.label || "";
      b.hidden = !a.label;
      host.append(b);
    });
    cur.chars.forEach((c) => c.play("wave", 2.4));
    size();
    run();
    return {
      act(what, arg) {
        if (cur.act) cur.act(what, arg);
        if (still()) shot(0);
      },
      say(text) {
        const a = cur.tags.find((o) => !o.act);
        if (a) {
          a.el.textContent = text;
          a.el.hidden = !text;
          if (still()) render();
        }
      },
      mark(arg) {
        cur.tags.forEach((a) => {
          if (a.act) a.el.setAttribute("aria-pressed", String(a.arg === arg));
        });
      },
      shot,
    };
  };
})();
