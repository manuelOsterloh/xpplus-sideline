import type { GameAdjustment } from "#shared/play-log";
import {
  applyPlay,
  startOvertime,
  nextPeriod,
  openingKickoff,
  other,
  takeTimeout,
  blankInput,
  makeDemo,
  initialState,
  teamStats,
  type Play,
  type PlayInput,
  type TryChoice,
  type State,
} from "#shared/game";
import { reviseGame, carryAdjustments } from "#shared/review";
import { defaultPlaybook, type CallEntry } from "#shared/playbook";
import {
  parseSnapshot,
  replaceStoredSnapshot,
  STORAGE_KEY,
  RECOVERY_KEY,
  type GameSnapshot,
  type StoredPlayer,
} from "#shared/storage";
import { emptyProfileDirectory, createInvite, invitedRosterPlayer, type PlayerProfile, type ProfileDirectory, type TeamProfile } from "#shared/profiles";
import type { Team } from "#shared/game";
export type Player = StoredPlayer;
export function useGame() {
  const isDemo = useState("isDemo", () => true);
  const storageError = ref("");
  const recoveryData = ref<string | null>(null);
  const previousBackup = ref<string | null>(null);
  let storageBlocked = false;
  const playbook = useState<CallEntry[]>("playbook", defaultPlaybook);
  const settings = useState("settings", () => ({
    night: false,
    quarterMinutes: 15,
    playClock: 25,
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
  const roster = useState<Player[]>("roster", () => [
    { number: "12", name: "Max Weber", position: "QB", team: "home" },
    { number: "22", name: "Leon Fischer", position: "RB", team: "home" },
    { number: "81", name: "Tom Schneider", position: "WR", team: "home" },
    { number: "11", name: "Ben Wagner", position: "WR", team: "home" },
    { number: "3", name: "Jan Becker", position: "K", team: "home" },
    { number: "54", name: "Paul Hoffmann", position: "LB", team: "home" },
    { number: "7", name: "Tim Müller", position: "QB", team: "away" },
    { number: "24", name: "Jonas Klein", position: "RB", team: "away" },
    { number: "10", name: "Luca Wolf", position: "WR", team: "away" },
    { number: "18", name: "Felix Braun", position: "WR", team: "away" },
    { number: "9", name: "Finn Koch", position: "K", team: "away" },
    { number: "44", name: "Noah Hartmann", position: "LB", team: "away" },
  ]);
  const state = computed(
    () => override.value ?? plays.value.at(-1)?.after ?? initialState(),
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
    isDemo: isDemo.value,
    revisions: revisions.value,
    plays: plays.value,
    club: club.value,
    roster: roster.value,
    profiles: profiles.value,
    override: override.value,
    playbook: playbook.value,
    settings: settings.value,
    adjustments: adjustments.value,
  });
  function applySnapshot(saved: GameSnapshot) {
    receiving = true;
    try {
      plays.value = saved.plays;
      revisions.value = saved.revisions;
      club.value = saved.club;
      roster.value = saved.roster;
      profiles.value = saved.profiles ?? emptyProfileDirectory();
      override.value = saved.override;
      playbook.value = saved.playbook;
      settings.value = saved.settings;
      adjustments.value = saved.adjustments;
      isDemo.value = saved.isDemo;
    } finally {
      receiving = false;
    }
  }
  function broadcast(serialized: string) {
    // Local durability does not depend on optional cross-tab delivery.
    try {
      channel?.postMessage(JSON.parse(serialized));
    } catch {
      /* another tab can reload */
    }
  }
  const persist = (): boolean => {
    if (!ready.value || receiving || mutating || storageBlocked) return false;
    try {
      const serialized = JSON.stringify(snapshot());
      localStorage.setItem(STORAGE_KEY, serialized);
      broadcast(serialized);
      status.value = "Lokal gespeichert";
      storageError.value = "";
      return true;
    } catch {
      storageError.value =
        "Der Browser konnte die Änderungen nicht speichern. JSON sichern, Speicherplatz prüfen und erneut versuchen. Diese Ansicht enthält weiterhin deine Änderungen.";
      status.value = "Nicht gespeichert";
      return false;
    }
  };
  function transaction<T>(action: () => T): T {
    mutating = true;
    try {
      return action();
    } finally {
      mutating = false;
      persist();
    }
  }
  function exportSnapshot() {
    return JSON.stringify(snapshot(), null, 2);
  }
  function previewRestore(raw: string) {
    return parseSnapshot(raw, snapshot());
  }
  function restore(raw: string) {
    const next = previewRestore(raw);
    try {
      const previous = storageBlocked
        ? localStorage.getItem(STORAGE_KEY)
        : exportSnapshot();
      const serialized = replaceStoredSnapshot(localStorage, next, previous);
      applySnapshot(next);
      previousBackup.value = previous;
      storageBlocked = false;
      recoveryData.value = null;
      storageError.value = "";
      status.value = "Lokal gespeichert";
      broadcast(serialized);
    } catch (error) {
      storageError.value =
        "Wiederherstellen fehlgeschlagen. Der bisherige Spielstand bleibt erhalten. Speicherplatz prüfen und erneut versuchen.";
      throw new Error(storageError.value);
    }
  }
  onMounted(() => {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw !== null) {
        recoveryData.value = raw;
        applySnapshot(parseSnapshot(raw, snapshot()));
        recoveryData.value = null;
      }
    } catch {
      storageBlocked = true;
      storageError.value =
        "Gespeicherte Daten sind nicht lesbar. Sie bleiben unverändert erhalten. Original sichern und eine gültige Sicherung laden oder ein neues Spiel starten.";
      status.value = "Speicher prüfen";
    }
    try {
      previousBackup.value = localStorage.getItem(RECOVERY_KEY);
    } catch {
      /* optional recovery copy */
    }
    if ("BroadcastChannel" in window) {
      try {
        channel = new BroadcastChannel("xp-sideline");
        channel.onmessage = (event) => {
          // Do not overwrite unsaved work or a recovery session with a remote tab.
          if (storageBlocked || storageError.value) return;
          try {
            applySnapshot(parseSnapshot(event.data, snapshot()));
          } catch {
            /* ignore invalid tab payload */
          }
        };
      } catch {
        /* cross-tab synchronization is optional */
      }
    }
    ready.value = true;
  });
  watch(
    [
      plays,
      club,
      roster,
      profiles,
      override,
      playbook,
      settings,
      adjustments,
      revisions,
      isDemo,
    ],
    persist,
    { deep: true, flush: "sync" },
  );
  onBeforeUnmount(() => channel?.close());
  function save(input: PlayInput, conversion?: TryChoice | null) {
    const play = applyPlay(state.value, input);
    const sequence = [play];
    if (conversion && play.touchdown && play.after.phase === "try" && !play.after.ended) {
      sequence.push(applyPlay(play.after, {
        ...blankInput(), ...conversion, player: "", target: "",
      }));
    }
    transaction(() => {
      plays.value.push(...sequence);
      override.value = null;
    });
    return play;
  }
  async function changeProfiles<T>(edit: (next: GameSnapshot, directory: ProfileDirectory) => T): Promise<T> {
    function commit() {
      if (!ready.value || storageBlocked || storageError.value) {
        throw new Error(storageError.value || "Profildaten konnten nicht gespeichert werden.");
      }
      const current = snapshot();
      let saved: string | null;
      try { saved = localStorage.getItem(STORAGE_KEY); }
      catch { throw new Error("Profildaten konnten nicht gespeichert werden."); }
      // A returned link may open in a second tab before it receives a roster update.
      const next = parseSnapshot(saved ?? current, current);
      const directory = next.profiles ?? emptyProfileDirectory();
      next.profiles = directory;
      const result = edit(next, directory);
      const serialized = JSON.stringify(next);
      try { localStorage.setItem(STORAGE_KEY, serialized); }
      catch { throw new Error("Profildaten konnten nicht gespeichert werden."); }
      applySnapshot(next);
      broadcast(serialized);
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
  function acceptProfile(id: string, profile: PlayerProfile) {
    return changeProfiles((next, directory) => {
      next.roster.push(invitedRosterPlayer(directory, next.roster, id, profile));
      directory.invites = directory.invites.filter((invite) => invite.id !== id);
    });
  }
  function undo() {
    if (canUndoControl.value) throw new Error("Zuerst die letzte Spielkontrolle zurücknehmen.");
    return transaction(() => {
      const last = plays.value.pop();
      if (last) override.value = { ...last.before };
      return last;
    });
  }
  function control(next: State, timeoutTeam?: GameAdjustment["timeoutTeam"]) {
    transaction(() => {
      adjustments.value.push({
        playCount: plays.value.length,
        ...(timeoutTeam ? { timeoutTeam } : {}),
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
  function undoControl() {
    if (!canUndoControl.value)
      throw new Error("Zuerst nachfolgende Plays zurücknehmen.");
    transaction(() => {
      const last = adjustments.value.pop()!;
      override.value = carryAdjustments(last.before, last.after, state.value);
    });
  }
  function nextQuarter() {
    const first = plays.value.find((play) => play.before.quarter === 1 && play.kind === "kickoff");
    control(nextPeriod(state.value, settings.value.quarterMinutes, other(first?.before.possession ?? "home")));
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
    control(takeTimeout(state.value, team), team);
  }
  function endGame() {
    if (
      state.value.quarter < 4 ||
      state.value.clock !== 0 ||
      state.value.home === state.value.away ||
      (state.value.phase === "try" &&
        Math.abs(state.value.home - state.value.away) <= 2) ||
      state.value.untimed
    )
      throw new Error(
        "Spiel erst nach Q4 beenden. Offene Plays abschließen; bei Gleichstand Overtime starten.",
      );
    control({ ...state.value, ended: true });
  }
  function correct(id: string, input: PlayInput, reason: string) {
    if (!reason.trim()) throw new Error("Review-Grund ergänzen.");
    const previous = JSON.parse(JSON.stringify(plays.value)) as Play[];
    const next = reviseGame(previous, id, input, adjustments.value, override.value);
    transaction(() => {
      revisions.value.push({
        id,
        before: previous,
        after: next.plays,
        reason: reason.trim(),
        at: new Date().toISOString(),
      });
      plays.value = next.plays;
      adjustments.value = next.adjustments;
      override.value = next.override;
    });
  }
  function reset() {
    restore(
      JSON.stringify({
        ...snapshot(),
        isDemo: false,
        plays: [],
        revisions: [],
        adjustments: [],
        override: openingKickoff(settings.value.quarterMinutes),
      }),
    );
  }
  function loadDemo() {
    restore(
      JSON.stringify({
        ...snapshot(),
        isDemo: true,
        plays: makeDemo(),
        revisions: [],
        adjustments: [],
        override: null,
      }),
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
    control(next);
  }
  return {
    isDemo,
    storageError,
    recoveryData,
    previousBackup,
    retrySave: persist,
    exportSnapshot,
    previewRestore,
    restore,
    nextOvertimeFirst,
    canUndoControl,
    undoControl,
    revisions,
    correct,
    overtime,
    timeout,
    endGame,
    playbook,
    settings,
    adjustments,
    adjustSituation,
    loadDemo,
    plays,
    state,
    club,
    roster,
    profiles,
    saveTeamProfile,
    invitePlayer,
    revokeInvite,
    acceptProfile,
    homeStats,
    awayStats,
    status,
    ready,
    save,
    undo,
    nextQuarter,
    reset,
    blankInput,
  };
}
