export interface Me {
  id: string;
  name: string;
  email: string;
  /** null = keep forever */
  retentionDays: number | null;
}
