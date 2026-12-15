"use strict";
if (!ProgressBridge.isManagementFrame) {
  const $ = (id) => document.getElementById(id);
  const trainer = new Trainer();
  let values = [null, null],
    active = 0,
    locked = false,
    transition = null;
  const keys = [...document.querySelectorAll("#pad button")];
  function announce(s) {
    $("announce").textContent = s;
  }
  function renderStats() {
    $("correct").textContent = trainer.correct;
    $("wrong").textContent = trainer.wrong;
    $("streak").textContent = trainer.streak;
    $("bank").textContent = BANK.size;
    const sec = Math.max(0, Math.floor((Date.now() - trainer.started) / 1000));
    $("time").textContent = Math.floor(sec / 60) + ":" + String(sec % 60).padStart(2, "0");
  }
  function renderInput() {
    [0, 1].forEach((i) => {
      const slot = $("slot" + i);
      slot.textContent = values[i] ?? "?";
      slot.classList.toggle("selected", i === active && !locked);
      slot.classList.toggle("filled", values[i] !== null);
      slot.disabled = locked;
    });
    keys.forEach((k) => (k.disabled = locked));
    $("submit").disabled = locked || values.some((v) => v === null);
    $("del").disabled = locked || values.every((v) => v === null);
  }
  function renderQuestion() {
    values = [null, null];
    active = 0;
    locked = false;
    $("feedback").hidden = true;
    $("card").classList.remove("flash");
    $("product").textContent = trainer.current;
    $("result").textContent = trainer.current;
    renderInput();
    renderStats();
    save();
    announce("新题目：" + trainer.current);
  }
  function nextQuestion() {
    trainer.next();
    renderQuestion();
  }
  function digit(n) {
    if (locked) return;
    values[active] = n;
    if (values.every((v) => v !== null)) {
      renderInput();
      submit();
      return;
    }
    active = 1 - active;
    renderInput();
    save();
  }
  function remove() {
    if (locked) return;
    if (values[active] !== null) values[active] = null;
    else {
      active = 1 - active;
      values[active] = null;
    }
    renderInput();
    save();
  }
  function submit(skip = false) {
    if (locked || (!skip && values.some((v) => v === null))) return;
    locked = true;
    const [a, b] = values;
    const feedback = trainer.answer(a, b, skip);
    renderStats();
    renderInput();
    save(skip);
    if (feedback.ok) {
      $("card").classList.add("flash");
      announce("答对了");
      transition = setTimeout(() => {
        transition = null;
        nextQuestion();
      }, 350);
    } else {
      showError(skip, a, b, feedback);
    }
  }
  function showError(skip, a, b, feedback) {
    $("feedbackTitle").textContent = skip ? "记住这道题" : "答错了";
    $("attempt").textContent = skip ? "" : `你填的是 ${a} × ${b} = ${a * b}`;
    $("solutions").textContent = feedback.solutions
      .map(([x, y]) => `${x} × ${y} = ${feedback.product}`)
      .join("； ");
    $("feedback").hidden = false;
    announce("正确答案：" + $("solutions").textContent);
    $("next").focus();
  }
  function reset() {
    if (!window.confirm("开始新一轮练习？本轮记录会保留。")) return;
    if (transition !== null) {
      clearTimeout(transition);
      transition = null;
    }
    historyRounds.push(snapshot());
    trainer.reset();
    renderQuestion();
  }
  document
    .querySelectorAll("[data-digit]")
    .forEach((btn) => btn.addEventListener("click", () => digit(+btn.dataset.digit)));
  [0, 1].forEach((i) =>
    $("slot" + i).addEventListener("click", () => {
      if (!locked) {
        active = i;
        renderInput();
        save();
      }
    }),
  );
  $("del").addEventListener("click", remove);
  $("skip").addEventListener("click", () => submit(true));
  $("submit").addEventListener("click", () => submit());
  $("next").addEventListener("click", () => {
    if (!$("feedback").hidden) nextQuestion();
  });
  $("reset").addEventListener("click", reset);
  document.addEventListener("keydown", (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey || e.repeat) return;
    if (/^[1-9]$/.test(e.key)) {
      e.preventDefault();
      digit(+e.key);
    } else if (e.key === "Backspace" || e.key === "Delete") {
      e.preventDefault();
      remove();
    } else if (e.key === "Enter" && !e.target.closest("a,button")) {
      e.preventDefault();
      if (!$("feedback").hidden) nextQuestion();
      else submit();
    }
  });

  const exerciseId = ProgressBridge.exerciseId;
  const { currentKey, schemaVersion, bankVersion } = EXERCISES.find((x) => x.id === exerciseId).storage;
  let historyRounds = [],
    skipped = false;
  function snapshot() {
    const { current, queue, correct, wrong, streak, attempts, started } = trainer;
    return {
      current,
      queue,
      correct,
      wrong,
      streak,
      attempts: [...attempts],
      elapsed: Math.max(0, Date.now() - started),
    };
  }
  function save(skip = false) {
    skipped = skip;
    if (ProgressBridge.invalidated) return;
    try {
      const data = { round: snapshot(), historyRounds, values, active, locked, skip };
      localStorage.setItem(
        currentKey,
        JSON.stringify({ exerciseId, schemaVersion, bankVersion, updatedAt: new Date().toISOString(), data }),
      );
      $("warning").textContent = "";
    } catch {
      $("warning").textContent = "无法保存进度，刷新后可能丢失。";
    }
  }
  function restore() {
    let data;
    try {
      if (!ProgressBridge.invalidated) data = JSON.parse(localStorage.getItem(currentKey))?.data;
    } catch {
      ProgressBridge.invalidated = true;
      $("warning").textContent = "无法读取进度，已暂停保存。请检查浏览器存储权限。";
    }
    if (!data) return renderQuestion();
    const { elapsed, attempts, ...round } = data.round;
    Object.assign(trainer, round, { started: Date.now() - elapsed, attempts: new Map(attempts) });
    ({ values, active, locked, historyRounds, skip: skipped } = data);
    if (locked && !skipped && validAnswer(trainer.current, ...values)) return nextQuestion();
    $("product").textContent = $("result").textContent = trainer.current;
    renderInput();
    renderStats();
    if (locked)
      showError(skipped, ...values, { product: trainer.current, solutions: solutionsFor(trainer.current) });
  }
  restore();
  window.PinyinAid.annotate($("card"));
  setInterval(() => save(skipped), 10000);
  setInterval(renderStats, 250);
}
