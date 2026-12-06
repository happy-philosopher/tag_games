(function () {
  "use strict";
  console.log("Пятнашки: game.js v4 (демо в окне победы)");

  var SIZE = 4;
  var board = [], startBoard = [], hint = [];
  var empty = SIZE * SIZE - 1;
  var started = false, finished = false, demoMode = false;
  var moves = 0, startTime = null, timerId = null;
  var userResult = null, demoTimer = null;

  function $(id) { return document.getElementById(id); }
  var boardEl = $("board"), movesEl = $("moves"), timeEl = $("time");
  var startBtn = $("start-btn"), newBtn = $("new-btn");
  var demoBtn = $("demo-btn"), demoBtnWin = $("demo-btn-win");
  var closeBtn = $("close-btn");
  var hintEl = $("hint"), overlay = $("overlay");
  var winName = $("win-name"), winMoves = $("win-moves"), winTime = $("win-time");
  var recordNote = $("record-note"), nameInput = $("player-name"), scoresBody = $("scores-body");
  var compareEl = $("compare"), cmpUser = $("cmp-user"), cmpBot = $("cmp-bot");

  function setDemoEnabled(state) {
    if (demoBtn) demoBtn.disabled = !state;
    if (demoBtnWin) demoBtnWin.disabled = !state;
  }

  function fmt(sec) {
    var m = Math.floor(sec / 60), s = sec % 60;
    return (m < 10 ? "0" + m : m) + ":" + (s < 10 ? "0" + s : s);
  }
  function elapsedSec() { return startTime ? Math.floor((Date.now() - startTime) / 1000) : 0; }
  function stopTimer() { if (timerId) { clearInterval(timerId); timerId = null; } }
  function tick() { timeEl.textContent = fmt(elapsedSec()); }
  function isNeighbor(a, b) {
    return Math.abs((a >> 2) - (b >> 2)) + Math.abs((a & 3) - (b & 3)) === 1;
  }

  function render() {
    boardEl.innerHTML = "";
    board.forEach(function (v, i) {
      var cell = document.createElement("div");
      cell.className = "cell" + (v === 0 ? " empty" : "");
      if (v !== 0) {
        cell.textContent = v;
        if (v === i + 1) cell.classList.add("correct");
        cell.addEventListener("click", function () { tryMove(i); });
      }
      boardEl.appendChild(cell);
    });
    boardEl.classList.toggle("locked", !started && !demoMode);
  }

  function newGame() {
    stopDemo();
    fetch("/api/board").then(function (r) { return r.json(); }).then(function (data) {
      board = data.board.slice();
      startBoard = data.board.slice();
      hint = data.hint || [];
      empty = board.indexOf(0);
      moves = 0; started = false; finished = false; userResult = null;
      stopTimer();
      movesEl.textContent = "0";
      timeEl.textContent = "00:00";
      startBtn.disabled = false;
      setDemoEnabled(false);
      overlay.classList.add("hidden");
      if (compareEl) compareEl.classList.add("hidden");
      hintEl.textContent = "Нажмите «Старт», чтобы начать игру";
      render();
    });
  }

  function startGame() {
    if (started || finished || demoMode) return;
    started = true;
    startTime = Date.now();
    timerId = setInterval(tick, 1000);
    startBtn.disabled = true;
    hintEl.textContent = "Кликайте по фишкам или используйте стрелки на клавиатуре";
  }

  function tryMove(idx) {
    if (!started || finished || demoMode) return;
    if (idx < 0 || idx >= board.length || !isNeighbor(idx, empty)) return;
    board[empty] = board[idx];
    board[idx] = 0;
    empty = idx;
    moves++;
    movesEl.textContent = moves;
    render();
    checkWin();
  }

  function checkWin() {
    var i;
    for (i = 0; i < board.length; i++)
      if (board[i] !== (i + 1) % (SIZE * SIZE)) return;
    finished = true;
    stopTimer();
    var seconds = elapsedSec();
    timeEl.textContent = fmt(seconds);
    userResult = { moves: moves, time: seconds };
    setDemoEnabled(true);
    var name = nameInput.value.trim() || "Аноним";
    winName.textContent = name;
    winMoves.textContent = moves;
    winTime.textContent = fmt(seconds);
    recordNote.classList.add("hidden");
    fetch("/api/scores", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name: name, moves: moves, time: seconds })
    })
      .then(function (r) { return r.json(); })
      .then(function (data) {
        if (data.made_it) recordNote.classList.remove("hidden");
        renderScores(data.scores);
        overlay.classList.remove("hidden");
      })
      .catch(function () { overlay.classList.remove("hidden"); });
  }

  function renderScores(scores) {
    scoresBody.innerHTML = "";
    scores.forEach(function (row, i) {
      var tr = document.createElement("tr");
      tr.innerHTML = "<td>" + (i + 1) + "</td><td>" + row.name + "</td><td>" +
        row.moves + "</td><td>" + row.time_str + "</td><td>" + row.date + "</td>";
      scoresBody.appendChild(tr);
    });
  }

  function loadScores() {
    fetch("/api/scores").then(function (r) { return r.json(); })
      .then(function (data) { renderScores(data.scores); });
  }

  /* ---------- Демонстрация игры компьютера ---------- */

  function stopDemo() {
    if (demoTimer) { clearInterval(demoTimer); demoTimer = null; }
    demoMode = false;
  }

  function runDemo() {
    if (!finished || demoMode) return;
    overlay.classList.add("hidden");
    if (compareEl) compareEl.classList.add("hidden");
    setDemoEnabled(false);
    board = startBoard.slice();
    empty = board.indexOf(0);
    moves = 0;
    movesEl.textContent = "0";
    timeEl.textContent = "00:00";
    hintEl.textContent = "Компьютер думает...";
    render();
    setTimeout(playDemo, 60);
  }

  function playDemo() {
    var sol = null, optimal = false;
    if (window.Solver) {
      try { sol = window.Solver.solve(startBoard, 6000, 1); } catch (e) { sol = null; }
      optimal = !!sol;
      if (!sol) {
        try { sol = window.Solver.solve(startBoard, 3000, 2); } catch (e) { sol = null; }
      }
    }
    if (!sol || !sol.length) sol = hint.slice();
    demoMode = true;
    startTime = Date.now();
    var i = 0;
    demoTimer = setInterval(function () {
      if (i >= sol.length) {
        stopDemo();
        var seconds = elapsedSec();
        timeEl.textContent = fmt(seconds);
        showCompare(sol.length, seconds, optimal);
        return;
      }
      board[empty] = board[sol[i]];
      board[sol[i]] = 0;
      empty = sol[i];
      i++;
      moves++;
      movesEl.textContent = moves;
      timeEl.textContent = fmt(elapsedSec());
      render();
    }, 280);
  }

  function showCompare(botMoves, botTime, optimal) {
    if (!userResult || !compareEl) return;
    cmpUser.textContent = userResult.moves + " ходов, " + fmt(userResult.time);
    cmpBot.textContent = botMoves + " ходов, " + fmt(botTime) +
      (optimal ? " — оптимально" : " — не самое короткое");
    compareEl.classList.remove("hidden");
    hintEl.textContent = "Демонстрация завершена. Нажмите «Новая игра»";
  }

  document.addEventListener("keydown", function (e) {
    if (e.target && e.target.tagName === "INPUT") return;
    if (!started || finished) return;
    var r = Math.floor(empty / SIZE), c = empty % SIZE, idx = -1;
    if (e.key === "ArrowUp" && r < SIZE - 1) idx = empty + SIZE;
    else if (e.key === "ArrowDown" && r > 0) idx = empty - SIZE;
    else if (e.key === "ArrowLeft" && c < SIZE - 1) idx = empty + 1;
    else if (e.key === "ArrowRight" && c > 0) idx = empty - 1;
    if (idx !== -1) { e.preventDefault(); tryMove(idx); }
  });

  startBtn.addEventListener("click", startGame);
  newBtn.addEventListener("click", newGame);
  if (demoBtn) demoBtn.addEventListener("click", runDemo);
  if (demoBtnWin) demoBtnWin.addEventListener("click", runDemo);
  if (closeBtn) closeBtn.addEventListener("click", function () {
    overlay.classList.add("hidden");
  });
  document.getElementById("again-btn").addEventListener("click", newGame);

  loadScores();
  newGame();
})();
