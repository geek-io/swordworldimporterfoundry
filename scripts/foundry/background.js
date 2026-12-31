/** Background workers, for pages where something stands in their way: a content network, a proxy, a policy, or another module. */

const within = (promise, ms, what) => { let timer; return Promise.race([promise, new Promise((ok, no) => { timer = setTimeout(() => no(new Error(`${what} took too long`)), ms); })]).finally(() => clearTimeout(timer)); };
export { within };

/** The same script behind an address of this page: a browser does not start a worker straight from another site. */
export function wrapped(url, module) {
  const blob = new Blob([module ? `await import(${JSON.stringify(url)});` : `importScripts(${JSON.stringify(url)});`], { type: "text/javascript" });
  return URL.createObjectURL(blob);
}

/** A running module worker that has said its first word, or null when the browser does not start one. */
export async function moduleWorker(url, wait = 20000) {
  for (const make of [() => url, () => wrapped(url, true)]) {
    let worker = null;
    const at = make();
    try {
      worker = new Worker(at, { type: "module" });
      await within(new Promise((ok, no) => { worker.onmessage = ok; worker.onerror = (e) => no(new Error(e.message || "worker did not start")); }), wait, "Starting a worker");
      worker.onmessage = worker.onerror = null;
      return worker;
    } catch (err) { worker?.terminate(); console.warn("Sword World Importer | no background worker from", at.slice(0, 120), err); }
    finally { if (at !== url) URL.revokeObjectURL(at); }
  }
  return null;
}

/**
 * Some modules and libraries add functions to every list or object in a way that shows up when one is walked through. PDF.js
 * refuses to work on such a page. The additions keep working, they are only no longer listed. Returns the names found.
 */
export function hideAdditions(protos = [Array.prototype, Object.prototype]) {
  const found = [];
  for (const proto of protos) for (const name of Object.keys(proto)) {
    try { Object.defineProperty(proto, name, { enumerable: false }); found.push(name); }
    catch (err) { console.warn(`Sword World Importer | "${name}" cannot be hidden`, err); }
  }
  if (found.length) console.warn(`Sword World Importer | another module or script added ${found.map((n) => `"${n}"`).join(", ")} to every list or object on this page. Hidden from listings so that PDFs can be read.`);
  return found;
}
