// script.js — quiz platform (updated)
// Changes:
// - numQuestions is now a numeric input (type=number)
// - improved validation and clamping of requested questions to available pool
// - fixed styles so options and hover text are always visible
// - small UX messages to inform when requested number exceeds pool size

// App state
let questionPool = []; // full questions loaded (from tests/sql.json or imported)
let selectedQuestions = []; // current randomized selection for this run
let numQuestions = 10;
let currentIndex = 0;
let answers = []; // user answers by index, -1 for unanswered
let timerSeconds = 0;
let timerInterval = null;
const timePerQuestion = 15; // seconds per question

// DOM
const testSelect = document.getElementById('testSelect');
const importFile = document.getElementById('importFile');
const importBtn = document.getElementById('importBtn');
const numQuestionsSelect = document.getElementById('numQuestions'); // now an <input type="number">
const startBtn = document.getElementById('startBtn');
const previewBtn = document.getElementById('previewBtn');

const quizEl = document.getElementById('quiz');
const timerEl = document.getElementById('timer');
const progressEl = document.getElementById('progress');
const totalEl = document.getElementById('total');
const questionEl = document.getElementById('question');
const answersEl = document.getElementById('answers');
const resultEl = document.getElementById('result');
const prevBtn = document.getElementById('prevBtn');
const nextBtn = document.getElementById('nextBtn');
const submitBtn = document.getElementById('submitBtn');

const finishEl = document.getElementById('finish');
const finalScoreP = document.getElementById('finalScore');
const reviewArea = document.getElementById('reviewArea');
const restartBtn = document.getElementById('restartBtn');
const backToSettings = document.getElementById('backToSettings');

// --- Helpers ---
function shuffle(arr) {
    return arr.slice().sort(() => Math.random() - 0.5);
}
function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }

// Validate loaded JSON structure (simple)
function validateQuestions(arr) {
    if (!Array.isArray(arr)) return false;
    for (const q of arr) {
        if (typeof q.question !== 'string') return false;
        if (!Array.isArray(q.options) || q.options.length < 2) return false;
        if (typeof q.answer !== 'number') return false;
        if (q.answer < 0 || q.answer >= q.options.length) return false;
    }
    return true;
}

// Load built-in default JSON (tests/sql.json)
async function loadDefaultTest() {
    try {
        const res = await fetch('tests/sql.json');
        if (!res.ok) throw new Error('tests/sql.json topilmadi');
        const json = await res.json();
        if (!validateQuestions(json)) {
            showMessage('tests/sql.json formati noto\'g\'ri.');
            return;
        }
        questionPool = json;
        showMessage('Default test yuklandi (Ma\'lumotlar bazasi va SQL).');
    } catch (err) {
        console.error(err);
        showMessage('Default testni yuklashda xato. tests/sql.json mavjudligiga ishonch hosil qiling.');
    }
}

// Import JSON from user file input
function importFromFile(file) {
    const reader = new FileReader();
    reader.onload = () => {
        try {
            const parsed = JSON.parse(reader.result);
            if (!validateQuestions(parsed)) {
                showMessage('Yuklangan JSON formati noto\'g\'ri. Har bir element: {question, options[], answer(index)} bo\'lishi kerak.');
                return;
            }
            questionPool = parsed;
            showMessage('Yangi test JSON muvaffaqiyatli yuklandi.');
            // add to select so user knows it's active
            const opt = document.createElement('option');
            opt.value = 'imported';
            opt.textContent = 'Imported test (file)';
            const existing = Array.from(testSelect.options).find(o => o.value === 'imported');
            if (!existing) testSelect.appendChild(opt);
            testSelect.value = 'imported';
        } catch (err) {
            console.error(err);
            showMessage('JSON parsing xatosi: faylni tekshiring.');
        }
    };
    reader.readAsText(file, 'utf-8');
}

// --- UI helpers ---
function showMessage(text, timeout = 3500) {
    const el = document.querySelector('#settings .message');
    if (!el) return;
    el.textContent = text;
    if (timeout) setTimeout(() => { el.textContent = 'Qisqacha: yangi test qo\'shish uchun tests/sql.json faylini tahrirlash yoki JSON yuklang.'; }, timeout);
}

function updateTimerDisplay() {
    timerEl.textContent = timerSeconds;
}

function startTimer() {
    clearInterval(timerInterval);
    updateTimerDisplay();
    timerInterval = setInterval(() => {
        timerSeconds--;
        updateTimerDisplay();
        if (timerSeconds <= 0) {
            clearInterval(timerInterval);
            submitQuiz();
        }
    }, 1000);
}

function stopTimer() {
    clearInterval(timerInterval);
}

// --- Quiz flow ---
function prepareQuiz() {
    let parsed = parseInt(numQuestionsSelect.value, 10);
    if (Number.isNaN(parsed) || parsed <= 0) {
        showMessage('Iltimos, 1 yoki katta butun son kiriting.');
        return false;
    }
    if (!questionPool || !questionPool.length) {
        showMessage('Savollar mavjud emas. tests/sql.json yuklang yoki fayl import qiling.');
        return false;
    }
    // clamp to available pool size
    const maxAvailable = questionPool.length;
    if (parsed > maxAvailable) {
        showMessage(`So'ralgan ${parsed} ta savol mavjud emas — ${maxAvailable} tagacha saqlangan. ${maxAvailable} ga moslab olinadi.`, 5000);
        parsed = maxAvailable;
    }
    numQuestions = clamp(parsed, 1, maxAvailable);

    // pick random subset
    const shuffled = shuffle(questionPool);
    selectedQuestions = shuffled.slice(0, Math.min(numQuestions, shuffled.length));
    // initialize answers
    answers = new Array(selectedQuestions.length).fill(-1);
    currentIndex = 0;
    // set timer
    timerSeconds = selectedQuestions.length * timePerQuestion;
    totalEl.textContent = selectedQuestions.length;
    progressEl.textContent = currentIndex + 1;
    return true;
}

function renderCurrent() {
    const q = selectedQuestions[currentIndex];
    if (!q) return;
    progressEl.textContent = currentIndex + 1;
    questionEl.textContent = `${currentIndex + 1}. ${q.question}`;
    answersEl.innerHTML = '';
    resultEl.textContent = '';

    q.options.forEach((opt, idx) => {
        const btn = document.createElement('button');
        btn.className = 'answer-btn';
        btn.textContent = opt;
        btn.disabled = false;
        // show previous answer if exists
        if (answers[currentIndex] !== -1) {
            btn.disabled = true;
            if (idx === q.answer) btn.classList.add('correct');
            if (idx === answers[currentIndex] && answers[currentIndex] !== q.answer) btn.classList.add('wrong');
        } else {
            btn.addEventListener('click', () => {
                answerQuestion(idx);
            });
        }
        answersEl.appendChild(btn);
    });

    // buttons visibility
    prevBtn.classList.toggle('hidden', currentIndex === 0);
    nextBtn.classList.toggle('hidden', currentIndex >= selectedQuestions.length - 1);
    submitBtn.classList.toggle('hidden', answers.some(a => a !== -1) ? false : true);
}

// handle answer
function answerQuestion(choiceIndex) {
    const q = selectedQuestions[currentIndex];
    answers[currentIndex] = choiceIndex;
    renderCurrent();
    if (choiceIndex === q.answer) {
        resultEl.textContent = 'To\'g\'ri!';
        resultEl.style.color = '#0f766e';
    } else {
        resultEl.textContent = 'Noto\'g\'ri.';
        resultEl.style.color = '#b91c1c';
    }
}

// navigation
nextBtn.addEventListener('click', () => {
    if (currentIndex < selectedQuestions.length - 1) {
        currentIndex++;
        renderCurrent();
    }
});
prevBtn.addEventListener('click', () => {
    if (currentIndex > 0) {
        currentIndex--;
        renderCurrent();
    }
});

// submit and scoring
function submitQuiz() {
    stopTimer();
    let correct = 0;
    for (let i = 0; i < selectedQuestions.length; i++) {
        if (answers[i] === selectedQuestions[i].answer) correct++;
    }
    quizEl.classList.add('hidden');
    finishEl.classList.remove('hidden');
    finalScoreP.textContent = `Siz ${selectedQuestions.length} savoldan ${correct} to'g'ri javob berdingiz.`;
    reviewArea.innerHTML = '';
    selectedQuestions.forEach((q, i) => {
        const div = document.createElement('div');
        div.className = 'review-item';
        const your = answers[i] === -1 ? '-' : q.options[answers[i]];
        const correctAns = q.options[q.answer];
        div.innerHTML = `<strong>Q${i+1}:</strong> ${q.question}
                         <div style="margin-top:6px"><em>Siz:</em> ${your} • <em>To'g'ri:</em> ${correctAns}</div>`;
        reviewArea.appendChild(div);
    });
}

// restart/back
restartBtn.addEventListener('click', () => {
    finishEl.classList.add('hidden');
    quizEl.classList.add('hidden');
    document.getElementById('settings').classList.remove('hidden');
});
backToSettings.addEventListener('click', () => {
    finishEl.classList.add('hidden');
    document.getElementById('settings').classList.remove('hidden');
});

// start flow
startBtn.addEventListener('click', () => {
    if (!prepareQuiz()) return;
    document.getElementById('settings').classList.add('hidden');
    finishEl.classList.add('hidden');
    quizEl.classList.remove('hidden');
    renderCurrent();
    startTimer();
});

// preview
previewBtn.addEventListener('click', () => {
    if (!questionPool || !questionPool.length) {
        showMessage('Savollar topilmadi. tests/sql.json joylashtiring yoki JSON yuklang.');
        return;
    }
    const max = Math.min(10, questionPool.length);
    alert(`Preview: birinchi ${max} savol ko'rsatildi (console.log-da ham mavjud).`);
    console.log('Preview questions:', questionPool.slice(0, max));
});

// import button
importBtn.addEventListener('click', () => {
    const file = importFile.files[0];
    if (!file) {
        showMessage('Iltimos JSON fayl tanlang.');
        return;
    }
    importFromFile(file);
});

// explicit submit
submitBtn.addEventListener('click', () => {
    if (!confirm('Testni topshirishni xohlaysizmi?')) return;
    submitQuiz();
});

// on load: fetch default
window.addEventListener('load', async () => {
    await loadDefaultTest();
});