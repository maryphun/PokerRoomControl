export type LedgerRepository<Ledger, Command> = {
  read: () => Promise<Ledger>;
  write: (command: Command) => Promise<Ledger>;
};

export function createBrowserLedger<Ledger, Command>(
  storageName: string,
  initial: (now: string) => Ledger,
  apply: (ledger: Ledger, command: Command, now: string) => Ledger,
  { persistInitial = false, migrate }: { persistInitial?: boolean; migrate?: (stored: Ledger) => Ledger } = {},
): LedgerRepository<Ledger, Command> {
  const storeName = 'ledger';
  const recordKey = 'shop';
  let database: Promise<IDBDatabase> | undefined;

  function openDatabase() {
    database ??= new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open(storageName, 1);
      request.onupgradeneeded = () => request.result.createObjectStore(storeName);
      request.onsuccess = () => {
        const connection = request.result;
        connection.onversionchange = () => {
          connection.close();
          database = undefined;
        };
        connection.onclose = () => { database = undefined; };
        resolve(connection);
      };
      request.onerror = () => reject(request.error);
    }).catch((error: unknown) => {
      database = undefined;
      throw error;
    });
    return database;
  }

  async function access(command?: Command) {
    const connection = await openDatabase();
    const writing = command !== undefined;
    return new Promise<Ledger>((resolve, reject) => {
      const transaction = connection.transaction(storeName, writing || persistInitial || migrate ? 'readwrite' : 'readonly');
      const store = transaction.objectStore(storeName);
      const request = store.get(recordKey);
      let result: Ledger;
      transaction.oncomplete = () => resolve(result);
      transaction.onabort = () => reject(transaction.error);
      request.onsuccess = () => {
        const stored: Ledger | undefined = request.result;
        const now = new Date().toISOString();
        try {
          const ledger = stored === undefined ? initial(now) : (migrate?.(stored) ?? stored);
          result = writing ? apply(ledger, command, now) : ledger;
          const changedOnRead = stored === undefined ? persistInitial : ledger !== stored;
          if (writing || changedOnRead) store.put(result, recordKey);
        } catch (error) {
          reject(error);
          transaction.abort();
        }
      };
    });
  }

  return { read: () => access(), write: (command) => access(command) };
}
