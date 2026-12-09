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

function loadAllCases() {
  const progress = loadProgress();
  allCases = [...BASE_CASES, ...progress.customCases];
  allCases.forEach((c, i) => { if (!c.id) c.id = 'custom_' + Date.now() + '_' + i; });
}

// === Приветствие ===
function showMenu() {
  safeShowScreen('menu');
  if (typeof updateMenuStats === 'function') updateMenuStats();
  if (typeof renderCategories === 'function') renderCategories();
}

function showWelcome() {
  safeShowScreen('welcome');
  const p = loadProgress();
  const input = document.getElementById('playerNameInput');
  if (input && p.playerName) input.value = p.playerName;
}

els.startWithName.onclick = () => {
  const name = els.playerNameInput.value.trim();
  if (!name) {
    alert('Введите имя');
    return;
  }
  try {
    const p = loadProgress();
    p.playerName = name;
    saveProgress(p);
    if (typeof sounds !== 'undefined' && sounds.click) sounds.click();
    showMenu();
  } catch (err) {
    console.error(err);
    alert('Ошибка: ' + err.message);
  }
};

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
  selectedCategory = category;
  currentCases = category 
    ? allCases.filter(c => c.category === category)
    : [...allCases];
  
  if (currentCases.length === 0) {
    alert('Нет случаев в этой категории');
    return;
  }

  currentCases = shuffle(currentCases);
  currentIndex = 0;
  score = 0;

  safeShowScreen('game');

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
  els.feedbackTitle.textContent = correct ? '✅ Правильно!' : '❌ Неверно';
  els.feedbackTitle.style.color = correct ? '#2d6a4f' : '#c45c6a';
  
  let text = explanation;
  if (!correct && correctAnswer) {
    text += `\n\nПравильный ответ: ${correctAnswer}`;
  }
  els.feedbackText.textContent = text;
  els.feedback.style.display = 'flex';
  els.score.textContent = `Очки: ${score}`;
}

function finishGame() {
  clearInterval(timerInterval);
  sounds.finish();
  els.feedback.style.display = 'none';

  const p = loadProgress();
  if (score > p.bestScore) p.bestScore = score;
  
  currentCases.forEach(c => {
    if (!p.completed.includes(c.id)) p.completed.push(c.id);
  });

  // Сохраняем в рейтинг (только лучший результат на имя)
  if (p.playerName) {
    const existing = p.leaderboard.find(e => e.name === p.playerName);
    if (!existing || score > existing.score) {
      // Удаляем старую запись этого игрока
      p.leaderboard = p.leaderboard.filter(e => e.name !== p.playerName);
      p.leaderboard.push({
        name: p.playerName,
        score: score,
        difficulty: difficulty,
        date: Date.now(),
        show: p.showInLeaderboard
      });
      p.leaderboard.sort((a, b) => b.score - a.score);
      p.leaderboard = p.leaderboard.slice(0, 50);

      // На сервер: обновляем или вставляем только если результат лучше
      if (USE_SERVER_LEADERBOARD && supabase) {
        supabase.from('leaderboard')
          .select('id, score')
          .eq('name', p.playerName)
          .order('score', { ascending: false })
          .limit(1)
          .then(({ data }) => {
            if (data && data.length > 0) {
              if (score > data[0].score) {
                supabase.from('leaderboard')
                  .update({ score, difficulty, show: p.showInLeaderboard })
                  .eq('id', data[0].id);
              }
            } else {
              supabase.from('leaderboard').insert({
                name: p.playerName,
                score,
                difficulty,
                show: p.showInLeaderboard
              });
            }
          });
      }
    }
  }

  saveProgress(p);

  Object.values(screens).forEach(s => s.classList.add('hidden'));
  screens.results.classList.remove('hidden');
  els.finalScore.textContent = score;
  els.resultText.textContent = `Вы набрали ${score} очков (сложность: ${DIFFICULTY[difficulty].label}).`;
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

// === Надёжная привязка событий клика ===
function bindClick(id, handler) {
  const el = document.getElementById(id);
  if (!el) {
    console.warn('Элемент не найден:', id);
    return;
  }
  // Удаляем старые обработчики
  el.onclick = null;
  const newEl = el.cloneNode(true);
  el.parentNode.replaceChild(newEl, el);
  newEl.addEventListener('click', (e) => {
    e.preventDefault();
    e.stopPropagation();
    try {
      handler(e);
    } catch (err) {
      console.error('Ошибка в обработчике', id, err);
      alert('Ошибка: ' + err.message);
    }
  });
}

function setupAllClicks() {
  // Кнопка продолжить (имя)
  bindClick('startWithName', () => {
    const input = document.getElementById('playerNameInput');
    const name = input ? input.value.trim() : '';
    if (!name) {
      alert('Введите имя');
      return;
    }
    const p = loadProgress();
    p.playerName = name;
    saveProgress(p);
    showMenu();
  });

  // Играть все
  bindClick('startAll', () => {
    if (typeof sounds !== 'undefined' && sounds.click) sounds.click();
    startGame(null);
  });

  // Рейтинг
  bindClick('openLeaderboard', () => {
    if (typeof sounds !== 'undefined' && sounds.click) sounds.click();
    showLeaderboard();
  });

  // Назад из рейтинга
  bindClick('backFromLeaderboard', () => showMenu());

  // В меню из результатов
  bindClick('toMenu', () => showMenu());

  // Далее после ответа
  bindClick('nextBtn', () => {
    if (typeof sounds !== 'undefined' && sounds.click) sounds.click();
    currentIndex++;
    renderCase();
  });

  // Кнопки сложности
  document.querySelectorAll('.diff-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('.diff-btn').forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      difficulty = btn.dataset.diff;
      if (typeof sounds !== 'undefined' && sounds.click) sounds.click();
    });
  });
}

// Запускаем привязку
if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', setupAllClicks);
} else {
  setupAllClicks();
}

// Инициализация
loadAllCases();
attachMenuHandlers();

document.addEventListener('DOMContentLoaded', attachMenuHandlers);

// Дополнительная привязка кнопки (полностью автономная и безопасная)
document.addEventListener('DOMContentLoaded', () => {
  const btn = document.getElementById('startWithName');
  const input = document.getElementById('playerNameInput');
  const menu = document.getElementById('menu');
  const welcome = document.getElementById('welcome');

  if (btn && input) {
    btn.onclick = () => {
      const name = input.value.trim();
      if (!name) {
        alert('Введите имя');
        return;
      }
      try {
        const p = loadProgress();
        p.playerName = name;
        saveProgress(p);

        // Безопасный переход в меню
        document.querySelectorAll('.screen').forEach(s => {
          if (s) s.classList.add('hidden');
        });
        if (menu) menu.classList.remove('hidden');
        if (welcome) welcome.classList.add('hidden');

        if (typeof updateMenuStats === 'function') updateMenuStats();
        if (typeof renderCategories === 'function') renderCategories();
      } catch (e) {
        alert('Ошибка: ' + e.message);
        console.error(e);
      }
    };
  }
});

const initialProgress = loadProgress();
if (initialProgress.playerName) {
  showMenu();
} else {
  showWelcome();
}
