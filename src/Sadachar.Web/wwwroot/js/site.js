/**
 * AccessEd — Warm Sunny / Royal Purple Soft-UI Engine
 * Accessibility controls, real Web Speech API TTS widgets, avatar dynamics, and keyboard shortcuts
 */

(function () {
    'use strict';

    window.__activeTtsUtterance = null;

    document.addEventListener('DOMContentLoaded', () => {
        initThemeAndAccessibility();
        initAudioPlayerWidgets();
        initAvatarAnimations();
        initMobileTabBar();
        initKeyboardShortcuts();
    });

    /**
     * Synchronize Accessibility Settings with Body Classes
     */
    function initThemeAndAccessibility() {
        const storedTheme = localStorage.getItem('accessed_theme') || 'paper';
        const storedFont = localStorage.getItem('accessed_font') || localStorage.getItem('accessed_typeface') || 'default';
        const storedSize = localStorage.getItem('accessed_font_size') || '100';
        const reduceMotion = localStorage.getItem('accessed_reduce_motion') === 'true';

        applyAccessibility(storedTheme, storedFont, storedSize, reduceMotion);

        if (window.matchMedia) {
            window.matchMedia('(prefers-reduced-motion: reduce)').addEventListener('change', (e) => {
                if (!localStorage.getItem('accessed_reduce_motion')) {
                    document.body.classList.toggle('reduce-motion', e.matches);
                }
            });
        }
    }

    window.applyAccessibility = function (theme, font, size, reduceMotion) {
        document.body.classList.remove('theme-high-contrast', 'theme-paper', 'theme-light', 'theme-dark', 'theme-violet');
        if (theme === 'high-contrast') {
            document.body.classList.add('theme-high-contrast');
        } else if (theme === 'violet') {
            document.body.classList.add('theme-violet');
        } else if (theme === 'light') {
            document.body.classList.add('theme-light');
        } else {
            document.body.classList.add('theme-paper');
        }

        document.body.classList.remove('font-dyslexia', 'font-mono');
        if (font === 'dyslexia') {
            document.body.classList.add('font-dyslexia');
        } else if (font === 'mono') {
            document.body.classList.add('font-mono');
        }

        document.documentElement.style.fontSize = (size ? (parseInt(size, 10) / 100 * 16) : 16) + 'px';

        if (reduceMotion) {
            document.body.classList.add('reduce-motion');
        } else {
            document.body.classList.remove('reduce-motion');
        }
    };

    /**
     * Pick a natural English voice when available
     */
    function pickPreferredVoice() {
        if (!('speechSynthesis' in window)) return null;
        const voices = window.speechSynthesis.getVoices() || [];
        return (
            voices.find(v => v.lang && v.lang.toLowerCase().includes('en') && (v.name.includes('India') || v.name.includes('Aria') || v.name.includes('Samantha') || v.default)) ||
            voices.find(v => v.lang && v.lang.toLowerCase().startsWith('en')) ||
            voices[0] ||
            null
        );
    }

    /**
     * Accessible Audio Narration Widgets (Real Web Speech API with Play/Pause/Resume/Stop symbols)
     */
    function initAudioPlayerWidgets() {
        const hasSpeech = 'speechSynthesis' in window;
        if (hasSpeech && window.speechSynthesis.onvoiceschanged !== undefined) {
            window.speechSynthesis.onvoiceschanged = () => { /* preload system voices */ };
        }

        document.querySelectorAll('.retro-audio-player').forEach(player => {
            const playBtn = player.querySelector('.audio-play-btn');
            const stopBtn = player.querySelector('.audio-stop-btn');
            const speedBtn = player.querySelector('.audio-speed-btn');
            const playIcon = playBtn?.querySelector('i');
            const seek = player.querySelector('input[type="range"]');
            const statusSpan = player.querySelector('.audio-status-label');

            if (!playBtn) return;

            const speeds = [1.0, 1.25, 1.5, 2.0, 0.75];
            let speedIdx = 0;
            let rate = 1.0;

            let isPlaying = false;
            let isPaused = false;
            let sentences = [];
            let currentIdx = 0;
            let simTimer = null;

            function resolveSourceText() {
                const targetSel = player.getAttribute('data-tts-target');
                if (targetSel) {
                    const targetEl = document.querySelector(targetSel);
                    if (targetEl && targetEl.innerText.trim()) return targetEl.innerText.trim();
                }

                // Look inside closest card for .lesson-content or paragraph text
                const parentCard = player.closest('.retro-card, .accessed-card, main');
                const lessonEl = parentCard?.querySelector('.lesson-content');
                if (lessonEl && lessonEl.innerText.trim()) return lessonEl.innerText.trim();

                const explicitText = player.getAttribute('data-tts-text');
                if (explicitText && explicitText.trim()) return explicitText.trim();

                const fallbackParagraph = parentCard?.querySelector('p');
                if (fallbackParagraph && fallbackParagraph.innerText.trim()) return fallbackParagraph.innerText.trim();

                return 'Accessible audio narration ready.';
            }

            function buildSentences() {
                const raw = resolveSourceText();
                const split = raw
                    .split(/(?<=[.!?])\s+/)
                    .map(s => s.trim())
                    .filter(Boolean);
                sentences = split.length > 0 ? split : [raw];
            }

            function setButtonState(playing, paused) {
                isPlaying = playing;
                isPaused = paused;
                playBtn.setAttribute('data-playing', playing ? 'true' : 'false');

                if (playing && !paused) {
                    if (playIcon) playIcon.className = 'bi bi-pause-fill fs-5';
                    playBtn.setAttribute('aria-label', 'Pause narration');
                    playBtn.setAttribute('title', 'Pause');
                    if (statusSpan) statusSpan.textContent = `${currentIdx + 1}/${sentences.length}`;
                } else if (paused) {
                    if (playIcon) playIcon.className = 'bi bi-play-fill fs-5';
                    playBtn.setAttribute('aria-label', 'Resume narration');
                    playBtn.setAttribute('title', 'Resume');
                    if (statusSpan) statusSpan.textContent = `⏸ ${currentIdx + 1}/${sentences.length}`;
                } else {
                    if (playIcon) playIcon.className = 'bi bi-play-fill fs-5';
                    playBtn.setAttribute('aria-label', 'Play narration');
                    playBtn.setAttribute('title', 'Play');
                }
            }

            function updateProgressUI() {
                if (!seek || sentences.length === 0) return;
                const pct = Math.min(100, Math.round(((currentIdx + 1) / sentences.length) * 100));
                seek.value = String(isPlaying || isPaused ? pct : 0);
            }

            function speakFrom(index) {
                if (!sentences.length) buildSentences();
                if (index < 0) index = 0;
                if (index >= sentences.length) {
                    resetPlayback();
                    return;
                }

                currentIdx = index;
                updateProgressUI();

                if (!hasSpeech) {
                    // Fallback simulation when SpeechSynthesis is unavailable
                    clearInterval(simTimer);
                    setButtonState(true, false);
                    simTimer = setInterval(() => {
                        if (currentIdx + 1 < sentences.length) {
                            currentIdx++;
                            updateProgressUI();
                        } else {
                            resetPlayback();
                        }
                    }, Math.max(1200, Math.round(2500 / rate)));
                    return;
                }

                window.speechSynthesis.cancel();
                const utterance = new SpeechSynthesisUtterance(sentences[currentIdx]);
                utterance.rate = rate;
                utterance.pitch = 1.0;
                const voice = pickPreferredVoice();
                if (voice) utterance.voice = voice;

                window.__activeTtsUtterance = utterance;

                utterance.onend = () => {
                    if (isPlaying && !isPaused) {
                        if (currentIdx + 1 < sentences.length) {
                            speakFrom(currentIdx + 1);
                        } else {
                            resetPlayback();
                        }
                    }
                };

                utterance.onerror = () => {
                    if (isPlaying && !isPaused) {
                        setButtonState(false, false);
                    }
                };

                setButtonState(true, false);
                window.speechSynthesis.speak(utterance);
            }

            function resetPlayback() {
                clearInterval(simTimer);
                if (hasSpeech) window.speechSynthesis.cancel();
                currentIdx = 0;
                setButtonState(false, false);
                if (seek) seek.value = '0';
                if (statusSpan) statusSpan.textContent = player.getAttribute('data-duration') || 'Ready';
            }

            playBtn.addEventListener('click', () => {
                buildSentences();
                if (!isPlaying && !isPaused) {
                    speakFrom(currentIdx);
                } else if (isPlaying && !isPaused) {
                    if (hasSpeech && typeof window.speechSynthesis.pause === 'function') {
                        window.speechSynthesis.pause();
                    } else {
                        clearInterval(simTimer);
                    }
                    setButtonState(false, true);
                } else if (isPaused) {
                    if (hasSpeech && window.speechSynthesis.paused && typeof window.speechSynthesis.resume === 'function') {
                        setButtonState(true, false);
                        window.speechSynthesis.resume();
                    } else {
                        speakFrom(currentIdx);
                    }
                }
            });

            if (stopBtn) {
                stopBtn.addEventListener('click', resetPlayback);
            }

            if (seek) {
                seek.addEventListener('change', () => {
                    buildSentences();
                    const pct = parseInt(seek.value, 10) || 0;
                    const idx = Math.min(sentences.length - 1, Math.floor((pct / 100) * sentences.length));
                    currentIdx = idx;
                    if (isPlaying || isPaused) {
                        speakFrom(currentIdx);
                    }
                });
            }

            if (speedBtn) {
                speedBtn.addEventListener('click', () => {
                    speedIdx = (speedIdx + 1) % speeds.length;
                    rate = speeds[speedIdx];
                    speedBtn.textContent = `${rate}x`;
                    if (isPlaying && !isPaused) {
                        speakFrom(currentIdx);
                    }
                });
            }
        });
    }

    /**
     * Subtle hover dynamics for Retro Avatars
     */
    function initAvatarAnimations() {
        document.querySelectorAll('.retro-avatar').forEach(avatar => {
            avatar.style.transition = 'transform 0.2s cubic-bezier(0.34, 1.56, 0.64, 1)';
            avatar.addEventListener('mouseenter', () => {
                avatar.style.transform = 'scale(1.08) rotate(-2deg)';
            });
            avatar.addEventListener('mouseleave', () => {
                avatar.style.transform = 'scale(1) rotate(0deg)';
            });
        });
    }

    /**
     * Mobile Tab Bar active state highlight
     */
    function initMobileTabBar() {
        const currentPath = window.location.pathname.toLowerCase();
        document.querySelectorAll('.mobile-tab-btn').forEach(btn => {
            const href = btn.getAttribute('href')?.toLowerCase();
            if (href && (currentPath === href || (href !== '/' && currentPath.startsWith(href)))) {
                btn.classList.add('active');
            }
        });
    }

    /**
     * Global WCAG & Workspace Keyboard Shortcuts
     */
    function initKeyboardShortcuts() {
        document.addEventListener('keydown', (e) => {
            if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
                const search = document.getElementById('topbar-search') || document.getElementById('resource-search');
                if (search) {
                    e.preventDefault();
                    search.focus();
                }
            }
            if (e.altKey && (e.key === 'a' || e.key === 'A')) {
                window.location.href = '/Accessibility';
            }
            if (e.altKey && (e.key === 'r' || e.key === 'R')) {
                window.location.href = '/Resources/Reader';
            }
        });
    }
})();
