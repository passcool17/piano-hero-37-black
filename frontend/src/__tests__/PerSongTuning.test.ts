import { beforeEach, describe, expect, it, vi } from "vitest";
import type { MusicDocument } from "@bach-to-basics/shared";

const fs = await import(/* @vite-ignore */ "node:fs" + "");
const pathMod = await import(/* @vite-ignore */ "node:path" + "");
const urlMod = await import(/* @vite-ignore */ "node:url" + "");
const here = pathMod.dirname(urlMod.fileURLToPath(import.meta.url));

const mem = new Map<string, string>([["ph37b-lang", "en"]]);
const g = globalThis as unknown as Record<string, unknown>;
g.localStorage = {
  getItem: (k: string) => mem.get(k) ?? null,
  setItem: (k: string, v: string) => void mem.set(k, String(v)),
  removeItem: (k: string) => void mem.delete(k),
};
g.window = globalThis;
if (typeof g.dispatchEvent !== "function") {
  const target = new EventTarget();
  g.addEventListener = target.addEventListener.bind(target);
  g.removeEventListener = target.removeEventListener.bind(target);
  g.dispatchEvent = target.dispatchEvent.bind(target);
}

const stores = new Map<string, Map<string, unknown>>(
  ["library", "songs", "session"].map((s) => [s, new Map()])
);
function req<T>(result: T) {
  const r: { result: T; onsuccess?: () => void } = { result };
  queueMicrotask(() => r.onsuccess?.());
  return r;
}
g.indexedDB = {
  open() {
    return req({
      close() {},
      transaction() {
        const tx: Record<string, unknown> = {
          objectStore(name: string) {
            const m = stores.get(name)!;
            return {
              get: (k: string) => req(structuredClone(m.get(k))),
              getAll: () => req(structuredClone([...m.values()])),
              put: (v: unknown, k: string) => {
                m.set(k, structuredClone(v));
                return req(k);
              },
              delete: (k: string) => {
                m.delete(k);
                return req(undefined);
              },
            };
          },
        };
        setTimeout(() => (tx.oncomplete as (() => void) | undefined)?.(), 0);
        return tx;
      },
    });
  },
};

let workerHandler: ((e: { data: unknown }) => void) | undefined;
let workerOutput: (data: unknown) => void = () => {};
Object.defineProperty(globalThis, "onmessage", {
  configurable: true,
  set(fn) {
    workerHandler = fn;
  },
  get() {
    return workerHandler;
  },
});
g.self = globalThis;
await import("../workers/midi.worker");
g.postMessage = (data: unknown) => workerOutput(data);

class FakeWorker {
  onmessage: ((e: { data: unknown }) => void) | null = null;
  onerror: unknown = null;
  postMessage(data: unknown) {
    const value = structuredClone(data);
    setTimeout(() => {
      workerOutput = (out) => this.onmessage?.({ data: structuredClone(out) });
      workerHandler?.({ data: value });
    }, 0);
  }
  terminate() {}
}
g.Worker = FakeWorker;

const overrides = new Map<string, Uint8Array>();
const offline = false;
g.fetch = async (input: string) => {
  if (offline) throw new Error("offline");
  const url = String(input);
  const at = url.indexOf("songs/");
  if (at < 0) return new Response("", { status: 404 });
  const name = decodeURIComponent(url.slice(at).split("?")[0]);
  const data =
    overrides.get(name) ??
    (fs.existsSync(pathMod.join(here, "../../public", name))
      ? new Uint8Array(fs.readFileSync(pathMod.join(here, "../../public", name)))
      : null);
  if (!data) return new Response("", { status: 404 });
  return new Response(new Uint8Array(data), { status: 200 });
};

const store = await import("../store/useAppStore");
const { useAppStore, restoreLastDocument } = store;
const lib = await import("../store/library");
const { syncEngine } = await import("../engine/SyncEngine");
const { openBuiltinSong } = await import("../songs/builtinSongs");
const { BUILTIN_SONGS } = await import("../songs/builtinSongs");

const calls: { player: string; note: number; detune?: number }[] = [];
function fakePlayer(player: string) {
  return {
    ready: Promise.resolve(),
    start(opts: { note: number; detune?: number }) {
      calls.push({ player, note: opts.note, detune: opts.detune });
    },
    stop() {},
  };
}
Object.assign(syncEngine.audio, {
  player: fakePlayer("keyboard"),
  songPlayer: fakePlayer("song"),
  _loaded: true,
});

// Tone's transport isn't available in every Node test run; stop only the audio.
vi.spyOn(syncEngine, "stop").mockImplementation(() => syncEngine.audio.stopAll());

const byOrder = (n: number) => BUILTIN_SONGS.find((s) => s.order === n)!;
const pause = (ms: number) => new Promise((r) => setTimeout(r, ms));
const tuned = [51, 52, 53, 54, 55, 56, 58];

function expectSound(hz: 432 | 440) {
  calls.length = 0;
  const doc = useAppStore.getState().document!;
  expect(doc).toBeTruthy();
  const note = doc.notes[0];
  syncEngine.audio.playMidi(note.midi);
  syncEngine.audio.playNote(note);
  expect(calls.map((c) => c.player)).toEqual(["keyboard", "song"]);
  for (const c of calls) {
    expect(c.note).toBe(note.midi);
    expect(c.detune).toBeCloseTo(hz === 440 ? 0 : -31.7666536, 4);
    const a4 = 440 * 2 ** ((c.detune ?? 0) / 1200);
    expect(a4).toBeCloseTo(hz, 4);
  }
}

beforeEach(() => {
  useAppStore.setState({ document: null, library: [], notice: null });
  for (const m of stores.values()) m.clear();
});

describe("tuning per song", () => {
  it("plays #51-56 and #58 at A=440 and all other songs at A=432, switching without stale tuning", async () => {
    for (const n of [
      ...tuned.slice(0, 6),
      57,
      58,
      50,
      ...BUILTIN_SONGS.map((s) => s.order).filter((n) => n < 50),
    ]) {
      await openBuiltinSong(byOrder(n));
      const want = tuned.includes(n) ? 440 : 432;
      expect({ n, doc: useAppStore.getState().document?.builtin?.id }).toEqual({
        n,
        doc: byOrder(n).id,
      });
      try {
        expectSound(want);
      } catch (err) {
        throw new Error("Song #" + n + " should play at " + want + " Hz", { cause: err });
      }
    }
    for (const n of [58, 57, 51, 50]) {
      await openBuiltinSong(byOrder(n));
      expectSound(tuned.includes(n) ? 440 : 432);
    }

    const buffer = fs.readFileSync(pathMod.join(here, "../../public", byOrder(57).file));
    const bytes = buffer.buffer.slice(buffer.byteOffset, buffer.byteOffset + buffer.byteLength);
    await useAppStore.getState().loadMidiFile(new File([bytes], "My own import.mid"));
    expectSound(432);

    await openBuiltinSong(byOrder(58));
    expectSound(440);
    useAppStore.setState({ document: null });
    calls.length = 0;
    syncEngine.audio.playMidi(69);
    expect(calls[0].detune).toBeCloseTo(-31.7666536, 4);
  }, 60000);

  it("updates unmodified saved copies through the library versions and keeps edited copies", async () => {
    const { contentHash } = await import("../store/builtinLibrary");

    const saved = new Map<number, MusicDocument>();
    for (const n of [...tuned, 57, 50]) {
      await openBuiltinSong(byOrder(n));
      await pause(30);
      const doc = structuredClone(useAppStore.getState().document!);
      const s = byOrder(n);
      const midi = await (await fetch("/" + s.file)).arrayBuffer();
      const xml = await (await fetch("/" + s.sheet!)).text();
      // Format saved before per-song tuning existed
      doc.builtin = {
        id: s.id,
        version: contentHash(midi) + "-" + contentHash(xml),
        title: s.title,
      };
      delete (doc as MusicDocument & { tuningA?: number }).tuningA;
      const entry =
        (await lib.listSongs()).find((e) => e.id === doc.id) ??
        lib.entryFromDocument(doc, null, lib.DEFAULT_PRACTICE);
      await lib.saveSong(entry, doc);
      saved.set(n, doc);
    }

    const edited = structuredClone(saved.get(51)!);
    edited.notes[0] = { ...edited.notes[0], finger: 3 };
    edited.fingeringVersion = "manual";
    const editedEntry = (await lib.listSongs()).find((e) => e.id === edited.id)!;
    await lib.saveSong(editedEntry, edited);

    clearPending();
    useAppStore.setState({ document: null, library: [] });
    await lib.setLastSongId(saved.get(58)!.id);
    await restoreLastDocument();
    expect(useAppStore.getState().document?.id).toBe(saved.get(58)!.id);
    expectSound(440);

    for (const n of [...tuned, 57, 50]) {
      if (n === 51) continue;
      const before = saved.get(n)!;
      const after = (await lib.loadSong(before.id))!;
      expect(after).toBeTruthy();
      expect(after.title).toBe(before.title);
      if (tuned.includes(n)) expect(after.builtin?.version).not.toBe(before.builtin?.version);
      else expect(after.builtin?.version).toBe(before.builtin?.version);
      await useAppStore.getState().openSong(after.id);
      expectSound(tuned.includes(n) ? 440 : 432);
    }

    const kept = (await lib.loadSong(edited.id))!;
    expect(kept.title).toContain("(old version)");
    expect(kept.notes).toEqual(edited.notes);
    expect(kept.builtin?.archived).toBe(true);
    await useAppStore.getState().openSong(kept.id);
    expectSound(432);

    await openBuiltinSong(byOrder(51));
    expectSound(440);
    clearPending();
  }, 30000);

  it("keeps the notes and keys unchanged", async () => {
    for (const n of [51, 52, 53, 54, 55, 56, 58]) {
      const s = byOrder(n);
      const xml = String(fs.readFileSync(pathMod.join(here, "../../public", s.sheet!), "utf8"));
      expect(xml).toMatch(
        n === 58
          ? /<fifths>1<\/fifths>\s*<mode>minor<\/mode>/
          : /<fifths>2<\/fifths>\s*<mode>minor<\/mode>/
      );
    }
  });
});

function clearPending() {
  useAppStore.setState({ document: null });
}
