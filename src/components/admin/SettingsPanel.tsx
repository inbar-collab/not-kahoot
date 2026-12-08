"use client";
import { useState } from "react";
import { TIMER_CHOICES } from "@/lib/autopilot";
import type { Strings } from "@/lib/strings";
import { ANSWER_MODES, type AdminSettings, type AdminSnapshot, type Gender, type Locale } from "@/lib/types";
import { Button } from "../ui/Button";
import { PhotoPicker } from "../ui/PhotoPicker";
import { Portrait } from "../ui/Portrait";
import { TemplatePicker } from "../ui/TemplatePicker";
import { Section } from "./Section";
import type { AdminActions } from "./useAdminActions";

const input =
  "field h-14";

export function SettingsPanel({ snap, s, actions }: { snap: AdminSnapshot; s: Strings; actions: AdminActions }) {
  const [form, setForm] = useState<AdminSettings>(snap.settings);
  const set = <K extends keyof AdminSettings>(k: K, v: AdminSettings[K]) => setForm((f) => ({ ...f, [k]: v }));

  return (
    <div className="flex flex-col gap-4">
      <TimerSettings snap={snap} s={s} actions={actions} />
      <AnswerModeSettings snap={snap} s={s} actions={actions} />
      <Section title={s.stPhoto}>
        <div className="flex items-center gap-4">
          <Portrait url={snap.game.birthdayPhotoUrl} name={snap.game.birthdayName} size={96} />
          <PhotoPicker
            label={snap.game.birthdayPhotoUrl ? s.stPhotoReplace : s.stPhotoUpload}
            busyLabel={s.joinPhotoProcessing}
            className="flex-1"
            onPicked={async ([b]) => {
              if (await actions.upload("birthday", b)) actions.setMessage({ text: s.saved, kind: "ok" });
            }}
            onError={() => actions.setMessage({ text: s.errors.image_invalid, kind: "error" })}
          />
        </div>
      </Section>

      <Section title={s.adminTabSettings}>
        <form
          className="flex flex-col gap-4"
          onSubmit={(e) => {
            e.preventDefault();
            // The timer and autopilot save on their own (above); don't overwrite them.
            const rest: Partial<AdminSettings> = { ...form };
            delete rest.questionSeconds;
            delete rest.autoAdvance;
            delete rest.answerMode;
            delete rest.speedPoints;
            delete rest.shuffleQuestions;
            void actions.run("settings", { settings: rest }, s.saved);
          }}
        >
          <fieldset className="flex flex-col gap-2">
            <legend className="mb-1 text-lg font-bold">{s.stTemplate}</legend>
            <TemplatePicker value={form.template} locale={form.locale} onChange={(t) => set("template", t)} />
          </fieldset>
          <Choice
            legend={s.stLanguage}
            options={(["he", "en"] as Locale[]).map((l) => [l, s.languages[l]])}
            value={form.locale}
            onChange={(l) => set("locale", l)}
          />
          <Field label={s.stTitle}>
            <input className={input} value={form.title} maxLength={120} onChange={(e) => set("title", e.target.value)} />
          </Field>
          <Field label={s.stName}>
            <input className={input} value={form.birthdayName} maxLength={60} onChange={(e) => set("birthdayName", e.target.value)} />
          </Field>
          <Choice
            legend={s.stGender}
            options={(["female", "male", "plural"] as Gender[]).map((g) => [g, s.pronouns[g]])}
            value={form.birthdayGender}
            onChange={(g) => set("birthdayGender", g)}
          />
          <div className="grid grid-cols-2 gap-3">
            <Field label={s.stAge}>
              <input
                className={input}
                type="number"
                inputMode="numeric"
                min={0}
                max={150}
                value={form.birthdayAge ?? ""}
                onChange={(e) => set("birthdayAge", e.target.value === "" ? null : Number(e.target.value))}
              />
            </Field>
            <Field label={s.stDate}>
              <input
                className={input}
                type="date"
                value={form.birthdayDate ?? ""}
                onChange={(e) => set("birthdayDate", e.target.value || null)}
              />
            </Field>
          </div>
          <Field label={s.stNumQuestions}>
            <input
              className={input}
              type="number"
              inputMode="numeric"
              min={1}
              max={200}
              value={form.numQuestions ?? ""}
              onChange={(e) => set("numQuestions", e.target.value === "" ? null : Number(e.target.value))}
            />
          </Field>
          <Field label={s.stLeaderboardEvery}>
            <input
              className={input}
              type="number"
              inputMode="numeric"
              min={0}
              max={200}
              value={form.leaderboardEvery}
              onChange={(e) => set("leaderboardEvery", Number(e.target.value) || 0)}
            />
          </Field>
          <Toggle label={s.stSounds} on={form.soundsEnabled} onChange={(v) => set("soundsEnabled", v)} />
          <Toggle label={s.stLateJoin} on={form.allowLateJoin} onChange={(v) => set("allowLateJoin", v)} />
          <Button type="submit" busy={actions.busy === "settings"}>
            {s.stSave}
          </Button>
        </form>
      </Section>
    </div>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="flex flex-col gap-1">
      <span className="text-lg font-bold">{label}</span>
      {children}
    </label>
  );
}

export function Choice<T extends string>({
  legend,
  options,
  value,
  onChange,
}: {
  legend: string;
  options: [T, string][];
  value: T;
  onChange: (v: T) => void;
}) {
  return (
    <fieldset className="flex flex-col gap-2">
      <legend className="mb-1 text-lg font-bold">{legend}</legend>
      <div className={`grid gap-2 ${options.length === 3 ? "grid-cols-3" : "grid-cols-2"}`}>
        {options.map(([v, label]) => (
          <button
            key={v}
            type="button"
            aria-pressed={value === v}
            onClick={() => onChange(v)}
            className={`min-h-[56px] rounded-2xl border-2 px-2 text-base font-bold leading-tight sm:text-lg ${
              value === v ? "border-gold bg-gold/15" : "border-ink-600 bg-ink-850"
            }`}
          >
            {label}
          </button>
        ))}
      </div>
    </fieldset>
  );
}

function Toggle({ label, on, onChange }: { label: string; on: boolean; onChange: (v: boolean) => void }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      onClick={() => onChange(!on)}
      className="flex min-h-[60px] items-center justify-between gap-4 rounded-2xl border-2 border-ink-700 bg-ink-850 px-4 text-start text-lg font-bold"
    >
      <span>{label}</span>
      <span className={`relative h-8 w-14 shrink-0 rounded-full transition ${on ? "bg-gold" : "bg-ink-600"}`}>
        <span className={`absolute top-1 h-6 w-6 rounded-full bg-cream transition-all ${on ? "left-1" : "left-7"}`} />
      </span>
    </button>
  );
}

/** Time per question and autopilot. Each choice saves right away. */
export function TimerSettings({ snap, s, actions }: { snap: AdminSnapshot; s: Strings; actions: AdminActions }) {
  const { questionSeconds, autoAdvance } = snap.settings;
  const save = (settings: Partial<AdminSettings>) => void actions.run("settings", { settings }, s.saved);
  return (
    <Section title={s.stTimerTitle}>
      <div className="flex flex-col gap-4">
        <fieldset className="flex flex-col gap-2">
          <legend className="mb-1 text-lg font-bold">{s.stTimer}</legend>
          <div className="grid grid-cols-4 gap-2">
            {TIMER_CHOICES.map((n) => (
              <button
                key={n}
                type="button"
                aria-pressed={questionSeconds === n}
                onClick={() => save({ questionSeconds: n })}
                className={`min-h-[52px] rounded-2xl border-2 px-1 text-base font-bold tabular-nums sm:text-lg ${
                  questionSeconds === n ? "border-gold bg-gold/15" : "border-ink-600 bg-ink-850"
                }`}
              >
                {n === 0 ? s.stTimerOff : s.stSeconds(n)}
              </button>
            ))}
          </div>
          <p className="text-base text-mute">{s.stTimerHint}</p>
        </fieldset>
        <Toggle label={s.stAuto} on={autoAdvance} onChange={(v) => save({ autoAdvance: v })} />
        <p className="-mt-2 text-base text-mute">{s.stAutoHint}</p>
        {autoAdvance && questionSeconds === 0 && <p className="rounded-2xl bg-ink-800 p-3 text-base">{s.stAutoNoTimer}</p>}
        <Toggle label={s.stSpeed} on={snap.settings.speedPoints} onChange={(v) => save({ speedPoints: v })} />
        <p className="-mt-2 text-base text-mute">{s.stSpeedHint}</p>
        <Toggle label={s.stShuffle} on={snap.settings.shuffleQuestions} onChange={(v) => save({ shuffleQuestions: v })} />
        <p className="-mt-2 text-base text-mute">{s.stShuffleHint}</p>
      </div>
    </Section>
  );
}

/** Who decides the right answer, for the whole game (a question can override it). Saves right away. */
export function AnswerModeSettings({ snap, s, actions }: { snap: AdminSnapshot; s: Strings; actions: AdminActions }) {
  const current = snap.settings.answerMode;
  return (
    <Section title={s.stModeTitle}>
      <div className="flex flex-col gap-2" role="radiogroup" aria-label={s.stModeTitle}>
        {ANSWER_MODES.map((m) => (
          <button
            key={m}
            type="button"
            role="radio"
            aria-checked={current === m}
            onClick={() => void actions.run("settings", { settings: { answerMode: m } }, s.saved)}
            className={`flex flex-col gap-1 rounded-2xl border-2 px-4 py-3 text-start ${
              current === m ? "border-gold bg-gold/12" : "border-ink-600 bg-ink-850"
            }`}
          >
            <span className="text-lg font-bold">{s.modeNames[m]}</span>
            <span className="text-base leading-snug text-mute">{s.modeHints[m]}</span>
          </button>
        ))}
      </div>
    </Section>
  );
}
