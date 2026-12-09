export class NotImplementedOnNodeError extends Error {
  constructor(target: string) {
    super(`${target} is not available on Node; tracked in security/native-tasks.md.`);
    this.name = 'NotImplementedOnNodeError';
  }
}

export interface CryptoKeyStore {
  generateKey(): Promise<void>;
  getKey(): Promise<string>;
  deleteKey(): Promise<void>;
}

export function createSecureStoreKeyStore(): CryptoKeyStore {
  return {
    generateKey: async () => {
      throw new NotImplementedOnNodeError(
        'Android Keystore / iOS Keychain key generation',
      );
    },
    getKey: async () => {
      throw new NotImplementedOnNodeError(
        'Android Keystore / iOS Keychain key retrieval',
      );
    },
    deleteKey: async () => {
      throw new NotImplementedOnNodeError(
        'Android Keystore / iOS Keychain key deletion',
      );
    },
  };
}
