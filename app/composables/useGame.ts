import { archivePackage, matchChoices, selectedMatches, singleGame, verifiedRemainder } from "#shared/archive-transfer";
import { DRAFT_KEY, draftAnchor, draftForGame, hasOpeningInput, readDraft } from "#shared/draft";
import { validPlayInput, validState } from "#shared/validation";
import { gameScore } from "#shared/season";
import { createId } from "#shared/id";
import { createDeviceStorage, recoveryCopies } from "#shared/device-storage";
import { markRaw, toRaw } from "vue";
import { sampleRoster } from "#shared/sample-roster";
import { newGame, type NewGameOptions } from "#shared/new-game";
import { type PlayerDefaults, changePlayNumber, rosterLinker, unlistedPlayers } from "#shared/player-number";
import { canInferYardage, inferYardage } from "#shared/auto-yardage";
import { challengeLabels, challengeOptions } from "#shared/challenges";
import type { GameAdjustment, ReplayChallenge } from "#shared/play-log";
import {
  applyPlay,
  canEndRegulation,
  startOvertime,
  nextPeriod,
  other,
  takeTimeout,
  blankInput,
  makeDemo,
  initialState,
  teamStats,
  type Play,
  type PlayInput,
  tryInput,
  type TryChoice,
  type State,
} from "#shared/game";
import { correctionPlan, carryAdjustments } from "#shared/review";
import type { CallTemplate } from "#shared/call-templates";
import { defaultPlaybook, type CallEntry } from "#shared/playbook";
import {
  parseSnapshot,
  replaceStoredSnapshot,
  STORAGE_KEY,
  RECOVERY_KEY,
  MAX_ARCHIVE_GAMES,
  type GameSnapshot,
  type StoredPlayer,
  type ArchivedGame,
} from "#shared/storage";
import { emptyProfileDirectory, createInvite, invitedRosterPlayer, validPlayerProfile, type PlayerProfile, type ProfileDirectory, type TeamProfile } from "#shared/profiles";
import type { Team } from "#shared/game";
export type Player = StoredPlayer;
type RedoEdit = {
  draft?: string;
  override: State | null;
} & ({ play: Play } | { adjustment: GameAdjustment });

export function useGame() {
  const gameId = ref<string | undefined>();
  const playedOn = ref<string | undefined>();
  const isDemo = useState("isDemo", () => true);
  const season = useState("season", () => String(new Date().getFullYear()));
  // Archives are immutable. Replacing the list is reactive, reading a whole
  // season does not need a dependency per yard, clock or player attribute.
  const archive = useState<ArchivedGame[]>("archive", () => markRaw([] as ArchivedGame[]));
  // Session only. Undo stores the individual event, not another copy of a season.
  const redoStack = ref<RedoEdit[]>([]);
  const canRedo = computed(() => redoStack.value.length > 0);
  const storageError = ref("");
  const draftError = ref("");
  const recoveryData = ref<string | null>(null);
  const previousBackup = ref<string | null>(null);
  const device = createDeviceStorage();
  const storageConflict = ref(false);
  const externalUpdate = ref(0);
  let storageBlocked = false;
  let stored: string | null = null;
  // Only watch draft writes once the editor has loaded its durable baseline.
  // It can differ from its normalized representation (older exports).
  let storedDraft: string | null | undefined;
  let initialDemo: string | undefined;
  let recovery: string | null = null;
  const playbook = useState<CallEntry[]>("playbook", defaultPlaybook);
  const templates = useState<CallTemplate[]>("templates", () => []);
  const settings = useState("settings", () => ({
    night: false,
    quarterMinutes: 15,
    playClock: 25,
    showYardCounter: true,
    showPlayTimer: true,
    endClockEntry: false,
    playerDefaults: undefined as PlayerDefaults | undefined,
  }));
  const adjustments = useState<GameAdjustment[]>(
    "adjustments",
    () => [],
  );
  const revisions = useState<
    { id: string; before: Play[]; after: Play[]; reason: string; at: string }[]
  >("revisions", () => []);
  const plays = useState<Play[]>("plays", makeDemo);
  const override = useState<State | null>("override", () => null);
  const club = useState("club", () => ({
    name: "Düsseldorf Panther",
    short: "DUS",
    opponent: "Cologne Crocodiles",
    opponentShort: "CGN",
    primary: "#193c32",
    secondary: "#dbf479",
    accent: "#f4f2eb",
    logo: "",
  }));
  const profiles = useState("profiles", emptyProfileDirectory);
  const roster = useState<Player[]>("roster", sampleRoster);
  const pendingYardage = computed(() => {
    const last = plays.value.at(-1);
    return last?.autoYardsPending ? last : null;
  });
  // An unconfirmed fourth down must not switch the offense or end an OT series.
  const state = computed(
    () => pendingYardage.value?.before ?? override.value ?? plays.value.at(-1)?.after ?? initialState(),
  );
  const homeStats = computed(() => teamStats(plays.value, "home"));
  const awayStats = computed(() => teamStats(plays.value, "away"));
  const status = ref("Lokal gespeichert"),
    ready = ref(false);
  let channel: BroadcastChannel | undefined;
  let receiving = false;
  let mutating = false;
  const snapshot = (): GameSnapshot => ({
    version: 1,
    gameId: gameId.value,
    playedOn: playedOn.value,
    season: season.value,
    archive: toRaw(archive.value),
    isDemo: isDemo.value,
    revisions: toRaw(revisions.value),
    plays: toRaw(plays.value),
    club: club.value,
    roster: roster.value,
    profiles: profiles.value,
    override: override.value,
    playbook: playbook.value,
    ...(templates.value.length ? { templates: templates.value } : {}),
    settings: settings.value,
    adjustments: toRaw(adjustments.value),
  });
  function applySnapshot(saved: GameSnapshot) {
    receiving = true;
    redoStack.value = [];
    try {
      gameId.value = saved.gameId;
      playedOn.value = saved.playedOn;
      season.value = saved.season ?? String(new Date().getFullYear());
      archive.value = markRaw(saved.archive ?? []);
      plays.value = saved.plays;
      revisions.value = saved.revisions;
      club.value = saved.club;
      roster.value = saved.roster;
      profiles.value = saved.profiles ?? emptyProfileDirectory();
      override.value = saved.override;
      playbook.value = saved.playbook;
      templates.value = saved.templates ?? [];
      settings.value = {
        ...saved.settings,
        playerDefaults: saved.settings.playerDefaults,
        showYardCounter: saved.settings.showYardCounter ?? true,
        showPlayTimer: saved.settings.showPlayTimer ?? true,
        endClockEntry: saved.settings.endClockEntry ?? false,
      };
      adjustments.value = saved.adjustments;
      isDemo.value = saved.isDemo;
    } finally {
      receiving = false;
    }
  }
  function broadcast(serialized: string) {
    stored = serialized;
    // Local durability does not depend on optional cross-tab delivery.
    try {
      // Only signal a change. Reading the latest durable value also ignores
      // delayed events from an older tab and avoids copying an entire season.
      channel?.postMessage("saved");
    } catch {
      /* another tab can reload */
    }
  }
  function markConflict() {
    storageConflict.value = true;
    storageError.value = "Ein anderer Tab hat das Spiel geändert. Sichere deine Eingaben, bevor du den neuen Stand lädst.";
    status.value = "Nicht gespeichert";
    return storageError.value;
  }
  function assertCurrent() {
    if (storageConflict.value || localStorage.getItem(STORAGE_KEY) !== stored ||
      (storedDraft !== undefined && localStorage.getItem(DRAFT_KEY) !== storedDraft))
      throw new Error(markConflict());
  }
  const currentAnchor = () => draftAnchor(state.value, gameId.value, plays.value.at(-1));
  function loadStoredDraft(changesOnly = false) {
    let raw: string | null = null;
    try { raw = localStorage.getItem(DRAFT_KEY); } catch { if (changesOnly) return; }
    if (changesOnly && (storageError.value || raw === storedDraft)) return;
    if (changesOnly && draftError.value) {
      // Never discard an unsaved draft when another tab resumes editing.
      markConflict();
      return;
    }
    const saved = readDraft(raw, currentAnchor());
    if (changesOnly && !saved && raw) return;
    storedDraft = raw;
    draftError.value = "";
    return saved;
  }
  function saveStoredDraft(raw: string) {
    if (!ready.value || receiving || storageError.value) return false;
    try {
      // Storage events may not have reached a suspended tablet tab yet.
      assertCurrent();
      localStorage.setItem(DRAFT_KEY, raw);
      storedDraft = raw;
      draftError.value = "";
      return true;
    } catch {
      if (!storageConflict.value) draftError.value = "Entwurf nicht gesichert. Speicher prüfen.";
      return false;
    }
  }
  const persist = (): boolean => {
    if (!ready.value || receiving || mutating || storageBlocked) return false;
    try {
      assertCurrent();
      const serialized = device.encode(snapshot());
      localStorage.setItem(STORAGE_KEY, serialized);
      broadcast(serialized);
      storageConflict.value = false;
      status.value = "Lokal gespeichert";
      storageError.value = "";
      return true;
    } catch {
      if (storageConflict.value) return false;
      storageError.value =
        "Der Browser konnte die Änderungen nicht speichern. JSON sichern, Speicherplatz prüfen und erneut versuchen. Diese Ansicht enthält weiterhin deine Änderungen.";
      status.value = "Nicht gespeichert";
      return false;
    }
  };
  function retrySave() {
    // Access can be unavailable on first paint. Only resume after a deliberate
    // retry, and never write over a game or draft we could not read at startup.
    if (storageBlocked) {
      if (recoveryData.value !== null) return false;
      try { assertCurrent(); } catch { return false; }
      readRecovery();
      storageBlocked = false;
    }
    return persist();
  }
  function transaction<T>(action: () => T, mode: "edit" | "history" = "edit"): T {
    mutating = true;
    try {
      const result = action();
      if (mode === "edit" && canRedo.value) redoStack.value = [];
      return result;
    } finally {
      mutating = false;
      persist();
    }
  }
  function transferable(draft?: string): GameSnapshot {
    const current = snapshot();
    const saved = draftForGame(current, draft);
    if (saved) current.draft = saved;
    return current;
  }
  function exportSnapshot(draft?: string) {
    return JSON.stringify(transferable(draft));
  }
  function previewRestore(raw: string) {
    return parseSnapshot(raw, snapshot());
  }
  function exportMatch(draft?: string, entry?: ArchivedGame) {
    if (!entry) return JSON.stringify(singleGame(transferable(draft)));
    const item = archive.value.find((match) => match.id === entry.id);
    if (!item || item.archivedAt !== entry.archivedAt || item.game.gameId !== entry.game.gameId)
      throw new Error("Archivspiel nicht mehr verfügbar. Öffne die Saison erneut.");
    return JSON.stringify(singleGame(item.game, item.season));
  }
  function inspectArchive(raw: string) {
    const current = snapshot();
    return matchChoices(parseSnapshot(raw, current, "transfer"), current);
  }
  function importMatches(raw: string, keys: string[]) {
    if (!ready.value || storageBlocked || storageError.value)
      throw new Error(storageError.value || "Das Archiv konnte nicht gespeichert werden. Speicherplatz prüfen.");
    const current = snapshot();
    const matches = selectedMatches(parseSnapshot(raw, current, "transfer"), current, keys);
    updateArchive(current, [...(current.archive ?? []), ...matches]);
    return matches;
  }
  function exportArchive(ids: string[]) {
    return archivePackage(toRaw(archive.value), ids);
  }
  function offloadArchive(ids: string[], verifiedFile: string) {
    if (!ready.value || storageBlocked)
      throw new Error("Das Archiv konnte nicht gespeichert werden. Speicherplatz prüfen.");
    const current = snapshot();
    const next = verifiedRemainder(current, ids, verifiedFile);
    updateArchive(current, next);
  }
  // An archive change leaves the live draft and recovery copy in place.
  // Never update the UI until the new primary snapshot is durable.
  function updateArchive(current: GameSnapshot, nextArchive: ArchivedGame[]) {
    assertCurrent();
    let serialized: string;
    try {
      serialized = device.encode({ ...current, archive: nextArchive });
      localStorage.setItem(STORAGE_KEY, serialized);
    } catch {
      throw new Error("Das Archiv konnte nicht gespeichert werden. Speicherplatz prüfen.");
    }
    archive.value = markRaw(nextArchive);
    status.value = "Lokal gespeichert";
    storageError.value = "";
    broadcast(serialized);
  }
  function restore(raw: string, currentDraft?: string) {
    const { draft, ...next } = previewRestore(raw);
    try {
      assertCurrent();
      const current = transferable(currentDraft);
      const previous = storageBlocked ? stored : device.encode(current);
      const serialized = replaceStoredSnapshot(localStorage, device.encode(next), previous, draft ?? null);
      storedDraft = undefined;
      recovery = previous;
      previousBackup.value = storageBlocked ? previous : JSON.stringify(current);
      applySnapshot(next);
      storageBlocked = false;
      storageConflict.value = false;
      recoveryData.value = null;
      storageError.value = "";
      status.value = "Lokal gespeichert";
      broadcast(serialized);
    } catch (error) {
      if (storageConflict.value) throw error;
      storageError.value =
        "Wiederherstellen fehlgeschlagen. Der bisherige Spielstand bleibt erhalten. Speicherplatz prüfen und erneut versuchen.";
      throw new Error(storageError.value);
    }
  }
  function readRecovery() {
    try {
      const raw = localStorage.getItem(RECOVERY_KEY);
      if (raw === recovery) return;
      recovery = raw;
      previousBackup.value = raw;
      if (raw) previousBackup.value = device.decode(raw);
    } catch {
      /* keep a damaged original available for download */
    }
  }
  function receiveChanges(force = false) {
    if (!force && (storageBlocked || storageError.value)) return false;
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!force && raw === stored) return false;
      if (!force && draftError.value) {
        markConflict();
        return false;
      }
      // A fresh tab may have recorded a draft before any game changes.
      const source = raw ?? (force && stored === null ? initialDemo : undefined);
      if (!source) return false;
      const next = device.read(source, snapshot());
      applySnapshot(next);
      stored = raw;
      storageConflict.value = false;
      storageBlocked = false;
      storageError.value = "";
      draftError.value = "";
      recoveryData.value = null;
      status.value = "Lokal gespeichert";
      readRecovery();
      externalUpdate.value++;
      return true;
    } catch {
      // Preserve current edits. A malformed external update must never be applied.
      return false;
    }
  }
  function onStorage(event: StorageEvent) {
    if (event.key === STORAGE_KEY) receiveChanges();
  }
  onMounted(() => {
    try {
      stored = localStorage.getItem(STORAGE_KEY);
      if (stored !== null) {
        recoveryData.value = stored;
        applySnapshot(device.read(stored, snapshot()));
        recoveryData.value = null;
      } else {
        initialDemo = JSON.stringify(snapshot());
      }
    } catch {
      storageBlocked = true;
      storageError.value = stored === null
        ? "Kein Zugriff auf den Gerätespeicher. Änderungen bleiben nur in diesem Tab. JSON sichern und erneut versuchen."
        : "Gespeicherte Daten sind nicht lesbar. Sie bleiben unverändert erhalten. Original sichern und eine gültige Sicherung laden oder ein neues Spiel starten.";
      status.value = "Speicher prüfen";
    }
    readRecovery();
    window.addEventListener?.("storage", onStorage);
    if ("BroadcastChannel" in window) {
      try {
        channel = new BroadcastChannel("xp-sideline");
        channel.onmessage = () => receiveChanges();
      } catch {
        /* storage events also work without BroadcastChannel */
      }
    }
    ready.value = true;
  });
  // Game events are committed by transaction(). Only form-bound data needs a
  // deep watcher. Re-traversing every archived snap for each edit blocks input.
  watch([season, playedOn, club, roster, playbook, templates, settings], persist, {
    deep: true,
    flush: "sync",
  });
  onBeforeUnmount(() => {
    window.removeEventListener?.("storage", onStorage);
    channel?.close();
  });
  function setColors(primary: string, secondary: string, accent: string) {
    if (![primary, secondary, accent].every((hex) => /^#[\da-f]{6}$/i.test(hex)))
      throw new Error("Farbe bitte als #RRGGBB eingeben.");
    transaction(() => Object.assign(club.value, { primary, secondary, accent }));
  }
  function save(input: PlayInput, conversion?: TryChoice | null) {
    if (pendingYardage.value) throw new Error("Bitte zuerst die nächste Ballposition bestätigen.");
    if (input.autoYardsPending && (!canInferYardage(input) || input.yards !== 0 || input.creditedYards != null))
      throw new Error("Raumgewinn für diesen Spielzug direkt eingeben.");
    if (input.fairCatchKick && Number(season.value) < 2026)
      throw new Error("Fair Catch Kick erst ab der Saison 2026 möglich.");
    const play = applyPlay(state.value, input);
    const sequence = [play];
    if (conversion && play.touchdown && play.after.phase === "try" && !play.after.ended) {
      sequence.push(applyPlay(play.after, { ...tryInput(conversion), recordedBy: input.recordedBy }));
    }
    sequence.forEach(validatePlay);
    transaction(() => {
      plays.value.push(...sequence);
      override.value = null;
    });
    return play;
  }
  // Reject malformed entries before a single invalid snap can prevent
  // restoring the rest of the game or the archived season on next startup.
  function validatePlay(play: Play) {
    if (!validPlayInput(play) || !validState(play.after))
      throw new Error("Spielzug oder Spielsituation prüfen.");
  }
  function confirmYardage(spot: number) {
    const pending = pendingYardage.value;
    if (!pending) throw new Error("Kein offener Raumgewinn vorhanden.");
    const input = inferYardage(pending, spot);
    const play = applyPlay(pending.before, input, pending.id);
    validatePlay(play);
    // Completing a pending play is part of capture. Only a review needs a revision.
    transaction(() => {
      plays.value[plays.value.length - 1] = play;
      override.value = null;
    });
    return play;
  }
  async function changeProfiles<T>(edit: (next: GameSnapshot, directory: ProfileDirectory) => T): Promise<T> {
    function commit() {
      if (!ready.value || storageBlocked || storageError.value || draftError.value) {
        throw new Error(storageError.value || draftError.value || "Profildaten konnten nicht gespeichert werden.");
      }
      const current = snapshot();
      let saved: string | null;
      try { saved = localStorage.getItem(STORAGE_KEY); }
      catch { throw new Error("Profildaten konnten nicht gespeichert werden."); }
      // A returned link may open in a second tab before it receives a roster update.
      const next = saved !== null ? device.read(saved, current) : parseSnapshot(current, current);
      // A stale model may absorb roster updates from the same game, but an
      // invite or CSV must not be applied to a newly started opponent.
      if (saved !== stored && (!saved || next.gameId !== current.gameId)) assertCurrent();
      const directory = next.profiles ?? emptyProfileDirectory();
      next.profiles = directory;
      const result = edit(next, directory);
      const serialized = device.encode(next);
      try { localStorage.setItem(STORAGE_KEY, serialized); }
      catch { throw new Error("Profildaten konnten nicht gespeichert werden."); }
      const changed = saved !== stored;
      applySnapshot(next);
      broadcast(serialized);
      if (changed) externalUpdate.value++;
      return result;
    }
    const locks = globalThis.navigator?.locks;
    return locks ? locks.request("midfield-profile-changes", commit) : commit();
  }
  function saveTeamProfile(team: Team, name: string, short: string, profile: TeamProfile) {
    return changeProfiles((next, directory) => {
      if (!name.trim() || name.length > 200 || !short.trim() || short.length > 4 ||
        profile.city.length > 80 || profile.league.length > 80) throw new Error("Teamprofil prüfen.");
      next.club[team === "home" ? "name" : "opponent"] = name.trim();
      next.club[team === "home" ? "short" : "opponentShort"] = short.trim();
      directory.teams[team] = { city: profile.city.trim(), league: profile.league.trim() };
    });
  }
  function invitePlayer(team: Team) {
    return changeProfiles((next, directory) => {
      if (!next.club[team === "home" ? "name" : "opponent"].trim()) throw new Error("Teamprofil prüfen.");
      if (directory.invites.length >= 500) throw new Error("Zu viele offene Einladungen.");
      const invite = createInvite(team);
      directory.invites.push(invite);
      return invite;
    });
  }
  function revokeInvite(id: string) {
    return changeProfiles((_next, directory) => {
      directory.invites = directory.invites.filter((invite) => invite.id !== id);
    });
  }
  function addToRoster(next: GameSnapshot, players: StoredPlayer[]) {
    // changeProfiles has already detached this snapshot. Resolve padded numbers
    // in the entire game and its audit trail once, even for a bulk CSV import.
    const link = rosterLinker(players);
    const update = (play: Play) => link(play, play.before);
    next.plays.forEach(update);
    for (const revision of next.revisions) {
      revision.before.forEach(update);
      revision.after.forEach(update);
    }
    // A jersey or a public invite cannot establish identity across games.
    next.roster.push(...players.map((p) => p.team === "home" ? { ...p, playerId: createId() } : p));
  }
  function acceptProfile(id: string, profile: PlayerProfile) {
    return changeProfiles((next, directory) => {
      addToRoster(next, [invitedRosterPlayer(directory, next.roster, id, profile)]);
      directory.invites = directory.invites.filter((invite) => invite.id !== id);
    });
  }
  function addRosterPlayers(team: Team, players: StoredPlayer[]) {
    return changeProfiles((next) => {
      if (!players.length || !["home", "away"].includes(team)) throw new Error("Spielerprofil prüfen.");
      if (next.roster.length + players.length > 500) throw new Error("Der Kader ist voll.");
      const reserved = new Set(next.roster.filter((p) => p.team === team).map((p) => Number(p.number)));
      const added: StoredPlayer[] = [];
      for (const player of players) {
        const profile = { ...player, bio: player.bio ?? "" };
        if (player.team !== team || !validPlayerProfile(profile)) throw new Error("Spielerprofil prüfen.");
        if (reserved.has(Number(player.number))) throw new Error("Diese Trikotnummer ist bereits vergeben.");
        reserved.add(Number(player.number));
        added.push({
          team, number: profile.number, name: profile.name.trim(),
          position: profile.position, bio: profile.bio.trim(),
        });
      }
      addToRoster(next, added);
    });
  }
  function removeRosterPlayer(original: Player) {
    return changeProfiles((next) => {
      const index = next.roster.findIndex((player) => player.team === original.team &&
        player.number === original.number && player.name === original.name &&
        player.position === original.position && player.bio === original.bio);
      if (index < 0) throw new Error("Der Spieler wurde inzwischen geändert. Öffne ihn erneut.");
      // Retain every jersey reference on plays and in the revision log.
      next.roster.splice(index, 1);
    });
  }
  function editRosterPlayer(team: Team, from: string, updated: Player) {
    if (!/^\d{1,2}$/.test(updated.number) || !updated.name.trim()) throw new Error("Name und Trikotnummer 0–99 eingeben.");
    const current = roster.value.find((p) => p.team === team && p.number === from);
    if (!current) throw new Error("Spieler nicht gefunden.");
    if (roster.value.some((p) => p !== current && p.team === team && Number(p.number) === Number(updated.number)))
      throw new Error("Diese Trikotnummer ist bereits vergeben.");
    if (from !== updated.number && unlistedPlayers(plays.value, roster.value)
      .some((p) => p.team === team && Number(p.number) === Number(updated.number)))
      throw new Error("Zu dieser Nummer gibt es bereits Spielzüge. Ergänze das Profil über die offene Nummer.");
    transaction(() => {
      if (from !== updated.number) {
        plays.value = plays.value.map((p) => changePlayNumber(p, team, from, updated.number));
        revisions.value = revisions.value.map((r) => ({ ...r,
          before: r.before.map((p) => changePlayNumber(p, team, from, updated.number)),
          after: r.after.map((p) => changePlayNumber(p, team, from, updated.number)),
        }));
      }
      const { playerId: _ignored, ...fields } = updated;
      Object.assign(current, fields, { team });
    });
  }
  function rewind(state: State) {
    const control = adjustments.value.at(-1);
    // A won challenge may deliberately keep the score and clock unchanged.
    // Keep an explicit override until that control has also been undone.
    const controlled = control && (control.playCount === undefined
      ? JSON.stringify(control.after) === JSON.stringify(state)
      : control.playCount === plays.value.length);
    override.value = !controlled && JSON.stringify(plays.value.at(-1)?.after) === JSON.stringify(state)
      ? null : state;
  }
  function undo(draft?: string) {
    if (canUndoControl.value) throw new Error("Zuerst die letzte Spielkontrolle zurücknehmen.");
    if (!plays.value.length) return;
    return transaction(() => {
      const last = plays.value.pop()!;
      redoStack.value.push({ play: last, draft, override: override.value });
      rewind({ ...last.before });
      return last;
    }, "history");
  }
  function redo() {
    if (!canRedo.value) return;
    return transaction(() => {
      const edit = redoStack.value.pop()!;
      if ("play" in edit) plays.value.push(edit.play);
      else adjustments.value.push(edit.adjustment);
      override.value = edit.override;
      return { draft: edit.draft, play: "play" in edit };
    }, "history");
  }
  function control(next: State, detail: Pick<GameAdjustment, "timeoutTeam" | "challenge"> = {}) {
    if (pendingYardage.value) throw new Error("Bitte zuerst die nächste Ballposition bestätigen.");
    if (!validState(next)) throw new Error("Spielzug oder Spielsituation prüfen.");
    transaction(() => {
      adjustments.value.push({
        playCount: plays.value.length,
        ...detail,
        before: JSON.parse(JSON.stringify(state.value)),
        after: JSON.parse(JSON.stringify(next)),
        at: new Date().toISOString(),
      });
      override.value = next;
    });
  }
  const canUndoControl = computed(() => {
    const last = adjustments.value.at(-1);
    if (!last || !override.value) return false;
    return last.playCount === undefined
      ? JSON.stringify(last.after) === JSON.stringify(state.value)
      : last.playCount === plays.value.length;
  });
  function undoControl(draft?: string) {
    if (!canUndoControl.value)
      throw new Error("Zuerst nachfolgende Plays zurücknehmen.");
    transaction(() => {
      const last = adjustments.value.pop()!;
      redoStack.value.push({ adjustment: last, draft, override: override.value });
      rewind(carryAdjustments(last.before, last.after, state.value));
    }, "history");
  }
  const secondHalfKicker = computed(() => {
    const first = plays.value.find((play) => play.before.quarter === 1 && play.kind === "kickoff" && !play.before.freeKick);
    return other(first?.before.possession ?? "home");
  });
  function nextQuarter(kicking: Team = secondHalfKicker.value) {
    control(nextPeriod(state.value, settings.value.quarterMinutes, kicking));
  }
  function overtime(first: "home" | "away") {
    control(startOvertime(state.value, first));
  }
  function nextOvertimeFirst(team: "home" | "away") {
    if (state.value.overtime)
      control({
        ...state.value,
        overtime: { ...state.value.overtime, nextFirst: team },
      });
  }
  function timeout(team: "home" | "away") {
    control(takeTimeout(state.value, team), { timeoutTeam: team });
  }
  const challenges = computed(() => challengeOptions(plays.value, adjustments.value, state.value, season.value));
  function recordChallenge(playId: string, team: Team, outcome: ReplayChallenge["outcome"]) {
    const last = plays.value.at(-1);
    if (!last || last.id !== playId || !challenges.value?.[team] || !Object.hasOwn(challengeLabels, outcome))
      throw new Error("Für diesen Spielzug ist keine Challenge verfügbar.");
    // Both outcomes require a timeout to be available. A win leaves it intact.
    const charged = takeTimeout(state.value, team);
    const challenge = { team, outcome };
    if (outcome === "won") control({ ...state.value }, { challenge });
    else control(charged, { challenge, timeoutTeam: team });
    return last;
  }
  function endGame() {
    if (!canEndRegulation(state.value))
      throw new Error(
        "Spiel erst nach Q4 beenden. Offene Plays abschließen; bei Gleichstand Overtime starten.",
      );
    control({ ...state.value, ended: true, fairCatchLine: undefined });
  }
  function prepareCorrection(id: string, input: PlayInput) {
    if (pendingYardage.value && id !== pendingYardage.value.id)
      throw new Error("Bitte zuerst die nächste Ballposition bestätigen.");
    if (input.autoYardsPending) throw new Error("Raumgewinn für diesen Spielzug direkt eingeben.");
    const previous = toRaw(plays.value);
    const { next, changed, impact } = correctionPlan(
      previous, id, input, toRaw(adjustments.value), toRaw(override.value),
    );
    for (const index of changed) validatePlay(next.plays[index]!);
    if ((next.override && !validState(next.override)) ||
      next.adjustments.some((a) => !validState(a.before) || !validState(a.after)))
      throw new Error("Spielzug oder Spielsituation prüfen.");
    return { previous, next, changed, impact };
  }
  function reviewImpact(id: string, input: PlayInput) {
    return prepareCorrection(id, input).impact;
  }
  function correct(id: string, input: PlayInput, reason: string) {
    if (!reason.trim()) throw new Error("Review-Grund ergänzen.");
    const { previous, next, changed } = prepareCorrection(id, input);
    if (!changed.length) return;
    transaction(() => {
      revisions.value.push({
        id,
        before: changed.map((index) => previous[index]!),
        after: changed.map((index) => next.plays[index]!),
        reason: reason.trim(),
        at: new Date().toISOString(),
      });
      plays.value = next.plays;
      adjustments.value = next.adjustments;
      override.value = next.override;
    });
  }
  function archivedGames(draft?: string, available = archive.value, keepEmpty = false, players = roster.value) {
    if (pendingYardage.value) throw new Error("Bitte zuerst die nächste Ballposition bestätigen.");
    if (isDemo.value) return available;
    const game = transferable(draft);
    if (!keepEmpty && !game.plays.length && !game.adjustments.length && !game.override?.ended &&
      !(game.draft && hasOpeningInput(game.draft.input, game.draft.anchor))) return available;
    if (available.length >= MAX_ARCHIVE_GAMES) throw new Error("Das Spielarchiv ist voll. Unter Saison ältere Spiele auslagern.");
    return [...available, {
      id: createId(),
      season: season.value,
      archivedAt: new Date().toISOString(),
      game: { ...game, roster: players, archive: [] },
    }];
  }
  function reset(options?: NewGameOptions, draft?: string) {
    const current = snapshot();
    // Anchor a legacy roster at the handoff. Keep the same identity in both
    // snapshots without guessing matches for older, already archived games.
    current.roster = current.roster.map((p) => p.team === "home" && !p.playerId
      ? { ...p, playerId: createId() } : p);
    const next = newGame(current, options ?? {
      season: season.value,
      opponent: current.club.opponent,
      opponentShort: current.club.opponentShort,
      quarterMinutes: current.settings.quarterMinutes,
      kicking: "home",
      keepAwayRoster: true,
    });
    next.archive = archivedGames(draft, archive.value, false, current.roster);
    restore(JSON.stringify(next), draft);
  }
  function resumeGame(entry: ArchivedGame, draft?: string) {
    const selected = archive.value.find((item) => item.id === entry.id);
    // Reject a stale confirmation if another tab changed the archive.
    if (!selected || selected.archivedAt !== entry.archivedAt || selected.game.gameId !== entry.game.gameId)
      throw new Error("Archivspiel nicht mehr verfügbar. Öffne die Saison erneut.");
    if (selected.game.isDemo || gameScore(selected.game)?.ended)
      throw new Error("Nur unterbrochene Spiele lassen sich fortsetzen.");
    const remaining = archive.value.filter((item) => item.id !== entry.id);
    const next = {
      ...selected.game,
      season: selected.season,
      archive: archivedGames(draft, remaining, true),
    };
    restore(JSON.stringify(next), draft);
  }
  function loadDemo(draft?: string) {
    const nextArchive = archivedGames(draft, archive.value, true);
    restore(
      JSON.stringify({
        ...snapshot(),
        archive: nextArchive,
        gameId: createId(),
        isDemo: true,
        playedOn: undefined,
        roster: sampleRoster(),
        profiles: emptyProfileDirectory(),
        plays: makeDemo(),
        revisions: [],
        adjustments: [],
        override: null,
      }),
      draft,
    );
  }
  function adjustSituation(next: State) {
    if (
      [
        next.home,
        next.away,
        next.quarter,
        next.clock,
        next.ball,
        next.down,
        next.distance,
      ].some((n) => !Number.isFinite(n) || !Number.isInteger(n)) ||
      next.home < 0 ||
      next.away < 0 ||
      next.quarter < 1 ||
      next.quarter > (state.value.overtime ? state.value.quarter : 4) ||
      next.clock < 0 ||
      next.clock > Math.max(settings.value.quarterMinutes * 60, state.value.clock) ||
      (next.overtime && (next.clock !== 0 || next.quarter !== state.value.quarter)) ||
      (next.playClock !== undefined && (!Number.isInteger(next.playClock) || next.playClock < 0 || next.playClock > 40)) ||
      next.ball < 1 ||
      next.ball > 99 ||
      next.down < 1 ||
      next.down > 4 ||
      next.distance < 1 ||
      (next.phase === "scrimmage" && next.distance > 100 - next.ball)
    )
      throw new Error(
        "Spielsituation prüfen: Ballspot 1–99, Down 1–4, gültige Distanz und Quarterzeit.",
      );
    if (next.possession !== state.value.possession && next.phase === "scrimmage" && !next.overtime) {
      // Start a distinct series on a manual possession change. Toggling back
      // before another snap restores the original ID instead of adding a gap.
      const last = plays.value.at(-1)?.after;
      if (last?.phase === "scrimmage" && !last.overtime)
        next.drive = last.drive + Number(next.possession !== last.possession);
    }
    if (next.possession !== state.value.possession || next.phase !== state.value.phase ||
      next.down !== state.value.down || next.quarter !== state.value.quarter)
      delete next.fairCatchLine;
    else if (state.value.fairCatchLine !== undefined && next.ball !== state.value.ball)
      next.fairCatchLine = next.ball;
    control(next);
  }
  return {
    gameId,
    playedOn,
    isDemo,
    season,
    archive,
    storageError,
    draftError,
    currentAnchor,
    loadStoredDraft,
    saveStoredDraft,
    storageConflict,
    externalUpdate,
    isReceiving: () => receiving,
    reloadStored: () => receiveChanges(true),
    recoveryData,
    previousBackup,
    recoveryCopies: (file?: string) => {
      const source = file ?? recoveryData.value;
      if (source === null) return;
      return recoveryCopies(source, snapshot(), file === undefined ? storedDraft : undefined);
    },
    retrySave,
    exportSnapshot,
    exportMatch,
    exportArchive,
    offloadArchive,
    inspectArchive,
    importMatches,
    previewRestore,
    restore,
    nextOvertimeFirst,
    canUndoControl,
    undoControl,
    redo,
    canRedo,
    revisions,
    reviewImpact,
    correct,
    overtime,
    timeout,
    challenges,
    recordChallenge,
    endGame,
    playbook,
    templates,
    settings,
    adjustments,
    adjustSituation,
    loadDemo,
    resumeGame,
    plays,
    state,
    club,
    roster,
    profiles,
    setColors,
    saveTeamProfile,
    invitePlayer,
    revokeInvite,
    acceptProfile,
    addRosterPlayers,
    removeRosterPlayer,
    editRosterPlayer,
    homeStats,
    awayStats,
    status,
    ready,
    save,
    pendingYardage,
    confirmYardage,
    undo,
    nextQuarter,
    secondHalfKicker,
    reset,
    blankInput,
  };
}
