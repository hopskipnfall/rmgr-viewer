// Tauri builds both editions with Vite's production mode. Only the explicit
// dev edition should expose experimental desktop features.
export const devEdition = import.meta.env.RMGR_EDITION === "dev";
