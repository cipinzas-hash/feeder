// Almacén IndexedDB de Angst (dic-2026).
//
// Por qué existe: localStorage tiene un tope de ~5 MB por origen y `pokeInventario` (2,5 MB y creciendo) vivía dentro del blob
// "angst-v12", que se reescribe ENTERO en cada marca. Al llegar al tope el setItem fallaba y la marca "conseguida" solo quedaba en
// memoria: al recargar se perdía (síntoma real: marcas de YGO y PKM que no se mantuvieron). IndexedDB no tiene ese límite práctico
// y guarda el array tal cual (structured clone, sin JSON.stringify de 2,5 MB por cada toque).
//
// Contrato: idbGet devuelve el valor o null; idbSet resuelve true SOLO cuando la transacción se confirmó (oncomplete) y
// rechaza si falla. Quien llama decide qué hacer con el fallo (App.jsx cae de vuelta a angst-v12 y avisa).
const DB_NOMBRE = "AngstIDB";
const STORE = "kv";
let dbPromesa = null;

function abrir() {
  if (dbPromesa) return dbPromesa;
  dbPromesa = new Promise((res, rej) => {
    try {
      if (typeof indexedDB === "undefined") return rej(new Error("este navegador no tiene IndexedDB"));
      const r = indexedDB.open(DB_NOMBRE, 1);
      r.onupgradeneeded = () => { if (!r.result.objectStoreNames.contains(STORE)) r.result.createObjectStore(STORE); };
      r.onsuccess = () => {
        const db = r.result;
        db.onversionchange = () => { try { db.close(); } catch (e) {} dbPromesa = null; };
        res(db);
      };
      r.onerror = () => rej(r.error || new Error("no se pudo abrir IndexedDB"));
      r.onblocked = () => rej(new Error("IndexedDB bloqueada por otra pestaña"));
    } catch (e) { rej(e); }
  }).catch(e => { dbPromesa = null; throw e; });   // un fallo no queda cacheado: el próximo intento reabre
  return dbPromesa;
}

export async function idbGet(clave) {
  const db = await abrir();
  return new Promise((res, rej) => {
    const tx = db.transaction(STORE, "readonly");
    const rq = tx.objectStore(STORE).get(clave);
    rq.onsuccess = () => res(rq.result === undefined ? null : rq.result);
    rq.onerror = () => rej(rq.error);
    tx.onabort = () => rej(tx.error || new Error("lectura abortada"));
  });
}

export async function idbSet(clave, valor) {
  const db = await abrir();
  return new Promise((res, rej) => {
    const tx = db.transaction(STORE, "readwrite");
    tx.objectStore(STORE).put(valor, clave);
    tx.oncomplete = () => res(true);
    tx.onerror = () => rej(tx.error || new Error("escritura fallida"));
    tx.onabort = () => rej(tx.error || new Error("escritura abortada (¿sin espacio?)"));
  });
}

// Pide al navegador que NO desaloje los datos de Angst bajo presión de espacio. Mejor esfuerzo: puede responder que no.
export async function pedirPersistencia() {
  try {
    if (navigator.storage?.persisted && await navigator.storage.persisted()) return true;
    return navigator.storage?.persist ? await navigator.storage.persist() : false;
  } catch (e) { return false; }
}
