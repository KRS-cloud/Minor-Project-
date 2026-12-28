/* EduPath AI – 3D career mountain (Three.js, stored locally).

   How to use it:
     <div class="sky" data-mountain='{"progress":33,"flags":[{"id":1,"done":true}]}'>
   with one .flag-tag button inside it for each flag.

   - The climber stands at your real progress. Flags are roadmap stages, the last one is the summit.
   - Clicking a flag sends a "stage:select" event. A "roadmap:update" event moves the climber.
   - It stops when hidden, stays still if the system asks for less motion, and lowers its
     quality on slow computers.
   - Without WebGL the page still works: a drawn mountain is shown and the flag buttons stay usable.

   Parts of this file: 1 land shape, 2 materials and helpers, 3 objects, 4 the scene that joins them. */
(function () {
  "use strict";
  const THREE = window.THREE;
  const PI = Math.PI;
  const CORAL = 0xff6242;
  const PINE = 0x14503f;
  const DARK_PINE = 0x0d382c;
  const WHITE = 0xffffff;
  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
  const isStill = () => reducedMotion.matches || window.__stillMountain;
  const clamp = (value, min, max) => Math.max(min, Math.min(max, value));

  /* ---------- 1. Shape of the land ----------
     The same height function places the path, the flags and the trees. */

  /* A repeatable "random" number between 0 and 1, so the mountain always looks the same. */
  function noise(a, b) {
    const value = Math.sin(a * 127.1 + b * 311.7) * 43758.5;
    return value - Math.floor(value);
  }

  function peak(x, z, centerX, centerZ, height, width) {
    const distance = Math.hypot(x - centerX, z - centerZ) / width;
    return distance < 1 ? height * Math.pow(1 - distance, 1.25) : 0;
  }

  function landHeight(x, z) {
    const mainPeak = peak(x, z, 0, -0.4, 6.7, 5.6);
    const leftPeak = peak(x, z, -4.6, -2.2, 3.5, 3.4);
    const rightPeak = peak(x, z, 4.7, -1.9, 4.2, 3.6);
    const ripples = 0.12 * Math.sin(x * 1.7) * Math.cos(z * 1.9);
    return Math.max(mainPeak, leftPeak, rightPeak) + ripples;
  }

  /* The path winds around the main peak. part: 0 = bottom, 1 = summit. */
  function pathPoint(part) {
    const radius = 5 * (1 - part) + 0.08;
    const angle = Math.sin(part * PI * 3.5 + 0.5) * 0.82;
    const x = Math.sin(angle) * radius;
    const z = -0.4 + Math.cos(angle) * radius;
    return new THREE.Vector3(x, landHeight(x, z) + 0.1, z);
  }

  /* ---------- 2. Materials and helpers ---------- */
  function matte(color, options) {
    return new THREE.MeshStandardMaterial({ color, roughness: 0.8, ...options });
  }

  function glowing(color, strength) {
    return matte(color, { emissive: color, emissiveIntensity: strength });
  }

  function addMesh(parent, geometry, material, position = [0, 0, 0], rotation = [0, 0, 0]) {
    const mesh = new THREE.Mesh(geometry, material);
    mesh.position.set(...position);
    mesh.rotation.set(...rotation);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    parent.add(mesh);
    return mesh;
  }

  function addGroup(parent, x = 0, y = 0, z = 0) {
    const group = new THREE.Group();
    group.position.set(x, y, z);
    parent.add(group);
    return group;
  }

  function cylinder(topRadius, bottomRadius, height, sides = 16) {
    return new THREE.CylinderGeometry(topRadius, bottomRadius, height, sides);
  }

  /* ---------- 3. Objects ---------- */
  function addLights(scene) {
    const sun = new THREE.DirectionalLight(WHITE, 2.3);
    const shadowSize = window.innerWidth < 700 ? 1024 : 2048;
    sun.position.set(-7, 9, 6);
    sun.castShadow = true;
    sun.shadow.mapSize.set(shadowSize, shadowSize);
    sun.shadow.bias = -0.0004;
    sun.shadow.normalBias = 0.03;
    sun.shadow.radius = 5;
    const area = { left: -11.5, right: 11.5, top: 11.5, bottom: -11.5, near: 0.1, far: 60 };
    Object.assign(sun.shadow.camera, area);
    scene.add(new THREE.HemisphereLight(WHITE, 0x8fb8b0, 1.5), sun);
  }

  function addLand(world) {
    let land = new THREE.PlaneGeometry(18, 13, 62, 46);
    land.rotateX(-PI / 2);
    shapeLand(land.attributes.position);
    land = land.toNonIndexed();
    land.computeVertexNormals();
    land.setAttribute("color", landColors(land.attributes.position));

    const surface = { vertexColors: true, flatShading: true, roughness: 0.95 };
    addMesh(world, land, new THREE.MeshStandardMaterial(surface));
    const base = matte(DARK_PINE, { flatShading: true });
    addMesh(world, cylinder(8.5, 7.2, 1, 40), base, [0, -0.95, 0]).scale.z = 0.71;
  }

  function shapeLand(points) {
    for (let i = 0; i < points.count; i++) {
      const x = points.getX(i) + (noise(i, 1) - 0.5) * 0.2;
      const z = points.getZ(i) + (noise(i, 2) - 0.5) * 0.2;
      const isOutside = Math.hypot(x / 8.6, z / 6.1) > 0.94;
      const y = isOutside ? -0.5 : landHeight(x, z) + (noise(i, 3) - 0.5) * 0.1;
      points.setXYZ(i, x, y, z);
    }
  }

  /* One colour per triangle: dark green at the bottom, snow at the top. */
  function landColors(points) {
    const colors = [];
    const color = new THREE.Color();
    for (let i = 0; i < points.count; i += 3) {
      const height = (points.getY(i) + points.getY(i + 1) + points.getY(i + 2)) / 3;
      const random = noise(i, 7);
      color.set(colorAtHeight(height, random)).multiplyScalar(0.94 + random * 0.12);
      for (let corner = 0; corner < 3; corner++) colors.push(color.r, color.g, color.b);
    }
    return new THREE.Float32BufferAttribute(colors, 3);
  }

  function colorAtHeight(height, random) {
    if (height > 4.2 + random * 0.7) return WHITE;
    if (height > 2.7 + random * 0.8) return 0x5f9486;
    if (height > 1.2 + random * 0.6) return 0x2f705e;
    return PINE;
  }

  /* A white path, covered in coral up to the climber. */
  function addPath(world) {
    const points = Array.from({ length: 90 }, (_, i) => pathPoint(i / 89));
    const curve = new THREE.CatmullRomCurve3(points);
    addMesh(world, new THREE.TubeGeometry(curve, 260, 0.085, 8), glowing(WHITE, 0.15));
    const climbed = new THREE.TubeGeometry(curve, 260, 0.115, 8);
    const climbedLength = climbed.index.count;
    addMesh(world, climbed, glowing(CORAL, 0.25));
    return {
      curve,
      showClimbed(part) {
        climbed.setDrawRange(0, Math.floor((climbedLength * part) / 6) * 6);
      },
    };
  }

  function addFlag(world, curve, data, index, count) {
    const isSummit = index === count - 1;
    const part = count < 2 ? 0.5 : 0.1 + (index * 0.88) / (count - 1);
    const place = curve.getPointAt(Math.min(0.985, part));
    const group = addGroup(world, place.x, place.y, place.z);
    group.userData.id = data.id;

    addMesh(group, cylinder(0.035, 0.035, 1.15, 10), matte(WHITE), [0, 0.57, 0]);
    addMesh(group, cylinder(0.2, 0.24, 0.1), matte(WHITE), [0, 0.03, 0]);
    const clothShape = new THREE.PlaneGeometry(0.66, 0.4, 8, 1);
    clothShape.translate(0.33, 0, 0);
    const clothMaterial = matte(WHITE, { side: THREE.DoubleSide, emissiveIntensity: 0.35 });
    const cloth = addMesh(group, clothShape, clothMaterial, [0.03, 0.93, 0]);

    // An invisible box makes the flag easier to click.
    const invisible = new THREE.MeshBasicMaterial({ visible: false });
    const clickArea = addMesh(group, new THREE.BoxGeometry(1.2, 1.5, 0.8), invisible);
    clickArea.position.set(0.2, 0.7, 0);
    clickArea.castShadow = false;

    const flag = {
      id: data.id,
      group,
      size: 1,
      setDone(done) {
        const color = done || isSummit ? CORAL : WHITE;
        clothMaterial.color.set(color);
        clothMaterial.emissive.set(color);
      },
      wave(time) {
        const points = cloth.geometry.attributes.position;
        for (let i = 0; i < points.count; i++) {
          const x = points.getX(i);
          points.setZ(i, Math.sin(x * 7 - time * 4 + index) * 0.1 * x);
        }
        points.needsUpdate = true;
      },
      /* Flags pop up one after the other, and grow a little under the mouse. */
      grow(time, isHovered, ease) {
        const start = clamp((time - 0.3 - index * 0.12) / 0.6, 0, 1);
        const pop = 1 + 2.2 * Math.pow(start - 1, 3) + 1.2 * Math.pow(start - 1, 2);
        flag.size += ((isHovered ? 1.14 : 1) - flag.size) * ease;
        group.scale.setScalar(Math.max(0.001, pop * flag.size));
      },
    };
    flag.setDone(data.done);
    return flag;
  }

  function addClimber(world) {
    const climber = addGroup(world);
    const body = addGroup(climber);
    climber.scale.setScalar(1.25);
    addMesh(body, new THREE.CapsuleGeometry(0.14, 0.2, 6, 14), matte(CORAL), [0, 0.42, 0]);
    addMesh(body, new THREE.SphereGeometry(0.12, 16, 12), matte(0xffe1cf), [0, 0.74, 0]);
    const cap = new THREE.SphereGeometry(0.135, 16, 10, 0, 7, 0, 1.5);
    addMesh(body, cap, matte(PINE), [0, 0.76, 0]);
    const backpack = new THREE.BoxGeometry(0.2, 0.26, 0.15);
    addMesh(body, backpack, matte(WHITE), [0, 0.46, -0.17]);
    const [leftLeg, rightLeg] = [-0.07, 0.07].map((x) => {
      const leg = addGroup(body, x, 0.28, 0);
      addMesh(leg, cylinder(0.045, 0.045, 0.26, 8), matte(DARK_PINE), [0, -0.13, 0]);
      return leg;
    });
    const stick = cylinder(0.014, 0.014, 0.75, 6);
    addMesh(body, stick, matte(WHITE), [0.24, 0.36, 0.08]);

    return {
      placeOn(curve, part) {
        const here = curve.getPointAt(Math.min(1, part));
        const ahead = curve.getPointAt(Math.min(1, part + 0.01));
        climber.position.copy(here);
        if (part < 0.985) {
          climber.rotation.y = Math.atan2(ahead.x - here.x, ahead.z - here.z);
        }
      },
      animate(time, isWalking) {
        const step = Math.sin(time * 11);
        leftLeg.rotation.x = isWalking ? step * 0.6 : 0;
        rightLeg.rotation.x = -leftLeg.rotation.x;
        body.position.y = isWalking ? Math.abs(step) * 0.05 : Math.sin(time * 2) * 0.015;
      },
    };
  }

  function addTrees(world, pathPoints) {
    const spots = findTreeSpots(pathPoints);
    const layers = [
      { radius: 0.42, height: 0.8, y: 0.55, color: 0x1e6550 },
      { radius: 0.32, height: 0.7, y: 1, color: 0x2f7f67 },
    ];
    const matrix = new THREE.Matrix4();
    layers.forEach((layer) => {
      const cone = new THREE.ConeGeometry(layer.radius, layer.height, 7);
      cone.translate(0, layer.y, 0);
      const material = matte(layer.color, { flatShading: true });
      // One instanced mesh draws all trees at once, which is much faster.
      const trees = new THREE.InstancedMesh(cone, material, spots.length);
      trees.castShadow = true;
      trees.receiveShadow = true;
      spots.forEach(({ x, y, z, size }, i) => {
        trees.setMatrixAt(i, matrix.makeScale(size, size, size).setPosition(x, y - 0.1, z));
      });
      world.add(trees);
    });
  }

  /* Up to 95 places on low land that are not on the path. */
  function findTreeSpots(pathPoints) {
    const spots = [];
    for (let i = 0; spots.length < 95 && i < 900; i++) {
      const x = (noise(i, 11) - 0.5) * 15;
      const z = (noise(i, 12) - 0.5) * 11;
      const y = landHeight(x, z);
      const isOnLand = Math.hypot(x / 8, z / 5.6) < 0.95 && y < 1.9;
      const isOffPath = pathPoints.every((p) => Math.hypot(p.x - x, p.z - z) > 0.5);
      if (isOnLand && isOffPath) spots.push({ x, y, z, size: 0.6 + noise(i, 13) * 0.7 });
    }
    return spots;
  }

  function addTent(world) {
    const position = [3.3, landHeight(3.3, 4.1) + 0.35, 4.1];
    const tent = new THREE.ConeGeometry(0.6, 0.75, 4);
    addMesh(world, tent, matte(CORAL, { flatShading: true }), position, [0, 0.6, 0]);
  }

  function addClouds(world) {
    // Each cloud: x, y, z, size. Each puff inside a cloud: x, y, radius.
    const places = [
      [-6.4, 1.9, 4.6, 0.7],
      [5.8, 6.1, -0.5, 0.85],
      [1.8, 7.6, -3, 0.7],
      [-2.6, 7.4, -3, 0.6],
    ];
    const puffs = [
      [0, 0, 0.62],
      [0.7, -0.08, 0.48],
      [-0.7, -0.1, 0.46],
      [0.25, 0.3, 0.46],
      [1.2, -0.18, 0.3],
    ];
    const clouds = places.map(([x, y, z, size]) => {
      const group = addGroup(world, x, y, z);
      group.scale.setScalar(size);
      puffs.forEach(([puffX, puffY, radius]) => {
        const puff = new THREE.IcosahedronGeometry(radius, 2);
        addMesh(group, puff, glowing(WHITE, 0.2), [puffX, puffY, 0]).receiveShadow = false;
      });
      return { group, startX: x };
    });
    return function drift(time) {
      clouds.forEach(({ group, startX }, i) => {
        group.position.x = startX + Math.sin(time * 0.12 + i * 2) * 1.3;
      });
    };
  }

  function addBalloon(world) {
    const balloon = addGroup(world, 5.6, 6, 2);
    const skin = matte(WHITE, { map: stripes() });
    addMesh(balloon, new THREE.SphereGeometry(0.72, 32, 22), skin, [0, 1, 0]).scale.y = 1.12;
    const basket = new THREE.BoxGeometry(0.34, 0.26, 0.34);
    addMesh(balloon, basket, matte(PINE), [0, -0.25, 0]);
    const ropes = [
      [-0.15, -0.15],
      [0.15, 0.15],
      [-0.15, 0.15],
      [0.15, -0.15],
    ];
    ropes.forEach(([x, z]) => {
      addMesh(balloon, cylinder(0.01, 0.01, 0.6, 5), matte(WHITE), [x, 0.1, z]);
    });
    return function float(time) {
      balloon.position.y = 5.2 + Math.sin(time * 0.6) * 0.35;
      balloon.rotation.y = time * 0.15;
    };
  }

  /* A small picture with coral and white stripes for the balloon. */
  function stripes() {
    const picture = document.createElement("canvas");
    picture.width = 256;
    picture.height = 32;
    const pen = picture.getContext("2d");
    for (let i = 0; i < 8; i++) {
      pen.fillStyle = i % 2 ? "#fff" : "#ff6242";
      pen.fillRect(i * 32, 0, 32, 32);
    }
    const texture = new THREE.CanvasTexture(picture);
    texture.colorSpace = THREE.SRGBColorSpace;
    return texture;
  }

  /* ---------- 4. The scene ---------- */
  function createRenderer(canvas) {
    if (!THREE) return null;
    try {
      const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
      renderer.shadowMap.enabled = true;
      renderer.shadowMap.type = THREE.PCFSoftShadowMap;
      return renderer;
    } catch (error) {
      return null; // no WebGL on this computer
    }
  }

  function buildMountain(host) {
    const data = JSON.parse(host.dataset.mountain);
    const tags = [...host.querySelectorAll(".flag-tag")];
    const leaveRoomForText = host.hasAttribute("data-shift");
    const canvas = document.createElement("canvas");
    canvas.setAttribute("aria-hidden", "true");
    const renderer = createRenderer(canvas);
    if (!renderer) {
      host.classList.add("no-3d");
      return;
    }
    host.prepend(canvas);

    const scene = new THREE.Scene();
    const world = addGroup(scene);
    addLights(scene);
    addLand(world);
    const path = addPath(world);
    const flags = data.flags.map((flag, i) =>
      addFlag(world, path.curve, flag, i, data.flags.length),
    );
    const climber = addClimber(world);
    addTrees(world, path.curve.points);
    addTent(world);
    const moveClouds = addClouds(world);
    const moveBalloon = addBalloon(world);

    /* Camera and size */
    const camera = new THREE.PerspectiveCamera(28, 1, 0.1, 200);
    const lookAt = new THREE.Vector3(0, 3.75, 0);
    const viewDirection = new THREE.Vector3(0.12, 0.32, 1).normalize();
    const halfAngle = Math.tan((14 * PI) / 180);
    let width = 0;
    let height = 0;
    let pixelRatio = Math.min(window.devicePixelRatio || 1, 1.75);

    function resize() {
      width = host.clientWidth;
      height = host.clientHeight;
      if (!width || !height) return;
      renderer.setPixelRatio(pixelRatio);
      renderer.setSize(width, height, false);

      camera.aspect = width / height;
      const distance = Math.max(5.5 / halfAngle, 7.75 / halfAngle / camera.aspect);
      camera.position.copy(lookAt).addScaledVector(viewDirection, distance);
      camera.lookAt(lookAt);
      const shift = leaveRoomForText && window.innerWidth > 900 ? 0.17 : 0;
      camera.setViewOffset(width, height, -shift * width, -0.02 * height, width, height);
      camera.updateProjectionMatrix();
      if (isStill()) draw(30, 0);
    }

    /* Drawing one frame. time = seconds since the start, delta = seconds since the last frame
       (0 = jump straight to the end position). */
    const pathPartFor = (percent) => (0.1 + (percent / 100) * 0.88) * (percent >= 100 ? 1 : 0.97);
    let goal = pathPartFor(data.progress);
    let climbed = isStill() ? goal : 0;
    let turn = 0;
    let wantedTurn = 0;
    let mouseX = 0;
    let hoveredFlag = null;

    function draw(time, delta) {
      if (!width) return;
      const ease = (speed) => (delta ? Math.min(1, delta * speed) : 1);

      if (time > 0.7) climbed += (goal - climbed) * ease(1.5);
      path.showClimbed(climbed);
      climber.placeOn(path.curve, climbed);
      climber.animate(time, Math.abs(goal - climbed) > 0.004);

      turn += (wantedTurn + mouseX * 0.1 - turn) * ease(5);
      world.rotation.y = turn;
      flags.forEach((flag) => {
        flag.wave(time);
        flag.grow(time, hoveredFlag === flag.id, ease(10));
      });
      moveClouds(time);
      moveBalloon(time);

      scene.updateMatrixWorld();
      placeTags();
      renderer.render(scene, camera);
    }

    /* Keep each HTML tag above its flag, inside the picture and not on top of another tag. */
    const tagPoint = new THREE.Vector3();
    function placeTags() {
      const placed = [];
      flags.forEach((flag, i) => {
        const tag = tags[i];
        if (!tag) return;
        const tagWidth = tag.offsetWidth;
        const tagHeight = tag.offsetHeight;
        flag.group.getWorldPosition(tagPoint);
        tagPoint.y += 1.28;
        tagPoint.project(camera);

        const margin = tagWidth / 2 + 6;
        const x = Math.max(margin, Math.min(width - margin, (tagPoint.x * 0.5 + 0.5) * width));
        let y = (-tagPoint.y * 0.5 + 0.5) * height;
        placed.forEach((other) => {
          const overlapsX = Math.abs(other.x - x) < (other.width + tagWidth) / 2 + 4;
          const overlapsY = Math.abs(other.y - y) < tagHeight + 4;
          if (overlapsX && overlapsY) y = other.y - tagHeight - 4;
        });
        y = Math.max(tagHeight + 4, y);
        placed.push({ x, y, width: tagWidth });
        tag.style.transform = `translate(${x.toFixed(1)}px,${y.toFixed(1)}px) translate(-50%,-100%)`;
      });
    }

    /* Animation loop: runs only while the mountain is visible. */
    const startTime = performance.now();
    let frameRequest = 0;
    let lastTime = 0;
    let isVisible = true;
    let slowFrames = 0;
    let frameCount = 0;

    function loop(now) {
      frameRequest = 0;
      if (!isVisible || document.hidden || isStill()) return;
      const time = (now - startTime) / 1000;
      const delta = time - lastTime;
      lastTime = time;
      if (delta < 0.5 && ++frameCount > 20) checkSpeed(delta);
      draw(time, Math.min(0.05, delta));
      frameRequest = requestAnimationFrame(loop);
    }

    /* Slow computer: draw fewer pixels first, then stop updating the shadows. */
    function checkSpeed(delta) {
      slowFrames = Math.max(0, slowFrames + (delta > 0.036 ? 1 : -0.5));
      if (slowFrames <= 40) return;
      slowFrames = 0;
      if (pixelRatio > 1) {
        pixelRatio = 1;
        resize();
      } else if (pixelRatio > 0.7) {
        pixelRatio = 0.7;
        renderer.shadowMap.autoUpdate = false;
        resize();
      }
    }

    function start() {
      if (!frameRequest) frameRequest = requestAnimationFrame(loop);
    }

    /* With reduced motion there is no loop, so changes are drawn once. */
    function redrawIfStill() {
      if (!isStill()) return;
      climbed = goal;
      draw(30, 0);
    }

    /* Mouse and touch: hover, click a flag, drag to turn. */
    const raycaster = new THREE.Raycaster();
    let drag = null;

    function flagUnder(event) {
      const box = canvas.getBoundingClientRect();
      const x = ((event.clientX - box.left) / box.width) * 2 - 1;
      const y = 1 - ((event.clientY - box.top) / box.height) * 2;
      raycaster.setFromCamera(new THREE.Vector2(x, y), camera);
      const groups = flags.map((flag) => flag.group);
      const hit = raycaster.intersectObjects(groups, true)[0];
      let object = hit ? hit.object : null;
      while (object && !object.userData.id) object = object.parent;
      return object ? object.userData.id : null;
    }

    canvas.addEventListener("pointerdown", (event) => {
      drag = { startX: event.clientX, startTurn: wantedTurn, distance: 0 };
    });
    canvas.addEventListener("pointermove", (event) => {
      const box = canvas.getBoundingClientRect();
      mouseX = ((event.clientX - box.left) / box.width) * 2 - 1;
      if (drag && event.buttons) {
        const moved = event.clientX - drag.startX;
        drag.distance = Math.max(drag.distance, Math.abs(moved));
        wantedTurn = clamp(drag.startTurn + moved * 0.006, -0.7, 0.7);
      } else {
        hoveredFlag = flagUnder(event);
        canvas.style.cursor = hoveredFlag ? "pointer" : "grab";
      }
      redrawIfStill();
    });
    canvas.addEventListener("pointerleave", () => {
      hoveredFlag = null;
      mouseX = 0;
      redrawIfStill();
    });
    canvas.addEventListener("click", (event) => {
      if (drag && drag.distance > 6) return; // the mountain was turned, not clicked
      const id = flagUnder(event);
      if (!id) return;
      host.dispatchEvent(new CustomEvent("stage:select", { bubbles: true, detail: { id } }));
    });

    /* Changes from the page */
    document.addEventListener("roadmap:update", (event) => {
      goal = pathPartFor(event.detail.progress);
      (event.detail.flags || []).forEach((stage) => {
        const flag = flags.find((item) => item.id === stage.id);
        if (flag) flag.setDone(stage.done);
      });
      redrawIfStill();
    });
    new ResizeObserver(resize).observe(host);
    new IntersectionObserver((entries) => {
      isVisible = entries[entries.length - 1].isIntersecting;
      if (isVisible) start();
    }).observe(host);
    document.addEventListener("visibilitychange", start);
    reducedMotion.addEventListener("change", () => {
      redrawIfStill();
      start();
    });

    host.mountain = { draw }; // lets tests and screenshots draw one exact frame
    resize();
    start();
  }

  document.addEventListener("DOMContentLoaded", () => {
    document.querySelectorAll("[data-mountain]").forEach(buildMountain);
  });
})();
