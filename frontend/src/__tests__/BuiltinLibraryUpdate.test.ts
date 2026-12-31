import { Midi } from "@tonejs/midi";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { InkMark, MusicDocument } from "@bach-to-basics/shared";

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
let offline = false;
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
const { ALL_BUILTIN, openBuiltinSong } = await import("../songs/builtinSongs");
const { localizedSongTitle } = await import("../songs/songTitles");

vi.spyOn(syncEngine, "loadDocument").mockImplementation(async (doc: MusicDocument) => {
  const bus = (await import("../engine/EventBus")).default;
  bus.emit("document:loaded", { id: doc.id, title: doc.title, totalDuration: doc.totalDuration });
});

const IDS = [
  "shakira-cant-remember",
  "shakira-cant-remember-facile",
  "shakira-cant-remember-intermediaire",
];
const song = (id: string) => ALL_BUILTIN.find((s) => s.id === id)!;
const pause = (ms: number) => new Promise((r) => setTimeout(r, ms));

function oldBytes(id: string): ArrayBuffer {
  const b = fs.readFileSync(pathMod.join(here, "fixtures", id + "-a-minor.mid"));
  return b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength);
}

function parse(buffer: ArrayBuffer, id: string, title: string): MusicDocument {
  let doc: MusicDocument | undefined;
  workerOutput = (out) => {
    doc = (out as { doc: MusicDocument }).doc;
  };
  workerHandler?.({ data: { buffer: buffer.slice(0), id, title } });
  return doc!;
}

function currentMidi(id: string): number[] {
  const b = fs.readFileSync(pathMod.join(here, "../../public", song(id).file));
  return new Midi(b).tracks
    .flatMap((t) => t.notes)
    .map((n) => n.midi)
    .sort((a, b) => a - b);
}
function expectKey(
  doc: { musicXml: string | null; notes?: MusicDocument["notes"] } | import("../store/library").SongEntry,
  key: "A" | "B"
) {
  if ("musicXml" in doc) {
    expect(doc.musicXml).toContain(
      key === "A"
        ? "<key><fifths>0</fifths><mode>minor</mode></key>"
        : "<key><fifths>2</fifths><mode>minor</mode></key>"
    );
  } else {
    const saved = stores.get("songs")!.get(doc.id) as MusicDocument;
    expectKey(saved, key);
    const match = IDS.find(
      (id) =>
        currentMidi(id).join() ===
        saved.notes
          .map((n) => n.midi)
          .sort((a, b) => a - b)
          .join()
    );
    expect(match !== undefined).toBe(key === "B");
  }
}

const ink = [
  {
    id: "ink1",
    kind: "stroke",
    color: "black",
    points: [],
  },
] as unknown as InkMark[];

async function saveOld(id: string, opts: { edited?: boolean; title?: string } = {}) {
  const buffer = oldBytes(id);
  const doc = parse(buffer, "saved-" + id, opts.title ?? song(id).title);
  doc.midiBuffer = buffer;
  // The old sheet music was saved with the song.
  doc.musicXml = String(
    fs.readFileSync(pathMod.join(here, "fixtures", id + "-a-minor.musicxml"), "utf8")
  );
  if (opts.edited) {
    doc.annotations = ink;
    doc.notes[0] = { ...doc.notes[0], finger: 3 };
    doc.fingeringVersion = "manual";
  }
  const entry = lib.entryFromDocument(doc, null, {
    ...lib.DEFAULT_PRACTICE,
    tempoMultiplier: 0.75,
  });
  entry.favorite = true;
  await lib.saveSong(entry, doc);
  return doc;
}

async function saveCurrent(id: string) {
  await openBuiltinSong(song(id));
  await pause(650);
  const d = useAppStore.getState().document!;
  return (await lib.loadSong(d.id))!;
}

beforeEach(async () => {
  await pause(20);
  useAppStore.setState({ document: null, library: [], notice: null });
  for (const m of stores.values()) m.clear();
  overrides.clear();
  offline = false;
});

describe("saved copies of changed built-in songs", () => {
  it("restores the new B-minor versions of #51-53 without duplicate cards and keeps an edited copy", async () => {
    const easyOld = await saveOld(IDS[0]);
    const middleOld = await saveOld(IDS[1], {
      title: "Can't Remember to Forget You — Classique (Facile)",
    });
    const edited = await saveOld(IDS[2], { edited: true });
    expectKey(easyOld, "A");
    await lib.setLastSongId(easyOld.id);

    await restoreLastDocument();
    await pause(650);

    const restored = useAppStore.getState().document!;
    expect(restored.id).toBe(easyOld.id);
    expectKey(restored, "B");
    expectKey((await lib.loadSong(middleOld.id))!, "B");

    for (const id of IDS) {
      await openBuiltinSong(song(id));
      await pause(650);
      expectKey(useAppStore.getState().document!, "B");
    }

    const entries = await lib.listSongs();
    const titles = entries.map((e) => localizedSongTitle(e.title));
    expect(new Set(titles).size).toBe(titles.length);

    for (const id of IDS.slice(0, 2)) {
      const cards = entries.filter((e) => localizedSongTitle(e.title) === song(id).title);
      expect(cards).toHaveLength(1);
      expect(cards[0].id).toBe("saved-" + id);
      expectKey(cards[0], "B");
      expect(cards[0].favorite).toBe(true);
      expect(cards[0].practice.tempoMultiplier).toBe(0.75);
    }

    const kept = (await lib.loadSong(edited.id))!;
    expectKey(kept, "A");
    expect(kept.annotations).toEqual(ink);
    expect(kept.notes[0].finger).toBe(3);
    const keptCard = entries.find((e) => e.id === edited.id)!;
    expect(localizedSongTitle(keptCard.title)).toMatch(/old version|ancienne version/);
    expect(
      entries.filter(
        (e) =>
          localizedSongTitle(e.title) === song(IDS[2]).title &&
          (stores.get("songs")!.get(e.id) as MusicDocument).musicXml?.includes("<fifths>2</fifths>")
      )
    ).toHaveLength(1);
    expect(entries).toHaveLength(4);
  }, 20000);

  it("updates an old copy when it is opened from the picker before any restore", async () => {
    const old = await saveOld(IDS[0], {
      title: "Shakira ft. Rihanna — Can't Remember to Forget You",
    });
    await restoreLastDocument();
    // Put the old copy back to check the picker path on its own.
    useAppStore.setState({ document: null });
    await lib.saveSong(lib.entryFromDocument(old, null, lib.DEFAULT_PRACTICE), old);
    await useAppStore.getState().refreshLibrary();

    await openBuiltinSong(song(IDS[0]));
    await pause(650);
    const entries = await lib.listSongs();
    expect(entries).toHaveLength(1);
    expect(entries[0].id).toBe(old.id);
    expectKey(entries[0], "B");
    expectKey(useAppStore.getState().document!, "B");
  }, 20000);

  it("removes unmodified duplicates left by the earlier bug", async () => {
    await saveCurrent(IDS[0]);
    const old = await saveOld(IDS[0]);
    await lib.setLastSongId(old.id);
    useAppStore.setState({ document: null });
    await restoreLastDocument();
    await pause(100);
    const entries = await lib.listSongs();
    expect(entries).toHaveLength(1);
    expectKey(entries[0], "B");
    expect(entries[0].favorite).toBe(true);
    expect(useAppStore.getState().document!.id).toBe(entries[0].id);
    expect(await lib.getLastSongId()).toBe(entries[0].id);
  }, 20000);

  it("follows any later change of any built-in song, including its sheet music", async () => {
    const id = "auld-lang-syne";
    const first = await saveCurrent(id);
    const s = song(id);
    const xml = String(
      fs.readFileSync(pathMod.join(here, "../../public", s.sheet!), "utf8")
    ).replace("</score-partwise>", "<!-- revised --></score-partwise>");
    overrides.set(s.sheet!, new TextEncoder().encode(xml));
    overrides.set(s.file, new Uint8Array(oldBytes(IDS[1])));

    useAppStore.setState({ document: null });
    await restoreLastDocument();
    await pause(100);
    let saved = (await lib.loadSong(first.id))!;
    expect(saved.musicXml).toBe(xml);
    expect(saved.musicXml).toBe(xml);
    expect(saved.notes.map((n) => n.midi)).toEqual(
      parse(oldBytes(IDS[1]), "x", "x").notes.map((n) => n.midi)
    );
    expect(await lib.listSongs()).toHaveLength(1);

    // The user edits this version; the next change keeps it.
    const open = useAppStore.getState().document!;
    useAppStore.getState().setAnnotations(ink);
    await pause(650);
    expect(useAppStore.getState().document!.id).toBe(open.id);

    overrides.clear();
    useAppStore.setState({ document: null });
    await restoreLastDocument();
    await pause(100);
    saved = (await lib.loadSong(first.id))!;
    expect(saved.annotations).toEqual(ink);
    expect(saved.title).toContain("(old version)");
    const restored = useAppStore.getState().document!;
    expect(restored.id).not.toBe(first.id);
    expect(localizedSongTitle(restored.title)).toBe(s.title);
    expect(await lib.listSongs()).toHaveLength(2);

    // Another reload changes nothing.
    useAppStore.setState({ document: null });
    await restoreLastDocument();
    await pause(100);
    expect(await lib.listSongs()).toHaveLength(2);
    expect((await lib.loadSong(first.id))!.title).toBe(saved.title);
  }, 20000);

  it("leaves imported files and saved songs alone when offline", async () => {
    const buffer = oldBytes(IDS[0]);
    const imported = parse(buffer, "imported", "My own song");
    imported.midiBuffer = buffer;
    await lib.saveSong(lib.entryFromDocument(imported, null, lib.DEFAULT_PRACTICE), imported);
    const old = await saveOld(IDS[1]);
    offline = true;
    await lib.setLastSongId(old.id);
    await restoreLastDocument();
    expectKey(useAppStore.getState().document!, "A");
    expect((await lib.loadSong(imported.id))!.title).toBe("My own song");

    useAppStore.setState({ document: null });
    offline = false;
    await restoreLastDocument();
    expectKey(useAppStore.getState().document!, "B");
    expect(await lib.listSongs()).toHaveLength(2);
  }, 20000);
});
