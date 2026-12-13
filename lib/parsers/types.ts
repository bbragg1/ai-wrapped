export type Provider = "chatgpt" | "claude";

export const PROVIDER_LABEL: Record<Provider, string> = {
  chatgpt: "ChatGPT",
  claude: "Claude",
};

export interface NormalizedMessage {
  role: "user" | "assistant";
  text: string;
  /** Unix epoch milliseconds. */
  ts: number;
  model?: string;
  attachments: number;
}

export interface NormalizedConversation {
  id: string;
  title: string;
  provider: Provider;
  /** Unix epoch milliseconds. */
  createdAt: number;
  messages: NormalizedMessage[];
  /** Branches abandoned via regenerate or edit (ChatGPT only). */
  branches: number;
}

export class ExportFormatError extends Error {}
