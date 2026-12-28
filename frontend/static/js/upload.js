/* Drag-and-drop upload with a real progress bar (My documents page).
   These checks only give quick feedback. The real safety checks run on the server. */
(function () {
  "use strict";

  function setUpUpload() {
    const form = document.getElementById("uploadForm");
    if (!form) return;

    const zone = form.querySelector(".dropzone");
    const input = form.querySelector("input[type=file]");
    const chip = form.querySelector(".file-chip");
    const errorBox = form.querySelector("[data-upload-error]");
    const button = form.querySelector("[type=submit]");
    const progress = form.querySelector(".upload-progress");
    const maxBytes = parseInt(form.dataset.maxBytes, 10);
    const allowed = (form.dataset.allowed || "").split(",");

    function showError(message) {
      errorBox.textContent = message;
      errorBox.classList.toggle("d-none", !message);
    }

    /* Returns a message if the file cannot be uploaded, or "" if it looks fine. */
    function findProblem(file) {
      const extension = file.name.split(".").pop().toLowerCase();
      if (!allowed.includes(extension)) return "Only PDF, DOCX, PPTX and TXT files are allowed.";
      if (file.size > maxBytes) return "This file is larger than 10 MB.";
      return "";
    }

    /* Shows the file name and size, or the problem. Returns true if the file is fine. */
    function checkFile(file) {
      const problem = findProblem(file);
      showError(problem);
      if (problem) return false;
      chip.querySelector("[data-name]").textContent = file.name;
      chip.querySelector("[data-size]").textContent = (file.size / 1024 / 1024).toFixed(2) + " MB";
      chip.classList.add("show");
      return true;
    }

    function showProgress(percent) {
      const bar = progress.querySelector(".progress-bar");
      const uploading = percent < 100;
      bar.style.width = percent + "%";
      if (!uploading) bar.classList.add("progress-bar-striped", "progress-bar-animated");
      progress.querySelector("[data-label]").textContent = uploading
        ? "Uploading… " + percent + "%"
        : "Reading and analysing your document…";
    }

    function stop(message) {
      showError(message);
      button.disabled = false;
      progress.classList.remove("show");
    }

    function send() {
      button.disabled = true;
      progress.classList.add("show");

      const request = new XMLHttpRequest();
      request.open("POST", form.action);
      request.responseType = "json"; // the server answers with the next page: {"url": "..."}
      request.setRequestHeader("X-Requested-With", "fetch");
      request.upload.addEventListener("progress", (event) => {
        if (event.lengthComputable) showProgress(Math.round((event.loaded / event.total) * 100));
      });
      request.addEventListener("load", () => {
        if (request.status === 413) stop("This file is larger than 10 MB.");
        else if (request.status === 429) stop("Too many uploads. Please wait and try again.");
        else
          window.location.href =
            (request.response && request.response.url) || form.dataset.fallback;
      });
      request.addEventListener("error", () => stop("Upload failed. Check your connection."));
      request.send(new FormData(form));
    }

    function highlight(eventName, on) {
      zone.addEventListener(eventName, (event) => {
        event.preventDefault();
        zone.classList.toggle("dragover", on);
      });
    }
    highlight("dragenter", true);
    highlight("dragover", true);
    highlight("dragleave", false);
    highlight("drop", false);

    zone.addEventListener("drop", (event) => {
      if (!event.dataTransfer.files.length) return;
      input.files = event.dataTransfer.files;
      checkFile(input.files[0]);
    });
    input.addEventListener("change", () => {
      if (input.files.length) checkFile(input.files[0]);
    });
    form.addEventListener("submit", (event) => {
      if (!input.files.length) return; // let the server show "Please choose a file"
      event.preventDefault();
      if (checkFile(input.files[0])) send();
    });
  }

  document.addEventListener("DOMContentLoaded", setUpUpload);
})();
