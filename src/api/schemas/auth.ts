// Auth schemas aligned with Go docs/openapi.yaml.
export interface AuthSchemas {
  AuthProfile: { playerId: number; name: string; hasPassword: boolean };
  RobotIdentityView: {
    bid: string;
    account: { status: 'registered'; playerId: number } | { status: 'unregistered'; playerId: null };
  };
  RobotPassword: { updated: true; playerId: number; bid: string; minLength: number };
  Tokens: { accessToken: string; refreshToken: string; expiresAt: string; sessionId: string };
}
