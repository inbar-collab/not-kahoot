"use client";
import { useState } from "react";
import { TIMER_CHOICES } from "@/lib/autopilot";
import { MAX_PRACTICE } from "@/lib/practice";
import { ANSWER_MODES, type AnswerMode, type OptionsSource } from "@/lib/types";
import { AnimatePresence, motion } from "motion/react";
import type { Strings } from "@/lib/strings";
import { seedText, template } from "@/lib/templates";
import type { AdminQuestion, AdminSnapshot } from "@/lib/types";
import { Button } from "../ui/Button";
import { PhotoPicker } from "../ui/PhotoPicker";
import { AiBuilder } from "../site/AiBuilder";
import { Section } from "./Section";
import type { AdminActions } from "./useAdminActions";

type Confirm = (message: string, confirmLabel?: string) => Promise<boolean>;
interface Draft {
  id?: string;
  text: string;
  options: string[];
  practice: boolean;
  /** null = the quiz default, 0 = no timer. */
  seconds: number | null;
  /** null = the quiz default. */
  answerMode: AnswerMode | null;
  /** The right answer(s), for "set in advance". */
  correct: number[];
  /** Written answers, or random players from the game. */
  optionsSource: OptionsSource;
  /** How many random players appear as answers (2-4). */
  playerCount: number;
}

const input =
  "field";

export function QuestionsPanel({
  snap,
  s,
  actions,
  confirm,
}: {
  snap: AdminSnapshot;
  s: Strings;
  actions: AdminActions;
  confirm: Confirm;
}) {
  const [draft, setDraft] = useState<Draft | null>(null);
  const [aiOpen, setAiOpen] = useState(false);
  // Up to MAX_PRACTICE warm-up questions, always played first, never scored.
  const practices = snap.questions.filter((q) => q.practice);
  const qs = snap.questions.filter((q) => !q.practice);
  const edit = (q: AdminQuestion) => setDraft({
      id: q.id,
      text: q.text,
      options: q.optionsSource === "players" ? ["", ""] : [...q.options],
      practice: q.practice,
      seconds: q.seconds,
      answerMode: q.answerMode,
      correct: q.correct ?? [],
      optionsSource: q.optionsSource,
      playerCount: q.optionsSource === "players" ? q.options.length : 4,
    });

  async function save() {
    if (!draft) return;
    const ok = await actions.run("saveQuestion", {
      question: draft.optionsSource === "players"
        ? { id: draft.id, text: draft.text, optionsSource: "players", playerCount: draft.playerCount, practice: draft.practice, seconds: draft.seconds, answerMode: null }
        : {
        id: draft.id,
        text: draft.text,
        optionsSource: "fixed",
        // keep the marked answers pointing at the same options after empty ones are dropped
        ...(() => {
          const kept = draft.options.map((o, i) => [o, i] as const).filter(([o]) => o.trim());
          return { options: kept.map(([o]) => o), correct: kept.map(([, i], k) => (draft.correct.includes(i) ? k : -1)).filter((k) => k >= 0) };
        })(),
        practice: draft.practice,
        seconds: draft.seconds,
        answerMode: draft.answerMode,
      },
    });
    if (ok) setDraft(null);
  }

  return (
    <div className="flex flex-col gap-4">
      {snap.game.state !== "LOBBY" && (
        <p className="rounded-2xl border border-gold/40 bg-gold/10 p-4 text-lg">{s.qEditingLocked}</p>
      )}

      <Section
        title={s.adminTabQuestions}
        aside={<span className="text-base text-mute">{s.qCount(snap.activeQuestionCount, qs.length)}</span>}
      >
        <div className="mb-4 grid gap-2 sm:grid-cols-2">
          <Button className="w-full" onClick={() => setDraft({ text: "", options: ["", ""], practice: false, seconds: null, answerMode: null, correct: [], optionsSource: "fixed", playerCount: 4 })}>
            {s.qAdd}
          </Button>
          {practices.length < MAX_PRACTICE && (
            <Button
              variant="secondary"
              className="w-full"
              onClick={() => setDraft({ text: "", options: ["", "", "", ""], practice: true, seconds: null, answerMode: null, correct: [], optionsSource: "fixed", playerCount: 4 })}
            >
              {s.qAddPractice}
            </Button>
          )}
        </div>

        <AnimatePresence>
          {draft && !draft.id && (
            <Editor key="new" draft={draft} setDraft={setDraft} s={s} onSave={save} busy={actions.busy === "saveQuestion"} quizSeconds={snap.settings.questionSeconds} quizMode={snap.settings.answerMode} />
          )}
        </AnimatePresence>

        {practices.length > 0 && (
          <div className="mb-4 flex flex-col gap-3">
            {practices.map((practice) =>
              draft?.id === practice.id ? (
                <Editor key={practice.id} draft={draft} setDraft={setDraft} s={s} onSave={save} busy={actions.busy === "saveQuestion"} quizSeconds={snap.settings.questionSeconds} quizMode={snap.settings.answerMode} />
              ) : (
                <ul key={practice.id}>
                  <QuestionRow q={practice} i={-1} last quizMode={snap.settings.answerMode} s={s} actions={actions} confirm={confirm} onEdit={() => edit(practice)} />
                </ul>
              ),
            )}
            <p className="mt-2 text-sm text-mute">{s.qPracticeHint}</p>
          </div>
        )}

        {qs.length === 0 && <p className="text-lg text-mute">{s.qEmpty}</p>}

        <ol className="flex flex-col gap-3">
          {qs.map((q, i) =>
            draft?.id === q.id ? (
              <li key={q.id}>
                <Editor draft={draft} setDraft={setDraft} s={s} onSave={save} busy={actions.busy === "saveQuestion"} quizSeconds={snap.settings.questionSeconds} quizMode={snap.settings.answerMode} />
              </li>
            ) : (
              <QuestionRow
                key={q.id}
                quizMode={snap.settings.answerMode}
                q={q}
                i={i}
                last={i === qs.length - 1}
                s={s}
                actions={actions}
                confirm={confirm}
                onEdit={() => edit(q)}
              />
            ),
          )}
        </ol>
      </Section>

      <Section title={s.aiTitle}>
        {aiOpen ? (
          <AiBuilder
            s={s}
            context={{
              template: snap.game.template,
              locale: snap.game.locale,
              starName: snap.game.birthdayName,
              gender: snap.game.birthdayGender,
              existing: snap.questions.map((q) => q.text),
            }}
            actionLabel={s.aiAdd}
            onUse={async (quiz, picked) => {
              if (await actions.run("addQuestions", { questions: picked, practice: quiz.practice }, s.saved)) setAiOpen(false);
            }}
          />
        ) : (
          <Button variant="secondary" className="w-full" onClick={() => setAiOpen(true)}>
            {s.aiCta}
          </Button>
        )}
      </Section>

      <Ideas snap={snap} s={s} actions={actions} />
    </div>
  );
}

/** The template's other questions, inflected for this star, one tap to add. */
function Ideas({ snap, s, actions }: { snap: AdminSnapshot; s: Strings; actions: AdminActions }) {
  const { template: id, locale, birthdayGender, birthdayName } = snap.game;
  const t = template(id);
  const have = new Set(snap.questions.map((q) => q.text));
  const ideas = [t.practice, ...t.questions]
    .map((seed) => seedText(seed, locale, birthdayGender, birthdayName))
    .filter((q) => !have.has(q.text));
  return (
    <Section title={s.qIdeas}>
      <p className="mb-3 text-base text-mute">{s.qIdeasHint}</p>
      {ideas.length === 0 && <p className="text-lg text-mute">{s.qIdeasEmpty}</p>}
      <ul className="flex flex-col gap-2">
        {ideas.map((q) => (
          <li key={q.text} className="flex items-center gap-3 rounded-2xl border border-dashed border-ink-700 p-3">
            <div className="min-w-0 flex-1">
              <p className="text-lg font-bold leading-snug">{q.text}</p>
              <p className="mt-1 text-sm text-mute">{q.options.join(" · ")}</p>
            </div>
            <Button
              variant="ghost"
              size="md"
              className="!px-4"
              aria-label={`${s.qAdd}: ${q.text}`}
              busy={actions.busy === `saveQuestion`}
              onClick={() => void actions.run("saveQuestion", { question: { text: q.text, options: q.options } })}
            >
              ➕
            </Button>
          </li>
        ))}
      </ul>
    </Section>
  );
}

function QuestionRow({
  q,
  i,
  last,
  quizMode,
  s,
  actions,
  confirm,
  onEdit,
}: {
  q: AdminQuestion;
  i: number;
  last: boolean;
  quizMode: AnswerMode;
  s: Strings;
  actions: AdminActions;
  confirm: Confirm;
  onEdit: () => void;
}) {
  const [uploading, setUploading] = useState(false);
  return (
    <motion.li
      layout
      className={`rounded-2xl border p-3 ${q.active ? (q.practice ? "border-2 border-gold/70 bg-gold/5" : "border-white/5 bg-ink-850") : "border-dashed border-ink-700 bg-ink-900 opacity-70"}`}
    >
      <div className="flex gap-3">
        <span className="mt-1 font-display text-xl font-bold text-gold">{q.practice ? "🎯" : i + 1}</span>
        <div className="min-w-0 flex-1">
          {q.practice && <p className="text-sm font-bold text-gold">{s.qPractice}</p>}
          <p className="text-lg font-bold leading-snug">{q.text}</p>
          <div className="mt-2 flex flex-wrap gap-1.5">
            {q.optionsSource === "players" ? (
              <span className="rounded-lg bg-gold/15 px-2 py-0.5 text-sm font-bold text-gold-soft">{s.qPlayersChip(q.options.length)}</span>
            ) : q.options.map((o, k) => (
              <span key={k} className={`tile tile-${k} rounded-lg px-2 py-0.5 text-sm font-bold !shadow-none`}>
                {(q.answerMode ?? quizMode) === "preset" && q.correct?.includes(k) ? "✓ " : ""}
                {o}
              </span>
            ))}
          </div>
          {!q.active && <p className="mt-1 text-sm text-mute">{s.qInactive}</p>}
          {q.answerMode !== null && q.optionsSource !== "players" && <p className="mt-1 text-sm font-bold text-gold-soft">{s.qModeChip[q.answerMode]}</p>}
          {q.optionsSource !== "players" && (q.answerMode ?? quizMode) === "preset" && !q.correct?.length && <p className="mt-1 text-sm text-mute">{s.qCorrectMissing}</p>}
          {q.seconds !== null && (
            <p className="mt-1 text-sm font-bold text-gold-soft">⏱ {q.seconds === 0 ? s.stTimerOff : s.stSeconds(q.seconds)}</p>
          )}
        </div>
        {q.photoUrl && <img src={q.photoUrl} alt="" className="h-16 w-16 shrink-0 rounded-xl object-cover" />}
      </div>
      <div className="mt-3 flex flex-wrap items-center gap-1.5 border-t border-white/5 pt-3">
        {!q.practice && (
          <>
            <IconButton label={s.qUp} disabled={i === 0} onClick={() => void actions.run("moveQuestion", { id: q.id, direction: "up" })}>
              ↑
            </IconButton>
            <IconButton label={s.qDown} disabled={last} onClick={() => void actions.run("moveQuestion", { id: q.id, direction: "down" })}>
              ↓
            </IconButton>
          </>
        )}
        <IconButton label={s.qEdit} onClick={onEdit}>
          ✏️
        </IconButton>
        <IconButton
          label={q.active ? s.qDeactivate : s.qActivate}
          pressed={!q.active}
          onClick={() => void actions.run("setQuestionActive", { id: q.id, active: !q.active })}
        >
          {q.active ? "👁️" : "🚫"}
        </IconButton>
        <IconButton
          label={q.practice ? s.qUnmakePractice : s.qMakePractice}
          pressed={q.practice}
          onClick={() => void actions.run("setQuestionPractice", { id: q.id, practice: !q.practice })}
        >
          🎯
        </IconButton>
        {q.photoUrl ? (
          <IconButton label={s.qRemovePhoto} onClick={() => void actions.run("removeQuestionPhoto", { id: q.id })}>
            🖼️✕
          </IconButton>
        ) : (
          <PhotoPicker
            label="📷"
            hint={s.qAddPhoto}
            busyLabel=""
            className={`!min-h-[44px] !w-11 !rounded-xl !border-0 !bg-ink-800 !px-0 !text-lg ${uploading ? "opacity-60" : ""}`}
            onPicked={async ([b]) => {
              setUploading(true);
              await actions.upload("question", b, q.id);
              setUploading(false);
            }}
          />
        )}
        <span className="flex-1" />
        <IconButton
          label={s.qDelete}
          onClick={async () => {
            if (await confirm(s.adminConfirmDeleteQuestion)) await actions.run("deleteQuestion", { id: q.id });
          }}
        >
          🗑️
        </IconButton>
      </div>
    </motion.li>
  );
}

function IconButton({
  label,
  onClick,
  disabled,
  pressed,
  children,
}: {
  label: string;
  onClick: () => void;
  disabled?: boolean;
  pressed?: boolean;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      aria-pressed={pressed}
      disabled={disabled}
      onClick={onClick}
      className={`flex h-11 min-w-11 items-center justify-center rounded-xl px-2 text-lg font-bold transition disabled:opacity-30 ${
        pressed ? "bg-gold/25 ring-2 ring-gold/60" : "bg-ink-800 hover:bg-ink-700"
      }`}
    >
      {children}
    </button>
  );
}

function Editor({
  draft,
  setDraft,
  s,
  onSave,
  busy,
  quizSeconds,
  quizMode,
}: {
  draft: Draft;
  setDraft: (d: Draft | null) => void;
  s: Strings;
  onSave: () => void;
  busy: boolean;
  quizSeconds: number;
  quizMode: AnswerMode;
}) {
  const timerLabel = (n: number) => (n === 0 ? s.stTimerOff : s.stSeconds(n));
  const mode = draft.answerMode ?? quizMode;
  const toggleCorrect = (i: number) =>
    setDraft({ ...draft, correct: draft.correct.includes(i) ? draft.correct.filter((c) => c !== i) : [...draft.correct, i].sort() });
  const setOption = (i: number, v: string) => setDraft({ ...draft, options: draft.options.map((o, k) => (k === i ? v : o)) });
  const players = draft.optionsSource === "players";
  const valid = draft.text.trim() && (players || draft.options.filter((o) => o.trim()).length >= 2);
  return (
    <motion.form
      initial={{ opacity: 0, y: -8 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0 }}
      className="mb-4 flex flex-col gap-3 rounded-2xl border-2 border-gold/60 bg-ink-850 p-4"
      onSubmit={(e) => {
        e.preventDefault();
        if (valid) onSave();
      }}
    >
      <label className="flex flex-col gap-1">
        <span className="font-bold">{s.qText}</span>
        <textarea
          className={`${input} min-h-[90px]`}
          value={draft.text}
          maxLength={300}
          onChange={(e) => setDraft({ ...draft, text: e.target.value })}
          autoFocus
        />
      </label>
      <fieldset className="flex flex-col gap-2">
        <legend className="mb-1 font-bold">{s.qSource}</legend>
        <div className="grid grid-cols-2 gap-2">
          {(["fixed", "players"] as const).map((src) => (
            <button
              key={src}
              type="button"
              aria-pressed={draft.optionsSource === src}
              onClick={() => setDraft({ ...draft, optionsSource: src })}
              className={`min-h-[52px] rounded-2xl border-2 px-2 text-base font-bold leading-tight ${
                draft.optionsSource === src ? "border-gold bg-gold/15" : "border-ink-600 bg-ink-900"
              }`}
            >
              {src === "fixed" ? s.qSourceFixed : s.qSourcePlayers}
            </button>
          ))}
        </div>
      </fieldset>
      {players ? (
        <div className="flex flex-col gap-2">
          <span className="font-bold">{s.qPlayersCount}</span>
          <div className="grid grid-cols-3 gap-2">
            {[2, 3, 4].map((n) => (
              <button
                key={n}
                type="button"
                aria-pressed={draft.playerCount === n}
                onClick={() => setDraft({ ...draft, playerCount: n })}
                className={`min-h-[52px] rounded-2xl border-2 text-xl font-black ${
                  draft.playerCount === n ? "border-gold bg-gold/15" : "border-ink-600 bg-ink-900"
                }`}
              >
                {n}
              </button>
            ))}
          </div>
          <p className="text-base text-mute">{s.qPlayersHint}</p>
          <p className="text-base text-gold-soft">{s.qPlayersExample}</p>
        </div>
      ) : (
        <>
      <label className="flex flex-col gap-1">
        <span className="font-bold">{s.qMode}</span>
        <select
          className={`${input} h-14`}
          value={draft.answerMode ?? ""}
          onChange={(e) => setDraft({ ...draft, answerMode: e.target.value === "" ? null : (e.target.value as AnswerMode) })}
        >
          <option value="">{s.qModeDefault(s.modeNames[quizMode])}</option>
          {ANSWER_MODES.map((m) => (
            <option key={m} value={m}>
              {s.modeNames[m]}
            </option>
          ))}
        </select>
      </label>
      {mode === "preset" && <p className="text-base font-bold text-gold-soft">{s.qCorrectPick}</p>}
      {draft.options.map((o, i) => (
        <div key={i} className="flex items-end gap-2">
          {mode === "preset" && (
            <button
              type="button"
              role="checkbox"
              aria-checked={draft.correct.includes(i)}
              aria-label={s.qOption(i + 1)}
              onClick={() => toggleCorrect(i)}
              className={`mb-1 flex h-12 w-12 shrink-0 items-center justify-center rounded-full border-2 text-xl font-black ${
                draft.correct.includes(i) ? "border-transparent bg-[#16a34a] text-white" : "border-ink-600"
              }`}
            >
              {draft.correct.includes(i) ? "✓" : ""}
            </button>
          )}
          <label className="flex flex-1 flex-col gap-1">
            <span className="font-bold">{s.qOption(i + 1)}</span>
            <input className={input} value={o} maxLength={80} onChange={(e) => setOption(i, e.target.value)} />
          </label>
          {draft.options.length > 2 && (
            <Button
              variant="ghost"
              size="md"
              aria-label={s.qRemoveOption}
              onClick={() => setDraft({ ...draft, options: draft.options.filter((_, k) => k !== i) })}
            >
              ✕
            </Button>
          )}
        </div>
      ))}
      {mode === "preset" && draft.correct.filter((c) => c < draft.options.length && draft.options[c]?.trim()).length === 0 && (
        <p className="rounded-2xl bg-ink-800 p-3 text-base">{s.qCorrectMissing}</p>
      )}
      {draft.options.length < 4 && (
        <Button variant="secondary" size="md" onClick={() => setDraft({ ...draft, options: [...draft.options, ""] })}>
          {s.qAddOption}
        </Button>
      )}
        </>
      )}
      <label className="flex items-center gap-3 text-lg">
        <input
          type="checkbox"
          className="h-6 w-6 accent-[var(--color-gold)]"
          checked={draft.practice}
          onChange={(e) => setDraft({ ...draft, practice: e.target.checked })}
        />
        {s.qPracticeCheckbox}
      </label>
      <label className="flex flex-col gap-1">
        <span className="font-bold">{s.qTimer}</span>
        <select
          className={`${input} h-14`}
          value={draft.seconds === null ? "" : String(draft.seconds)}
          onChange={(e) => setDraft({ ...draft, seconds: e.target.value === "" ? null : Number(e.target.value) })}
        >
          <option value="">{s.qTimerDefault(timerLabel(quizSeconds))}</option>
          {TIMER_CHOICES.map((n) => (
            <option key={n} value={n}>
              {timerLabel(n)}
            </option>
          ))}
        </select>
      </label>
      <p className="text-sm text-mute">{s.qNoPhotoHint}</p>
      <div className="grid grid-cols-2 gap-2">
        <Button type="submit" disabled={!valid} busy={busy}>
          {s.save}
        </Button>
        <Button variant="ghost" onClick={() => setDraft(null)}>
          {s.cancel}
        </Button>
      </div>
    </motion.form>
  );
}
