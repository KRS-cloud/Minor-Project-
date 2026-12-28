/* Marks charts (Chart.js, stored locally).
   The data comes from a JSON script tag on the page: <script id="chartData">. */
(function () {
  "use strict";
  const dataTag = document.getElementById("chartData");
  if (!dataTag || !window.Chart) return;

  const data = JSON.parse(dataTag.textContent);
  const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const onDarkCard = !!document.querySelector("#semesterChart[data-dark]");

  const PINE = "#14503f";
  const SAGE = "#7fb0a3";
  const CORAL = "#ff6242";
  const gridColor = onDarkCard ? "rgba(255,255,255,.16)" : "#dbe8e8";
  const animation = reduceMotion ? false : { duration: 1100, easing: "easeOutQuart" };

  Chart.defaults.font.family = getComputedStyle(document.body).fontFamily;
  Chart.defaults.color = onDarkCard ? "#d5e8e4" : "#3e6257";

  /* Strong subjects are dark green, weak ones coral, the rest light green. */
  function barColor(subject) {
    if (subject.pct >= 75) return PINE;
    return subject.pct < 50 ? CORAL : SAGE;
  }

  function drawSubjects(canvas) {
    const tooltip = (item) => {
      const note = data.subjects[item.dataIndex].complete ? "" : " (internal only)";
      return " " + item.parsed.x + "%" + note;
    };
    new Chart(canvas, {
      type: "bar",
      data: {
        labels: data.subjects.map((subject) => subject.label),
        datasets: [
          {
            label: "Score %",
            data: data.subjects.map((subject) => subject.pct),
            backgroundColor: data.subjects.map(barColor),
            borderRadius: 6,
          },
        ],
      },
      options: {
        indexAxis: "y",
        maintainAspectRatio: false,
        animation,
        scales: {
          x: { min: 0, max: 100, grid: { color: gridColor } },
          y: { grid: { display: false } },
        },
        plugins: { legend: { display: false }, tooltip: { callbacks: { label: tooltip } } },
      },
    });
  }

  function drawSemesters(canvas) {
    const fill = canvas.getContext("2d").createLinearGradient(0, 0, 0, 260);
    fill.addColorStop(0, onDarkCard ? "rgba(255,98,66,.45)" : "rgba(20,80,63,.3)");
    fill.addColorStop(1, onDarkCard ? "rgba(255,98,66,0)" : "rgba(20,80,63,0)");
    new Chart(canvas, {
      type: "line",
      data: {
        labels: data.semesters.map((semester) => semester.label),
        datasets: [
          {
            label: "SGPA",
            data: data.semesters.map((semester) => semester.sgpa),
            borderColor: onDarkCard ? CORAL : PINE,
            backgroundColor: fill,
            fill: true,
            tension: 0.35,
            pointRadius: 5,
            pointBackgroundColor: "#fff",
            pointBorderWidth: 2,
            spanGaps: true,
          },
        ],
      },
      options: {
        maintainAspectRatio: false,
        animation,
        scales: {
          y: { min: 0, max: 10, grid: { color: gridColor } },
          x: { grid: { display: false } },
        },
        plugins: { legend: { display: false } },
      },
    });
  }

  const subjectCanvas = document.getElementById("subjectChart");
  if (subjectCanvas && data.subjects.length) drawSubjects(subjectCanvas);

  const semesterCanvas = document.getElementById("semesterChart");
  if (semesterCanvas && data.semesters.length) drawSemesters(semesterCanvas);
})();
