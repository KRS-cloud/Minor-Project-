/* Practice page: multiple-choice quiz with instant feedback, and flashcards. */
(function () {
  "use strict";

  function setUpQuiz() {
    const quiz = document.getElementById("mcqQuiz");
    if (!quiz) return;
    const questions = quiz.querySelectorAll(".mcq");
    let answered = 0;
    let correct = 0;

    function showScore() {
      const ring = document.getElementById("scoreRing");
      if (!ring) return;
      const total = questions.length;
      const percent = total ? Math.round((correct / total) * 100) : 0;
      ring.style.setProperty("--p", percent);
      ring.querySelector("span").textContent = correct + "/" + total;
      document.getElementById("scoreText").textContent =
        answered === total ? feedback(percent) : answered + " of " + total + " answered";
    }

    questions.forEach((question) => {
      const answer = parseInt(question.dataset.answer, 10);
      const options = question.querySelectorAll(".mcq-option");
      options.forEach((option, index) => {
        option.addEventListener("click", () => {
          options.forEach((other) => {
            other.disabled = true;
          });
          if (options[answer]) options[answer].classList.add("correct");
          if (index === answer) correct++;
          else option.classList.add("wrong");
          answered++;
          question.querySelector(".mcq-explain").classList.add("show");
          showScore();
        });
      });
    });
    showScore();
  }

  function feedback(percent) {
    if (percent >= 75) return "Great work! 🎉";
    if (percent >= 50) return "Good effort. Review the explanations.";
    return "Keep practising. Read the explanations below each question.";
  }

  /* Flashcards flip on click, Enter or Space. */
  function setUpFlashcards() {
    document.querySelectorAll(".flashcard").forEach((card) => {
      const flip = () => card.classList.toggle("flipped");
      card.addEventListener("click", flip);
      card.addEventListener("keydown", (event) => {
        if (event.key !== "Enter" && event.key !== " ") return;
        event.preventDefault();
        flip();
      });
    });
  }

  document.addEventListener("DOMContentLoaded", () => {
    setUpQuiz();
    setUpFlashcards();
  });
})();
