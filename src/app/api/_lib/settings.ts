import { z } from "zod";

export const settingsFields = {
  format: z.enum(["round_robin", "swiss"]),
  swissRounds: z.number().int().min(1).max(127).nullable(),
  timeType: z.enum(["blitz", "rapid", "classical"]).nullable(),
  timeMinutes: z.number().int().min(1).max(600).nullable(),
  timeIncrement: z.number().int().min(0).max(300),
};

type SettingsShape = {
  format: "round_robin" | "swiss";
  swissRounds: number | null;
  timeType: string | null;
  timeMinutes: number | null;
};

/** Cross-field rules shared by the create and settings routes. */
export function checkSettings(settings: SettingsShape, ctx: z.RefinementCtx) {
  if (settings.format === "swiss" && settings.swissRounds === null) {
    ctx.addIssue({ code: "custom", message: "Choose the number of Swiss rounds." });
  }
  if ((settings.timeType === null) !== (settings.timeMinutes === null)) {
    ctx.addIssue({ code: "custom", message: "Choose both the time type and the minutes." });
  }
}
