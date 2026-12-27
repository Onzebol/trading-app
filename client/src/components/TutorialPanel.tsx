import {
  Award,
  BookOpen,
  ChevronLeft,
  ChevronRight,
  Compass,
  Eye,
  GraduationCap,
  RotateCcw,
  Search,
  X,
} from 'lucide-react';
import {
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
} from 'react';
import {
  GLOSSARY_BY_ID,
  GLOSSARY_CATEGORIES,
  GLOSSARY_TERMS,
  TUTORIAL_STEPS,
  type GlossaryCategory,
  type TutorialTarget,
} from '../data/tutorialContent';
import type { CandlePoint, QuoteSummary } from '../types';
import { generateQuizQuestions } from '../utils/quiz';
import { CandleDiagram } from './CandleDiagram';

export type TutorialTab = 'guide' | 'glossary' | 'quiz';

interface TutorialPanelProps {
  tab: TutorialTab;
  onTabChange: (tab: TutorialTab) => void;
  stepIndex: number;
  onStepChange: (index: number) => void;
  activeTarget: TutorialTarget | null;
  focusedTermId: string | null;
  onFocusTerm: (termId: string | null) => void;
  onHighlightTarget: (target: TutorialTarget | null) => void;
  activeQuote: QuoteSummary | null;
  candles: CandlePoint[];
  onClose: () => void;
}

interface SpotlightRect {
  top: number;
  left: number;
  width: number;
  height: number;
  right: number;
  bottom: number;
}

interface ViewportSize {
  width: number;
  height: number;
}

function normalizeText(value: string): string {
  return value
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
}

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

function computeCardStyle(
  rect: SpotlightRect | null,
  viewport: ViewportSize,
  target: TutorialTarget | null,
  tab: TutorialTab,
): CSSProperties {
  const margin = 16;

  // Mobile / compact screens: place card opposite the spotlight so it never covers it
  if (viewport.width < 768) {
    if (!rect) {
      return {
        left: 10,
        right: 10,
        top: 16,
        bottom: 16,
      };
    }

    const spotlightInLowerHalf = rect.top > viewport.height * 0.44;
    if (spotlightInLowerHalf) {
      return {
        left: 10,
        right: 10,
        top: 10,
        maxHeight: Math.max(220, Math.min(Math.round(viewport.height * 0.48), rect.top - 18)),
      };
    }

    return {
      left: 10,
      right: 10,
      bottom: 10,
      maxHeight: Math.max(
        220,
        Math.min(Math.round(viewport.height * 0.54), viewport.height - rect.bottom - 18),
      ),
    };
  }

  // Glossary without a highlighted target: centered focused dialog over dark backdrop
  if (!rect) {
    const width = Math.min(540, viewport.width - margin * 2);
    const maxHeight = Math.min(680, viewport.height - margin * 2);
    return {
      width,
      maxHeight,
      left: Math.round((viewport.width - width) / 2),
      top: Math.max(margin, Math.round((viewport.height - maxHeight) / 2)),
    };
  }

  const cardWidth = tab === 'glossary' ? Math.min(420, viewport.width - margin * 2) : Math.min(392, viewport.width - margin * 2);
  const gap = 16;
  const maxHeight = Math.min(580, viewport.height - margin * 2);
  const estimatedHeight = Math.min(460, maxHeight);

  // Target-aware preferred placement so the highlighted region remains unobstructed
  if (target === 'watchlist') {
    const left = clamp(rect.right + gap, margin, viewport.width - cardWidth - margin);
    const top = clamp(rect.top + 8, margin, viewport.height - estimatedHeight - margin);
    return { width: cardWidth, maxHeight, left, top };
  }

  if (target === 'search') {
    const left = clamp(
      rect.left + rect.width / 2 - cardWidth / 2,
      margin,
      viewport.width - cardWidth - margin,
    );
    const top = clamp(rect.bottom + gap, margin, viewport.height - estimatedHeight - margin);
    return { width: cardWidth, maxHeight, left, top };
  }

  if (target === 'chart') {
    // Dock on the left (over the dimmed watchlist) so the bright chart stays open
    const left = margin;
    const top = clamp(Math.max(72, rect.top), margin, viewport.height - estimatedHeight - margin);
    return { width: Math.min(368, cardWidth), maxHeight: viewport.height - top - margin, left, top };
  }

  // Try below first if enough space
  const spaceBelow = viewport.height - rect.bottom - margin;
  const spaceAbove = rect.top - margin;
  const spaceRight = viewport.width - rect.right - margin;
  const spaceLeft = rect.left - margin;

  if (spaceBelow >= 340) {
    const left = clamp(
      rect.left + rect.width - cardWidth,
      margin,
      viewport.width - cardWidth - margin,
    );
    return {
      width: cardWidth,
      maxHeight: Math.min(maxHeight, spaceBelow - gap),
      left,
      top: rect.bottom + gap,
    };
  }

  if (spaceAbove >= 340) {
    const left = clamp(
      rect.left + rect.width - cardWidth,
      margin,
      viewport.width - cardWidth - margin,
    );
    return {
      width: cardWidth,
      maxHeight: Math.min(maxHeight, spaceAbove - gap),
      left,
      bottom: viewport.height - rect.top + gap,
    };
  }

  if (spaceRight >= cardWidth + gap) {
    return {
      width: cardWidth,
      maxHeight,
      left: rect.right + gap,
      top: clamp(rect.top, margin, viewport.height - estimatedHeight - margin),
    };
  }

  if (spaceLeft >= cardWidth + gap) {
    return {
      width: cardWidth,
      maxHeight,
      left: rect.left - cardWidth - gap,
      top: clamp(rect.top, margin, viewport.height - estimatedHeight - margin),
    };
  }

  // Fallback: top-right corner with full breathing room
  return {
    width: cardWidth,
    maxHeight: Math.min(maxHeight, viewport.height - 88),
    right: margin,
    top: 72,
  };
}

export function TutorialPanel({
  tab,
  onTabChange,
  stepIndex,
  onStepChange,
  activeTarget,
  focusedTermId,
  onFocusTerm,
  onHighlightTarget,
  activeQuote,
  candles,
  onClose,
}: TutorialPanelProps) {
  const maskId = useId();
  const [searchQuery, setSearchQuery] = useState('');
  const [category, setCategory] = useState<'todos' | GlossaryCategory>('todos');
  const [quizAnswers, setQuizAnswers] = useState<Record<string, number>>({});
  const [spotlightRect, setSpotlightRect] = useState<SpotlightRect | null>(null);
  const [viewport, setViewport] = useState<ViewportSize>(() => ({
    width: window.innerWidth,
    height: window.innerHeight,
  }));
  const termRefs = useRef<Map<string, HTMLElement>>(new Map());

  const quizQuestions = useMemo(
    () => generateQuizQuestions(activeQuote, candles),
    [activeQuote, candles],
  );

  // Reset quiz answers when switching active symbol
  useEffect(() => {
    setQuizAnswers({});
  }, [activeQuote?.symbol]);

  const answeredCount = Object.keys(quizAnswers).length;
  const correctCount = quizQuestions.filter(
    (q) => quizAnswers[q.id] === q.correctIndex,
  ).length;

  const currentStep = TUTORIAL_STEPS[stepIndex] ?? TUTORIAL_STEPS[0];
  const isFirstStep = stepIndex <= 0;
  const isLastStep = stepIndex >= TUTORIAL_STEPS.length - 1;

  const liveNote = useMemo(() => {
    return currentStep.buildLiveNote ? currentStep.buildLiveNote(activeQuote) : null;
  }, [currentStep, activeQuote]);

  const measureTarget = useCallback(() => {
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    setViewport({ width: vw, height: vh });

    if (!activeTarget) {
      setSpotlightRect(null);
      return;
    }

    const el = document.querySelector<HTMLElement>(
      `[data-tutorial-target="${activeTarget}"]`,
    );
    if (!el) {
      setSpotlightRect(null);
      return;
    }

    const raw = el.getBoundingClientRect();
    const pad = activeTarget === 'search' ? 6 : 4;
    const top = clamp(raw.top - pad, 4, vh - 4);
    const left = clamp(raw.left - pad, 4, vw - 4);
    const right = clamp(raw.right + pad, left + 16, vw - 4);
    const bottom = clamp(raw.bottom + pad, top + 16, vh - 4);

    setSpotlightRect({
      top,
      left,
      right,
      bottom,
      width: right - left,
      height: bottom - top,
    });
  }, [activeTarget]);

  // Measure target rect and keep it synced on scroll, resize, and layout shifts
  useLayoutEffect(() => {
    measureTarget();

    if (!activeTarget) return;

    const el = document.querySelector<HTMLElement>(
      `[data-tutorial-target="${activeTarget}"]`,
    );

    const handleReposition = () => {
      window.requestAnimationFrame(measureTarget);
    };

    window.addEventListener('resize', handleReposition);
    window.addEventListener('scroll', handleReposition, { passive: true, capture: true });

    let observer: ResizeObserver | null = null;
    if (el) {
      observer = new ResizeObserver(handleReposition);
      observer.observe(el);
    }

    // Re-measure shortly after smooth scroll settles
    const settleTimer = window.setTimeout(measureTarget, 320);

    return () => {
      window.clearTimeout(settleTimer);
      window.removeEventListener('resize', handleReposition);
      window.removeEventListener('scroll', handleReposition, true);
      observer?.disconnect();
    };
  }, [activeTarget, measureTarget]);

  // Clear glossary filters when jumping directly to a specific term
  useEffect(() => {
    if (tab === 'glossary' && focusedTermId) {
      setSearchQuery('');
      setCategory('todos');
      const raf = window.requestAnimationFrame(() => {
        const el = termRefs.current.get(focusedTermId);
        el?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
      });
      return () => window.cancelAnimationFrame(raf);
    }
  }, [tab, focusedTermId]);

  // Keyboard navigation for guide steps & Escape to close
  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      const isTyping =
        target != null &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.isContentEditable);

      if (event.key === 'Escape') {
        if (isTyping && searchQuery) {
          setSearchQuery('');
          return;
        }
        onClose();
        return;
      }

      if (isTyping || tab !== 'guide') return;

      if (event.key === 'ArrowRight' && !isLastStep) {
        event.preventDefault();
        onStepChange(stepIndex + 1);
      } else if (event.key === 'ArrowLeft' && !isFirstStep) {
        event.preventDefault();
        onStepChange(stepIndex - 1);
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [tab, stepIndex, isFirstStep, isLastStep, searchQuery, onStepChange, onClose]);

  const filteredTerms = useMemo(() => {
    const normalizedQuery = normalizeText(searchQuery.trim());
    return GLOSSARY_TERMS.filter((item) => {
      if (category !== 'todos' && item.category !== category) {
        return false;
      }
      if (!normalizedQuery) return true;
      const haystack = normalizeText(`${item.term} ${item.summary} ${item.example}`);
      return haystack.includes(normalizedQuery);
    });
  }, [searchQuery, category]);

  const openGlossaryTerm = (termId: string) => {
    const entry = GLOSSARY_BY_ID.get(termId);
    onFocusTerm(termId);
    onTabChange('glossary');
    onHighlightTarget(entry?.target ?? null);
  };

  const cardStyle = useMemo(
    () => computeCardStyle(spotlightRect, viewport, activeTarget, tab),
    [spotlightRect, viewport, activeTarget, tab],
  );

  return (
    <div className="tutorial-layer" role="dialog" aria-modal="true" aria-label="Modo tutorial">
      {/* Darkened backdrop with crisp rounded spotlight cutout */}
      <svg
        className="tutorial-backdrop-svg"
        width={viewport.width}
        height={viewport.height}
        aria-hidden="true"
      >
        <defs>
          <mask id={maskId}>
            <rect x="0" y="0" width={viewport.width} height={viewport.height} fill="white" />
            {spotlightRect ? (
              <rect
                x={spotlightRect.left}
                y={spotlightRect.top}
                width={spotlightRect.width}
                height={spotlightRect.height}
                rx="8"
                ry="8"
                fill="black"
              />
            ) : null}
          </mask>
        </defs>
        <rect
          x="0"
          y="0"
          width={viewport.width}
          height={viewport.height}
          fill="rgba(16, 24, 40, 0.64)"
          mask={`url(#${maskId})`}
        />
      </svg>

      {/* Block clicks outside the spotlight while keeping the highlighted section interactive */}
      {spotlightRect ? (
        <>
          <div
            className="tutorial-blocker"
            style={{ top: 0, left: 0, right: 0, height: spotlightRect.top }}
            aria-hidden="true"
          />
          <div
            className="tutorial-blocker"
            style={{ top: spotlightRect.bottom, left: 0, right: 0, bottom: 0 }}
            aria-hidden="true"
          />
          <div
            className="tutorial-blocker"
            style={{
              top: spotlightRect.top,
              left: 0,
              width: spotlightRect.left,
              height: spotlightRect.height,
            }}
            aria-hidden="true"
          />
          <div
            className="tutorial-blocker"
            style={{
              top: spotlightRect.top,
              left: spotlightRect.right,
              right: 0,
              height: spotlightRect.height,
            }}
            aria-hidden="true"
          />
          <div
            className="tutorial-spotlight-ring"
            style={{
              top: spotlightRect.top,
              left: spotlightRect.left,
              width: spotlightRect.width,
              height: spotlightRect.height,
            }}
            aria-hidden="true"
          />
        </>
      ) : (
        <div
          className="tutorial-blocker"
          style={{ inset: 0 }}
          onClick={onClose}
          aria-hidden="true"
        />
      )}

      {/* Floating tutorial card above the dimmed web */}
      <aside
        className="tutorial-card"
        style={cardStyle}
        aria-label="Panel del modo tutorial y glosario de bolsa"
      >
        <div className="tutorial-header">
          <div className="tutorial-title-row">
            <GraduationCap size={17} className="tutorial-icon" aria-hidden="true" />
            <h2 className="tutorial-title">Modo tutorial</h2>
          </div>
          <button
            type="button"
            className="tutorial-close"
            onClick={onClose}
            aria-label="Salir del modo tutorial"
            title="Salir (Esc)"
          >
            <X size={16} />
          </button>
        </div>

        <div className="tutorial-tabs" role="tablist" aria-label="Secciones del tutorial">
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'guide'}
            className={`tutorial-tab ${tab === 'guide' ? 'is-active' : ''}`}
            onClick={() => onTabChange('guide')}
          >
            <Compass size={14} aria-hidden="true" />
            <span>Guía</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'glossary'}
            className={`tutorial-tab ${tab === 'glossary' ? 'is-active' : ''}`}
            onClick={() => onTabChange('glossary')}
          >
            <BookOpen size={14} aria-hidden="true" />
            <span>Glosario</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'quiz'}
            className={`tutorial-tab ${tab === 'quiz' ? 'is-active' : ''}`}
            onClick={() => {
              onHighlightTarget(null);
              onTabChange('quiz');
            }}
          >
            <Award size={14} aria-hidden="true" />
            <span>Quiz</span>
          </button>
        </div>

        {tab === 'guide' ? (
          <>
            <div className="tutorial-body">
              <div
                className="tutorial-progress"
                aria-label={`Paso ${stepIndex + 1} de ${TUTORIAL_STEPS.length}`}
              >
                <div className="tutorial-progress-meta">
                  <span className="tutorial-step-count">
                    Paso {stepIndex + 1} de {TUTORIAL_STEPS.length}
                  </span>
                  <span className="tutorial-step-hint">Teclas ← → · Esc para salir</span>
                </div>
                <div className="tutorial-progress-bars">
                  {TUTORIAL_STEPS.map((step, idx) => (
                    <button
                      key={step.id}
                      type="button"
                      className={`tutorial-bar-seg ${
                        idx === stepIndex
                          ? 'is-current'
                          : idx < stepIndex
                            ? 'is-done'
                            : ''
                      }`}
                      onClick={() => onStepChange(idx)}
                      aria-label={`Ir al paso ${idx + 1}: ${step.title}`}
                      title={`${idx + 1}. ${step.title}`}
                    />
                  ))}
                </div>
              </div>

              <div className="tutorial-step-card">
                <h3 className="tutorial-step-title">{currentStep.title}</h3>
                <p className="tutorial-paragraph">{currentStep.explanation}</p>

                <div className="tutorial-callout">
                  <span className="tutorial-callout-title">Cómo usarlo aquí</span>
                  <p className="tutorial-callout-text">{currentStep.howToUse}</p>
                </div>

                {liveNote ? (
                  <div className="tutorial-live-note">
                    <span className="tutorial-callout-title">En tu pantalla ahora</span>
                    <p className="tutorial-callout-text">{liveNote}</p>
                  </div>
                ) : null}

                {currentStep.showCandleDiagram ? <CandleDiagram /> : null}

                {currentStep.keyTerms.length > 0 ? (
                  <div className="tutorial-related">
                    <span className="tutorial-related-label">Conceptos clave de este paso</span>
                    <div className="tutorial-chip-list">
                      {currentStep.keyTerms.map((termId) => {
                        const entry = GLOSSARY_BY_ID.get(termId);
                        if (!entry) return null;
                        return (
                          <button
                            key={termId}
                            type="button"
                            className="tutorial-term-chip"
                            onClick={() => openGlossaryTerm(termId)}
                          >
                            {entry.shortLabel ?? entry.term}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                ) : null}
              </div>
            </div>

            <div className="tutorial-footer">
              <button
                type="button"
                className="btn-secondary"
                onClick={() => onStepChange(Math.max(0, stepIndex - 1))}
                disabled={isFirstStep}
              >
                <ChevronLeft size={14} aria-hidden="true" />
                <span>Anterior</span>
              </button>

              {isLastStep ? (
                <button
                  type="button"
                  className="btn-primary"
                  onClick={() => {
                    onHighlightTarget(null);
                    onTabChange('glossary');
                  }}
                >
                  <BookOpen size={14} aria-hidden="true" />
                  <span>Abrir glosario</span>
                </button>
              ) : (
                <button
                  type="button"
                  className="btn-primary"
                  onClick={() => onStepChange(Math.min(TUTORIAL_STEPS.length - 1, stepIndex + 1))}
                >
                  <span>Siguiente</span>
                  <ChevronRight size={14} aria-hidden="true" />
                </button>
              )}
            </div>
          </>
        ) : tab === 'glossary' ? (
          <div className="tutorial-body tutorial-glossary-body">
            <div className="glossary-controls">
              <div className="search-box glossary-search">
                <Search size={14} className="search-icon" aria-hidden="true" />
                <input
                  type="text"
                  className="search-input"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Buscar término (ej. PER, vela, dividendo)..."
                  aria-label="Buscar término en el glosario de bolsa"
                />
                {searchQuery ? (
                  <button
                    type="button"
                    className="search-clear"
                    onClick={() => setSearchQuery('')}
                    aria-label="Limpiar búsqueda del glosario"
                  >
                    <X size={13} />
                  </button>
                ) : null}
              </div>

              <div className="glossary-filters" role="group" aria-label="Filtrar por categoría">
                {GLOSSARY_CATEGORIES.map((cat) => (
                  <button
                    key={cat.id}
                    type="button"
                    className={`glossary-filter-btn ${category === cat.id ? 'is-active' : ''}`}
                    onClick={() => setCategory(cat.id)}
                  >
                    {cat.label}
                  </button>
                ))}
              </div>
            </div>

            {filteredTerms.length === 0 ? (
              <p className="glossary-empty">
                No encontramos ningún término para «{searchQuery}». Prueba con palabras como
                «acción», «vela», «PER» o «volumen».
              </p>
            ) : (
              <div className="glossary-list">
                {filteredTerms.map((item) => {
                  const isFocused = focusedTermId === item.id;
                  return (
                    <article
                      key={item.id}
                      ref={(el) => {
                        if (el) {
                          termRefs.current.set(item.id, el);
                        } else {
                          termRefs.current.delete(item.id);
                        }
                      }}
                      className={`glossary-item ${isFocused ? 'is-focused' : ''}`}
                    >
                      <div className="glossary-item-head">
                        <h3 className="glossary-term">{item.term}</h3>
                        {item.target ? (
                          <button
                            type="button"
                            className="glossary-locate-btn"
                            onClick={() => {
                              onFocusTerm(item.id);
                              onHighlightTarget(item.target!);
                            }}
                            title="Iluminar dónde aparece en la pantalla"
                          >
                            <Eye size={12} aria-hidden="true" />
                            <span>Enfocar</span>
                          </button>
                        ) : null}
                      </div>
                      <p className="glossary-summary">{item.summary}</p>
                      <p className="glossary-example">
                        <strong>En la práctica:</strong> {item.example}
                      </p>
                      {item.showCandleDiagram ? <CandleDiagram /> : null}
                    </article>
                  );
                })}
              </div>
            )}

          <p className="tutorial-disclaimer">
            Contenido educativo para familiarizarse con conceptos bursátiles. No constituye
            asesoramiento financiero ni recomendación de inversión.
          </p>
        </div>
        ) : (
          <div className="tutorial-body tutorial-quiz-body">
            <div className="quiz-header">
              <div>
                <h3 className="tutorial-step-title">Pon a prueba lo aprendido</h3>
                <p className="tutorial-paragraph">
                  Preguntas generadas con los datos actuales de{' '}
                  <strong className="mono">{activeQuote?.symbol ?? 'la pantalla'}</strong>.
                </p>
              </div>
              <div className="quiz-score-box">
                <span className="mono quiz-score">
                  {correctCount}/{quizQuestions.length}
                </span>
                {answeredCount > 0 ? (
                  <button
                    type="button"
                    className="glossary-locate-btn"
                    onClick={() => setQuizAnswers({})}
                    title="Reiniciar preguntas"
                  >
                    <RotateCcw size={12} aria-hidden="true" />
                    <span>Repetir</span>
                  </button>
                ) : null}
              </div>
            </div>

            <div className="quiz-list">
              {quizQuestions.map((q, qIdx) => {
                const picked = quizAnswers[q.id];
                const isAnswered = picked != null;
                return (
                  <article key={q.id} className="quiz-card">
                    <p className="quiz-prompt">
                      <strong>{qIdx + 1}.</strong> {q.prompt}
                    </p>
                    <div className="quiz-options">
                      {q.options.map((opt, optIdx) => {
                        const isPicked = picked === optIdx;
                        const isRight = optIdx === q.correctIndex;
                        let stateClass = '';
                        if (isAnswered) {
                          if (isRight) stateClass = 'is-correct';
                          else if (isPicked) stateClass = 'is-wrong';
                        }
                        return (
                          <button
                            key={opt}
                            type="button"
                            disabled={isAnswered}
                            className={`quiz-option ${stateClass}`}
                            onClick={() =>
                              setQuizAnswers((prev) => ({ ...prev, [q.id]: optIdx }))
                            }
                          >
                            {opt}
                          </button>
                        );
                      })}
                    </div>
                    {isAnswered ? (
                      <p className="quiz-feedback">
                        <strong>
                          {picked === q.correctIndex ? 'Correcto:' : 'Explicación:'}
                        </strong>{' '}
                        {q.explanation}
                      </p>
                    ) : null}
                  </article>
                );
              })}
            </div>
          </div>
        )}
      </aside>
    </div>
  );
}
