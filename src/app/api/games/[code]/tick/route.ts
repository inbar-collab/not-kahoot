import { runAutopilot } from "@/server/control";
import { handle, ok } from "@/server/http";
import { loadGame } from "@/server/load";

// "A countdown just ended, please check." Called by the TV (and, as a
// backup, the admin, the star and the guests). Needs no token: it only ever
// takes a step that the autopilot rules say is due right now.
export async function POST(_req: Request, ctx: { params: Promise<{ code: string }> }) {
  return handle(async () => {
    const { code } = await ctx.params;
    const game = await loadGame(code);
    return ok({ changed: await runAutopilot(game.id) });
  });
}
