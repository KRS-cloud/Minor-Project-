/* Small motion helpers used on every page: entrance animations, counters, loaders.
   No libraries needed. Every page still works with JavaScript off. */
(function () {
  "use strict";
  const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  /* Cards and other elements marked .reveal slide in, one after the other. */
  function revealOnScroll() {
    const items = document.querySelectorAll(".reveal");
    const showAll = () => items.forEach((item) => item.classList.add("in"));
    if (reduceMotion || !("IntersectionObserver" in window)) {
      showAll();
      return;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        entries
          .filter((entry) => entry.isIntersecting)
          .forEach((entry) => {
            entry.target.classList.add("in");
            observer.unobserve(entry.target);
          });
      },
      { threshold: 0.08 },
    );
    items.forEach((item, index) => {
      if (!item.style.getPropertyValue("--i")) item.style.setProperty("--i", index % 12);
      observer.observe(item);
    });
    // Safety net: never leave content hidden if the observer does not fire.
    setTimeout(showAll, 1200);
  }

  /* Numbers count up from 0: <span data-count="42"></span> */
  function countUp() {
    const duration = 900;
    document.querySelectorAll("[data-count]").forEach((element) => {
      const target = parseInt(element.dataset.count, 10) || 0;
      if (reduceMotion || target === 0) {
        element.textContent = target;
        return;
      }
      const start = performance.now();
      function step(now) {
        const time = Math.min(1, (now - start) / duration);
        element.textContent = Math.round(target * (1 - Math.pow(1 - time, 3)));
        if (time < 1) requestAnimationFrame(step);
      }
      requestAnimationFrame(step);
    });
  }

  /* Progress bars grow from 0 to their value. */
  function growProgressBars() {
    document.querySelectorAll(".progress-bar[data-width]").forEach((bar) => {
      bar.style.width = "0%";
      requestAnimationFrame(() =>
        requestAnimationFrame(() => {
          bar.style.width = bar.dataset.width + "%";
        }),
      );
    });
  }

  /* Success and info messages close themselves after 5 seconds. */
  function closeMessages() {
    const messages = ".flash-stack .alert-success, .flash-stack .alert-info";
    document.querySelectorAll(messages).forEach((message) => {
      setTimeout(() => {
        if (window.bootstrap) bootstrap.Alert.getOrCreateInstance(message).close();
      }, 5000);
    });
  }

  /* Forms that start slow work show a loader: <form data-loading="Creating your quiz…"> */
  function showLoaders() {
    const overlay = document.getElementById("loadingOverlay");
    document.querySelectorAll("form[data-loading]").forEach((form) => {
      form.addEventListener("submit", () => {
        const message = form.dataset.loading || "Working…";
        const button = form.querySelector("[type=submit]");
        if (button) {
          button.classList.add("btn-loading");
          button.innerHTML =
            '<span class="spinner-border spinner-border-sm me-2"></span>' + message;
        }
        if (overlay && form.dataset.overlay !== "no") {
          overlay.querySelector("[data-msg]").textContent = message;
          overlay.classList.add("show");
        }
      });
    });
  }

  /* The print button on the report page. */
  function printButtons() {
    document.querySelectorAll("[data-print]").forEach((button) => {
      button.addEventListener("click", () => window.print());
    });
  }

  /* Filters that submit their form when changed. */
  function autoSubmit() {
    document.querySelectorAll("[data-autosubmit]").forEach((field) => {
      field.addEventListener("change", () => field.form.submit());
    });
  }

  document.addEventListener("DOMContentLoaded", () => {
    revealOnScroll();
    countUp();
    growProgressBars();
    closeMessages();
    showLoaders();
    printButtons();
    autoSubmit();
  });
})();
