import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import { RECIPE_NAMES } from "../studio/recipes.js";
import { packageFile, SKILL, STAGES } from "./resources.js";

/** The skill's text without its front matter, followed by the guides for the stages a prompt covers. */
async function guidance(stages: (keyof typeof STAGES)[]) {
  const skill = (await packageFile(SKILL)).replace(/^---\n[\s\S]*?\n---\n+/, "");
  const guides = await Promise.all(stages.map((stage) => packageFile(STAGES[stage])));
  return [skill, ...guides].join("\n\n");
}

const detail = z
  .enum(["quick", "full"])
  .optional()
  .describe(
    "Full guidance by default. Quick gives a short walkthrough checklist or the guarded settings workflow.",
  );

const userMessage = (text: string) => ({
  messages: [{ role: "user" as const, content: { type: "text" as const, text } }],
});

export function register(server: McpServer) {
  server.registerPrompt(
    "screenstudio_demo",
    {
      description: "Record a new video in Screen Studio, then edit and export it.",
      argsSchema: { goal: z.string(), target: z.string().optional(), detail },
    },
    async ({ goal, target, detail }) => {
      if (detail === "quick")
        return userMessage(
          `Record this walkthrough: ${goal}\nTarget: ${target ?? "identify the requested app"}\nSelect the exact source with screenstudio_sources. Rehearse before recording and keep private content out of the take. Finish using expectedRecordingPath from screenstudio_record_state. After a timeout, inspect recording state before retrying. Use the resulting project path for editing and export, then verify the delivered file. Read the stage guides if available, or request detail: full for the complete workflow.`,
        );
      const text = await guidance(["record", "edit", "deliver"]);
      return userMessage(
        `Make this walkthrough: ${goal}\nTarget: ${target ?? "identify the requested app"}\n\n${text}\nRead the craft, pacing and narration resources before editing; read browser-demos before recording a website.`,
      );
    },
  );

  server.registerPrompt(
    "screenstudio_edit",
    {
      description: "Edit a video already in Screen Studio, following the user's direction.",
      argsSchema: { projectPath: z.string(), direction: z.string().optional(), detail },
    },
    async ({ projectPath, direction, detail }) => {
      if (detail === "quick")
        return userMessage(
          `Edit only ${projectPath}.${direction ? ` Direction: ${direction}` : ""} For a settings change, call screenstudio_editor_snapshot with projectPath set to ${projectPath}, detail: revision and settings set to the dotted keys needed (for example styles.background.color or output.aspectRatio). If the key or edit is unclear, inspect full state or ask. Use screenstudio_editor_mutate with that same projectPath, the returned V3 revisionFingerprint as expectedFingerprint, a new UUID as mutationId, and one config op with a changes object keyed by the dotted setting. After a lost response call screenstudio_editor_receipt with that same ID. On partial, inspect live state before continuing. For an unknown save, poll screenstudio_editor_save_observation with saveId; a fulfilled save needs no retry and an unresolved outcome blocks replay. Check the affected preview. For timeline work, request detail: full.`,
        );
      const text = await guidance(["edit"]);
      return userMessage(
        `Edit ${projectPath}.${direction ? ` Direction: ${direction}` : ""}\n\n${text}\nRead the craft, pacing and narration resources before editing. Optional recipe presets (none is applied unless named): ${RECIPE_NAMES.join(", ")}.`,
      );
    },
  );
}
