/**
 * Keeps automatically saved copies of built-in songs in step with the files the
 * app ships. Unmodified copies are updated in place; copies the player edited
 * are kept and labelled as an old version.
 */
import type { MusicDocument } from "@bach-to-basics/shared";
import type { BuiltinSong } from "../songs/builtinSongs";
import { localizedSongTitle } from "../songs/songTitles";
import { countFingerEdits } from "../utils/fingerEdits";
import { newId } from "../utils/id";
import { songFingerprint } from "../utils/bestScores";
import {
  composerFromMusicXml,
  deleteSong,
  entryFromDocument,
  estimateLevel,
  getLastSongId,
  listSongs,
  loadSong,
  saveSong,
  setLastSongId,
  type SongEntry,
} from "./library";

export type ParseMidi = (buffer: ArrayBuffer, id: string, title: string) => Promise<MusicDocument>;
type CatalogSong = Pick<BuiltinSong, "id" | "title" | "file" | "sheet" | "tuningA">;

export interface BuiltinFiles {
  midi: ArrayBuffer;
  musicXml: string | null;
  version: string;
}

const encoder = new TextEncoder();

/** A content hash (two 32-bit lanes); available without HTTPS too. */
export function contentHash(data: ArrayBuffer | Uint8Array | string): string {
  const bytes =
    typeof data === "string"
      ? encoder.encode(data)
      : data instanceof Uint8Array
        ? data
        : new Uint8Array(data);
  let a = 0x811c9dc5;
  let b = 0x9747b28c;
  for (let i = 0; i < bytes.length; i++) {
    a = Math.imul(a ^ bytes[i], 0x01000193);
    b = Math.imul(b ^ bytes[i], 0x85ebca6b);
    b ^= b >>> 13;
  }
  return (a >>> 0).toString(16).padStart(8, "0") + (b >>> 0).toString(16).padStart(8, "0");
}

function versionOf(midi: ArrayBuffer, xml: string | null): string {
  return contentHash(midi) + "-" + (xml === null ? "none" : contentHash(xml));
}

async function fetchFiles(song: CatalogSong): Promise<BuiltinFiles> {
  const base = import.meta.env.BASE_URL || "/";
  const get = async (file: string) => {
    const res = await fetch(base + file);
    if (!res.ok) throw new Error("HTTP " + res.status + " " + file);
    return res;
  };
  const [m, x] = await Promise.all([get(song.file), song.sheet ? get(song.sheet) : null]);
  const midi = await m.arrayBuffer();
  const musicXml = x ? await x.text() : null;
  if (musicXml !== null && !musicXml.includes("<score-partwise"))
    throw new Error("Invalid sheet music: " + song.sheet);
  const baseVersion = versionOf(midi, musicXml);
  // Default tuning keeps the versions already saved for existing songs.
  const version =
    (song.tuningA ?? 432) === 432 ? baseVersion : baseVersion + "-tuning" + song.tuningA;
  return { midi, musicXml, version };
}

async function catalog(): Promise<CatalogSong[]> {
  return (await import("../songs/builtinSongs")).ALL_BUILTIN;
}

/** Tag a freshly parsed document as the current version of a built-in song. */
export function tagBuiltin(
  doc: MusicDocument,
  song: CatalogSong,
  files: BuiltinFiles
): MusicDocument {
  const tagged: MusicDocument = {
    ...doc,
    builtin: { id: song.id, version: files.version, title: song.title },
  };
  if ((song.tuningA ?? 432) !== 432) tagged.tuningA = song.tuningA;
  else delete tagged.tuningA;
  return tagged;
}

export async function makeBuiltinDocument(
  song: CatalogSong,
  files: BuiltinFiles,
  id: string,
  parse: ParseMidi
): Promise<MusicDocument> {
  const doc = await parse(files.midi.slice(0), id, song.title);
  doc.midiBuffer = files.midi.slice(0);
  doc.musicXml = files.musicXml;
  return tagBuiltin(doc, song, files);
}

export const loadBuiltinFiles = fetchFiles;

function sameTitle(a: string, b: string): boolean {
  return localizedSongTitle(a) === localizedSongTitle(b);
}

function identify(entry: SongEntry, doc: MusicDocument, songs: CatalogSong[]): CatalogSong | null {
  if (doc.importedByPlayer) return null;
  if (doc.builtin) return songs.find((s) => s.id === doc.builtin!.id) ?? null;
  if (doc.sourceType !== "midi" || doc.original) return null;
  // Copies saved before the library remembered where a song came from
  return (
    songs.find((s) => sameTitle(s.title, entry.title)) ??
    songs.find((s) => sameTitle(s.title, doc.title)) ??
    null
  );
}

function renamed(item: Item, song: CatalogSong): boolean {
  const { entry, doc } = item;
  const original = doc.builtin?.title;
  if (original !== undefined)
    return !sameTitle(entry.title, original) || !sameTitle(doc.title, original);
  return !sameTitle(entry.title, song.title) || !sameTitle(doc.title, entry.title);
}

interface Item {
  entry: SongEntry;
  doc: MusicDocument;
  current: boolean;
  edited: boolean;
}

export function hasUserEdits(doc: MusicDocument): boolean {
  return (
    !!doc.annotations?.length ||
    countFingerEdits(doc) > 0 ||
    doc.fingeringVersion !== "none" ||
    doc.notes.some((n) => n.finger !== null) ||
    !!doc.youtubeId ||
    !!doc.youtubeSyncOffset
  );
}

function isCurrent(doc: MusicDocument, files: BuiltinFiles): boolean {
  if (doc.builtin) return doc.builtin.version === files.version;
  if (files.version.includes("-tuning")) return false;
  if (!doc.midiBuffer || contentHash(doc.midiBuffer) !== contentHash(files.midi)) return false;
  // A sheet that hadn't arrived yet is filled in without making a new version
  return doc.musicXml === null || doc.musicXml === files.musicXml;
}

async function persist(entry: SongEntry, doc: MusicDocument): Promise<void> {
  await saveSong(entry, doc);
  const saved = await loadSong(entry.id);
  if (
    !saved ||
    saved.title !== doc.title ||
    saved.builtin?.version !== doc.builtin?.version ||
    saved.builtin?.archived !== doc.builtin?.archived
  )
    throw new Error("Couldn't save the updated song " + entry.id);
}

/**
 * Bring every saved built-in song up to date. Returns the ids that changed for
 * restoring the last song. If the files can't be read (offline), the saved
 * copies stay as they are and the next visit tries again.
 */
export async function updateBuiltinLibrary(
  parse: ParseMidi,
  onlyId?: string
): Promise<Map<string, string>> {
  const redirects = new Map<string, string>();
  const entries = await listSongs();
  if (!entries.length) return redirects;
  const songs = await catalog();

  const groups = new Map<string, { song: CatalogSong; items: Item[] }>();
  for (const entry of entries) {
    if (entry.builtinArchived) continue;
    if (onlyId && entry.builtinId && entry.builtinId !== onlyId) continue;
    const doc = await loadSong(entry.id);
    if (!doc || doc.builtin?.archived) continue;
    const song = identify(entry, doc, songs);
    if (!song || (onlyId && song.id !== onlyId)) continue;
    let group = groups.get(song.id);
    if (!group) {
      group = { song, items: [] };
      groups.set(song.id, group);
    }
    group.items.push({ entry, doc, current: false, edited: false });
  }

  const groupList = [...groups.values()];
  let lastId = await getLastSongId();
  const initialLast = lastId;

  // Read a few songs at a time; they are in the offline cache after the first visit.
  const filesById = new Map<string, BuiltinFiles | Error>();
  let next = 0;
  await Promise.all(
    Array.from({ length: Math.min(6, groupList.length) }, async () => {
      while (next < groupList.length) {
        const g = groupList[next++];
        try {
          filesById.set(g.song.id, await fetchFiles(g.song));
        } catch (err) {
          filesById.set(g.song.id, err instanceof Error ? err : new Error(String(err)));
        }
      }
    })
  );

  const usedTitles = new Set(entries.map((e) => localizedSongTitle(e.title)));

  for (const { song, items } of groupList) {
    const files = filesById.get(song.id);
    if (!files || files instanceof Error) continue;
    try {
      for (const item of items) {
        item.current = isCurrent(item.doc, files);
        item.edited = hasUserEdits(item.doc) || renamed(item, song);
      }

      const archived: Item[] = [];
      const active: Item[] = [];
      for (const item of items) {
        if (!item.current && item.edited) archived.push(item);
        else active.push(item);
      }

      if (active.length === 0) {
        // Only edited old copies: keep them and add the new version beside them.
        const id = newId();
        const doc = await makeBuiltinDocument(song, files, id, parse);
        const entry = entryFromDocument(doc, null, {
          transposeSemitones: 0,
          tempoMultiplier: 1,
          loopStart: null,
          loopEnd: null,
        });
        entry.favorite = items.some((i) => i.entry.favorite);
        active.push({ entry, doc, current: false, edited: false });
      }

      // Prefer a current copy that the player edited, then the last song, then
      // the most recently opened one.
      const rank = (i: Item) => (i.current && i.edited ? 2 : 0) + (lastId === i.entry.id ? 1 : 0);
      active.sort(
        (a, b) =>
          rank(b) - rank(a) || String(b.entry.openedAt).localeCompare(String(a.entry.openedAt))
      );
      const primary = active[0];

      // Build and save the primary copy before removing or relabelling anything.
      if (!primary.current) {
        const doc = await makeBuiltinDocument(song, files, primary.entry.id, parse);
        const exists = entries.some((e) => e.id === primary.entry.id);
        const entry = entryFromDocument(doc, exists ? primary.entry : null, primary.entry.practice);
        entry.title = song.title;
        entry.composer = composerFromMusicXml(doc.musicXml);
        entry.favorite = primary.entry.favorite;
        entry.thumbnail = undefined;
        entry.level = estimateLevel(doc);
        const p = entry.practice;
        if (
          (p.loopStart !== null && p.loopStart >= doc.totalDuration) ||
          (p.loopEnd !== null && p.loopEnd > doc.totalDuration)
        )
          entry.practice = { ...p, loopStart: null, loopEnd: null };
        primary.doc = doc;
        primary.entry = entry;
        await persist(entry, doc);
      } else {
        let changed = false;
        let doc = primary.doc;
        let entry = primary.entry;
        if (!doc.builtin) {
          doc = tagBuiltin({ ...doc, musicXml: doc.musicXml ?? files.musicXml }, song, files);
          changed = true;
        }
        if (!primary.edited && !sameTitle(entry.title, song.title)) {
          doc = tagBuiltin({ ...doc, title: song.title }, song, files);
          entry = { ...entry, title: song.title };
          changed = true;
        }
        if (changed) {
          entry = {
            ...entry,
            builtinId: song.id,
            fingerprint: songFingerprint(doc.notes),
            composer: composerFromMusicXml(doc.musicXml) ?? entry.composer,
          };
          primary.doc = doc;
          primary.entry = entry;
          await persist(entry, doc);
        }
      }

      // Duplicates left by earlier versions: remove only unmodified copies.
      let merged = primary.entry;
      for (const extra of active.slice(1)) {
        if (extra.edited) {
          // Two different edited copies: keep both.
          if (!extra.doc.builtin) {
            const doc = tagBuiltin(extra.doc, song, files);
            await persist({ ...extra.entry, builtinId: song.id }, doc);
          }
          continue;
        }
        merged = {
          ...merged,
          favorite: merged.favorite || extra.entry.favorite,
          playedAt: [merged.playedAt, extra.entry.playedAt].filter(Boolean).sort().pop() ?? null,
        };
        await saveSong(merged);
        await deleteSong(extra.entry.id);
        redirects.set(extra.entry.id, primary.entry.id);
      }
      primary.entry = merged;

      for (const item of archived) {
        const base = item.entry.title;
        let title = base + " (old version)";
        for (let n = 2; usedTitles.has(localizedSongTitle(title)); n++)
          title = base + " (old version " + n + ")";
        usedTitles.add(localizedSongTitle(title));
        const doc: MusicDocument = {
          ...item.doc,
          title,
          builtin: {
            id: song.id,
            version: item.doc.builtin?.version ?? "legacy",
            title: item.doc.builtin?.title ?? song.title,
            archived: true,
          },
        };
        await persist({ ...item.entry, title, builtinId: song.id, builtinArchived: true }, doc);
        redirects.set(item.entry.id, primary.entry.id);
      }
    } catch (err) {
      console.warn("Couldn't update the saved built-in song", song.id, err);
    }
  }

  if (lastId && redirects.has(lastId)) {
    lastId = redirects.get(lastId)!;
    if ((await getLastSongId()) === initialLast || (await getLastSongId()) === null)
      await setLastSongId(lastId);
  }
  return redirects;
}
