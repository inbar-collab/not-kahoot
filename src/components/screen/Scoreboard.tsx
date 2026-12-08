"use client";
import { motion } from "motion/react";
import type { Strings } from "@/lib/strings";
import type { Standing, TemplateId } from "@/lib/types";
import { Dreidel } from "../theme/Ambient";
import { Avatar } from "../ui/Avatar";

const MEDALS = ["🥇", "🥈", "🥉"];
const LETTERS = ["נ", "ג", "ה", "פ"];

/**
 * The scoreboard after every question: 1st, 2nd and 3rd big with medals,
 * then the next few, each with what they earned this round. At Hanukkah a
 * dreidel spins on top and lands on a letter with a cheeky line.
 */
export function Scoreboard({
  standings,
  s,
  template,
  seed,
  animate,
}: {
  standings: Standing[];
  s: Strings;
  template: TemplateId;
  /** Picks the dreidel's letter: the same on every screen and refresh. */
  seed: number;
  animate: boolean;
}) {
  const top = standings.slice(0, 3);
  const next = standings.slice(3, 8);
  const rest = standings.length - top.length - next.length;
  const letter = LETTERS[(seed * 7 + 3) % LETTERS.length];
  return (
    <div className="card flex min-h-0 flex-col gap-[1.2vh] overflow-hidden rounded-[2.6vh] px-[1.6vw] py-[1.8vh]">
      <div className="flex items-center justify-between gap-[1vw]">
        <p className="hero-title text-[min(4vh,3vw)] leading-none">{s.scrScoreboard}</p>
        {template === "hanukkah" && <SpinningDreidel letter={letter} animate={animate} />}
      </div>
      {template === "hanukkah" && (
        <motion.p
          initial={animate ? { opacity: 0, y: 8 } : false}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: animate ? 2.4 : 0 }}
          className="-mt-[0.4vh] text-[min(2.3vh,1.8vw)] font-bold text-gold-soft"
        >
          {s.dreidelLines[letter]}
        </motion.p>
      )}
      <ol className="flex flex-col gap-[0.9vh]">
        {top.map((st, i) => (
          <motion.li
            key={st.player.id}
            initial={animate ? { opacity: 0, x: 30 } : false}
            animate={{ opacity: 1, x: 0 }}
            transition={{ delay: animate ? 0.3 + i * 0.15 : 0, type: "spring", stiffness: 260, damping: 20 }}
            className={`flex items-center gap-[0.9vw] rounded-[1.8vh] px-[0.8vw] py-[0.7vh] ${st.rank === 1 ? "bg-gold/18" : "bg-ink-800/50"}`}
          >
            <span className="w-[3.2vw] text-center text-[min(4.4vh,3.2vw)] leading-none">{MEDALS[st.rank - 1] ?? st.rank}</span>
            <Avatar player={st.player} size={56} className="!h-[6vh] !w-[6vh] shrink-0" />
            <bdi className="min-w-0 flex-1 truncate font-display text-[min(3.4vh,2.5vw)] font-bold">{st.player.name}</bdi>
            <Gained n={st.score - st.previousScore} />
            <span className="font-display text-[min(3.8vh,2.8vw)] font-black tabular-nums">{st.score.toLocaleString()}</span>
          </motion.li>
        ))}
      </ol>
      {next.length > 0 && (
        <ol className="flex flex-col gap-[0.5vh] border-t border-cream/10 pt-[0.9vh]">
          {next.map((st, i) => (
            <motion.li
              key={st.player.id}
              initial={animate ? { opacity: 0 } : false}
              animate={{ opacity: 1 }}
              transition={{ delay: animate ? 0.8 + i * 0.08 : 0 }}
              className="flex items-center gap-[0.8vw] px-[0.8vw] text-[min(2.4vh,1.8vw)]"
            >
              <span className="w-[3.2vw] text-center font-display font-black text-mute">{st.rank}</span>
              <Avatar player={st.player} size={32} className="!h-[3.4vh] !w-[3.4vh] shrink-0" />
              <bdi className="min-w-0 flex-1 truncate font-bold">{st.player.name}</bdi>
              <Gained n={st.score - st.previousScore} small />
              <span className="font-display font-black tabular-nums">{st.score.toLocaleString()}</span>
            </motion.li>
          ))}
          {rest > 0 && <li className="px-[0.8vw] text-[min(2vh,1.6vw)] text-mute">{s.scrMore(rest)}</li>}
        </ol>
      )}
    </div>
  );
}

function Gained({ n, small = false }: { n: number; small?: boolean }) {
  if (n <= 0) return null;
  return (
    <span className={`rounded-full bg-[#16a34a] px-[0.6vw] font-black text-white tabular-nums ${small ? "text-[min(1.8vh,1.4vw)]" : "py-[0.2vh] text-[min(2.2vh,1.7vw)]"}`}>
      +{n.toLocaleString()}
    </span>
  );
}

/** A dreidel that spins, wobbles and lands on its letter. */
function SpinningDreidel({ letter, animate }: { letter: string; animate: boolean }) {
  return (
    <motion.div
      className="h-[8vh] w-[5.4vh] shrink-0"
      initial={animate ? { rotate: -30, y: -20 } : false}
      animate={{ rotate: [-30, 18, -14, 10, -6, 22], y: 0 }}
      transition={{ duration: animate ? 2.4 : 0, ease: "easeOut" }}
      style={{ transformOrigin: "50% 95%" }}
    >
      <motion.div
        className="h-full w-full"
        initial={animate ? { scaleX: 1 } : false}
        animate={animate ? { scaleX: [1, -1, 1, -1, 1, -1, 1, -1, 1] } : { scaleX: 1 }}
        transition={{ duration: 2.2, ease: "easeOut" }}
      >
        <Dreidel i={1} letter={letter} />
      </motion.div>
    </motion.div>
  );
}
