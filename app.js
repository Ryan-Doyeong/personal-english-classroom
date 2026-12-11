(() => {
  'use strict';

  const STORAGE_KEYS = {
    scheme: 'pec-color-scheme',
    size: 'pec-font-size',
    speed: 'pec-speech-speed',
    voice: 'pec-speech-voice',
    mastered: 'pec-mastered-ids',
    notes: 'pec-daily-notes'
  };

  const state = {
    data: null,
    lessonIndex: 0,
    search: '',
    onlyUnmastered: false,
    newestFirst: false,
    showChunks: false,
    deckIndex: 0,
    mastered: loadJSON(STORAGE_KEYS.mastered, {}),
    notes: loadJSON(STORAGE_KEYS.notes, []),
    voices: [],
    selectedVoiceName: loadString(STORAGE_KEYS.voice, ''),
    speechSpeed: parseFloat(loadString(STORAGE_KEYS.speed, '0.95')) || 0.95,
    activeRecognition: null,
    playingDialogue: false
  };

  const els = {
    daySelect: document.getElementById('day-select'),
    lessonDayBadge: document.getElementById('lesson-day-badge'),
    lessonDate: document.getElementById('lesson-date'),
    lessonTitle: document.getElementById('lesson-title'),
    lessonSummary: document.getElementById('lesson-summary'),
    masteryLabel: document.getElementById('mastery-label'),
    masteryBar: document.getElementById('mastery-bar'),
    storyTitle: document.getElementById('story-title'),
    storyFullText: document.getElementById('story-full-text'),
    storyChunksBox: document.getElementById('story-chunks-box'),
    storyPlayBtn: document.getElementById('story-play-btn'),
    storySlowBtn: document.getElementById('story-slow-btn'),
    storyChunkBtn: document.getElementById('story-chunk-btn'),
    storyCopyBtn: document.getElementById('story-copy-btn'),
    countUpgrades: document.getElementById('count-upgrades'),
    countVocab: document.getElementById('count-vocab'),
    countDialogue: document.getElementById('count-dialogue'),
    searchInput: document.getElementById('search-input'),
    onlyUnmastered: document.getElementById('only-unmastered'),
    upgradesList: document.getElementById('upgrades-list'),
    vocabList: document.getElementById('vocab-list'),
    dialogueList: document.getElementById('dialogue-list'),
    dialogueOrderBtn: document.getElementById('dialogue-order-btn'),
    playDialogueBtn: document.getElementById('play-dialogue-btn'),
    stopSpeechBtn: document.getElementById('stop-speech-btn'),
    copyDialogueBtn: document.getElementById('copy-dialogue-btn'),
    deckPrevBtn: document.getElementById('deck-prev-btn'),
    deckNextBtn: document.getElementById('deck-next-btn'),
    deckCounter: document.getElementById('deck-counter'),
    studioOriginal: document.getElementById('studio-original'),
    studioTarget: document.getElementById('studio-target'),
    studioTip: document.getElementById('studio-tip'),
    studioListenBtn: document.getElementById('studio-listen-btn'),
    studioSlowBtn: document.getElementById('studio-slow-btn'),
    studioMicBtn: document.getElementById('studio-mic-btn'),
    micStatus: document.getElementById('mic-status'),
    micWords: document.getElementById('mic-words'),
    studioTypeInput: document.getElementById('studio-type-input'),
    studioTypeStatus: document.getElementById('studio-type-status'),
    noteForm: document.getElementById('note-form'),
    noteInput: document.getElementById('note-input'),
    noteMicBtn: document.getElementById('note-mic-btn'),
    notesList: document.getElementById('notes-list'),
    copyNotesBtn: document.getElementById('copy-notes-btn'),
    settingsDialog: document.getElementById('settings-dialog'),
    openSettingsBtn: document.getElementById('open-settings-btn'),
    themeSystemLabel: document.getElementById('theme-system-label'),
    voiceSelect: document.getElementById('voice-select'),
    speedRange: document.getElementById('speed-range'),
    speedReadout: document.getElementById('speed-readout'),
    testVoiceBtn: document.getElementById('test-voice-btn')
  };

  const tabs = Array.from(document.querySelectorAll('[role="tab"]'));
  const panels = Array.from(document.querySelectorAll('[role="tabpanel"]'));

  function loadString(key, fallback) {
    try {
      const val = localStorage.getItem(key);
      return val !== null ? val : fallback;
    } catch (_) {
      return fallback;
    }
  }

  function saveString(key, value) {
    try {
      if (value === null) localStorage.removeItem(key);
      else localStorage.setItem(key, value);
    } catch (_) {}
  }

  function loadJSON(key, fallback) {
    try {
      const raw = localStorage.getItem(key);
      return raw ? JSON.parse(raw) : fallback;
    } catch (_) {
      return fallback;
    }
  }

  function saveJSON(key, value) {
    try {
      localStorage.setItem(key, JSON.stringify(value));
    } catch (_) {}
  }

  function currentLesson() {
    return state.data.lessons[state.lessonIndex];
  }

  function normalizeText(str) {
    return str
      .toLowerCase()
      .replace(/['’]/g, "'")
      .replace(/[^a-z0-9'\s]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
  }

  /* ======================== Speech Synthesis (TTS) ======================== */
  function loadVoices() {
    if (!('speechSynthesis' in window)) return;
    const all = window.speechSynthesis.getVoices();
    const english = all.filter((v) => v.lang && v.lang.toLowerCase().startsWith('en'));
    state.voices = english.length ? english : all;
    renderVoiceOptions();
  }

  function pickPreferredVoice() {
    if (!state.voices.length) return null;
    if (state.selectedVoiceName) {
      const exact = state.voices.find((v) => v.name === state.selectedVoiceName);
      if (exact) return exact;
    }
    const preferred = ['Samantha', 'Google US English', 'Karen', 'Alex', 'Daniel'];
    for (const name of preferred) {
      const found = state.voices.find((v) => v.name.includes(name));
      if (found) return found;
    }
    return state.voices.find((v) => v.lang === 'en-US') || state.voices[0];
  }

  function renderVoiceOptions() {
    if (!els.voiceSelect) return;
    els.voiceSelect.innerHTML = '';
    if (!state.voices.length) {
      const opt = document.createElement('option');
      opt.textContent = 'Default browser voice';
      opt.value = '';
      els.voiceSelect.appendChild(opt);
      return;
    }
    const chosen = pickPreferredVoice();
    state.voices.forEach((voice) => {
      const opt = document.createElement('option');
      opt.value = voice.name;
      opt.textContent = `${voice.name} (${voice.lang})`;
      if (chosen && voice.name === chosen.name) opt.selected = true;
      els.voiceSelect.appendChild(opt);
    });
  }

  function stopSpeech() {
    state.playingDialogue = false;
    if ('speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
    els.stopSpeechBtn.hidden = true;
    document.querySelectorAll('.chat-bubble.is-speaking').forEach((el) => el.classList.remove('is-speaking'));
  }

  function speakText(text, rateOverride, onEnd) {
    if (!('speechSynthesis' in window)) {
      alert('Your browser does not support built-in text-to-speech.');
      return;
    }
    window.speechSynthesis.cancel();
    const utter = new SpeechSynthesisUtterance(text);
    const voice = pickPreferredVoice();
    if (voice) utter.voice = voice;
    utter.lang = voice ? voice.lang : 'en-US';
    utter.rate = rateOverride || state.speechSpeed;
    if (onEnd) {
      utter.onend = onEnd;
      utter.onerror = onEnd;
    }
    window.speechSynthesis.speak(utter);
  }

  /* ======================== Speech Recognition (Mic) ======================== */
  function getRecognitionCtor() {
    return window.SpeechRecognition || window.webkitSpeechRecognition || null;
  }

  function stopRecognition() {
    if (state.activeRecognition) {
      try {
        state.activeRecognition.stop();
      } catch (_) {}
      state.activeRecognition = null;
    }
  }

  function startSpeechCheck(targetSentence, statusEl, wordsEl, triggerBtn) {
    const Rec = getRecognitionCtor();
    if (!Rec) {
      statusEl.textContent = 'Voice recognition is not supported in this browser. Try Chrome, Edge, or Safari—or use the typing box below.';
      return;
    }
    if (state.activeRecognition) {
      stopRecognition();
      triggerBtn.textContent = '\uD83C\uDFA4 Speak & Check';
      return;
    }
    stopSpeech();
    const rec = new Rec();
    rec.lang = 'en-US';
    rec.interimResults = true;
    rec.maxAlternatives = 1;
    state.activeRecognition = rec;
    triggerBtn.textContent = '\u23F9 Listening...';
    statusEl.textContent = 'Listening—read the natural phrase out loud now.';
    wordsEl.innerHTML = '';

    rec.onresult = (event) => {
      let transcript = '';
      for (let i = 0; i < event.results.length; i += 1) {
        transcript += event.results[i][0].transcript + ' ';
      }
      renderSpeechComparison(targetSentence, transcript.trim(), statusEl, wordsEl);
    };

    rec.onerror = (event) => {
      statusEl.textContent = event.error === 'not-allowed'
        ? 'Microphone access was blocked. Allow microphone permission in your browser to use Speak & Check.'
        : `Could not hear speech (${event.error}). Try clicking Speak & Check again.`;
      state.activeRecognition = null;
      triggerBtn.textContent = '\uD83C\uDFA4 Speak & Check';
    };

    rec.onend = () => {
      state.activeRecognition = null;
      triggerBtn.textContent = '\uD83C\uDFA4 Speak & Check';
    };

    rec.start();
  }

  function renderSpeechComparison(target, spoken, statusEl, wordsEl) {
    const targetWords = target.split(/\s+/).filter(Boolean);
    const spokenSet = new Set(normalizeText(spoken).split(' ').filter(Boolean));
    let matchedCount = 0;
    wordsEl.innerHTML = '';

    targetWords.forEach((word) => {
      const clean = normalizeText(word);
      const isHit = clean && spokenSet.has(clean);
      if (isHit) matchedCount += 1;
      const chip = document.createElement('span');
      chip.className = 'word-chip ' + (isHit ? 'matched' : 'missed');
      chip.textContent = word;
      wordsEl.appendChild(chip);
    });

    const pct = targetWords.length ? Math.round((matchedCount / targetWords.length) * 100) : 0;
    statusEl.innerHTML = `Heard: <strong>“${escapeHTML(spoken)}”</strong> &middot; Match: <strong>${pct}%</strong>`;
  }

  function startNoteDictation() {
    const Rec = getRecognitionCtor();
    if (!Rec) {
      els.noteInput.placeholder = 'Voice dictation requires Chrome, Edge, or Safari. You can type your sentence here.';
      return;
    }
    if (state.activeRecognition) {
      stopRecognition();
      els.noteMicBtn.textContent = '\uD83C\uDFA4 Dictate';
      return;
    }
    stopSpeech();
    const rec = new Rec();
    rec.lang = 'en-US';
    rec.interimResults = true;
    state.activeRecognition = rec;
    els.noteMicBtn.textContent = '\u23F9 Listening...';

    rec.onresult = (event) => {
      let transcript = '';
      for (let i = 0; i < event.results.length; i += 1) {
        transcript += event.results[i][0].transcript + ' ';
      }
      els.noteInput.value = transcript.trim();
    };
    rec.onend = () => {
      state.activeRecognition = null;
      els.noteMicBtn.textContent = '\uD83C\uDFA4 Dictate';
    };
    rec.onerror = () => {
      state.activeRecognition = null;
      els.noteMicBtn.textContent = '\uD83C\uDFA4 Dictate';
    };
    rec.start();
  }

  /* ======================== Rendering ======================== */
  function escapeHTML(str) {
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function copyWithFeedback(text, btn) {
    if (!navigator.clipboard) return;
    navigator.clipboard.writeText(text).then(() => {
      const prev = btn.textContent;
      btn.textContent = 'Copied!';
      setTimeout(() => {
        btn.textContent = prev;
      }, 1400);
    });
  }

  function renderDaySelect() {
    els.daySelect.innerHTML = '';
    state.data.lessons.forEach((lesson, idx) => {
      const opt = document.createElement('option');
      opt.value = String(idx);
      opt.textContent = `Day ${lesson.dayNumber} · ${lesson.displayDate} — ${lesson.title}`;
      if (idx === state.lessonIndex) opt.selected = true;
      els.daySelect.appendChild(opt);
    });
  }

  function renderHero() {
    const lesson = currentLesson();
    els.lessonDayBadge.textContent = `Day ${lesson.dayNumber}`;
    els.lessonDate.textContent = lesson.displayDate;
    els.lessonTitle.textContent = lesson.title;
    els.lessonSummary.textContent = lesson.summary;

    const total = lesson.upgrades.length;
    const done = lesson.upgrades.filter((u) => state.mastered[`${lesson.id}:${u.id}`]).length;
    els.masteryLabel.textContent = `${done} / ${total} mastered`;
    els.masteryBar.style.width = total ? `${Math.round((done / total) * 100)}%` : '0%';

    els.countUpgrades.textContent = String(lesson.upgrades.length);
    els.countVocab.textContent = String(lesson.vocabulary.length);
    els.countDialogue.textContent = String(lesson.dialogue.length);

    if (lesson.featuredStory) {
      els.storyTitle.textContent = lesson.featuredStory.title;
      els.storyFullText.textContent = `“${lesson.featuredStory.text}”`;
      els.storyChunksBox.innerHTML = '';
      (lesson.featuredStory.chunks || []).forEach((chunk) => {
        const span = document.createElement('span');
        span.className = 'chunk-pill';
        span.textContent = chunk;
        els.storyChunksBox.appendChild(span);
      });
    }
  }

  function matchesSearch(text) {
    if (!state.search) return true;
    return text.toLowerCase().includes(state.search);
  }

  function renderUpgrades() {
    const lesson = currentLesson();
    const list = lesson.upgrades.filter((u) => {
      const key = `${lesson.id}:${u.id}`;
      if (state.onlyUnmastered && state.mastered[key]) return false;
      const blob = [u.original, u.natural, u.explanation, ...u.alternatives.map((a) => a.phrase)].join(' ');
      return matchesSearch(blob);
    });

    els.upgradesList.innerHTML = '';
    if (!list.length) {
      els.upgradesList.innerHTML = '<div class="empty-state">No expressions match your current filter.</div>';
      return;
    }

    list.forEach((item, idx) => {
      const key = `${lesson.id}:${item.id}`;
      const isMastered = Boolean(state.mastered[key]);

      const card = document.createElement('article');
      card.className = 'upgrade-card' + (isMastered ? ' is-mastered' : '');

      const altsHTML = item.alternatives
        .map(
          (alt, altIdx) => `
          <div class="alt-row">
            <div class="alt-main">
              <span class="badge badge-tone">${escapeHTML(alt.tone)}</span>
              <p class="alt-phrase">“${escapeHTML(alt.phrase)}”</p>
            </div>
            <button type="button" class="btn btn-ghost btn-sm alt-play" data-alt="${altIdx}" aria-label="Listen to alternative phrase">&#9654; Listen</button>
          </div>`
        )
        .join('');

      card.innerHTML = `
        <div class="upgrade-head">
          <div>
            <span class="mini-label">What You Said</span>
            <p class="original-text">“${escapeHTML(item.original)}”</p>
          </div>
          <button type="button" class="btn btn-sm ${isMastered ? 'btn-mastered' : 'btn-secondary'} master-btn" aria-pressed="${isMastered}">
            ${isMastered ? '&#10003; Mastered' : 'Mark Mastered'}
          </button>
        </div>

        <div class="natural-box">
          <span class="mini-label accent">Natural Replacement</span>
          <p class="natural-text">“${escapeHTML(item.natural)}”</p>
          <div class="card-actions">
            <button type="button" class="btn btn-primary btn-sm listen-btn">&#9654; Listen</button>
            <button type="button" class="btn btn-secondary btn-sm slow-btn">0.75x Slow</button>
            <button type="button" class="btn btn-accent btn-sm drill-btn">&#127908; Practice in Studio</button>
            <button type="button" class="btn btn-ghost btn-sm copy-btn">Copy</button>
          </div>
        </div>

        <div class="alts-block">
          <span class="mini-label">2&ndash;3 Alternative Natural Phrases</span>
          ${altsHTML}
        </div>

        <div class="tip-box">
          <div><strong>Why it sounds natural:</strong> ${escapeHTML(item.explanation)}</div>
          ${item.pronunciation ? `<div><strong>Delivery tip:</strong> ${escapeHTML(item.pronunciation)}</div>` : ''}
        </div>
      `;

      card.querySelector('.master-btn').addEventListener('click', () => {
        if (state.mastered[key]) delete state.mastered[key];
        else state.mastered[key] = true;
        saveJSON(STORAGE_KEYS.mastered, state.mastered);
        renderHero();
        renderUpgrades();
      });

      card.querySelector('.listen-btn').addEventListener('click', () => speakText(item.natural));
      card.querySelector('.slow-btn').addEventListener('click', () => speakText(item.natural, 0.75));
      card.querySelector('.copy-btn').addEventListener('click', (e) => copyWithFeedback(item.natural, e.currentTarget));
      card.querySelector('.drill-btn').addEventListener('click', () => {
        const realIdx = lesson.upgrades.findIndex((u) => u.id === item.id);
        state.deckIndex = realIdx >= 0 ? realIdx + 1 : 0;
        selectTab('tab-studio');
        renderStudioCard();
      });

      card.querySelectorAll('.alt-play').forEach((btn) => {
        const alt = item.alternatives[Number(btn.dataset.alt)];
        btn.addEventListener('click', () => speakText(alt.phrase));
      });

      els.upgradesList.appendChild(card);
    });
  }

  function renderVocab() {
    const lesson = currentLesson();
    const list = lesson.vocabulary.filter((v) =>
      matchesSearch([v.term, v.meaning, v.origin, ...v.examples].join(' '))
    );

    els.vocabList.innerHTML = '';
    if (!list.length) {
      els.vocabList.innerHTML = '<div class="empty-state">No vocabulary terms match your search.</div>';
      return;
    }

    list.forEach((v) => {
      const card = document.createElement('article');
      card.className = 'vocab-card';
      const examplesHTML = v.examples
        .map(
          (ex, exIdx) => `
          <li class="example-item">
            <span>“${escapeHTML(ex)}”</span>
            <button type="button" class="btn btn-ghost btn-sm ex-play" data-ex="${exIdx}" aria-label="Listen to example">&#9654;</button>
          </li>`
        )
        .join('');

      card.innerHTML = `
        <div class="vocab-top">
          <div>
            <h3 class="vocab-term">${escapeHTML(v.term)}</h3>
            <p class="vocab-pron">${escapeHTML(v.pronunciation || '')}</p>
          </div>
          <div class="toolbar-actions">
            <span class="badge badge-soft">${escapeHTML(v.partOfSpeech)}</span>
            <button type="button" class="btn btn-secondary btn-sm term-play" aria-label="Listen to term">&#9654;</button>
          </div>
        </div>
        <p class="vocab-meaning">${escapeHTML(v.meaning)}</p>
        ${v.origin ? `<p class="vocab-origin"><strong>Origin / Nuance:</strong> ${escapeHTML(v.origin)}</p>` : ''}
        <ul class="example-list">${examplesHTML}</ul>
      `;

      card.querySelector('.term-play').addEventListener('click', () => speakText(v.term, 0.85));
      card.querySelectorAll('.ex-play').forEach((btn) => {
        const ex = v.examples[Number(btn.dataset.ex)];
        btn.addEventListener('click', () => speakText(ex));
      });

      els.vocabList.appendChild(card);
    });
  }

  function renderDialogue() {
    const lesson = currentLesson();
    const items = state.newestFirst ? [...lesson.dialogue].reverse() : [...lesson.dialogue];
    els.dialogueOrderBtn.textContent = state.newestFirst ? 'Newest first' : 'Chronological';
    els.dialogueList.innerHTML = '';

    items.forEach((turn, idx) => {
      const isSarah = turn.speaker === state.data.coach.name;
      const row = document.createElement('div');
      row.className = `chat-row ${isSarah ? 'sarah' : 'you'}`;

      const bubble = document.createElement('article');
      bubble.className = 'chat-bubble';
      bubble.dataset.turnIdx = String(idx);

      bubble.innerHTML = `
        <div class="chat-head">
          <div class="chat-who">
            <span class="badge ${isSarah ? 'badge-primary' : 'badge-soft'}">${escapeHTML(turn.speaker)}</span>
            <span class="chat-time">${escapeHTML(turn.time || '')}</span>
          </div>
          <button type="button" class="btn btn-ghost btn-sm turn-play">&#9654; Listen</button>
        </div>
        <p class="readable-body">${escapeHTML(turn.text)}</p>
        ${
          turn.better
            ? `<div class="chat-better">
                 <span class="mini-label accent">More Natural</span>
                 <p class="readable-body"><strong>“${escapeHTML(turn.better)}”</strong></p>
                 <div><button type="button" class="btn btn-secondary btn-sm better-play">&#9654; Listen to Upgrade</button></div>
               </div>`
            : ''
        }
      `;

      bubble.querySelector('.turn-play').addEventListener('click', () => speakText(turn.text));
      const betterPlay = bubble.querySelector('.better-play');
      if (betterPlay) {
        betterPlay.addEventListener('click', () => speakText(turn.better));
      }

      row.appendChild(bubble);
      els.dialogueList.appendChild(row);
    });
  }

  function playFullDialogue() {
    const lesson = currentLesson();
    const bubbles = Array.from(els.dialogueList.querySelectorAll('.chat-bubble'));
    const turns = state.newestFirst ? [...lesson.dialogue].reverse() : [...lesson.dialogue];
    if (!turns.length) return;
    stopSpeech();
    state.playingDialogue = true;
    els.stopSpeechBtn.hidden = false;

    let i = 0;
    const next = () => {
      document.querySelectorAll('.chat-bubble.is-speaking').forEach((el) => el.classList.remove('is-speaking'));
      if (!state.playingDialogue || i >= turns.length) {
        stopSpeech();
        return;
      }
      const turn = turns[i];
      const bubble = bubbles[i];
      if (bubble) {
        bubble.classList.add('is-speaking');
        bubble.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
      }
      const spokenLine = turn.better || turn.text;
      i += 1;
      speakText(spokenLine, state.speechSpeed, next);
    };
    next();
  }

  /* ======================== Practice Studio Deck ======================== */
  function getDeckItems() {
    const lesson = currentLesson();
    const deck = [];
    if (lesson.featuredStory) {
      deck.push({
        original: 'Full Birthday in Saigon Story',
        natural: lesson.featuredStory.text,
        tip: 'Read calmly in chunks and pause naturally at commas.'
      });
    }
    lesson.upgrades.forEach((u) => {
      deck.push({
        original: u.original,
        natural: u.natural,
        tip: u.pronunciation || u.explanation
      });
    });
    return deck;
  }

  function renderStudioCard() {
    const deck = getDeckItems();
    if (!deck.length) return;
    if (state.deckIndex >= deck.length) state.deckIndex = 0;
    if (state.deckIndex < 0) state.deckIndex = deck.length - 1;
    const item = deck[state.deckIndex];

    els.deckCounter.textContent = `${state.deckIndex + 1} / ${deck.length}`;
    els.studioOriginal.textContent = item.original;
    els.studioTarget.textContent = `“${item.natural}”`;
    els.studioTip.textContent = item.tip;
    els.studioTypeInput.value = '';
    els.studioTypeStatus.textContent = 'Match the target sentence word by word.';
    els.studioTypeStatus.className = 'type-status';
    els.micStatus.innerHTML = 'Click <strong>Speak &amp; Check</strong> and read the phrase out loud to check your match.';
    els.micWords.innerHTML = '';
  }

  function renderNotes() {
    els.notesList.innerHTML = '';
    if (!state.notes.length) {
      els.notesList.innerHTML = '<li class="empty-state">No saved phrases yet. Dictate or type a sentence above!</li>';
      return;
    }
    state.notes.forEach((note, idx) => {
      const li = document.createElement('li');
      li.className = 'note-item';
      li.innerHTML = `
        <p class="readable-body">${escapeHTML(note.text)}</p>
        <div class="note-meta">
          <span>${escapeHTML(note.date)}</span>
          <div class="toolbar-actions">
            <button type="button" class="btn btn-ghost btn-sm note-play">&#9654; Listen</button>
            <button type="button" class="btn btn-ghost btn-sm note-del">Remove</button>
          </div>
        </div>
      `;
      li.querySelector('.note-play').addEventListener('click', () => speakText(note.text));
      li.querySelector('.note-del').addEventListener('click', () => {
        state.notes.splice(idx, 1);
        saveJSON(STORAGE_KEYS.notes, state.notes);
        renderNotes();
      });
      els.notesList.appendChild(li);
    });
  }

  /* ======================== Tabs & Accessibility ======================== */
  function selectTab(tabId, moveFocus = false) {
    tabs.forEach((tab) => {
      const isSelected = tab.id === tabId;
      tab.setAttribute('aria-selected', String(isSelected));
      tab.tabIndex = isSelected ? 0 : -1;
      if (isSelected) {
        tab.scrollIntoView({ block: 'nearest', inline: 'nearest' });
        if (moveFocus) tab.focus();
      }
    });

    panels.forEach((panel) => {
      const isMatch = panel.getAttribute('aria-labelledby') === tabId;
      if (isMatch) {
        panel.removeAttribute('hidden');
      } else {
        panel.hidden = 'until-found';
      }
    });
  }

  function setupTabs() {
    tabs.forEach((tab, index) => {
      tab.addEventListener('click', () => selectTab(tab.id));
      tab.addEventListener('keydown', (e) => {
        let targetIdx = null;
        if (e.key === 'ArrowRight') targetIdx = (index + 1) % tabs.length;
        else if (e.key === 'ArrowLeft') targetIdx = (index - 1 + tabs.length) % tabs.length;
        else if (e.key === 'Home') targetIdx = 0;
        else if (e.key === 'End') targetIdx = tabs.length - 1;
        if (targetIdx !== null) {
          e.preventDefault();
          selectTab(tabs[targetIdx].id, true);
        }
      });
    });

    panels.forEach((panel) => {
      panel.addEventListener('beforematch', () => {
        const ownerId = panel.getAttribute('aria-labelledby');
        if (ownerId) selectTab(ownerId);
      });
    });
  }

  /* ======================== Settings & Theme ======================== */
  function applyScheme(value) {
    const meta = document.querySelector('meta[name="color-scheme"]');
    if (value === 'light' || value === 'dark') {
      meta.content = value;
      saveString(STORAGE_KEYS.scheme, value);
    } else {
      meta.content = 'light dark';
      saveString(STORAGE_KEYS.scheme, null);
    }
    updateSystemThemeLabel();
  }

  function updateSystemThemeLabel() {
    const isDark = window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches;
    if (els.themeSystemLabel) {
      els.themeSystemLabel.textContent = `System (${isDark ? 'Dark' : 'Light'})`;
    }
  }

  function applyFontSize(size) {
    document.body.dataset.size = size;
    saveString(STORAGE_KEYS.size, size);
  }

  function setupSettingsDialog() {
    const savedScheme = loadString(STORAGE_KEYS.scheme, 'system');
    const themeInput = document.querySelector(`input[name="theme"][value="${savedScheme}"]`);
    if (themeInput) themeInput.checked = true;
    updateSystemThemeLabel();

    const savedSize = loadString(STORAGE_KEYS.size, 'lg');
    document.body.dataset.size = savedSize;
    const sizeInput = document.querySelector(`input[name="fontsize"][value="${savedSize}"]`);
    if (sizeInput) sizeInput.checked = true;

    els.speedRange.value = String(state.speechSpeed);
    els.speedReadout.textContent = `${state.speechSpeed.toFixed(2)}x`;

    els.openSettingsBtn.addEventListener('click', () => els.settingsDialog.showModal());

    // Fallback light-dismiss for browsers without dialog closedby="any" (e.g. Safari)
    if (!('closedBy' in HTMLDialogElement.prototype)) {
      const outside = (e, dialog) => {
        const r = dialog.getBoundingClientRect();
        return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom;
      };
      let pressedOutside = false;
      els.settingsDialog.addEventListener('pointerdown', (e) => {
        pressedOutside = outside(e, els.settingsDialog);
      });
      els.settingsDialog.addEventListener('pointerup', (e) => {
        if (pressedOutside && outside(e, els.settingsDialog)) els.settingsDialog.close();
      });
    }

    document.querySelectorAll('input[name="theme"]').forEach((radio) => {
      radio.addEventListener('change', (e) => applyScheme(e.target.value));
    });

    document.querySelectorAll('input[name="fontsize"]').forEach((radio) => {
      radio.addEventListener('change', (e) => applyFontSize(e.target.value));
    });

    els.voiceSelect.addEventListener('change', (e) => {
      state.selectedVoiceName = e.target.value;
      saveString(STORAGE_KEYS.voice, state.selectedVoiceName);
    });

    els.speedRange.addEventListener('input', (e) => {
      state.speechSpeed = parseFloat(e.target.value);
      els.speedReadout.textContent = `${state.speechSpeed.toFixed(2)}x`;
      saveString(STORAGE_KEYS.speed, String(state.speechSpeed));
    });

    els.testVoiceBtn.addEventListener('click', () => {
      speakText("Hi Ryan, this is Sarah. Daily practice is paying off as your fluency grows!");
    });

    window.addEventListener('storage', (e) => {
      if (e.key === STORAGE_KEYS.scheme) {
        const val = e.newValue || 'system';
        applyScheme(val);
        const r = document.querySelector(`input[name="theme"][value="${val}"]`);
        if (r) r.checked = true;
      }
    });
  }

  /* ======================== Events & Init ======================== */
  function bindEvents() {
    els.daySelect.addEventListener('change', (e) => {
      state.lessonIndex = Number(e.target.value);
      state.deckIndex = 0;
      renderAll();
    });

    els.storyPlayBtn.addEventListener('click', () => speakText(currentLesson().featuredStory.text));
    els.storySlowBtn.addEventListener('click', () => speakText(currentLesson().featuredStory.text, 0.75));
    els.storyCopyBtn.addEventListener('click', (e) => copyWithFeedback(currentLesson().featuredStory.text, e.currentTarget));
    els.storyChunkBtn.addEventListener('click', () => {
      state.showChunks = !state.showChunks;
      els.storyFullText.hidden = state.showChunks;
      els.storyChunksBox.hidden = !state.showChunks;
      els.storyChunkBtn.textContent = state.showChunks ? 'Full Story' : 'Show Chunks';
    });

    els.searchInput.addEventListener('input', (e) => {
      state.search = e.target.value.trim().toLowerCase();
      renderUpgrades();
      renderVocab();
    });

    els.onlyUnmastered.addEventListener('change', (e) => {
      state.onlyUnmastered = e.target.checked;
      renderUpgrades();
    });

    els.dialogueOrderBtn.addEventListener('click', () => {
      state.newestFirst = !state.newestFirst;
      renderDialogue();
    });

    els.playDialogueBtn.addEventListener('click', playFullDialogue);
    els.stopSpeechBtn.addEventListener('click', stopSpeech);
    els.copyDialogueBtn.addEventListener('click', (e) => {
      const text = currentLesson()
        .dialogue.map((t) => `[${t.time}] ${t.speaker}: ${t.text}${t.better ? `\n  → Better: ${t.better}` : ''}`)
        .join('\n');
      copyWithFeedback(text, e.currentTarget);
    });

    els.deckPrevBtn.addEventListener('click', () => {
      state.deckIndex -= 1;
      renderStudioCard();
    });

    els.deckNextBtn.addEventListener('click', () => {
      state.deckIndex += 1;
      renderStudioCard();
    });

    els.studioListenBtn.addEventListener('click', () => {
      const item = getDeckItems()[state.deckIndex];
      if (item) speakText(item.natural);
    });

    els.studioSlowBtn.addEventListener('click', () => {
      const item = getDeckItems()[state.deckIndex];
      if (item) speakText(item.natural, 0.75);
    });

    els.studioMicBtn.addEventListener('click', () => {
      const item = getDeckItems()[state.deckIndex];
      if (item) startSpeechCheck(item.natural, els.micStatus, els.micWords, els.studioMicBtn);
    });

    els.studioTypeInput.addEventListener('input', (e) => {
      const item = getDeckItems()[state.deckIndex];
      if (!item) return;
      const typed = normalizeText(e.target.value);
      const target = normalizeText(item.natural);
      if (!typed) {
        els.studioTypeStatus.textContent = 'Match the target sentence word by word.';
        els.studioTypeStatus.className = 'type-status';
      } else if (typed === target) {
        els.studioTypeStatus.textContent = 'Perfect match! Great work.';
        els.studioTypeStatus.className = 'type-status ok';
      } else if (target.startsWith(typed)) {
        els.studioTypeStatus.textContent = 'Spot on so far — keep going!';
        els.studioTypeStatus.className = 'type-status';
      } else {
        els.studioTypeStatus.textContent = 'Double-check your wording against the phrase above.';
        els.studioTypeStatus.className = 'type-status warn';
      }
    });

    els.noteMicBtn.addEventListener('click', startNoteDictation);

    els.noteForm.addEventListener('submit', (e) => {
      e.preventDefault();
      const text = els.noteInput.value.trim();
      if (!text) return;
      state.notes.unshift({
        text,
        date: new Date().toLocaleDateString('en-US', { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })
      });
      saveJSON(STORAGE_KEYS.notes, state.notes);
      els.noteInput.value = '';
      renderNotes();
    });

    els.copyNotesBtn.addEventListener('click', (e) => {
      if (!state.notes.length) return;
      const formatted = state.notes.map((n, i) => `${i + 1}. ${n.text}`).join('\n');
      copyWithFeedback(`Hi Sarah, please help me upgrade these phrases from today:\n${formatted}`, e.currentTarget);
    });
  }

  function renderAll() {
    renderHero();
    renderUpgrades();
    renderVocab();
    renderDialogue();
    renderStudioCard();
    renderNotes();
  }

  async function init() {
    setupTabs();
    setupSettingsDialog();
    bindEvents();

    if ('speechSynthesis' in window) {
      loadVoices();
      window.speechSynthesis.addEventListener('voiceschanged', loadVoices);
    }

    try {
      const res = await fetch('./data/lessons.json', { cache: 'no-cache' });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      state.data = await res.json();
      renderDaySelect();
      renderAll();
    } catch (err) {
      els.lessonTitle.textContent = 'Could not load lessons data';
      els.lessonSummary.textContent = `Open this app via a local web server (e.g. python3 -m http.server) or deploy it online. (${err.message})`;
    }
  }

  init();
})();
