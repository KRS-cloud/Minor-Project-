/* EduPath AI 3D scenes: connects a page to its scene.
   <section class="scene-hero" data-scene-name="marks" data-scene='{"say": "...", "items": [...]}'>
   In the page you can use:
   - data-pick="1"    a button that chooses item 1 (same as clicking it in the 3D scene)
   - data-card="1"    a card that is shown only while item 1 is chosen
   - form[data-send]  while this form is sent, the character works
   - form[data-lamps="college degree"]   each of these fields lights one lamp of the camp when it is filled */
(function () {
  "use strict";
  const EP = window.EP;

  function start(hero) {
    const name = hero.dataset.sceneName;
    const data = JSON.parse(hero.dataset.scene);
    const items = data.items || [];
    const sky = hero.querySelector(".sky");
    const cards = [...hero.querySelectorAll("[data-card]")];
    const buttons = [...hero.querySelectorAll("[data-pick]")];

    let stage = null;
    if (EP.mount && EP.scenes[name]) stage = EP.mount(sky, name, data, clicked);
    if (!stage) sky.classList.add("no-3d");
    const act = (what, arg) => stage && stage.act(what, arg);
    const say = (text) => stage && text && stage.say(text);

    /* Choose one item: the scene, the card and the button change together. */
    function pick(i) {
      act("pick", i);
      if (stage) stage.mark(i);
      cards.forEach((card) => {
        card.hidden = Number(card.dataset.card) !== i;
      });
      buttons.forEach((b) => b.setAttribute("aria-pressed", String(Number(b.dataset.pick) === i)));
      hero.classList.toggle("rain", name === "predict" && items[i].level === 2);
      say(items[i].say);
      if (items[i].option) chooseOption(items[i].option);
    }

    function clicked(what, i) {
      if (what === "pick") pick(i);
      if (what === "focus") {
        const q = hero.querySelector("textarea");
        if (q) q.focus();
      }
      if (what === "open") {
        act("open", i);
        say(items[i].say);
        setTimeout(() => {
          window.location.href = items[i].url;
        }, 450);
      }
    }

    /* Skills page: clicking a tool selects that skill in the form. */
    function chooseOption(value) {
      const select = document.getElementById("skill_id");
      if (select) select.value = String(value);
    }

    buttons.forEach((b) => b.addEventListener("click", () => pick(Number(b.dataset.pick))));
    say(data.say);
    if (data.pick !== undefined && data.pick !== null && items[data.pick]) {
      pick(data.pick);
      say(data.say);
    }
    if (data.parts) act("parts", data.parts);
    if (data.after) setTimeout(() => act(data.after, data.result), 900);

    forms(hero, act, say, data);
    lamps(hero, act, say);
    if (name === "quiz") quiz(hero, act, say);
  }

  /* While a form is sent, the character works. If the browser stops the form, the character stops too. */
  function forms(hero, act, say, data) {
    const form = hero.querySelector("form[data-send]");
    if (!form) return;
    const file = form.querySelector("input[type=file]");
    const error = form.querySelector("[data-upload-error]");
    let sent = false;
    form.addEventListener("submit", () => {
      if (file && !file.files.length) return;
      if (error && error.textContent) return;
      sent = true;
      act(form.dataset.send);
      say(data.working);
    });
    if (error) {
      new MutationObserver(() => {
        if (!error.textContent) return;
        if (sent) act("cancel");
        sent = false;
        say("This file did not work. Please check the message.");
      }).observe(error, { childList: true, characterData: true, subtree: true });
    }
  }

  /* Edit profile: each filled field lights its lamp while you type. */
  function lamps(hero, act, say) {
    const form = hero.querySelector("form[data-lamps]");
    if (!form) return;
    const fields = form.dataset.lamps.split(" ").map((field) => form.elements[field]);
    let before = -1;
    const update = () => {
      const on = fields.map((f) => f.value.trim() !== "");
      const count = on.filter(Boolean).length;
      act("parts", on);
      if (before >= 0 && count > before)
        say(count === fields.length ? "All lamps are on!" : "A new lamp is on.");
      if (count < before) say("One lamp went out. Fill it in again.");
      before = count;
    };
    fields.forEach((f) => f.addEventListener("input", update));
    update();
  }

  /* Practice: one question at a time. practice.js checks the answer first, then the fox moves. */
  function quiz(hero, act, say) {
    const questions = [...hero.querySelectorAll(".mcq")];
    if (!questions.length) return;
    let now = 0,
      right = 0;
    const next = document.createElement("button");
    next.type = "button";
    next.className = "btn btn-primary w-100";
    next.hidden = true;
    const box = hero.querySelector("#mcqQuiz");
    box.append(next);
    const show = () =>
      questions.forEach((q, i) => {
        q.hidden = i !== now && now < questions.length;
      });

    questions.forEach((q) =>
      q.addEventListener("click", (e) => {
        if (!e.target.closest(".mcq-option") || q.dataset.done) return;
        q.dataset.done = "1";
        const ok = !q.querySelector(".wrong");
        if (ok) right += 1;
        act(ok ? "right" : "wrong");
        say(
          ok
            ? right === questions.length
              ? "We reached the flag!"
              : "Yes! One jump closer."
            : "Splash! Read why, then go on.",
        );
        next.textContent = now < questions.length - 1 ? "Next question" : "See all answers";
        next.hidden = false;
      }),
    );
    next.addEventListener("click", () => {
      now += 1;
      next.hidden = true;
      show();
      if (now === questions.length) {
        say(right + " of " + questions.length + " right. Well done for practising!");
        box.classList.add("review");
        hero.scrollIntoView({ block: "center" });
      } else {
        const first = questions[now].querySelector(".mcq-option");
        if (first) first.focus({ preventScroll: true });
      }
    });
    show();
  }

  document.addEventListener("DOMContentLoaded", () =>
    document.querySelectorAll("[data-scene-name]").forEach(start),
  );
})();
