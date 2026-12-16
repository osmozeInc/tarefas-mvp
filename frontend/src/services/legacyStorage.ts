const LEGACY_PREFIX = 'jarvis_';
const PREFIX = 'colabtask_';

/**
 * Renomeia as chaves do nome antigo do sistema (jarvis_*) para colabtask_*, preservando
 * cache e tema de quem já usava o app. Se a chave nova já existe, ela prevalece.
 */
export function migrateLegacyStorage() {
  try {
    const legacyKeys = Object.keys(localStorage).filter((key) => key.startsWith(LEGACY_PREFIX));

    for (const legacyKey of legacyKeys) {
      const key = PREFIX + legacyKey.slice(LEGACY_PREFIX.length);
      const value = localStorage.getItem(legacyKey);
      // Remove antes de gravar: com o armazenamento quase cheio, as duas cópias não caberiam
      localStorage.removeItem(legacyKey);
      if (value !== null && localStorage.getItem(key) === null) {
        localStorage.setItem(key, value);
      }
    }
  } catch {
    // Sem acesso ao armazenamento: o cache é refeito e o tema vem da conta
  }
}
