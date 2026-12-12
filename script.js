// Telegram Mini App — Фармакология (звуки + сложность)

const tg = window.Telegram?.WebApp;
if (tg) {
  tg.ready();
  tg.expand();
}

// === Звуки (Web Audio API) ===
const audioCtx = new (window.AudioContext || window.webkitAudioContext)();

function playTone(frequency, duration, type = 'sine', volume = 0.3) {
  if (!document.getElementById('soundEnabled')?.checked) return;
  try {
    if (audioCtx.state === 'suspended') audioCtx.resume();
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(frequency, audioCtx.currentTime);
    gain.gain.setValueAtTime(volume, audioCtx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.01, audioCtx.currentTime + duration);
    osc.connect(gain);
    gain.connect(audioCtx.destination);
    osc.start();
    osc.stop(audioCtx.currentTime + duration);
  } catch (e) {
    console.warn('Audio error', e);
  }
}

const sounds = {
  correct: () => {
    playTone(523, 0.15, 'sine', 0.4); // C5
    setTimeout(() => playTone(659, 0.2, 'sine', 0.4), 100); // E5
    setTimeout(() => playTone(784, 0.3, 'sine', 0.35), 200); // G5
  },
  wrong: () => {
    playTone(220, 0.25, 'sawtooth', 0.25);
    setTimeout(() => playTone(180, 0.3, 'sawtooth', 0.2), 150);
  },
  timeout: () => playTone(150, 0.4, 'square', 0.2),
  click: () => playTone(800, 0.05, 'sine', 0.15),
  finish: () => {
    playTone(523, 0.2);
    setTimeout(() => playTone(659, 0.2), 150);
    setTimeout(() => playTone(784, 0.2), 300);
    setTimeout(() => playTone(1046, 0.4), 450);
  }
};

// Состояние
let allCases = [];
let currentCases = [];
let currentIndex = 0;
let score = 0;
let timerInterval = null;
let timeLeft = 60;
let answered = false;
let selectedCategory = null;
let difficulty = 'medium';

// Загружаем случаи сразу
function loadAllCases() {
  try {
    const progress = JSON.parse(localStorage.getItem('pharmaProgress') || '{}');
    const custom = progress.customCases || [];
    allCases = [...(typeof BASE_CASES !== 'undefined' ? BASE_CASES : []), ...custom];
    allCases.forEach((c, i) => { if (!c.id) c.id = 'c_' + i; });
  } catch (e) {
    allCases = typeof BASE_CASES !== 'undefined' ? [...BASE_CASES] : [];
  }
}
loadAllCases();

const DIFFICULTY = {
  easy:   { time: 90, bonus: 3, label: 'Легко', multiplier: 1 },
  medium: { time: 60, bonus: 5, label: 'Средне', multiplier: 1.2 },
  hard:   { time: 40, bonus: 8, label: 'Сложно', multiplier: 1.5 }
};

// Элементы
const screens = {
  welcome: document.getElementById('welcome'),
  menu: document.getElementById('menu'),
  game: document.getElementById('game'),
  admin: document.getElementById('admin'),
  results: document.getElementById('results'),
  leaderboard: document.getElementById('leaderboard')
};

const els = {
  bestScore: document.getElementById('bestScore'),
  completedCount: document.getElementById('completedCount'),
  categoryList: document.getElementById('categoryList'),
  startAll: document.getElementById('startAll'),
  openAdmin: document.getElementById('openAdmin'),
  openLeaderboard: document.getElementById('openLeaderboard'),
  score: document.getElementById('score'),
  timer: document.getElementById('timer'),
  caseCounter: document.getElementById('caseCounter'),
  progressFill: document.getElementById('progressFill'),
  difficultyBadge: document.getElementById('difficultyBadge'),
  category: document.getElementById('category'),
  caseTitle: document.getElementById('caseTitle'),
  caseDescription: document.getElementById('caseDescription'),
  options: document.getElementById('options'),
  feedback: document.getElementById('feedback'),
  feedbackTitle: document.getElementById('feedbackTitle'),
  feedbackText: document.getElementById('feedbackText'),
  nextBtn: document.getElementById('nextBtn'),
  finalScore: document.getElementById('finalScore'),
  resultText: document.getElementById('resultText'),
  toMenu: document.getElementById('toMenu'),
  backFromAdmin: document.getElementById('backFromAdmin'),
  backFromLeaderboard: document.getElementById('backFromLeaderboard'),
  caseForm: document.getElementById('caseForm'),
  optionsContainer: document.getElementById('optionsContainer'),
  addOptionBtn: document.getElementById('addOptionBtn'),
  exportBtn: document.getElementById('exportBtn'),
  importBtn: document.getElementById('importBtn'),
  importFile: document.getElementById('importFile'),
  customCasesList: document.getElementById('customCasesList'),
  playerNameInput: document.getElementById('playerNameInput'),
  startWithName: document.getElementById('startWithName'),
  showInLeaderboard: document.getElementById('showInLeaderboard'),
  leaderboardList: document.getElementById('leaderboardList')
};

// Выбор сложности
document.querySelectorAll('.diff-btn').forEach(btn => {
  btn.onclick = () => {
    document.querySelectorAll('.diff-btn').forEach(b => b.classList.remove('active'));
    btn.classList.add('active');
    difficulty = btn.dataset.diff;
    sounds.click();
  };
});

// === Хранение ===
function loadProgress() {
  const data = JSON.parse(localStorage.getItem('pharmaProgress') || '{}');
  return {
    bestScore: data.bestScore || 0,
    completed: data.completed || [],
    customCases: data.customCases || [],
    playerName: data.playerName || '',
    showInLeaderboard: data.showInLeaderboard !== false,
    leaderboard: data.leaderboard || []
  };
}

function saveProgress(progress) {
  localStorage.setItem('pharmaProgress', JSON.stringify(progress));
}

// === Приветствие ===
function safeShowScreen(id) {
  document.querySelectorAll('.screen').forEach(el => {
    if (el) {
      el.classList.add('hidden');
      el.style.display = 'none';
    }
  });
  const target = document.getElementById(id);
  if (target) {
    target.classList.remove('hidden');
    target.style.display = 'block';
  } else {
    alert('Экран не найден: ' + id);
  }
}

function showMenu() {
  safeShowScreen('menu');
  if (typeof updateMenuStats === 'function') updateMenuStats();
  if (typeof renderCategories === 'function') renderCategories();
}

function showWelcome() {
  safeShowScreen('welcome');
}

// Безопасная привязка кнопки имени
const nameBtn = document.getElementById('startWithName');
if (nameBtn) {
  nameBtn.onclick = () => {
    const input = document.getElementById('playerNameInput');
    const name = input ? input.value.trim() : '';
    if (!name) { alert('Введите имя'); return; }
    const p = loadProgress();
    p.playerName = name;
    saveProgress(p);
    showMenu();
  };
}

// === Рейтинг (серверный + локальный) ===
async function showLeaderboard() {
  safeShowScreen('leaderboard');
  const p = loadProgress();
  const checkbox = document.getElementById('showInLeaderboard');
  if (checkbox) checkbox.checked = p.showInLeaderboard;
  await renderLeaderboard();
}

async function renderLeaderboard() {
  const p = loadProgress();
  let list = [];

  if (USE_SERVER_LEADERBOARD && supabase) {
    try {
      const { data, error } = await supabase
        .from('leaderboard')
        .select('name, score, difficulty, created_at')
        .eq('show', true)
        .order('score', { ascending: false })
        .limit(30);
      if (!error && data) list = data;
    } catch (e) {
      console.warn('Supabase error, falling back to local', e);
    }
  }

  // Если сервер недоступен или не настроен — показываем локальный
  if (list.length === 0) {
    // Берём только лучший результат на каждое имя
    const bestByName = {};
    p.leaderboard
      .filter(entry => entry.show)
      .forEach(entry => {
        if (!bestByName[entry.name] || entry.score > bestByName[entry.name].score) {
          bestByName[entry.name] = entry;
        }
      });
    list = Object.values(bestByName)
      .sort((a, b) => b.score - a.score)
      .slice(0, 20);
  } else {
    // Для серверных данных тоже оставляем только лучший на имя
    const bestByName = {};
    list.forEach(entry => {
      if (!bestByName[entry.name] || entry.score > bestByName[entry.name].score) {
        bestByName[entry.name] = entry;
      }
    });
    list = Object.values(bestByName)
      .sort((a, b) => b.score - a.score)
      .slice(0, 20);
  }

  if (list.length === 0) {
    els.leaderboardList.innerHTML = '<p style="text-align:center;color:var(--hint);">Пока нет результатов</p>';
    return;
  }

  els.leaderboardList.innerHTML = list.map((entry, i) => `
    <div class="lb-row ${entry.name === p.playerName ? 'me' : ''}">
      <span class="lb-place">${i + 1}</span>
      <span class="lb-name">${entry.name}</span>
      <span class="lb-score">${entry.score}</span>
    </div>
  `).join('');
}

els.showInLeaderboard.onchange = async () => {
  const p = loadProgress();
  p.showInLeaderboard = els.showInLeaderboard.checked;
  saveProgress(p);

  // Обновляем на сервере (если используется)
  if (USE_SERVER_LEADERBOARD && supabase && p.playerName) {
    await supabase
      .from('leaderboard')
      .update({ show: p.showInLeaderboard })
      .eq('name', p.playerName);
  }
  await renderLeaderboard();
};

function updateMenuStats() {
  const p = loadProgress();
  els.bestScore.textContent = p.bestScore;
  els.completedCount.textContent = p.completed.length;
}

function showMenu() {
  document.querySelectorAll('.screen').forEach(s => {
    if (s) s.classList.add('hidden');
  });
  const menu = document.getElementById('menu');
  if (menu) menu.classList.remove('hidden');
  if (typeof updateMenuStats === 'function') updateMenuStats();
  if (typeof renderCategories === 'function') renderCategories();
}

function renderCategories() {
  const cats = [...new Set(allCases.map(c => c.category))];
  els.categoryList.innerHTML = '';
  cats.forEach(cat => {
    const count = allCases.filter(c => c.category === cat).length;
    const btn = document.createElement('button');
    btn.className = 'category-btn';
    btn.textContent = `${cat} (${count})`;
    btn.onclick = () => { sounds.click(); startGame(cat); };
    els.categoryList.appendChild(btn);
  });
}

// === Игра ===
function startGame(category = null) {
  // Гарантируем загрузку случаев
  if (!allCases || allCases.length === 0) {
    loadAllCases();
  }

  selectedCategory = category;
  currentCases = category 
    ? allCases.filter(c => c.category === category)
    : [...allCases];
  
  if (currentCases.length === 0) {
    alert('Нет случаев для игры.');
    return;
  }

  currentCases = shuffle(currentCases);
  currentIndex = 0;
  score = 0;
  answered = false;

  // Принудительно показываем игровой экран
  document.querySelectorAll('.screen').forEach(el => {
    el.classList.add('hidden');
    el.style.display = 'none';
  });
  const gameScreen = document.getElementById('game');
  if (gameScreen) {
    gameScreen.classList.remove('hidden');
    gameScreen.style.display = 'block';
  }
  const feedback = document.getElementById('feedback');
  if (feedback) feedback.style.display = 'none';

  const diff = DIFFICULTY[difficulty];
  const badge = document.getElementById('difficultyBadge');
  if (badge) {
    badge.textContent = diff.label;
    badge.className = 'badge ' + difficulty;
  }

  renderCase();
}

function shuffle(array) {
  const a = [...array];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

function renderCase() {
  if (currentIndex >= currentCases.length) {
    finishGame();
    return;
  }

  answered = false;
  const c = currentCases[currentIndex];
  const total = currentCases.length;
  const diff = DIFFICULTY[difficulty];

  els.category.textContent = c.category;
  els.caseTitle.textContent = c.title;
  els.caseDescription.textContent = c.description;
  els.caseCounter.textContent = `${currentIndex + 1} / ${total}`;
  els.score.textContent = `Очки: ${score}`;
  els.progressFill.style.width = `${(currentIndex / total) * 100}%`;

  const shuffledOptions = shuffle(c.options);
  c._shuffled = shuffledOptions;

  els.options.innerHTML = '';
  shuffledOptions.forEach((opt, i) => {
    const btn = document.createElement('button');
    btn.className = 'option-btn';
    btn.textContent = opt.text;
    btn.onclick = () => selectOption(i);
    els.options.appendChild(btn);
  });

  startTimer(diff.time);
  els.feedback.style.display = 'none';
}

function startTimer(seconds) {
  clearInterval(timerInterval);
  timeLeft = seconds;
  els.timer.textContent = timeLeft;
  els.timer.classList.remove('warning');

  timerInterval = setInterval(() => {
    timeLeft--;
    els.timer.textContent = timeLeft;
    if (timeLeft <= 10) els.timer.classList.add('warning');
    if (timeLeft <= 0) {
      clearInterval(timerInterval);
      if (!answered) forceWrong();
    }
  }, 1000);
}

function forceWrong() {
  answered = true;
  clearInterval(timerInterval);
  sounds.timeout();
  const buttons = els.options.querySelectorAll('.option-btn');
  buttons.forEach(btn => btn.disabled = true);
  
  const c = currentCases[currentIndex];
  const correctOpt = c._shuffled.find(o => o.correct);
  showFeedback(false, "Время вышло!", correctOpt ? correctOpt.text : null);
}

function selectOption(index) {
  if (answered) return;
  answered = true;
  clearInterval(timerInterval);
  sounds.click();

  const c = currentCases[currentIndex];
  const selected = c._shuffled[index];
  const buttons = els.options.querySelectorAll('.option-btn');
  const diff = DIFFICULTY[difficulty];

  buttons.forEach((btn, i) => {
    btn.disabled = true;
    if (c._shuffled[i].correct) btn.classList.add('correct');
    else if (i === index && !selected.correct) btn.classList.add('wrong');
  });

  const isCorrect = selected.correct;
  let points = 0;
  let correctText = null;
  if (isCorrect) {
    sounds.correct();
    points = Math.round(10 * diff.multiplier);
    if (timeLeft > diff.time * 0.5) points += diff.bonus;
  } else {
    sounds.wrong();
    const correctOpt = c._shuffled.find(o => o.correct);
    correctText = correctOpt ? correctOpt.text : null;
  }
  score += points;
  els.score.textContent = `Очки: ${score}`;
  els.score.classList.remove('updated');
  void els.score.offsetWidth; // reflow
  els.score.classList.add('updated');

  showFeedback(isCorrect, selected.explanation, correctText);
}

function showFeedback(correct, explanation, correctAnswer = null) {
  const title = document.getElementById('feedbackTitle');
  const text = document.getElementById('feedbackText');
  const feedback = document.getElementById('feedback');
  
  if (title) {
    title.textContent = correct ? '✅ Правильно!' : '❌ Неверно';
    title.style.color = correct ? '#2d6a4f' : '#c45c6a';
  }
  
  let msg = explanation || '';
  if (!correct && correctAnswer) {
    msg += '\n\nПравильный ответ: ' + correctAnswer;
  }
  if (text) text.textContent = msg;
  if (feedback) feedback.style.display = 'flex';
}

function finishGame() {
  clearInterval(timerInterval);
  if (typeof sounds !== 'undefined' && sounds.finish) sounds.finish();
  
  var feedback = document.getElementById('feedback');
  if (feedback) feedback.style.display = 'none';

  var p = loadProgress();
  if (score > p.bestScore) p.bestScore = score;
  
  if (currentCases) {
    currentCases.forEach(function(c) {
      if (c.id && !p.completed.includes(c.id)) p.completed.push(c.id);
    });
  }

  // Сохраняем лучший результат
  if (p.playerName && score > 0) {
    var existing = p.leaderboard.find(function(e) { return e.name === p.playerName; });
    if (!existing || score > existing.score) {
      p.leaderboard = p.leaderboard.filter(function(e) { return e.name !== p.playerName; });
      p.leaderboard.push({
        name: p.playerName,
        score: score,
        difficulty: difficulty,
        date: Date.now(),
        show: p.showInLeaderboard
      });
      p.leaderboard.sort(function(a, b) { return b.score - a.score; });
      p.leaderboard = p.leaderboard.slice(0, 50);
    }
  }
  saveProgress(p);

  // Показываем экран результатов
  document.querySelectorAll('.screen').forEach(function(el) {
    el.classList.add('hidden');
    el.style.display = 'none';
  });
  var results = document.getElementById('results');
  if (results) {
    results.classList.remove('hidden');
    results.style.display = 'block';
  }
  
  var finalScore = document.getElementById('finalScore');
  var resultText = document.getElementById('resultText');
  if (finalScore) finalScore.textContent = score;
  if (resultText) {
    var diffLabel = (typeof DIFFICULTY !== 'undefined' && DIFFICULTY[difficulty]) ? DIFFICULTY[difficulty].label : difficulty;
    resultText.textContent = 'Вы набрали ' + score + ' очков (сложность: ' + diffLabel + ').';
  }
}

// === Админка (без изменений по сути) ===
function showAdmin() {
  Object.values(screens).forEach(s => s.classList.add('hidden'));
  screens.admin.classList.remove('hidden');
  renderCustomCases();
  els.optionsContainer.innerHTML = '';
  for (let i = 0; i < 4; i++) addOptionRow();
}

function addOptionRow(text = '', explanation = '', correct = false) {
  const div = document.createElement('div');
  div.className = 'option-row';
  div.innerHTML = `
    <input type="text" placeholder="Текст варианта" value="${text}" class="opt-text" required>
    <textarea placeholder="Объяснение" class="opt-expl">${explanation}</textarea>
    <label><input type="radio" name="correct" ${correct ? 'checked' : ''}> Верный</label>
    <button type="button" class="btn secondary" style="width:auto;padding:8px;" onclick="this.parentElement.remove()">✕</button>
  `;
  els.optionsContainer.appendChild(div);
}

function renderCustomCases() {
  const p = loadProgress();
  if (p.customCases.length === 0) {
    els.customCasesList.innerHTML = '<p>Пользовательских случаев пока нет</p>';
    return;
  }
  els.customCasesList.innerHTML = '<p><strong>Ваши случаи:</strong></p>' + 
    p.customCases.map(c => `<div>• ${c.title} (${c.category})</div>`).join('');
}

els.addOptionBtn.onclick = () => addOptionRow();

els.caseForm.onsubmit = (e) => {
  e.preventDefault();
  const category = document.getElementById('adminCategory').value.trim();
  const title = document.getElementById('adminTitle').value.trim();
  const description = document.getElementById('adminDescription').value.trim();

  const options = [];
  let hasCorrect = false;
  document.querySelectorAll('.option-row').forEach(row => {
    const text = row.querySelector('.opt-text').value.trim();
    const explanation = row.querySelector('.opt-expl').value.trim();
    const correct = row.querySelector('input[type="radio"]').checked;
    if (text) {
      options.push({ text, explanation: explanation || 'Нет объяснения', correct });
      if (correct) hasCorrect = true;
    }
  });

  if (options.length < 2 || !hasCorrect) {
    return alert('Нужно минимум 2 варианта и один правильный ответ');
  }

  const newCase = {
    id: 'custom_' + Date.now(),
    category, title, description, options
  };

  const p = loadProgress();
  p.customCases.push(newCase);
  saveProgress(p);
  loadAllCases();

  alert('Случай сохранён!');
  els.caseForm.reset();
  els.optionsContainer.innerHTML = '';
  for (let i = 0; i < 4; i++) addOptionRow();
  renderCustomCases();
};

els.exportBtn.onclick = () => {
  const p = loadProgress();
  const blob = new Blob([JSON.stringify(p.customCases, null, 2)], { type: 'application/json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = 'pharma-cases.json';
  a.click();
};

els.importBtn.onclick = () => els.importFile.click();
els.importFile.onchange = (e) => {
  const file = e.target.files[0];
  if (!file) return;
  const reader = new FileReader();
  reader.onload = (ev) => {
    try {
      const imported = JSON.parse(ev.target.result);
      if (!Array.isArray(imported)) throw new Error();
      const p = loadProgress();
      p.customCases = [...p.customCases, ...imported];
      saveProgress(p);
      loadAllCases();
      renderCustomCases();
      alert(`Импортировано ${imported.length} случаев`);
    } catch {
      alert('Ошибка чтения файла');
    }
  };
  reader.readAsText(file);
};

function safeShowScreen(id) {
  // Скрываем все экраны
  document.querySelectorAll('.screen').forEach(el => {
    if (el) el.classList.add('hidden');
  });
  // Показываем нужный
  const target = document.getElementById(id);
  if (target) {
    target.classList.remove('hidden');
    return true;
  } else {
    console.error('Экран не найден:', id);
    alert('Экран "' + id + '" не найден');
    return false;
  }
}

window.startGameSafe = function() {
  try {
    if (typeof sounds !== 'undefined' && sounds.click) sounds.click();
    if (typeof startGame === 'function') {
      startGame(null);
    } else {
      alert('Функция startGame не найдена');
    }
  } catch (e) {
    alert('Ошибка запуска игры: ' + e.message);
    console.error(e);
  }
};

window.showLeaderboardSafe = function() {
  try {
    if (typeof sounds !== 'undefined' && sounds.click) sounds.click();
    if (typeof showLeaderboard === 'function') {
      showLeaderboard();
    } else {
      // Прямое открытие
      safeShowScreen('leaderboard');
    }
  } catch (e) {
    alert('Ошибка открытия рейтинга: ' + e.message);
    console.error(e);
  }
};

// === Простая и надёжная привязка кликов ===
function setupAllClicks() {
  const startAll = document.getElementById('startAll');
  const openLb = document.getElementById('openLeaderboard');
  const backLb = document.getElementById('backFromLeaderboard');
  const toMenu = document.getElementById('toMenu');
  const nextBtn = document.getElementById('nextBtn');
  const startName = document.getElementById('startWithName');

  if (startName) {
    startName.onclick = () => {
      const input = document.getElementById('playerNameInput');
      const name = input ? input.value.trim() : '';
      if (!name) { alert('Введите имя'); return; }
      const p = loadProgress();
      p.playerName = name;
      saveProgress(p);
      showMenu();
    };
  }

  if (startAll) {
    startAll.onclick = () => {
      alert('Кнопка Играть нажата');
      if (!allCases || allCases.length === 0) loadAllCases();
      startGame(null);
    };
  }

  if (openLb) {
    openLb.onclick = () => {
      alert('Кнопка Рейтинг нажата');
      showLeaderboard();
    };
  }

  if (backLb) {
    backLb.onclick = (e) => {
      if (e) { e.preventDefault(); e.stopPropagation(); }
      safeShowScreen('menu');
      if (typeof updateMenuStats === 'function') updateMenuStats();
      if (typeof renderCategories === 'function') renderCategories();
    };
  }
  if (toMenu) toMenu.onclick = () => showMenu();
  if (nextBtn) {
    nextBtn.onclick = () => {
      currentIndex++;
      renderCase();
    };
  }
}

// Глобальные функции навигации (вызываются напрямую из HTML)
window.goToMenu = function() {
  document.querySelectorAll('.screen').forEach(el => {
    el.classList.add('hidden');
    el.style.display = 'none';
  });
  const menu = document.getElementById('menu');
  if (menu) {
    menu.classList.remove('hidden');
    menu.style.display = 'block';
  }
  const feedback = document.getElementById('feedback');
  if (feedback) feedback.style.display = 'none';
  if (typeof updateMenuStats === 'function') updateMenuStats();
  if (typeof renderCategories === 'function') renderCategories();
};

window.goNext = function() {
  const feedback = document.getElementById('feedback');
  if (feedback) feedback.style.display = 'none';
  currentIndex++;
  if (typeof currentCases !== 'undefined' && currentIndex >= currentCases.length) {
    if (typeof finishGame === 'function') finishGame();
  } else {
    if (typeof renderCase === 'function') renderCase();
  }
};

// Тема с анимацией от кнопки
function initTheme() {
  const darkToggle = document.getElementById('darkTheme');
  const darkWelcome = document.getElementById('darkThemeWelcome');
  const overlay = document.getElementById('themeOverlay');

  function applyTheme(isDark) {
    if (isDark) {
      document.documentElement.setAttribute('data-theme', 'dark');
      localStorage.setItem('theme', 'dark');
    } else {
      document.documentElement.removeAttribute('data-theme');
      localStorage.setItem('theme', 'light');
    }
    if (darkToggle) darkToggle.checked = isDark;
    if (darkWelcome) darkWelcome.checked = isDark;
  }

  const savedTheme = localStorage.getItem('theme');
  if (savedTheme === 'dark') applyTheme(true);

  function handleToggle(checkbox) {
    const isDark = checkbox.checked;
    const rect = checkbox.getBoundingClientRect();
    const x = rect.left + rect.width / 2;
    const y = rect.top + rect.height / 2;

    if (overlay) {
      overlay.style.left = x + 'px';
      overlay.style.top = y + 'px';
      overlay.style.background = isDark ? '#121a17' : '#f7f3ee';
      overlay.classList.remove('expanding');
      void overlay.offsetWidth;
      overlay.classList.add('expanding');
    }

    setTimeout(() => applyTheme(isDark), 180);
  }

  if (darkToggle) darkToggle.addEventListener('change', () => handleToggle(darkToggle));
  if (darkWelcome) darkWelcome.addEventListener('change', () => handleToggle(darkWelcome));
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', initTheme);
} else {
  initTheme();
}
setupAllClicks();
const p = loadProgress();
if (p.playerName) showMenu();
else showWelcome();
