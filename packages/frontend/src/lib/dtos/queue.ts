export interface QueueItem {
  id: string;
  text: string;
  /** Uploaded images to send with the prompt. */
  artifactIds: string[];
  createdAt: string;
}
