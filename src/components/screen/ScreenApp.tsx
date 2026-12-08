"use client";
import { use, useCallback, useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { useLiveGame } from "@/hooks/useLiveGame";
import { useAutoTick } from "@/hooks/useAutoTick";
import { useTheme } from "@/hooks/useTheme";
import { dueAtMs } from "@/lib/autopilot";
import { api, gamePath } from "@/lib/api";
import { audioReady, play, unlockAudio, type SoundName } from "@/lib/sound";
import { getStrings } from "@/lib/strings";
import type { ScreenSnapshot, TemplateId } from "@/lib/types";
import { AutoNextBar } from "../ui/QuestionTimer";
import { CenterMessage, ConnectionPill, Loading } from "../ui/Status";
import type { Reaction } from "@/lib/reactions";
import { Ambient } from "../theme/Ambient";
import { Reactions } from "./Reactions";
import { FinaleStage } from "./FinaleStage";
import { IntroStage } from "./IntroStage";
import { LeaderboardStage } from "./LeaderboardStage";
import { LobbyStage } from "./LobbyStage";
import { QuestionStage } from "./QuestionStage";
import { RevealStage } from "./RevealStage";
import { ResultsStage } from "./ResultsStage";

const PRESENCE = { role: "screen" as const };

export function ScreenApp({ params, baseUrl }: { params: Promise<{ code: string }>; baseUrl: string }) {
  const code = use(params).code.toUpperCase();
  const load = useCallback(() => api.get<ScreenSnapshot>(gamePath(code, "screen")), [code]);
  const [floating, setFloating] = useState<(Reaction & { id: number })[]>([]);
  const onReaction = useCallback((r: Reaction) => {
    const id = Date.now() + Math.random();
    setFloating((list) => [...list.slice(-24), { ...r, id }]);
    window.setTimeout(() => setFloating((list) => list.filter((x) => x.id !== id)), 4200);
  }, []);
  const { data, error, connection, msInState } = useLiveGame({ load, ignoreKinds: ["content"], presence: PRESENCE, onReaction });
  const s = getStrings(data?.game);
  useTheme(data?.game.template, data?.game.locale);
  // The TV keeps the game on schedule: when a countdown ends, it asks the server to move on.
  useAutoTick(data?.game, data?.round?.seconds ?? 0, msInState);

  // Sounds: only when the host enabled them and after a tap on the TV.
  const [audioOn, setAudioOn] = useState(false);
  const soundsEnabled = !!data?.game.soundsEnabled;
  const sound = useCallback(
    (name: SoundName) => {
      if (soundsEnabled && audioReady()) play(name);
    },
    [soundsEnabled],
  );
  useEffect(() => {
    if (!soundsEnabled) return;
    const onTap = () => void unlockAudio().then(setAudioOn);
    window.addEventListener("pointerdown", onTap);
    window.addEventListener("keydown", onTap);
    return () => {
      window.removeEventListener("pointerdown", onTap);
      window.removeEventListener("keydown", onTap);
    };
  }, [soundsEnabled]);

  // A soft whoosh on every scene change.
  const sceneKey = data ? `${data.game.state}:${data.game.currentIndex}` : "";
  const lastScene = useRef("");
  useEffect(() => {
    if (!sceneKey) return;
    if (lastScene.current && lastScene.current !== sceneKey && !sceneKey.startsWith("REVEAL") && !sceneKey.startsWith("FINISHED")) {
      sound("whoosh");
    }
    lastScene.current = sceneKey;
  }, [sceneKey, sound]);

  if (error?.code === "game_not_found") return <CenterMessage icon="🔍" title={s.invalidCodeTitle} body={s.invalidCodeBody} />;
  if (!data) return <Loading label={s.loading} />;

  const { game } = data;
  const joinUrl = `${(baseUrl || window.location.origin).replace(/\/$/, "")}/join/${game.code}`;

  let stage: React.ReactNode;
  switch (game.state) {
    case "LOBBY":
      stage = <LobbyStage snap={data} s={s} joinUrl={joinUrl} />;
      break;
    case "INTRO":
      stage = <IntroStage snap={data} s={s} />;
      break;
    case "QUESTION_OPEN":
    case "QUESTION_CLOSED":
    case "WAITING_FOR_BIRTHDAY":
      stage = <QuestionStage snap={data} s={s} msInState={msInState} sound={sound} />;
      break;
    case "REVEAL":
      stage = <RevealStage snap={data} s={s} msInState={msInState} sound={sound} />;
      break;
    case "RESULTS":
      stage = <ResultsStage snap={data} s={s} msInState={msInState} />;
      break;
    case "LEADERBOARD":
      stage = <LeaderboardStage snap={data} s={s} msInState={msInState} sound={sound} />;
      break;
    case "FINISHED":
      stage = <FinaleStage snap={data} s={s} msInState={msInState} sound={sound} />;
      break;
  }

  // Question / reveal / results of the same round share one scene key so the
  // transition between them is a crossfade, not a full slide.
  const key = game.state === "LOBBY" || game.state === "INTRO" || game.state === "LEADERBOARD" || game.state === "FINISHED"
    ? game.state
    : `${game.state === "QUESTION_OPEN" || game.state === "QUESTION_CLOSED" || game.state === "WAITING_FOR_BIRTHDAY" ? "Q" : game.state}-${game.currentIndex}`;

  return (
    <main className="stage-bg relative isolate h-dvh w-full overflow-hidden">
      <ConnectionPill state={connection} label={s.reconnecting} />
      <Ambient id={game.template} level={game.state === "LOBBY" || game.state === "INTRO" || game.state === "FINISHED" ? "full" : "calm"} />
      <AnimatePresence mode="wait">
        <motion.div key={key} className="absolute inset-0" {...sceneMotion(game.template)}>
          {stage}
        </motion.div>
      </AnimatePresence>

      <Reactions list={floating} />

      {/* Autopilot: a thin bar fills until the game moves on by itself. */}
      {game.autoAdvance && (game.state === "INTRO" || game.state === "RESULTS" || game.state === "LEADERBOARD") && (
        <AutoNextBar
          key={game.stateChangedAt}
          dueMs={dueAtMs({ state: game.state, seconds: 0, autoAdvance: true }) ?? 1}
          msInState={msInState}
          stamp={game.stateChangedAt}
          label={s.autoNext}
        />
      )}

      {soundsEnabled && !audioOn && (
        <button
          type="button"
          onClick={() => void unlockAudio().then(setAudioOn)}
          className="absolute bottom-[2.5vh] right-[2vw] rounded-full border border-ink-600 bg-ink-850/90 px-5 py-3 text-lg text-mute hover:text-cream"
        >
          {s.scrSoundOn}
        </button>
      )}
    </main>
  );
}

/** Each theme changes scenes its own way: pop, float, dissolve, zoom… */
function sceneMotion(id: TemplateId) {
  const ease = [0.2, 0.8, 0.2, 1] as const;
  switch (id) {
    case "wedding":
    case "anniversary":
      // a slow, soft dissolve
      return {
        initial: { opacity: 0, filter: "blur(10px)" },
        animate: { opacity: 1, filter: "blur(0px)" },
        exit: { opacity: 0, filter: "blur(10px)" },
        transition: { duration: 0.8, ease },
      };
    case "mitzvah":
      return {
        initial: { opacity: 0, scale: 1.06 },
        animate: { opacity: 1, scale: 1 },
        exit: { opacity: 0, scale: 0.97 },
        transition: { duration: 0.6, ease },
      };
    case "baby_shower":
      // drifts up like a bubble
      return {
        initial: { opacity: 0, y: 40 },
        animate: { opacity: 1, y: 0 },
        exit: { opacity: 0, y: -40 },
        transition: { duration: 0.7, ease },
      };
    case "kids":
      // blasts off upward
      return {
        initial: { opacity: 0, y: "12vh", scale: 0.96 },
        animate: { opacity: 1, y: 0, scale: 1, transition: { type: "spring" as const, stiffness: 170, damping: 18 } },
        exit: { opacity: 0, y: "-14vh", transition: { duration: 0.35, ease: "easeIn" as const } },
      };
    case "hanukkah":
      // the scene lights up like a candle
      return {
        initial: { opacity: 0, scale: 0.97, filter: "brightness(1.7)" },
        animate: { opacity: 1, scale: 1, filter: "brightness(1)" },
        exit: { opacity: 0, filter: "brightness(1.4)" },
        transition: { duration: 0.6, ease },
      };
    case "party":
      // a hard zoom like a beat drop
      return {
        initial: { opacity: 0, scale: 1.18, filter: "brightness(2.2)" },
        animate: { opacity: 1, scale: 1, filter: "brightness(1)" },
        exit: { opacity: 0, scale: 0.9, filter: "brightness(0.4)" },
        transition: { duration: 0.4, ease },
      };
    default:
      // birthday, kid's birthday: a bouncy pop
      return {
        initial: { opacity: 0, scale: 0.9, rotate: -1.5 },
        animate: { opacity: 1, scale: 1, rotate: 0, transition: { type: "spring" as const, stiffness: 260, damping: 17 } },
        exit: { opacity: 0, scale: 1.04, transition: { duration: 0.25 } },
      };
  }
}
