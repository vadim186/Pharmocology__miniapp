// Минимальная надёжная навигация (подключается последней)
(function() {
  function hideAll() {
    document.querySelectorAll('.screen').forEach(function(el) {
      el.classList.add('hidden');
      el.style.display = 'none';
    });
    var fb = document.getElementById('feedback');
    if (fb) fb.style.display = 'none';
  }

  function show(id) {
    hideAll();
    var el = document.getElementById(id);
    if (el) {
      el.classList.remove('hidden');
      el.style.display = 'block';
    }
  }

  window.goToMenu = function() {
    hideAll();
    var menu = document.getElementById('menu');
    if (menu) {
      menu.classList.remove('hidden');
      menu.style.display = 'block';
    }
    if (typeof updateMenuStats === 'function') updateMenuStats();
    if (typeof renderCategories === 'function') renderCategories();
  };

  window.goNext = function() {
    var fb = document.getElementById('feedback');
    if (fb) fb.style.display = 'none';
    if (typeof currentIndex !== 'undefined') currentIndex++;
    if (typeof currentCases !== 'undefined' && currentIndex >= currentCases.length) {
      // Показываем результаты
      hideAll();
      var results = document.getElementById('results');
      if (results) {
        results.classList.remove('hidden');
        results.style.display = 'block';
      }
      if (typeof finishGame === 'function') {
        try { finishGame(); } catch(e) { console.error(e); }
      }
    } else {
      if (typeof renderCase === 'function') renderCase();
    }
  };

  window.showLeaderboard = function() {
    show('leaderboard');
    if (typeof renderLeaderboard === 'function') renderLeaderboard();
  };

  // Привязываем кнопки ещё раз на всякий случай
  document.addEventListener('DOMContentLoaded', function() {
    var back = document.getElementById('backFromLeaderboard');
    if (back) back.onclick = window.goToMenu;

    var next = document.getElementById('nextBtn');
    if (next) next.onclick = window.goNext;

    var toMenu = document.getElementById('toMenu');
    if (toMenu) toMenu.onclick = window.goToMenu;

    var openLb = document.getElementById('openLeaderboard');
    if (openLb) openLb.onclick = window.showLeaderboard;

    var startAll = document.getElementById('startAll');
    if (startAll) {
      startAll.onclick = function() {
        if (typeof startGame === 'function') startGame(null);
      };
    }

    var finishEarly = document.getElementById('finishEarly');
    var confirmModal = document.getElementById('confirmFinish');
    var cancelFinish = document.getElementById('cancelFinish');
    var confirmFinishBtn = document.getElementById('confirmFinishBtn');

    if (finishEarly && confirmModal) {
      finishEarly.onclick = function() {
        confirmModal.style.display = 'flex';
      };
    }
    if (cancelFinish && confirmModal) {
      cancelFinish.onclick = function() {
        confirmModal.style.display = 'none';
      };
    }
    if (confirmFinishBtn) {
      confirmFinishBtn.onclick = function() {
        if (confirmModal) confirmModal.style.display = 'none';
        if (typeof finishGame === 'function') finishGame();
      };
    }
  });
})();
