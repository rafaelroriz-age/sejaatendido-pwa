import '@testing-library/jest-dom/vitest';

// Node >= 25 expõe um `localStorage`/`sessionStorage` global próprio que, sem a flag
// `--localstorage-file`, não é um Storage funcional e sobrepõe o do jsdom. Nesses casos,
// instala um Storage em memória para os testes se comportarem igual ao navegador.
function createMemoryStorage(): Storage {
  const data = new Map<string, string>();
  return {
    get length() {
      return data.size;
    },
    clear: () => data.clear(),
    getItem: (key: string) => (data.has(key) ? (data.get(key) as string) : null),
    key: (index: number) => Array.from(data.keys())[index] ?? null,
    removeItem: (key: string) => {
      data.delete(key);
    },
    setItem: (key: string, value: string) => {
      data.set(key, String(value));
    },
  };
}

for (const name of ['localStorage', 'sessionStorage'] as const) {
  let current: Storage | undefined;
  try {
    current = (globalThis as Record<string, unknown>)[name] as Storage | undefined;
  } catch {
    current = undefined;
  }
  if (typeof current?.setItem !== 'function') {
    const storage = createMemoryStorage();
    Object.defineProperty(globalThis, name, { value: storage, configurable: true, writable: true });
    if (typeof window !== 'undefined' && window !== globalThis) {
      Object.defineProperty(window, name, { value: storage, configurable: true, writable: true });
    }
  }
}
