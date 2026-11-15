export const PURPOSES = ["data_processing", "photos", "ai_assistant"] as const;
export type Purpose = (typeof PURPOSES)[number];
