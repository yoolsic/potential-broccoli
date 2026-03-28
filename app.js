// app.js

// State variables
let words = [
    { en: 'Apple', ko: '사과', tip: '"애-" 부분에 혀를 낮추어 강세를 주고 길게 발음하세요.' },
    { en: 'Tree', ko: '나무', tip: '"트리"보다는 "츄리"처럼 발음하면 더욱 정확해요.' },
    { en: 'Star', ko: '별', tip: '마지막에 R 발음을 부드럽게 굴려주세요.' },
    { en: 'Water', ko: '물', tip: '혀를 굴려서 "워러"에 가깝게 발음해 보세요.' },
    { en: 'Mountain', ko: '산', tip: '"마운틴"보다는 "마운"에서 끊고 코로 소리를 내보세요.' }
];

let quizQueue = [];
let currentQuestionIndex = 0;
let score = 0;
let incorrectWords = [];
let currentQuizMode = null; // 'mc' (Multiple Choice), 'speak' (Speaking Check)
let speakAttemptCount = 0;

// DOM Elements - Setup
const wordInput = document.getElementById('word-input');
const meaningInput = document.getElementById('meaning-input');
const tipInput = document.getElementById('tip-input'); // Added Tip Input
const addWordBtn = document.getElementById('add-word-btn');
const wordListEl = document.getElementById('word-list');
const wordCountEl = document.getElementById('word-count');
const clearWordsBtn = document.getElementById('clear-words-btn');
const startQuizBtn = document.getElementById('start-quiz-btn');

// DOM Elements - Screens
const setupScreen = document.getElementById('setup-screen');
const quizScreen = document.getElementById('quiz-screen');
const resultScreen = document.getElementById('result-screen');

// DOM Elements - Quiz
const progressBar = document.getElementById('progress-bar');
const questionCounter = document.getElementById('question-counter');
const scoreCounter = document.getElementById('score-counter');
const questionText = document.getElementById('question-text');
const questionHint = document.getElementById('question-hint');
const playAudioBtn = document.getElementById('play-audio-btn');
const multipleChoiceArea = document.getElementById('multiple-choice-area');

// Speaking Practice Area
const speakingArea = document.getElementById('speaking-area');
const micBtn = document.getElementById('mic-btn');
const recognizedTextEl = document.getElementById('recognized-text');
const speakingStatus = document.getElementById('speaking-status');
const speakingAttemptEl = document.getElementById('speaking-attempt');

// AI Chat Bubble
const aiChatBubble = document.getElementById('ai-chat');
const aiMessageText = document.getElementById('ai-message-text');
const aiTipText = document.getElementById('ai-tip-text');
const quizTypeBadge = document.getElementById('quiz-type-badge');

// Result Screen
const finalScoreEl = document.getElementById('final-score');
const correctCountEl = document.getElementById('correct-count');
const incorrectCountEl = document.getElementById('incorrect-count');
const incorrectListEl = document.getElementById('incorrect-list');
const restartBtn = document.getElementById('restart-btn');
const goHomeBtn = document.getElementById('go-home-btn');

// Synthesizer (TTS)
const synth = window.speechSynthesis;

// Recognition (STT)
const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
let recognition = null;
if (SpeechRecognition) {
    recognition = new SpeechRecognition();
    recognition.lang = 'en-US';
    recognition.interimResults = false;
    recognition.maxAlternatives = 1;
}

// Initialization
function init() {
    renderWordList();
    setupEventListeners();
}

function setupEventListeners() {
    addWordBtn.addEventListener('click', addWord);
    wordInput.addEventListener('keypress', (e) => { if (e.key === 'Enter') meaningInput.focus(); });
    meaningInput.addEventListener('keypress', (e) => { if (e.key === 'Enter') tipInput.focus(); });
    tipInput.addEventListener('keypress', (e) => { if (e.key === 'Enter') addWord(); });
    
    clearWordsBtn.addEventListener('click', () => {
        if(confirm('모든 단어를 삭제하시겠습니까?')) {
            words = [];
            renderWordList();
        }
    });

    startQuizBtn.addEventListener('click', () => {
        if(words.length > 0) startQuiz();
    });

    playAudioBtn.addEventListener('click', () => {
        const textToSpeech = quizQueue[currentQuestionIndex].en;
        speak(textToSpeech);
    });

    if (recognition) {
        micBtn.addEventListener('click', toggleListening);
    } else {
        micBtn.style.display = 'none';
        speakingStatus.innerText = "이 브라우저에서는 음성 인식을 지원하지 않습니다.";
    }

    restartBtn.addEventListener('click', startQuiz);
    goHomeBtn.addEventListener('click', () => switchScreen(setupScreen));
}

function addWord() {
    const en = wordInput.value.trim();
    const ko = meaningInput.value.trim();
    const tip = tipInput.value.trim();

    if (!en || !ko) {
        alert('단어와 뜻을 모두 입력해주세요!');
        return;
    }

    words.push({ en, ko, tip });
    wordInput.value = '';
    meaningInput.value = '';
    tipInput.value = '';
    wordInput.focus();
    renderWordList();
}

function deleteWord(index) {
    words.splice(index, 1);
    renderWordList();
}

function renderWordList() {
    wordListEl.innerHTML = '';
    words.forEach((word, index) => {
        const li = document.createElement('li');
        li.className = 'word-item';
        
        let tipHtml = '';
        if(word.tip) {
            tipHtml = `<div class="word-tip-badge"><i class="fa-solid fa-lightbulb"></i> ${word.tip}</div>`;
        }

        li.innerHTML = `
            <div class="word-info-wrapper">
                <div class="word-info">
                    <span class="en-word">${word.en}</span>
                    <span class="ko-word">${word.ko}</span>
                </div>
                ${tipHtml}
            </div>
            <button class="delete-btn" onclick="deleteWord(${index})"><i class="fa-solid fa-trash"></i></button>
        `;
        wordListEl.appendChild(li);
    });

    wordCountEl.textContent = words.length;
    
    if (words.length > 0) {
        startQuizBtn.classList.remove('disabled');
    } else {
        startQuizBtn.classList.add('disabled');
    }
}

function switchScreen(targetScreen) {
    document.querySelectorAll('.screen').forEach(s => s.classList.remove('active'));
    targetScreen.classList.add('active');
}

// --- Quiz Logic --- //

function shuffleArray(array) {
    let sorted = [...array];
    for (let i = sorted.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [sorted[i], sorted[j]] = [sorted[j], sorted[i]];
    }
    return sorted;
}

function startQuiz() {
    if (words.length === 0) return;
    
    // Reset state
    quizQueue = shuffleArray(words);
    currentQuestionIndex = 0;
    score = 0;
    incorrectWords = [];
    
    switchScreen(quizScreen);
    updateQuizUI();
    loadNextQuestion();
}

function updateQuizUI() {
    const total = quizQueue.length;
    const current = currentQuestionIndex;
    const progress = (current / total) * 100;
    
    progressBar.style.width = `${progress}%`;
    questionCounter.textContent = `문제 ${current + 1} / ${total}`;
    scoreCounter.textContent = `점수: ${score * 10}`;
}

function loadNextQuestion() {
    if (currentQuestionIndex >= quizQueue.length) {
        showResults();
        return;
    }

    const currentWord = quizQueue[currentQuestionIndex];
    
    // 모든 문제를 스피킹 강제 적용
    if (recognition) {
        currentQuizMode = 'speak';
        setupSpeakingQuiz(currentWord);
    } else {
        alert("이 브라우저에서는 필수 기능인 음성 인식을 지원하지 않습니다.");
        showResults();
        return;
    }
    
    updateQuizUI();
}

function setupMultipleChoiceQuiz(wordObj) {
    quizTypeBadge.innerHTML = '<i class="fa-solid fa-list"></i> 뜻 찾기';
    questionText.textContent = wordObj.en;
    questionHint.textContent = "가장 알맞은 뜻을 고르세요.";
    
    // Auto utter the word
    speak(wordObj.en);

    multipleChoiceArea.classList.remove('hidden');
    speakingArea.classList.add('hidden');
    aiChatBubble.classList.add('hidden'); // Ensure AI chat is hidden
    
    // Generate options
    let options = [wordObj.ko];
    const otherWords = words.filter(w => w.en !== wordObj.en);
    const shuffledOthers = shuffleArray(otherWords);
    
    for (let i = 0; i < 3 && i < shuffledOthers.length; i++) {
        options.push(shuffledOthers[i].ko);
    }
    
    // If not enough words to make 4 options, duplicate them or add dummy
    const dummies = ['사랑', '강아지', '컴퓨터', '하늘', '바다', '토끼', '기쁨', '과일', '책상', '태양'];
    while (options.length < 4) {
        const r = dummies[Math.floor(Math.random() * dummies.length)];
        if (!options.includes(r)) options.push(r);
    }
    
    options = shuffleArray(options);
    
    multipleChoiceArea.innerHTML = '';
    options.forEach(opt => {
        const btn = document.createElement('button');
        btn.className = 'option-btn';
        btn.textContent = opt;
        btn.onclick = () => checkAnswerMC(opt === wordObj.ko, btn, wordObj);
        multipleChoiceArea.appendChild(btn);
    });
}

function setupSpeakingQuiz(wordObj) {
    quizTypeBadge.innerHTML = '<i class="fa-solid fa-microphone"></i> 대화형 발음 교정';
    questionText.textContent = wordObj.ko; 
    questionHint.textContent = "이 뜻을 가진 영어 단어를 발음해 보세요!";
    
    speakAttemptCount = 0; // 초기화
    
    multipleChoiceArea.classList.add('hidden');
    speakingArea.classList.remove('hidden');
    aiChatBubble.classList.add('hidden');
    speakingAttemptEl.classList.remove('hidden');
    speakingAttemptEl.textContent = `시도 횟수: 0/3`;
    
    recognizedTextEl.textContent = '';
    recognizedTextEl.className = 'recognized-text';
    speakingStatus.textContent = "아래 마이크 버튼을 누르고 단어를 말하세요.";
    micBtn.classList.remove('listening');
    micBtn.disabled = false;
    
    // Clean old listeners
    if(recognition) {
        recognition.onresult = null;
        recognition.onerror = null;
        recognition.onend = null;
    }
}

// --- Speech & Audio --- //

function speak(text, rate = 1.0, lang = 'en-US') {
    if (synth.speaking) synth.cancel();
    
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = lang;
    utterance.rate = rate;
    
    playAudioBtn.classList.add('playing');
    utterance.onend = () => {
        playAudioBtn.classList.remove('playing');
    };
    
    synth.speak(utterance);
}

function toggleListening() {
    if (micBtn.classList.contains('listening')) {
        recognition.stop();
        micBtn.classList.remove('listening');
        speakingStatus.textContent = "마이크를 중지했습니다.";
    } else {
        const targetWord = quizQueue[currentQuestionIndex].en;
        startListening(targetWord);
    }
}

function startListening(targetWord) {
    try {
        recognition.start();
        micBtn.classList.add('listening');
        speakingStatus.textContent = "듣고 있습니다... 🎤";
        recognizedTextEl.textContent = "...";
        recognizedTextEl.style.color = 'var(--text-main)';
        
        recognition.onresult = (event) => {
            const transcript = event.results[0][0].transcript.toLowerCase();
            recognizedTextEl.textContent = `"${transcript}"`;
            
            const cleanTranscript = transcript.replace(/[.,!?]/g, '').trim();
            const cleanTarget = targetWord.toLowerCase().replace(/[.,!?]/g, '').trim();
            
            const isCorrect = cleanTranscript === cleanTarget || cleanTranscript.includes(cleanTarget);
            
            checkAnswerSpeak(isCorrect, cleanTranscript, quizQueue[currentQuestionIndex], targetWord);
        };
        
        recognition.onerror = (event) => {
            speakingStatus.textContent = "다시 시도해주세요 (오류: " + event.error + ")";
            micBtn.classList.remove('listening');
        };
        
        recognition.onend = () => {
            micBtn.classList.remove('listening');
        };

    } catch(e) {
        console.error(e);
        speakingStatus.textContent = "음성 인식을 시작할 수 없습니다. 다시 눌러주세요.";
        micBtn.classList.remove('listening');
    }
}

// --- Answer Checking logic separated for distinct flows --- //

function checkAnswerMC(isCorrect, elementTarget, wordObj) {
    // Disable all options
    document.querySelectorAll('.option-btn').forEach(b => b.disabled = true);
    
    if (isCorrect) {
        elementTarget.classList.add('correct');
        score++;
    } else {
        elementTarget.classList.add('wrong');
        incorrectWords.push(wordObj);
        
        // Highlight the correct one
        document.querySelectorAll('.option-btn').forEach(b => {
            if(b.textContent === wordObj.ko) {
                b.classList.add('correct');
                b.style.opacity = '0.5';
            }
        });
    }
    
    updateQuizUI();

    setTimeout(() => {
        currentQuestionIndex++;
        loadNextQuestion();
    }, 1000);
}

function checkAnswerSpeak(isCorrect, heardWord, wordObj, targetWord) {
    micBtn.classList.remove('listening');
    if (recognition) recognition.stop();
    
    speakAttemptCount++;
    speakingAttemptEl.textContent = `시도 횟수: ${speakAttemptCount}/3`;
    
    if (isCorrect) {
        // 정답을 맞춘 경우
        recognizedTextEl.style.color = 'var(--success)';
        speakingStatus.textContent = "훌륭합니다! 정확한 발음이에요. 👏";
        score++;
        micBtn.disabled = true;
        aiChatBubble.classList.add('hidden'); // 숨기기
        updateQuizUI();

        setTimeout(() => {
            currentQuestionIndex++;
            loadNextQuestion();
        }, 1500);

    } else {
        // 오답인 경우
        recognizedTextEl.style.color = 'var(--danger)';
        
        if (speakAttemptCount >= 3) {
            // 최대 3번 시도 초과
            speakingStatus.textContent = "아쉽네요. 정답을 확인해보세요.";
            micBtn.disabled = true;
            incorrectWords.push(wordObj);
            
            aiChatBubble.classList.remove('hidden');
            aiMessageText.innerHTML = `정답은 <strong style="color:var(--primary)">${targetWord}</strong> 였습니다. 다음 문제로 넘어갈게요!`;
            aiTipText.textContent = ""; 
            
            speak(targetWord, 1.0); // 정상 속도로 읽어주기
            
            updateQuizUI();
            setTimeout(() => {
                currentQuestionIndex++;
                loadNextQuestion();
            }, 3000);
            
        } else {
            // AI 대화형 루프로 피드백 제공
            speakingStatus.textContent = "오답입니다. AI 코치의 팁을 확인하고 다시 시도하세요.";
            
            aiChatBubble.classList.remove('hidden');
            aiMessageText.innerHTML = `방금 <strong>"${heardWord || '침묵'}"</strong>(이)라고 발음하셨어요.<br/>제가 다시 천천히 들려드릴 테니, 입을 크게 벌리고 따라해 볼까요?`;
            
            if (wordObj.tip) {
                aiTipText.textContent = wordObj.tip;
                // 한국어 팁을 들려줄 수도 있지만 여기선 영어 발음을 매우 천천히 들려줍니다.
                speak(targetWord, 0.7); 
            } else {
                aiTipText.textContent = "";
                speak(targetWord, 0.7); // 0.7배속 재생
            }
            
            // 학생이 다시 시도할 수 있도록 대기 (자동으로 넘어가지 않음)
        }
    }
}


// --- Result Screen --- //

function showResults() {
    switchScreen(resultScreen);
    
    // Complete the progress bar mathematically
    progressBar.style.width = '100%';
    
    const percentage = Math.round((score / words.length) * 100);
    finalScoreEl.textContent = percentage;
    correctCountEl.textContent = score;
    incorrectCountEl.textContent = incorrectWords.length;
    
    incorrectListEl.innerHTML = '';
    
    if (incorrectWords.length > 0) {
        incorrectWords.forEach(w => {
            const li = document.createElement('li');
            li.className = 'word-item';
            li.innerHTML = `
                <div class="word-info">
                    <span class="en-word">${w.en}</span>
                    <span class="ko-word">${w.ko}</span>
                </div>
                <button class="speaker-btn" style="width:30px;height:30px;margin:0;font-size:0.9rem" onclick="speak('${w.en}')">
                   <i class="fa-solid fa-volume-high"></i>
                </button>
            `;
            incorrectListEl.appendChild(li);
        });
        document.getElementById('incorrect-review').style.display = 'block';
    } else {
        document.getElementById('incorrect-review').style.display = 'none';
    }
    
    if (percentage > 70) {
        fireConfetti();
    }
}

// Simple Confetti Implementation
function fireConfetti() {
    const canvas = document.getElementById('confetti-canvas');
    const ctx = canvas.getContext('2d');
    canvas.width = window.innerWidth;
    canvas.height = window.innerHeight;
    
    const maxParticles = 100;
    const particles = [];
    
    for (let i = 0; i < maxParticles; i++) {
        particles.push({
            x: Math.random() * canvas.width,
            y: Math.random() * canvas.height - canvas.height,
            r: Math.random() * 4 + 2,
            d: Math.random() * maxParticles,
            color: `rgba(${Math.floor(Math.random()*255)}, ${Math.floor(Math.random()*255)}, ${Math.floor(Math.random()*255)}, 0.8)`,
            tilt: Math.floor(Math.random() * 10) - 10,
            tiltAngleIncrement: (Math.random() * 0.07) + 0.05,
            tiltAngle: 0
        });
    }
    
    let angle = 0;
    function draw() {
        ctx.clearRect(0, 0, canvas.width, canvas.height);
        
        for (let i = 0; i < maxParticles; i++) {
            let p = particles[i];
            ctx.beginPath();
            ctx.lineWidth = p.r;
            ctx.strokeStyle = p.color;
            ctx.moveTo(p.x + p.tilt + p.r, p.y);
            ctx.lineTo(p.x + p.tilt, p.y + p.tilt + p.r);
            ctx.stroke();
            
            p.tiltAngle += p.tiltAngleIncrement;
            p.y += (Math.cos(angle + p.d) + 1 + p.r / 2) / 2;
            p.x += Math.sin(angle);
            p.tilt = Math.sin(p.tiltAngle) * 15;
        }
        
        requestAnimationFrame(draw);
    }
    
    draw();
    
    // Stop after 5 seconds
    setTimeout(() => {
        ctx.clearRect(0, 0, canvas.width, canvas.height);
        canvas.width = 0;
        canvas.height = 0;
    }, 5000);
}

// Start app
window.onload = init;
