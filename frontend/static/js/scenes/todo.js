/* EduPath AI 3D scenes: the to-do list.
   Each scene gets the kit (k) and the small JSON from the page (data). It returns:
   chars = characters, tags = labels that follow an object, picks = objects you can click,
   fit = [half width, half height, look height], update = every frame, act = something happened on the page. */
(function () {
  "use strict";
  const S = window.EP.scenes;

  /* To-do: every open task is an acorn. A finished task goes into the squirrel's basket */
  S.todo = (k, data) => {
    const { root, C, put, group, rbox, ball, cyl, to } = k,
      items = (data.items || []).slice(0, 4),
      total = data.open + data.done;
    const acorn = (parent, p, s) => {
      const g = group(parent, ...p);
      g.scale.setScalar(s);
      put(g, ball(0.34), C.hot, [0, 0.36, 0], 0, [1, 1.15, 1]);
      put(g, k.cone(0.1, 0.16, 10), C.hot, [0, -0.03, 0], [Math.PI, 0, 0]);
      put(g, new k.T.SphereGeometry(0.39, 24, 12, 0, 6.283, 0, 1.57), C.pine, [0, 0.46, 0]);
      put(g, cyl(0.045, 0.06, 0.2, 10), C.deep, [0, 0.92, 0]);
      return g;
    };

    /* The board: up to six lines, ticked in the same share as the real list */
    const board = group(root, 1.1, 0, -1.1);
    board.rotation.y = -0.1;
    [-1, 1].forEach((s) => put(board, cyl(0.09, 0.11, 4.6), C.deep, [s * 1.35, 2.2, -0.2]));
    put(board, rbox(3.5, 3.7, 0.22, 0.14), C.pine, [0, 2.75, 0]);
    put(board, rbox(3.05, 3.2, 0.1, 0.06), C.white, [0, 2.65, 0.13]);
    put(board, rbox(1.2, 0.36, 0.3, 0.12), C.sage, [0, 4.5, 0.1]);
    const lines = Math.min(6, total),
      ticked = total ? Math.floor((data.done / total) * lines) : 0;
    for (let i = 0; i < lines; i++) {
      const y = 3.85 - i * 0.48,
        on = i < ticked;
      put(board, rbox(0.3, 0.3, 0.06, 0.04), on ? C.pine : C.mist, [-1.15, y, 0.2]);
      put(board, k.box(i % 2 ? 1.5 : 1.85, 0.09, 0.03), on ? C.sage : C.mid, [
        (i % 2 ? 0.75 : 0.925) - 0.75,
        y,
        0.2,
      ]);
      if (on) {
        put(board, k.box(0.05, 0.12, 0.03), C.white, [-1.2, y - 0.02, 0.25], [0, 0, 0.7]);
        put(board, k.box(0.05, 0.22, 0.03), C.white, [-1.11, y + 0.01, 0.25], [0, 0, -0.7]);
      }
    }

    /* The basket with the finished tasks */
    const basket = group(root, 4.15, 0, 0.3);
    put(basket, cyl(0.95, 0.72, 1.05, 20), C.sage, [0, 0.53, 0]);
    put(basket, k.ring(0.95, 0.09), C.mid, [0, 1.05, 0], [Math.PI / 2, 0, 0]);
    put(basket, k.ring(0.83, 0.05), C.mid, [0, 0.55, 0], [Math.PI / 2, 0, 0]);
    put(basket, cyl(0.86, 0.86, 0.04, 20), C.deep, [0, 1.03, 0]);
    const kept = Array.from({ length: Math.min(7, data.done) }, (_, i) => {
      const a = i * 1.047,
        r = i ? 0.52 : 0;
      return acorn(basket, [Math.cos(a) * r, i ? 0.98 : 1.2, Math.sin(a) * r], 0.72);
    });

    const spots = [
        [-1.0, 0, 2.1],
        [0.35, 0, 2.5],
        [1.7, 0, 2.4],
        [2.95, 0, 2.0],
      ],
      nuts = items.map((_, i) => acorn(root, spots[i], 1));
    const me = k.character(root, "squirrel", [-2.75, 0, 0.5], 1.08);
    me.g.rotation.y = 0.35;
    const gift = acorn(root, [4.15, 9, 0.3], 0.8);
    gift.visible = false;
    let hop = -1,
      start = 0,
      now = 0;
    return {
      fit: [4.9, 3.6, 2.2],
      chars: [me],
      picks: nuts.map((obj, i) => ({ obj, act: "pick", arg: i })),
      tags: [{ obj: me.g, dy: 2.95 }].concat(
        items.map((o, i) => ({ obj: nuts[i], dy: 1.15, label: o.label, act: "pick", arg: i })),
      ),
      update(t) {
        now = t;
        nuts.forEach((g, i) => {
          const jump = hop === i ? Math.max(0, 1 - (t - start)) : 0;
          g.position.y = 0.09 + Math.sin(jump * Math.PI) * 1.1;
          g.rotation.y = jump * 6.28;
          g.rotation.z = Math.sin(t * 1.4 + i * 1.7) * 0.07;
        });
      },
      act(name, i) {
        if (name === "pick") {
          hop = i;
          start = now;
          me.play("point", 1.4);
        }
        /* A task was finished: its acorn drops into the basket */
        if (name === "stored") {
          const last = kept[kept.length - 1];
          me.play("cheer", 2.4);
          if (last) last.visible = false;
          gift.visible = true;
          to(
            1,
            (q) => {
              gift.position.y = 7.5 - 6.2 * q;
              gift.rotation.y = q * 7;
            },
            {
              delay: 0.4,
              end() {
                gift.visible = false;
                if (last) last.visible = true;
                to(0.35, (q) =>
                  basket.scale.set(1.08 - 0.08 * q, 0.9 + 0.1 * q, 1.08 - 0.08 * q),
                );
              },
            },
          );
        }
      },
    };
  };
})();
