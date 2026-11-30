/** Why the app must stay open when its server exits, or null when it can quit. */
export function quitBlocker(app: {
  recording: unknown;
  exports: number;
  unsavedProjects: string[];
}): string | null {
  if (app.recording) return "a recording is active";
  if (app.exports > 0) return `${app.exports} export(s) still rendering`;
  if (app.unsavedProjects.length > 0) return `unsaved edits in ${app.unsavedProjects.join(", ")}`;
  return null;
}
