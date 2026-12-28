/* Roadmap tasks and stages (home page and roadmap page).
   Works together with mountain.js through two events:
   - "roadmap:update" (sent here): the progress changed, so the climber moves.
   - "stage:select" (sent by the mountain): a flag was clicked, so its stage opens. */
(function () {
  "use strict";
  const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  /* Tick a task without a page reload. If that fails, the form is sent the normal way. */
  function setUpTasks() {
    document.querySelectorAll("form[data-toggle-task]").forEach((form) => {
      form.addEventListener("submit", async (event) => {
        event.preventDefault();
        try {
          const response = await fetch(form.action, {
            method: "POST",
            body: new FormData(form),
            headers: { "X-Requested-With": "fetch" },
          });
          if (!response.ok) throw new Error(response.status);
          const result = await response.json();
          showTask(form, result.done);
          showProgress(result.progress);
        } catch (error) {
          form.submit();
        }
      });
    });
  }

  function showTask(form, done) {
    const button = form.querySelector(".task-check");
    button.classList.toggle("done", done);
    button.setAttribute("aria-pressed", String(done));
    form.querySelector(".task-name").classList.toggle("text-muted", done);
  }

  function showProgress(progress) {
    const bar = document.getElementById("progressBar");
    const label = document.getElementById("progressLabel");
    if (bar) bar.style.width = progress + "%";
    if (label) label.textContent = progress + "%";

    const flags = [...document.querySelectorAll("[data-stage-card]")].map(updateStage);
    const detail = { progress, flags };
    document.dispatchEvent(new CustomEvent("roadmap:update", { detail }));
  }

  /* Refresh everything that shows one stage. Returns its flag state for the mountain. */
  function updateStage(card) {
    const id = Number(card.dataset.stageCard);
    const total = card.querySelectorAll(".task-check").length;
    const ticked = card.querySelectorAll(".task-check.done").length;
    const done = ticked === total;
    card.querySelector("[data-stage-done]").textContent = ticked;

    const dot = card.querySelector(".timeline-dot");
    if (dot) dot.classList.toggle("done", done);

    const tag = document.querySelector(`.flag-tag[data-stage="${id}"]`);
    if (tag) tag.classList.toggle("is-done", done);

    const row = document.querySelector(`[data-stage-bar="${id}"]`);
    if (row) {
      const percent = (total ? Math.round((ticked * 100) / total) : 100) + "%";
      row.querySelector("b").textContent = percent;
      row.querySelector(".progress-bar").style.width = percent;
    }
    return { id, done };
  }

  /* Clicking a flag on the mountain opens its stage. */
  function setUpStagePicker() {
    const cards = [...document.querySelectorAll("[data-stage-card]")];
    const tags = document.querySelectorAll(".flag-tag[data-stage]");
    if (!cards.length) return;

    function openStage(id) {
      tags.forEach((tag) => {
        tag.setAttribute("aria-pressed", String(Number(tag.dataset.stage) === id));
      });
      const chosen = cards.find((card) => Number(card.dataset.stageCard) === id);
      if (!chosen) return;

      if (chosen.classList.contains("stage-card")) {
        // Home page: only one stage card is visible at a time.
        cards.forEach((card) => {
          card.hidden = card !== chosen;
        });
      } else {
        // Roadmap page: all stages are listed, so scroll to the chosen one.
        const behavior = reduceMotion ? "auto" : "smooth";
        chosen.scrollIntoView({ behavior, block: "center" });
        cards.forEach((card) => card.classList.toggle("picked", card === chosen));
      }
    }

    document.addEventListener("stage:select", (event) => openStage(event.detail.id));
    tags.forEach((tag) => {
      tag.addEventListener("click", () => openStage(Number(tag.dataset.stage)));
    });
  }

  document.addEventListener("DOMContentLoaded", () => {
    setUpTasks();
    setUpStagePicker();
  });
})();
