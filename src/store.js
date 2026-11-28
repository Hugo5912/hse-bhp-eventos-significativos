// Guarda el último Excel cargado en IndexedDB (solo en este dispositivo).
const DB = 'hse-bhp';
const STORE = 'archivos';
const CLAVE = 'ultimo';

function abrir() {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB, 1);
    req.onupgradeneeded = () => req.result.createObjectStore(STORE);
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

function tx(modo, fn) {
  return abrir().then((db) => new Promise((resolve, reject) => {
    const t = db.transaction(STORE, modo);
    const req = fn(t.objectStore(STORE));
    t.oncomplete = () => { db.close(); resolve(req?.result); };
    t.onerror = () => { db.close(); reject(t.error); };
  }));
}

/** @param {{nombre:string, guardado:number, buffer:ArrayBuffer}} registro */
export const guardarArchivo = (registro) => tx('readwrite', (s) => s.put(registro, CLAVE));
export const leerArchivo = () => tx('readonly', (s) => s.get(CLAVE));
export const borrarArchivo = () => tx('readwrite', (s) => s.delete(CLAVE));

/** Pide al navegador que no borre los datos por falta de espacio. */
export function pedirPersistencia() {
  if (navigator.storage?.persist) navigator.storage.persist().catch(() => {});
}
