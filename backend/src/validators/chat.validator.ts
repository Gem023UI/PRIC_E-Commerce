import { z } from "zod";

/* eslint-disable no-control-regex */
const clean = (s: string) =>
  s.normalize("NFKC").replace(/[\u0000-\u001F\u007F<>]/g, " ").replace(/\s+/g, " ").trim();
/* eslint-enable no-control-regex */

export const chatMessageSchema = z.object({
  text: z
    .string({ error: "Type a message first." })
    .max(1000, "Keep it under 300 characters.")
    .transform(clean)
    .pipe(z.string().min(1, "Type a message first.").max(300, "Keep it under 300 characters.")),
});
export type ChatMessageBody = z.output<typeof chatMessageSchema>;