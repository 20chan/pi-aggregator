export interface Me {
  id: string;
  name: string;
  email: string;
  /** null = keep forever */
  retentionDays: number | null;
  /** Logs in with a username and password (can change it in settings). */
  password: boolean;
}

export interface AuthConfig {
  oidc: boolean;
  password: boolean;
  dev: boolean;
  /** Public origin from BASE_URL; null = use location.origin. */
  baseUrl: string | null;
}
