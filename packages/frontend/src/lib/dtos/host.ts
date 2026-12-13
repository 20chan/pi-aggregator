export interface HostSummary {
  id: string;
  name: string;
  lastSeenAt: string | null;
  revokedAt: string | null;
  createdAt: string;
  online: boolean;
  /** A `pi-agg host` daemon is connected: sessions can be started from the web. */
  daemon: boolean;
}

export interface PairingCode {
  code: string;
  expiresAt: string;
}
