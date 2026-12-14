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

export interface ExportDownload {
  filename: string;
  url: string;
}

/** The dropped file is an export manifest: it lists download links rather than containing chats. */
export class ExportManifestError extends ExportFormatError {
  constructor(
    message: string,
    readonly downloads: ExportDownload[],
    readonly expiresAt?: number,
  ) {
    super(message);
  }
}
