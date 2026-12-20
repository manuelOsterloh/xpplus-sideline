<script setup lang="ts">
import {
  ArrowDownToLine,
  ArrowLeft,
  ArrowRight,
  ArrowUpRight,
  ArrowUp,
  Check,
  CheckCheck,
  CircleAlert,
  HardDriveDownload,
  ImagePlus,
  WifiOff,
  HardDrive,
  ChevronDown,
  ChevronRight,
  CircleHelp,
  ClipboardList,
  Flag,
  LayoutDashboard,
  Menu,
  Minus,
  Palette,
  Plus,
  Radio,
  RotateCcw,
  Settings2,
  UserRoundCheck,
  Sun,
  Moon,
  BookOpen,
  Home,
  Shield,
  Target,
  TrendingUp,
  Timer,
  Users,
} from "@lucide/vue";
import {
  kindLabel,
  captureKind,
  captureKinds,
  fairCatchDistance,
  regulationTry,
  type CaptureKind,
  editableInput,
  clearReturnDetails,
  effectiveReturnSpot,
  needsReturnSpot,
  returnType,
  markReturnTouchdown,
  clockLabel,
  spotLabel,
  other,
  type Play,
  type State,
  type Kind,
  type PlayInput,
  type Team,
  tryInput,
  type TryChoice,
} from "#shared/game";
import type { ReplayChallenge } from "#shared/play-log";
import { selectKickOut } from "#shared/free-kick";
import { initialReturnSpot, measuredPunt, selectBlock, selectMuff } from "#shared/kicks";
import { DRAFT_KEY, hasOpeningInput, readDraft } from "#shared/draft";
import { clearIncompatibleDetails, creditError, creditFields } from "#shared/play-details";
import { interceptionTouchback } from "#shared/end-zone";
import { deadBallSpot, recoverySpot } from "#shared/fumbles";
import { canInferYardage } from "#shared/auto-yardage";
import { nextReview, type ReviewSection, type ReviewQueue } from "#shared/checklist";
import { assignSuggestions, changePlayerNumber, playerDefaults, rosterLinker, suggestedPlayers, unlistedPlayers } from "#shared/player-number";
import type { ArchivedGame } from "#shared/storage";
import { driveStatus } from "#shared/drives";
import { matchReport, type MatchReportData } from "#shared/match-report";
import { archiveFilename, gameScore } from "#shared/season";
import { backupName } from "#shared/backup-receipt";
import { describeCall, latestCall } from "#shared/playbook";
import { validMatchDate, type NewGameOptions } from "#shared/new-game";
import { analysisFilters, logFilters } from "~/utils/match-filters";
import type { AnalysisPeriod, AnalysisView } from "#shared/analysis";
import type { Scorer } from "#shared/scorer";
import { playFeedback, periodText, situationText, resultText, outcomeText } from "#shared/play-report";
import { buildGameCsv, buildPlayerCsv } from "#shared/export-csv";
import { contrastRatio, foreground } from "#shared/theme";
const { t, locale, setLocale, playCount } = useMidfieldI18n();
function changeLanguage(event: Event) {
  toast.value = "";
  setLocale((event.target as HTMLSelectElement).value === "en" ? "en" : "de");
}
const averageFormat = computed(
  () =>
    new Intl.NumberFormat(locale.value, {
      minimumFractionDigits: 1,
      maximumFractionDigits: 1,
    }),
);
function formatAverage(value: string | number) {
  const number = Number(value);
  return value === "" || !Number.isFinite(number)
    ? value
    : averageFormat.value.format(number);
}
const game = useGame();
const { last: lastExport, remember: rememberExport } = useBackupReceipt();
const offline = useOffline();
const detailsOpen = ref(false);
const driveOpen = ref(false);
const ruling = ref<"penalties" | "laterals" | "returns" | null>(null);
const conversionOpen = ref(false);
const returnSpotOpen = ref(false);
const conversion = ref<TryChoice | null>(null);
const conversionSide = ref<Team>();
const reviewing = ref<Play | null>(null);
const reviewSection = ref<ReviewSection>("main");
const reviewError = ref("");
const reviewBatch = shallowRef<ReviewQueue>();
const nextInBatch = computed(() => nextReview(plays.value, reviewBatch.value));
function advanceReview() {
  const next = nextInBatch.value;
  if (next) reviewPlay(next.play, next.section, next.queue);
  else reviewing.value = null;
}
function correctPlay(input: PlayInput, reason: string, advance = false) {
  try {
    const original = reviewing.value;
    if (!original || JSON.stringify(plays.value.find((play) => play.id === original.id)) !== JSON.stringify(original))
      throw new Error("Dieser Spielzug wurde in einem anderen Tab geändert. Review erneut öffnen.");
    game.correct(original.id, input, reason);
    // Keep an unfinished next snap anchored to the corrected down and clock.
    persistDraft();
    if (advance && !game.storageError.value && !draftError.value && nextInBatch.value) {
      advanceReview();
      return;
    }
    reviewing.value = null;
    if (!game.storageError.value) notify("Review gespeichert");
  } catch (e) {
    reviewError.value = (e as Error).message;
  }
}
function recordChallenge(playId: string, team: Team, outcome: ReplayChallenge["outcome"]) {
  runAction(() => {
    const play = game.recordChallenge(playId, team, outcome);
    situationSection.value = null;
    if (outcome === "won") nextTick(() => reviewPlay(play));
    else if (!game.storageError.value) notify(outcome === "lost"
      ? "Challenge verloren · Timeout abgezogen"
      : "Nicht prüfbar · Nur Timeout abgezogen");
  });
}
function runAction(fn: () => void) {
  try {
    fn();
    persistDraft();
    error.value = "";
  } catch (e) {
    warn((e as Error).message);
  }
}
const { plays, state, club, roster, status, settings, playbook, templates, adjustments, pendingYardage } =
  game;
const fieldMatch = computed(() => game.gameId.value ?? (game.isDemo.value ? "demo" : plays.value[0]?.id ?? "legacy"));
const { direction: fieldDirection, directionFor, face, left: attackLeft } = useFieldDirection(fieldMatch, state);
const fieldToggle = ref<HTMLButtonElement>();
async function toggleField() {
  fieldOpen.value = !fieldOpen.value;
  await nextTick();
  if (fieldOpen.value) {
    const field = document.querySelector<HTMLElement>(".expanded-field");
    const bar = document.querySelector(".play-action-bar")?.getBoundingClientRect().top ?? innerHeight;
    if (field && field.getBoundingClientRect().bottom > bar) field.scrollIntoView({ block: "start" });
  } else {
    fieldToggle.value?.focus({ preventScroll: true });
    window.scrollTo({ top: 0 });
  }
}
const fieldOpen = ref(false),
  moreKinds = ref(false);
const page = ref("live"),
  drawer = ref<"settings" | "help" | "menu" | null>(null);
const toast = ref(""),
  toastWarning = ref(false),
  error = ref(""),
  analysisSide = ref<"offense" | "defense">("offense");

const draft = reactive(game.blankInput());
const scorer = ref<Scorer | null>(null);
const audibleOpen = ref(false);
const possessionChange = ref<{ from: string; to: string; id: string }>();
let possessionTimeout: ReturnType<typeof setTimeout>;
onBeforeUnmount(() => clearTimeout(possessionTimeout));
watch([page, fieldMatch, game.externalUpdate, () => plays.value.at(-1)?.id], () => {
  audibleOpen.value = false;
  possessionChange.value = undefined;
}, { flush: "sync" });
function flashButton(event: Event) {
  const button = (event.target as Element)?.closest?.("button");
  if (button && !button.disabled && button.animate) {
    button.animate([{ filter: "brightness(0.78)", outline: "2px solid currentColor", outlineOffset: "-3px" },
      { filter: "brightness(1)", outline: "2px solid transparent", outlineOffset: "-3px" }], 185);
  }
}
const pendingSpot = ref(25);
watch(() => pendingYardage.value?.id, () => {
  if (pendingYardage.value) pendingSpot.value = pendingYardage.value.before.ball;
}, { immediate: true, flush: "sync" });
const { currentAnchor, draftError } = game;
const saveWarning = computed(() => game.storageError.value || draftError.value);
let draftReady = false;
let lastDraft = "";
let lastAnchor = "";
const serializeDraft = () => JSON.stringify({
  ...currentAnchor(), input: draft, conversion: conversion.value, pendingSpot: pendingSpot.value,
});
function installDraft(saved: ReturnType<typeof readDraft>) {
  draftReady = false;
  if (saved) {
    Object.assign(draft, saved.input);
    pendingSpot.value = saved.pendingSpot;
    conversionSide.value = awardedTry.value;
    conversion.value = conversionSide.value ? saved.conversion : null;
    ruling.value = null;
    moreKinds.value = state.value.phase === "scrimmage" && !["run", "pass"].includes(draft.kind);
  } else resetDraft();
  draftReady = true;
}
function loadDraft(changedDraftOnly = false) {
  const saved = game.loadStoredDraft(changedDraftOnly);
  if (saved === undefined) return;
  installDraft(saved);
  // Loading an observer tab must never write a blank draft over a live one.
  lastDraft = serializeDraft();
  lastAnchor = JSON.stringify(currentAnchor());
}
function syncDraft(event: StorageEvent) {
  if (event.key === DRAFT_KEY) loadDraft(true);
}
onMounted(() => {
  loadDraft();
  window.addEventListener("storage", syncDraft);
});
onBeforeUnmount(() => window.removeEventListener("storage", syncDraft));
watch(game.externalUpdate, () => {
  if (JSON.stringify(currentAnchor()) === lastAnchor) {
    loadDraft(true);
    return;
  }
  reviewing.value = null;
  conversionOpen.value = returnSpotOpen.value = detailsOpen.value = driveOpen.value = false;
  situationSection.value = null;
  error.value = "";
  loadDraft();
}, { flush: "sync" });
function persistDraft() {
  // Do not replace the last usable draft if the new game state failed to
  // commit. A successful retry writes both pieces in order.
  if (!draftReady || game.isReceiving() || game.storageError.value) return;
  const raw = serializeDraft();
  if (raw === lastDraft) {
    draftError.value = "";
    return;
  }
  if (game.saveStoredDraft(raw)) {
    lastDraft = raw;
    lastAnchor = JSON.stringify(currentAnchor());
  }
}
function retrySave() {
  if (!game.storageError.value || game.retrySave()) persistDraft();
}
watch(game.storageError, (issue, previous) => {
  if (!issue && previous) persistDraft();
}, { flush: "post" });
watch([draft, conversion, pendingSpot], () => {
  error.value = "";
  persistDraft();
}, { deep: true });
const analysisPeriod = ref<AnalysisPeriod>("all");
const analysisView = ref<AnalysisView>("overview");
const filters = ref({ log: logFilters(), analysis: analysisFilters() });
function clearMatchFilters() {
  filters.value = { log: logFilters(), analysis: analysisFilters() };
  analysisPeriod.value = "all";
  analysisView.value = "overview";
  analysisSide.value = "offense";
}
watch(fieldMatch, clearMatchFilters);
const callOpen = ref(true);
const callTools = ref<HTMLElement>();
const callToggle = ref<HTMLButtonElement>();
async function toggleCalls() {
  // When the next row is behind the fixed save bar, the first tap should
  // reveal it, not silently collapse an unseen group of controls.
  const picker = document.getElementById("own-call");
  const bar = document.querySelector(".play-action-bar")?.getBoundingClientRect().top ?? innerHeight;
  if (callOpen.value && picker && picker.getBoundingClientRect().bottom <= bar) {
    callOpen.value = false;
    return;
  }
  callOpen.value = true;
  await nextTick();
  callTools.value?.scrollIntoView({ block: "start" });
}
function finishCalls() {
  callOpen.value = false;
  callToggle.value?.focus({ preventScroll: true });
  window.scrollTo({ top: 0 });
}
const { homeStats, awayStats } = game;
type SituationSection = "field" | "score" | "clock" | "controls";
const situationSection = ref<SituationSection | null>(null);
function toggleSituation(section: SituationSection) {
  situationSection.value = situationSection.value === section ? null : section;
}
const preferenceTabs = [
  { id: "club", label: "Club" }, { id: "game", label: "Spiel" },
  { id: "tablet", label: "Tablet" }, { id: "data", label: "Daten" },
] as const;
type PreferenceTab = (typeof preferenceTabs)[number]["id"];
const preference = ref<PreferenceTab>("club");
function openSettings(section: PreferenceTab) {
  preference.value = section;
  drawer.value = "settings";
  nextTick(() => drawerElement.value?.scrollToTop());
}
const palettes = [
  { name: "MIDFIELD", primary: "#193c32", secondary: "#dbf479", accent: "#f4f2eb" },
  { name: "Red zone", primary: "#801f2b", secondary: "#f3c569", accent: "#f6efeb" },
  { name: "Away blue", primary: "#16365d", secondary: "#8ed9f2", accent: "#eef2f6" },
];
function updateMatchDate(event: Event) {
  const input = event.target as HTMLInputElement;
  if (validMatchDate(input.value)) game.playedOn.value = input.value;
  else {
    input.value = game.playedOn.value ?? "";
    warn("Bitte ein gültiges Spieldatum wählen.");
  }
}
function updateClubField(key: "name" | "short" | "opponent" | "opponentShort", event: Event) {
  const input = event.target as HTMLInputElement;
  const text = input.value.trim();
  if (!text) {
    input.value = club.value[key];
    warn("Teamname und Kürzel dürfen nicht leer sein.");
  } else club.value[key] = input.value = text;
}
function changeSituation(values: Partial<State>) {
  try {
    const next = { ...state.value, ...values };
    if (values.ball !== undefined && next.phase === "scrimmage") {
      next.distance = state.value.goalToGo ? 100 - next.ball : Math.min(next.distance, 100 - next.ball);
    }
    if (next.phase === "scrimmage" && (values.ball !== undefined || values.distance !== undefined)) {
      next.goalToGo = next.distance === 100 - next.ball &&
        (next.down === 1 ? next.ball > 90 : state.value.goalToGo || state.value.ball + state.value.distance < 100);
    }
    if (Object.keys(next).every((key) => next[key as keyof State] === state.value[key as keyof State])) return;
    game.adjustSituation(next);
    persistDraft();
  } catch (e) {
    warn((e as Error).message);
  }
}
function startSide(team: Team, view: AnalysisView = "overview") {
  analysisPeriod.value = "all";
  analysisView.value = view;
  if (view === "drives") filters.value.analysis.driveTeam = "all";
  analysisSide.value = team === "home" ? "offense" : "defense";
  navigate("dashboard");
}
function selectCall(
  category: keyof PlayInput,
  value: string,
  coverageType?: string,
) {
  Object.assign(draft, { [category]: value });
  if (category === "coverage")
    draft.coverageType = value ? coverageType || "" : "";
}
const unit = computed(() => state.value.possession === "home" ? "offense" : "defense");
const callSummary = computed(() => describeCall(draft, unit.value));
const canRepeat = computed(() => ["run", "pass", "sack"].includes(draft.kind));
const ownCall = computed(() => canRepeat.value ? latestCall(plays.value, state.value.possession, unit.value) : undefined);
const opponentCall = computed(() => canRepeat.value ? latestCall(plays.value, state.value.possession, unit.value === "offense" ? "defense" : "offense") : undefined);
function setHex(key: "primary" | "secondary" | "accent", event: Event) {
  const value = (event.target as HTMLInputElement).value.trim();
  if (/^#[0-9a-f]{6}$/i.test(value)) club.value[key] = value;
  else {
    (event.target as HTMLInputElement).value = club.value[key];
    warn("Farbe bitte als #RRGGBB eingeben.");
  }
}
async function uploadLogo(event: Event) {
  const input = event.target as HTMLInputElement;
  const file = input.files?.[0];
  input.value = "";
  if (!file) return;
  if (
    !["image/jpeg", "image/png"].includes(file.type) ||
    file.size > 2 * 1024 * 1024
  ) {
    warn("Bitte JPEG oder PNG bis 2 MB wählen.");
    return;
  }
  try {
    const bitmap = await createImageBitmap(file);
    const canvas = document.createElement("canvas");
    const scale = Math.min(1, 256 / Math.max(bitmap.width, bitmap.height));
    canvas.width = Math.max(1, Math.round(bitmap.width * scale));
    canvas.height = Math.max(1, Math.round(bitmap.height * scale));
    try {
      const context = canvas.getContext("2d");
      if (!context) throw new Error();
      context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
      const logo = canvas.toDataURL("image/png");
      if (!logo.startsWith("data:image/png;base64,")) throw new Error();
      club.value.logo = logo;
      if (!game.storageError.value) notify("Clublogo lokal gespeichert");
    } finally { bitmap.close(); }
  } catch {
    warn("Das Bild konnte nicht gelesen werden.");
  }
}

const drawerElement = ref<{ scrollToTop: () => void }>();
const logoInput = ref<HTMLInputElement>();
const profileHash = ref("");
const screenAwake = useScreenAwake(computed(() =>
  page.value === "live" && !profileHash.value && !state.value.ended,
));
const resetConfirm = ref(false);
const nav = [
  { id: "setup", name: "Spiel", icon: Home },
  { id: "live", name: "Erfassen", icon: Radio },
  { id: "dashboard", name: "Analyse", icon: LayoutDashboard },
  { id: "history", name: "Verlauf", icon: ClipboardList },
  { id: "roster", name: "Kader", icon: Users },
  { id: "playbook", name: "Playbook", icon: BookOpen },
  { id: "season", name: "Saison", icon: TrendingUp },
];
const activeTeam = computed(() =>
  state.value.possession === "home"
    ? club.value.short
    : club.value.opponentShort,
);
const defenseTeam = computed(() =>
  state.value.possession === "home"
    ? club.value.opponentShort
    : club.value.short,
);
const missingProfiles = computed(() => unlistedPlayers(plays.value, roster.value));
const fieldRoster = computed(() => [...roster.value, ...missingProfiles.value]);
const offensePlayers = computed(() =>
  fieldRoster.value.filter((p) => p.team === state.value.possession),
);
const selectionMode = computed(() => playerDefaults(settings.value.playerDefaults, game.isDemo.value));
const suggestions = computed(() => suggestedPlayers(
  plays.value, state.value.possession, draft.kind, offensePlayers.value, game.isDemo.value,
));
const assignedDetails = computed(() => {
  const count = creditFields(draft).filter((key) => draft[key]).length;
  return count + Number(!!draft.pressureGrounding) + Number(draft.airYards != null) + Number(draft.elapsed > 0);
});
const hasDetails = computed(() => creditFields(draft).length > 0 ||
  (["two", "pat", "fieldgoal"].includes(draft.kind) && draft.result !== "good") ||
  (state.value.clock > 0 && !state.value.overtime && state.value.phase !== "try" && !state.value.untimed));
const playerLabel = computed(() => {
  if (draft.kind === "punt") return "Punter";
  if (["fieldgoal", "kickoff", "pat"].includes(draft.kind)) return "Kicker";
  if (draft.kind === "penalty") return "STRAFE GEGEN";
  if (["kneel", "spike", "grounding", "wildsnap"].includes(draft.kind)) return "ZUORDNUNG";
  if (draft.kind === "run") return "Ballträger";
  if (["pass", "sack"].includes(draft.kind)) return "Quarterback";
  return "Spieler";
});
const selectedKind = computed(() => captureKind(draft));
const eligibleKick = computed(() => Number(game.season.value) >= 2026 ? fairCatchDistance(state.value) : undefined);
const expiredKick = computed(() => eligibleKick.value !== undefined && !state.value.clock && !state.value.untimed);
const availableKinds = computed(() => captureKinds(state.value, game.season.value));
const visibleKinds = computed(() => availableKinds.value.filter((kind, i) =>
  !expiredKick.value && kind !== "faircatchkick" &&
  (moreKinds.value || state.value.phase !== "scrimmage" || i < 2 || kind === selectedKind.value)));
const resultOptions = computed(() =>
  draft.throwaway ? [["incomplete", "Incomplete"]] : draft.kind === "pass"
    ? [
        ["normal", "Complete"],
        ["incomplete", "Incomplete"],
        ["interception", "Interception"],
        ["fumble", "Fumble · lost"],
        ["fumble-kept", "Fumble · own"],
      ]
    : ["run", "sack", "wildsnap"].includes(draft.kind)
      ? [
          ["normal", "Gestoppt"],
          ["fumble", "Fumble · lost"],
          ["fumble-kept", "Fumble · own"],
          ]
      : ["fieldgoal", "pat", "two"].includes(draft.kind)
        ? [
            ["good", "Good"],
            ["missed", "Miss"],
            ...(draft.kind !== "two" ? [["blocked", "Block"]] : []),
            ...(draft.kind === "fieldgoal" ? [["muff", "Muff"]] : []),
            ...(["pat", "two"].includes(draft.kind)
              ? [
                  ["defensive-two", "Def. +2"],
                  ["safety-one", "Def. +1"],
                  ["offensive-safety-one", "Off. +1"],
                ]
              : []),
          ]
        : ["punt", "kickoff"].includes(draft.kind)
          ? [
              ["normal", "Return"],
              ["touchback", "Touchback"],
              ["faircatch", "Fair Catch"],
              ["downed", "Downed"],
              ["out", "Out"],
              ...(draft.kind === "punt"
                ? [
                    ["blocked", "Block"],
                    ["muff", "Muff"],
                  ]
                : [["onside", "Onside"], ["muff", "Muff"]]),
            ]
          : [],
);
const fumbleEnd = computed(() => recoverySpot(draft) ?? deadBallSpot(state.value, draft.keptFumble));
const showYards = computed(
  () =>
    !["pat", "two", "spike", "kickoff", "fieldgoal", "punt"].includes(draft.kind) &&
    !["incomplete", "interception"].includes(draft.result),
);
const kickPanel = computed(() => ["punt", "fieldgoal", "kickoff"].includes(draft.kind));
const showReturn = computed(() => !kickPanel.value && needsReturnSpot(draft));
const preview = computed(() => {
  try {
    return applyPreview();
  } catch {
    return null;
  }
});
function applyPreview() {
  return gamePreview(state.value, { ...draft }, "preview");
}
import { applyPlay as gamePreview } from "#shared/game";
const currentSituation = computed(() => situationText(state.value, locale.value));
const atBreak = computed(() => !!state.value.ended || regulationTry(state.value) === "omit" || (
  !state.value.clock && !state.value.overtime && !state.value.untimed && state.value.phase !== "try" &&
  !(expiredKick.value && draft.fairCatchKick)
));
const previewLabel = computed(() => {
  if (inferCurrentYards.value && !touchdownGain.value) return t("Nächste Ballposition");
  const play = preview.value;
  if (state.value.ended) return "Final";
  if (!play) return t("Eingabe prüfen");
  let after = play.after;
  if (conversion.value && play.touchdown && after.phase === "try" && !after.ended) {
    try {
      after = gamePreview(after, tryInput(conversion.value), "try-preview").after;
    } catch { return t("Eingabe prüfen"); }
  }
  if (after.ended) return "Final";
  const team = after.possession === "home" ? club.value.short : club.value.opponentShort;
  const spot = spotLabel(after.ball);
  const situation = situationText(after, locale.value);
  return `${team} · ${situation} · ${spot}`;
});
const playSummary = computed(() => {
  const play = preview.value;
  if (!play) return t("Eingabe prüfen");
  const pending = inferCurrentYards.value && !touchdownGain.value;
  const title = t(kindLabel(captureKind(play)));
  const result = resultText(play, locale.value);
  const description = pending
    ? [title, play.player && "#" + play.player, play.kind === "pass" && play.target && "→ #" + play.target, t("Ballposition offen")].filter(Boolean).join(" ")
    : playFeedback(play, locale.value);
  const choice = conversion.value;
  return [
    draft.audibleFrom && "Audible",
    description,
    !pending && play.kind === "pass" && play.target && !description.includes("→ #") && "→ #" + play.target,
    result !== title && (pending || result !== outcomeText(play, locale.value) || play.result === "normal") &&
      !play.touchdown && play.countsStats !== false && result,
    play.direction !== "Nicht erfasst" && t(play.direction),
    choice && play.touchdown && play.after.phase === "try" && !play.after.ended &&
      (choice.kind === "pat" ? "PAT" : t("2-Point")) + " · " + t(choice.result === "good" ? "Good" : "Miss"),
    ...(play.penalties ?? []).map(foul => (foul.name || t("Strafe")) + " · " +
      (foul.status === "accepted" ? foul.yards + " Yds" : t(foul.status === "declined" ? "Declined" : "Offsetting"))),
    ...(["offense", "defense"] as const).map(side => {
      const call = describeCall(play, side);
      return call && (side === "offense" ? activeTeam.value : defenseTeam.value) + " · " + call;
    }),
  ].filter(Boolean).join(" · ");
});
const theme = computed(() => ({
  "--club-primary": club.value.primary,
  "--club-secondary": club.value.secondary,
  "--club-accent": club.value.accent,
  "--on-primary": foreground(club.value.primary),
  "--on-secondary": foreground(club.value.secondary),
  "--on-accent": foreground(club.value.accent),
}));
const inlineNotice = computed(() => page.value === "live" && !drawer.value && !toastWarning.value);
watch([page, drawer, preference], () => { toast.value = ""; }, { flush: "sync" });
let toastTimeout: ReturnType<typeof setTimeout> | undefined;
onBeforeUnmount(() => clearTimeout(toastTimeout));
function warn(message: string) {
  notify(message, true);
}
function notify(message: string, warning = false) {
  toastWarning.value = warning;
  toast.value = message;
  clearTimeout(toastTimeout);
  toastTimeout = setTimeout(() => {
    toast.value = "";
  }, 3500);
}
function keyboard(event: KeyboardEvent) {
  if (
    profileHash.value ||
    drawer.value ||
    reviewing.value ||
    (conversionOpen.value || returnSpotOpen.value) ||
    page.value !== "live" ||
    pendingYardage.value || atBreak.value || document.querySelector('dialog[open]') ||
    event.ctrlKey ||
    event.metaKey ||
    event.altKey ||
    (event.target as HTMLElement)?.closest("input,select,textarea")
  )
    return;
  const n = Number(event.key) - 1;
  if (/^[1-8]$/.test(event.key) && availableKinds.value[n]) {
    event.preventDefault();
    if (selectedKind.value !== availableKinds.value[n]) selectKind(availableKinds.value[n]!);
    if (n >= 2) moreKinds.value = true;
  }
}
onMounted(() => window.addEventListener("keydown", keyboard));
onBeforeUnmount(() => window.removeEventListener("keydown", keyboard));
function navigate(id: string) {
  if (!nav.some((n) => n.id === id)) return;
  page.value = id;
  situationSection.value = null;
  drawer.value = null;
  driveOpen.value = false;
  detailsOpen.value = false;
  if (import.meta.client && location.hash !== "#" + id) location.hash = id;
  nextTick(() => {
    document.getElementById("main-content")?.focus({ preventScroll: true });
    window.scrollTo({ top: 0 });
  });
}
function closeProfile() {
  // Avoid returning to a personal reply link when navigating back in MIDFIELD.
  history.replaceState(history.state, "", "#roster");
  profileHash.value = "";
  navigate("roster");
}
function readLocation() {
  const id = location.hash.slice(1);
  profileHash.value = /^midfield-(?:invite|player)=/.test(id) ? location.hash : "";
  page.value = nav.some((n) => n.id === id) ? id : "live";
  situationSection.value = null;
  driveOpen.value = false;
  detailsOpen.value = false;
  drawer.value = null;
  nextTick(() => window.scrollTo({ top: 0 }));
}
onMounted(() => {
  readLocation();
  window.addEventListener("hashchange", readLocation);
});
onBeforeUnmount(() => window.removeEventListener("hashchange", readLocation));
useHead({
  title: computed(
    () =>
      `${t(profileHash.value ? "Spielerprofil" : nav.find((n) => n.id === page.value)?.name || "MIDFIELD")} · MIDFIELD`,
  ),
});
function selectKind(choice: CaptureKind) {
  const kind = choice === "throwaway" ? "pass" : choice === "faircatchkick" ? "fieldgoal" : choice;
  draft.measurePunt = choice === "punt" || undefined;
  draft.fairCatchKick = choice === "faircatchkick" || undefined;
  draft.throwaway = choice === "throwaway";
  conversion.value = null;
  conversionOpen.value = false;
  ruling.value = null;
  draft.kind = kind;
  draft.tryType = draft.tryReturn = draft.tryReturner = draft.tryReturnYards = undefined;
  draft.teamKick = undefined;
  draft.airYards = null;
  draft.tackler = draft.assist = draft.interceptor = draft.breakup = draft.hurry = "";
  draft.secondBreakup = draft.pressureGrounding = draft.lossExtraToAssist = undefined;
  draft.recoveredBy = draft.forcedBy = draft.blockedBy = "";
  if (!["run", "pass", "sack"].includes(kind)) draft.direction = "Nicht erfasst";
  clearReturnDetails(draft);
  returnSpotOpen.value = false;
  draft.laterals = [];
  draft.yards = draft.fairCatchKick ? eligibleKick.value ?? 0 : kind === "sack" ? -Math.min(state.value.ball, 5) : kind === "kneel" ? -1 : 0;
  draft.result = draft.throwaway ? "incomplete" : ["pat", "two", "fieldgoal"].includes(kind) ? "good" : "normal";
  draft.penaltyTeam = state.value.possession;
  assignSuggestions(draft, selectionMode.value, suggestions.value);
  if (kind === "two") draft.player = "";
  error.value = "";
}
watch(eligibleKick, (distance) => {
  if (!draft.fairCatchKick || game.isReceiving()) return;
  if (distance === undefined) selectKind(availableKinds.value[0] ?? "run");
  else draft.yards = distance;
});
watch(
  [() => state.value.phase, () => state.value.possession],
  () => {
    if (game.isReceiving()) return;
    Object.assign(draft, game.blankInput());
    ruling.value = null;
    selectKind(availableKinds.value[0] || "run");
  },
  { flush: "sync" },
);
watch(
  () => draft.result,
  () => {
    if (["incomplete", "interception"].includes(draft.result)) draft.yards = 0;
  },
);
const returnKind = computed(() => returnType(draft, state.value));
const offensiveTouchdown = computed(() =>
  ["run", "pass"].includes(draft.kind) && !draft.throwaway &&
  ["normal", "fumble-kept"].includes(draft.result) && fumbleEnd.value === undefined,
);
const kickRecovery = computed(() => draft.result === "muff" ||
  (["fieldgoal", "punt"].includes(draft.kind) &&
    draft.result === "blocked" && draft.recoveryTeam === state.value.possession));
const touchdownGain = computed(() => !!(
  (offensiveTouchdown.value && draft.yards === 100 - state.value.ball) ||
  (returnKind.value && draft.returns?.at(-1)?.to === 100 && !draft.returns.at(-1)?.fumbled) ||
  (kickRecovery.value && draft.returnSpot === 100)
));
const selectedResult = computed(() => {
  if (touchdownGain.value && draft.kind === "run") return null;
  return draft.result === "fumble-touchback" ? "fumble" : draft.result;
});
const awardedTry = computed(() => {
  const play = preview.value;
  return touchdownGain.value && play?.touchdown && !play.after.ended && play.after.phase === "try"
    ? play.after.possession : undefined;
});
watch(awardedTry, (team) => {
  // A changed penalty or recovery can cancel a score or transfer it to the opponent.
  if (!team || (conversion.value && team !== conversionSide.value)) {
    conversion.value = null;
    conversionOpen.value = false;
  }
});
function selectResult(result: PlayInput["result"]) {
  const wasOffensiveTouchdown = offensiveTouchdown.value && touchdownGain.value;
  if (result === draft.result && !wasOffensiveTouchdown) return;
  if (wasOffensiveTouchdown) draft.yards = 0;
  const previousSpot = initialReturnSpot(state.value, draft);
  const knownTouch = draft.result === "faircatch" ? draft.fairCatchSpot : draft.returns?.[0]?.from;
  const puntYards = draft.measurePunt && draft.creditedYards == null
    ? measuredPunt(state.value, draft) : undefined;
  draft.result = result;
  clearIncompatibleDetails(draft);
  // A change in the recovery team must not transfer a jersey credit.
  draft.recoveredBy = "";
  clearReturnDetails(draft);
  if (result === "fumble") draft.recoveryAtEnd = true;
  if (draft.kind === "punt" && (draft.yards || puntYards !== undefined)) {
    if (puntYards !== undefined) draft.yards = ["blocked", "muff"].includes(result) ? 0 : puntYards;
    if (result === "faircatch") draft.fairCatchSpot = previousSpot;
    if (result === "out" || result === "downed") draft.returnSpot = Math.max(1, previousSpot);
  }
  selectKickOut(draft, state.value);
  if (result === "muff") selectMuff(draft, state.value, knownTouch);
  if (result === "blocked") selectBlock(draft, state.value);
  if (["incomplete", "interception"].includes(result)) draft.laterals = [];
  ruling.value = null;
}
function applyRuling(edited: PlayInput) {
  if (ruling.value === "returns") {
    draft.returns = edited.returns;
    const recovery = recoverySpot(draft);
    if (recovery !== undefined) draft.yards = recovery - state.value.ball;
    if (draft.blockType && draft.returns?.length) draft.returnSpot = draft.returns[0]!.from;
    draft.interceptor = edited.interceptor;
    draft.recoveredBy = edited.recoveredBy;
  }
  if (ruling.value === "laterals") draft.laterals = edited.laterals;
  if (ruling.value === "penalties") {
    draft.penalties = edited.penalties;
    draft.untimedAfter = !!edited.penalties?.length && edited.untimedAfter;
  }
  ruling.value = null;
}
function selectTouchdown(firstSpot?: number) {
  if (returnKind.value) {
    if (!markReturnTouchdown(draft, state.value, firstSpot)) {
      if (!draft.returns?.length) returnSpotOpen.value = true;
      return;
    }
  } else if (kickRecovery.value) {
    if (draft.blockType && draft.blockRunFrom == null)
      draft.blockRunFrom = Math.min(draft.returnSpot, state.value.ball);
    draft.returnSpot = 100;
    draft.kickSpotOverride = true;
  } else if (offensiveTouchdown.value) {
    draft.yards = 100 - state.value.ball;
    draft.creditedYards = null;
  } else {
    return;
  }
  returnSpotOpen.value = false;
  if (awardedTry.value) {
    conversionOpen.value = true;
  }
}
const tryTeam = computed(() => awardedTry.value ?? state.value.possession);
const tryPlayers = computed(() => fieldRoster.value.filter((p) => p.team === tryTeam.value));
const tryKicker = computed(() => selectionMode.value === "recent"
  ? suggestedPlayers(plays.value, tryTeam.value, "pat", tryPlayers.value, game.isDemo.value).player : "");
const tryQuarterback = computed(() => {
  if (selectionMode.value === "off") return "";
  if (tryTeam.value === state.value.possession && draft.kind === "pass" && draft.player) return draft.player;
  return suggestedPlayers(plays.value, tryTeam.value, "pass", tryPlayers.value, game.isDemo.value).player;
});
function selectConversion(choice: TryChoice | null) {
  conversionSide.value = awardedTry.value;
  conversion.value = conversionSide.value ? choice : null;
  conversionOpen.value = false;
}
const inferCurrentYards = computed(() => settings.value.showYardCounter === false && canInferYardage(draft));
function confirmPendingSpot(spot = pendingSpot.value) {
  try {
    const play = game.confirmYardage(spot);
    persistDraft();
    if (!game.storageError.value) notifySavedPlay(play);
  } catch (e) { warn((e as Error).message); }
}
const gains = [1, 5, 10, 20, 50];
const losses = gains.map((yards) => -yards);
const penaltyYards = computed(() => draft.kind === "penalty");
const lossOnly = computed(() => ["sack", "kneel", "grounding", "wildsnap"].includes(draft.kind));
const yardSteps = computed(() => penaltyYards.value ? gains : lossOnly.value ? losses : [...gains, ...losses]);
function addYards(change: number) {
  const minimum = penaltyYards.value ? 0 : -state.value.ball;
  const maximum = penaltyYards.value ? 110 : lossOnly.value ? 0 : 100 - state.value.ball;
  draft.yards = Math.min(maximum, Math.max(minimum, (Number(draft.yards) || 0) + change));
}
const fieldEditable = computed(() => fumbleEnd.value === undefined && showYards.value && ["run", "pass", "sack", "kneel"].includes(draft.kind));
function chooseSpot(spot: number) {
  if (fieldEditable.value) draft.yards = spot - state.value.ball;
}
function setScoreboardSpot(spot: number) {
  if (pendingYardage.value) {
    pendingSpot.value = spot;
    if (page.value !== "live") navigate("live");
  }
  else changeSituation({ ball: spot });
}
function notifySavedPlay(play: Play) {
  notify(playFeedback(play, locale.value));
  const next = state.value;
  if (!next.ended && play.before.possession !== next.possession && next.phase !== "kickoff") {
    const team = (side: Team) => side === "home" ? club.value.short : club.value.opponentShort;
    possessionChange.value = { from: team(play.before.possession), to: team(next.possession), id: play.id };
    clearTimeout(possessionTimeout);
    possessionTimeout = setTimeout(() => { possessionChange.value = undefined; }, 2450);
  }
}
function reviewPlay(play: Play, section: ReviewSection = "main", queue?: ReviewQueue) {
  reviewBatch.value = queue;
  reviewSection.value = section;
  driveOpen.value = false;
  reviewError.value = "";
  reviewing.value = play;
}
const saveLocked = ref(false);
let saveUnlock: ReturnType<typeof setTimeout>;
onBeforeUnmount(() => clearTimeout(saveUnlock));
function savePlay() {
  if (saveLocked.value) return;
  try {
    if (pendingYardage.value) throw new Error("Bitte zuerst die nächste Ballposition bestätigen.");
    const problem = creditError(draft);
    if (problem) throw new Error(problem);
    const input = editableInput(draft);
    clearIncompatibleDetails(input);
    const infer = inferCurrentYards.value && !touchdownGain.value;
    const proposedSpot = state.value.ball + Number(input.yards);
    const p = game.save({
      ...input, recordedBy: scorer.value?.name,
      ...(infer ? { yards: 0, creditedYards: null, autoYardsPending: true } : { autoYardsPending: false }),
    }, conversion.value);
    // A second tap would otherwise log the defaults for the next snap.
    saveLocked.value = true;
    saveUnlock = setTimeout(() => { saveLocked.value = false; }, 450);
    resetDraft();
    // In spot mode the large field can suggest the endpoint. The pending
    // play still needs the operator's confirmation before it affects stats.
    if (p.autoYardsPending && Number.isInteger(proposedSpot) && proposedSpot > 0 && proposedSpot < 100) {
      pendingSpot.value = proposedSpot;
      persistDraft();
    }
    nextTick(() => window.scrollTo({ top: 0 }));
    if (!p.autoYardsPending && !game.storageError.value) notifySavedPlay(p);
  } catch (e) {
    error.value = (e as Error).message;
  }
}
const historyLocked = ref(false);
const redoConfirm = ref(false);
const historyControls = computed(() => ({
  canUndo: !!plays.value.length || game.canUndoControl.value,
  canRedo: game.canRedo.value,
  locked: historyLocked.value,
}));
let historyUnlock: ReturnType<typeof setTimeout>;
let recoveredDraft = "";
onBeforeUnmount(() => clearTimeout(historyUnlock));
watch(game.canRedo, (enabled) => {
  if (enabled) return;
  redoConfirm.value = false;
  recoveredDraft = "";
});
function lockHistory() {
  historyLocked.value = true;
  clearTimeout(historyUnlock);
  historyUnlock = setTimeout(() => { historyLocked.value = false; }, 400);
}
function redoPlay(confirmed = false) {
  if (!game.canRedo.value || historyLocked.value) return;
  if (!confirmed && serializeDraft() !== recoveredDraft) {
    redoConfirm.value = true;
    return;
  }
  redoConfirm.value = false;
  const edit = game.redo();
  if (!edit) return;
  lockHistory();
  error.value = "";
  installDraft(readDraft(edit.draft ?? null, currentAnchor()));
  persistDraft();
  recoveredDraft = serializeDraft();
  if (!game.storageError.value)
    notify(edit.play ? "Spielzug wiederhergestellt" : "Spielkontrolle wiederhergestellt");
}
function undoPlay() {
  if (historyLocked.value || !historyControls.value.canUndo) return;
  const before = serializeDraft();
  lockHistory();
  clearTimeout(saveUnlock);
  saveLocked.value = false;
  if (game.canUndoControl.value) {
    game.undoControl(before);
    persistDraft();
    recoveredDraft = serializeDraft();
    if (!game.storageError.value) notify("Letzte Spielkontrolle zurückgenommen.");
    return;
  }
  const last = game.undo(before);
  if (last) {
    Object.assign(draft, editableInput(last));
    conversion.value = null;
    error.value = "";
    moreKinds.value = state.value.phase === "scrimmage" && !["run", "pass"].includes(draft.kind);
    persistDraft();
    ruling.value = null;
    recoveredDraft = serializeDraft();
    navigate("live");
    if (!game.storageError.value) notify("Spielzug zurückgenommen");
  }
}
const series = computed(() => driveStatus(plays.value, state.value));
const currentDrive = computed(() => series.value.current);
const driveCount = computed(() => currentDrive.value?.plays ?? 0);
const driveYards = computed(() => currentDrive.value?.yards ?? 0);
const printReport = shallowRef<MatchReportData | null>(null);
function openReport(entry?: ArchivedGame) {
  const source = entry?.game ?? {
    club: club.value, plays: plays.value, roster: roster.value, override: state.value,
    isDemo: game.isDemo.value, playedOn: game.playedOn.value,
  };
  printReport.value = matchReport(source, entry?.season ?? game.season.value, locale.value);
}
function exportFile(format: "json" | "csv", archive?: ArchivedGame) {
  const content =
    format === "json"
      ? game.exportSnapshot(serializeDraft())
      : buildGameCsv(archive?.game.plays ?? plays.value, archive?.game.club ?? club.value, locale.value);
  const started = new Date();
  const filename = format === "json" ? backupName(club.value.short, started)
    : archive ? archiveFilename(archive) : "midfield-" + club.value.short.toLowerCase() + ".csv";
  downloadText(content, filename);
  if (format === "json") void rememberExport(content, started);
  notify(t("{format}-Download gestartet", { format: format.toUpperCase() }));
}
function exportPlayers() {
  const csv = buildPlayerCsv(plays.value, roster.value, club.value, locale.value);
  downloadText(csv, "midfield-players-" + club.value.short.toLowerCase() + ".csv");
  notify(t("{format}-Download gestartet", { format: "CSV" }));
}
const reloadConfirm = ref(false);
function reloadGame() {
  if (!game.reloadStored()) {
    warn("Der andere Spielstand konnte nicht geladen werden.");
    return;
  }
  loadDraft();
  reloadConfirm.value = false;
  notify("Spielstand geladen");
}
const backupError = ref("");
const demoConfirm = ref(false);
const resuming = shallowRef<ArchivedGame | null>(null);
const lastPaused = computed(() => game.isDemo.value
  ? game.archive.value.findLast((entry) => !entry.game.isDemo && !gameScore(entry.game)?.ended)
  : undefined);
watch([drawer, preference], () => {
  demoConfirm.value = false;
  backupError.value = "";
});
function resetDraft() {
  error.value = "";
  Object.assign(draft, game.blankInput());
  selectKind(availableKinds.value[0] || "run");
  callOpen.value = true;
  moreKinds.value = false;
  detailsOpen.value = false;
  ruling.value = null;
  situationSection.value = null;
  pendingSpot.value = state.value.ball;
  persistDraft();
}
function showRestoredGame(message: string) {
  clearMatchFilters();
  backupError.value = "";
  resetConfirm.value = demoConfirm.value = false;
  resuming.value = null;
  callOpen.value = true;
  fieldOpen.value = false;
  loadDraft();
  navigate("live");
  notify(message);
}
function askResume(entry: ArchivedGame) {
  backupError.value = "";
  resuming.value = entry;
}
function resumeMatch() {
  if (!resuming.value) return;
  try {
    game.resumeGame(resuming.value, serializeDraft());
    showRestoredGame("Spiel fortgesetzt");
  } catch (e) {
    backupError.value = (e as Error).message;
  }
}
function openNewGame() {
  backupError.value = "";
  drawer.value = null;
  resetConfirm.value = true;
}
function newMatch(demo = false, options?: NewGameOptions) {
  try {
    if (demo) game.loadDemo(serializeDraft());
    else game.reset(options, serializeDraft());
    showRestoredGame(demo ? "Demospiel geladen" : "Neues Spiel angelegt");
  } catch (e) {
    backupError.value = (e as Error).message;
  }
}
function updateTryPlayers(update: (input: PlayInput, before: State) => PlayInput) {
  const choice = conversion.value;
  const before = preview.value?.after;
  if (!choice || !before || before.phase !== "try") return;
  const input = update(tryInput(choice), before);
  conversion.value = { ...choice, player: input.player || undefined, target: input.target || undefined };
}
function updateDraftNumber(team: Team, from: string, to: string) {
  updateTryPlayers((input, before) => changePlayerNumber(input, before, team, from, to));
  Object.assign(draft, changePlayerNumber(draft, state.value, team, from, to));
}
// A profile with a padded number may be added while a play is still in progress.
watch(roster, (next) => {
  if (!draftReady || game.isReceiving()) return;
  const link = rosterLinker(next);
  link(draft, state.value);
  updateTryPlayers((input, before) => { link(input, before); return input; });
});
function finishPeriod(first?: Team) {
  try {
    if (first) game.overtime(first);
    else game.endGame();
    resetDraft();
  } catch (e) {
    warn((e as Error).message);
  }
}
const secondHalfKicker = ref(game.secondHalfKicker.value);
watch([game.secondHalfKicker, game.gameId, () => state.value.quarter], () => {
  secondHalfKicker.value = game.secondHalfKicker.value;
});
function advanceQuarter() {
  try {
    game.nextQuarter(secondHalfKicker.value);
    resetDraft();
    notify("Nächstes Quarter gestartet");
  } catch (e) {
    warn((e as Error).message);
  }
}
</script>

<template>
  <PlayerProfileLink
    v-if="profileHash"
    :key="profileHash"
    :hash="profileHash"
    :profiles="game.profiles.value"
    :home="club.name"
    :away="club.opponent"
    :accept="game.acceptProfile"
    :style="theme" :night="settings.night"
    @close="closeProfile"
  />
  <div
    v-else
    class="app-shell"
    @pointerdown.capture="flashButton"
    @click.capture="($event.detail === 0) && flashButton($event)"
    :data-ready="game.ready.value"
    :data-offline-phase="offline.phase.value"
    :class="{
      'focus-mode': page === 'live',
      'field-open': fieldOpen,
      'night-mode': settings.night,
      'similar-colors': contrastRatio(club.primary, club.secondary) < 3,
      'subtle-primary': contrastRatio(club.primary, settings.night ? '#1a2922' : '#fffdf5') < 3,
      'native-live': page === 'live',
    }"
    :style="theme"
  >
    <FieldlineDialog v-if="redoConfirm" :title="t('Eingabe ersetzen?')" @close="redoConfirm = false">
      <p>{{ t("Beim Wiederholen kehrt der vorherige Entwurf zurück. Deine Änderungen seit der Rücknahme gehen dabei verloren.") }}</p>
      <div class="drawer-actions">
        <button type="button" class="button light" @click="redoConfirm = false">{{ t("Abbrechen") }}</button>
        <button type="button" class="button primary" @click="redoPlay(true)">{{ t("Redo") }}</button>
      </div>
    </FieldlineDialog>
    <FieldlineDialog v-if="reloadConfirm" :title="t('Stand laden')" @close="reloadConfirm = false">
      <p>{{ t("Der Stand aus dem anderen Tab ersetzt deine ungesicherten Eingaben. Hast du sie gesichert?") }}</p>
      <div class="drawer-actions">
        <button type="button" class="button light" @click="reloadConfirm = false">{{ t("Abbrechen") }}</button>
        <button type="button" class="button primary" @click="reloadGame">{{ t("Stand laden") }}</button>
      </div>
    </FieldlineDialog>
    <ResumeGameDialog v-if="resuming" :entry="resuming" :demo="game.isDemo.value" :current="club"
      :pending="!!pendingYardage" :error="backupError" @close="resuming = null"
      @confirm="resumeMatch" @capture="resuming = null; navigate('live')" />
    <NewGameDialog v-if="resetConfirm" :club="club" :roster="roster" :season="game.season.value" :minutes="settings.quarterMinutes"
      :has-game="!!plays.length || !!adjustments.length || !!state.ended || hasOpeningInput(draft, state)"
      :demo="game.isDemo.value" :pending="!!pendingYardage" :error="backupError"
      @close="resetConfirm = false" @start="newMatch(false, $event)" @resume="resetConfirm = false; navigate('live')" />
    <ReviewPlay
      v-if="reviewing"
      :key="reviewing.id"
      :play="reviewing"
      :field-direction="directionFor(reviewing.before)"
      :section="reviewSection"
      :queue="reviewBatch"
      :has-next="!!nextInBatch"
      @skip="advanceReview"
      :simulate="game.reviewImpact"
      :revisions="game.revisions.value.filter((revision) => revision.id === reviewing?.id)"
      :season="game.season.value"
      :playbook="playbook"
      :roster="fieldRoster"
      :home="club.short"
      :away="club.opponentShort"
      @close="reviewing = null"
      @save="correctPlay"
      ><p v-if="reviewError" class="error-message" role="alert">
        {{ t(reviewError) }}
      </p></ReviewPlay
    >
    <div v-if="possessionChange" :key="possessionChange.id" class="possession-popup" role="status">
      <small>{{ t("Ballbesitz wechselt") }}</small>
      <span>{{ possessionChange.from }}</span><ArrowRight :size="24" /><strong>{{ t("{team} am Ball", { team: possessionChange.to }) }}</strong>
    </div>
    <div class="workspace">
      <header class="topbar">
        <div class="breadcrumb">
          <button
            class="app-wordmark"
            :aria-label="t('MIDFIELD Spielübersicht')"
            @click="navigate('setup')"
          >
            <img :src="settings.night ? '/midfield-logo-white.png' : '/midfield-logo-black.png'" alt="" /></button
          ><span class="topbar-divider"></span
          ><strong class="current-view">{{
            t(nav.find((n) => n.id === page)?.name ?? "")
          }}</strong
          ><span v-if="game.isDemo.value" class="demo-pill">DEMO</span>
        </div>
        <nav class="tab-dock" :aria-label="t('Ansichten')">
          <button
            v-for="(item, index) in nav"
            :key="item.id"
            :class="{ active: page === item.id, 'secondary-tab': index >= 4 }"
            :aria-current="page === item.id ? 'page' : undefined"
            @click="navigate(item.id)"
          >
            <component :is="item.icon" :size="22" /><span>{{
              t(item.name)
            }}</span>
          </button>
          <button
            class="more-tabs"
            :class="{ active: nav.slice(4).some((item) => item.id === page) }"
            :aria-expanded="drawer === 'menu'"
            aria-haspopup="dialog"
            @click="drawer = 'menu'"
          >
            <Menu :size="22" /><span>{{ t("Mehr") }}</span>
          </button>
        </nav>
        <div class="topbar-right">
          <ScorerMenu v-model="scorer" />
          <select
            class="language-switch"
            :aria-label="t('Sprache')"
            :value="locale"
            @change="changeLanguage"
          >
            <option value="de" lang="de">DE</option>
            <option value="en" lang="en">EN</option>
          </select>
          <button
            class="icon-button theme-toggle"
            :aria-label="
              t(
                settings.night
                  ? 'Tagmodus aktivieren'
                  : 'Nachtmodus aktivieren',
              )
            "
            @click="settings.night = !settings.night"
          >
            <Sun v-if="settings.night" :size="19" /><Moon v-else :size="19" />
          </button>
          <span class="save-state" v-if="!saveWarning">
            <CheckCheck :size="16" />{{ t(status === "Lokal gespeichert" ? "Gesichert" : status) }}
          </span>
          <button
            type="button"
            class="offline-state"
            :class="{ ready: offline.available.value, attention: offline.failure.value || offline.update.value }"
            :aria-label="t(offline.label.value)"
            :title="t(offline.label.value)"
            @click="openSettings('tablet')"
          >
            <CircleAlert v-if="offline.failure.value" :size="19" />
            <HardDriveDownload v-else-if="offline.update.value" :size="19" />
            <WifiOff v-else-if="!offline.online.value" :size="19" />
            <HardDrive v-else :size="19" />
            <span>{{ t(offline.label.value) }}</span>
            <Check v-if="offline.available.value && !offline.failure.value && !offline.update.value" class="offline-check" :size="12" :stroke-width="3" />
          </button>
          <button
            class="icon-button settings-access"
            :aria-label="t('Einstellungen')"
            :title="t('Einstellungen')"
            @click="openSettings('club')"
          >
            <Palette :size="19" /></button
          ><button
            class="icon-button"
            :aria-label="t('Anleitung öffnen')"
            @click="drawer = 'help'"
          >
            <CircleHelp :size="20" />
          </button>
        </div>
      </header>
      <div v-if="saveWarning" class="storage-alert" role="alert">
        <div>
          <strong>{{ t("Speicherung prüfen") }}</strong>
          <p>{{ t(saveWarning) }}</p>
        </div>
        <button v-if="game.storageConflict.value" type="button" class="button light" @click="reloadConfirm = true">
          {{ t("Stand laden") }}
        </button>
        <button v-else-if="game.recoveryData.value !== null" class="button light" @click="openSettings('data')">
          {{ t("Sicherung laden") }}
        </button>
        <button v-else class="button light" @click="retrySave">
          {{ t("Erneut") }}
        </button>
        <button v-if="game.recoveryData.value !== null" type="button" class="button light"
          @click="downloadText(game.recoveryData.value!, 'midfield-originaldaten.json')">{{ t("Original sichern") }}</button>
        <button v-else class="button light" @click="exportFile('json')">
          {{ t("Sichern") }}
        </button>
      </div>
      <main
        id="main-content"
        tabindex="-1"
        :aria-label="t(nav.find((n) => n.id === page)?.name ?? '')"
      >
        <div v-if="['setup', 'dashboard', 'history', 'season'].includes(page)" class="page-heading view-heading">
          <div>
            <h1>{{ t(page === "setup" ? "Spieltag" : page === "season" ? "Saisonübersicht" : page === "dashboard" ? "Spielanalyse" : "Spielverlauf") }}</h1>
            <p v-if="page === 'setup'">{{ game.isDemo.value
              ? t("Demospiel mit Beispieldaten. Alle Funktionen sind direkt ausprobierbar.")
              : t("Saison") + " " + game.season.value }}</p>
          </div>
          <div v-if="page !== 'season'" class="heading-actions">
            <button v-if="page === 'setup' && lastPaused" type="button" class="button light resume-last" @click="askResume(lastPaused)">
              <RotateCcw :size="18" /> {{ t("Spiel fortsetzen") }}
            </button>
            <button v-if="page === 'setup'" type="button" class="button primary launch-new" @click="openNewGame">
              <Plus :size="18" /> {{ t("Neues Spiel") }}
            </button>
            <button v-else type="button" class="button match-link" @click="navigate('live')">
              <Radio :size="18" />
              <b>{{ club.short }} {{ state.home }} : {{ state.away }} {{ club.opponentShort }}</b>
              <span>{{ state.ended ? "Final" : [periodText(state), state.overtime ? t("Serie {series}/2", { series: state.overtime.series }) : clockLabel(state.clock)].join(" · ") }}</span>
              <ChevronRight :size="16" />
            </button>
            <button class="button light export-button" aria-haspopup="dialog" @click="openSettings('data')">
              <ArrowDownToLine :size="17" /> {{ t("Export") }}
            </button>
          </div>
        </div>
        <h1 v-else-if="page !== 'roster'" class="visually-hidden">{{ t(nav.find((n) => n.id === page)?.name ?? "") }}</h1>
        <FieldlineScore
          v-if="page === 'live' || page === 'setup'"
          :pending="!!pendingYardage"
          :left="attackLeft"
          :notice="inlineNotice ? t(toast) : ''"
          :end-spot="pendingYardage ? pendingSpot : undefined"
          :state="state"
          :club="club"
          @settings="openSettings"
          :expanded="situationSection"
          @situation="toggleSituation"
          @spot="setScoreboardSpot"
        />
        <SituationEditor
          v-model:kicking="secondHalfKicker" :left="attackLeft"
          v-if="situationSection" :section="situationSection" :state="state" :home="club.short" :away="club.opponentShort"
          :clock-limit="Math.max(settings.quarterMinutes * 60, state.clock)" :play-clock-default="settings.playClock" :can-undo="game.canUndoControl.value"
          @close="situationSection = null" @section="situationSection = $event" @change="changeSituation"
          :latest="plays.at(-1)" :challenges="game.challenges.value" @challenge="recordChallenge"
          @timeout="runAction(() => game.timeout($event))" @next-first="runAction(() => game.nextOvertimeFirst($event))" @undo="undoPlay"
          @advance="advanceQuarter" @overtime="finishPeriod" @end="finishPeriod()"
          @end-clock="draft.elapsed = $event; draft.elapsedRecorded = true; draft.timeEstimated = false; situationSection = null"
        />

        <template v-if="page === 'setup'">
          <section class="game-launch">
            <div>
              <span class="eyebrow">{{
                t(state.ended ? "SPIEL BEENDET" : "AKTUELLER SPIELSTAND")
              }}</span>
              <h2>{{ pendingYardage ? t("Ballposition offen") : state.ended ? t("Spiel beendet") : activeTeam + " · " + currentSituation + " · " + spotLabel(state.ball) }}</h2>
              <p>
                {{ t("{plays} erfasst", { plays: playCount(plays.length) }) }} ·
                {{
                  t(game.isDemo.value ? "Beispieldaten" : "Auf diesem Gerät")
                }}
              </p>
            </div>
            <button class="button primary" @click="navigate('live')">
              <Radio :size="20" />{{ t(state.ended ? "Zum Spiel" : "Erfassen")
              }}<ArrowRight :size="20" />
            </button>
          </section>
          <div class="setup-cards">
            <button class="setup-card offense-card" @click="startSide('home')">
              <span class="setup-card-icon"><ArrowUpRight :size="34" /></span
              ><strong>{{ t("Offense") }}</strong>
              <p>
                {{ t("Yards, Conversions und Playcalls.") }}
              </p>
              <span class="setup-card-footer"
                >{{ playCount(homeStats.plays) }} <i>·</i>
                {{ formatAverage(homeStats.ypp) }} {{ t("Yds / Play") }}
                <ArrowRight :size="22"
              /></span></button
            ><button class="setup-card defense-card" @click="startSide('away')">
              <span class="setup-card-icon"><Shield :size="34" /></span
              ><strong>{{ t("Defense") }}</strong>
              <p>
                {{ t("Zugelassene Yards und Defense-Credits.") }}
              </p>
              <span class="setup-card-footer"
                >{{ playCount(awayStats.plays) }} <i>·</i>
                {{ formatAverage(awayStats.ypp) }} {{ t("Yds / Play zugelassen") }}
                <ArrowRight :size="22"
              /></span>
            </button>
          </div>
          <div class="setup-tools">
            <button class="panel" @click="navigate('playbook')">
              <BookOpen :size="24" /><span
                ><strong>{{ t("Playbook") }}</strong
                ><small
                  >{{ playbook.length }}
                  {{ t("eigene Begriffe · Offense & Defense") }}</small
                ></span
              ><ChevronRight :size="18" /></button
            ><button class="panel" @click="openSettings('club')">
              <Palette :size="24" /><span
                ><strong>{{ t("Club & Spiel") }}</strong
                ><small>{{
                  t("Logo, Farben, Gegner und Quarterlänge")
                }}</small></span
              ><ChevronRight :size="18" />
            </button></div
        ></template>
        <template v-else-if="page === 'playbook'"
          ><PlaybookEditor v-model="playbook" v-model:templates="templates"
        /></template>
        <template v-else-if="page === 'live'">
          <PendingYardage v-if="pendingYardage" :left="attackLeft" v-model="pendingSpot" :play="pendingYardage"
            :home="club.short" :away="club.opponentShort"
            @confirm="confirmPendingSpot()" @undo="undoPlay" />
          <GameBreak v-else-if="atBreak" :state="state" :home="club.short" :away="club.opponentShort"
            v-model:kicking="secondHalfKicker" :kick-distance="eligibleKick" @kick="selectKind('faircatchkick')"
            @advance="advanceQuarter"
            @overtime="finishPeriod" @end="finishPeriod()" @clock="toggleSituation('clock')" @navigate="navigate" @report="openReport()" @backup="exportFile('json')">
            <template #history><HistoryButtons v-bind="historyControls" @undo="undoPlay" @redo="redoPlay()" /></template>
          </GameBreak>
          <div v-else class="live-layout">
            <div class="capture-column">
              <section
                class="fieldline-context"
                :aria-label="t('Spielsituation')"
              >
                <div class="fieldline-context-row">
                  <button
                    @click="toggleSituation('field')"
                    :aria-expanded="situationSection === 'field'"
                    :aria-label="t('Ballspot korrigieren')"
                  >
                    <small>{{ t("Spot") }}</small
                    ><strong>{{ spotLabel(state.ball) }}</strong
                    ><ChevronDown :size="15" />
                  </button>
                  <button @click="toggleSituation('field')" :aria-expanded="situationSection === 'field'">
                    <small>{{ t("Hashmark") }}</small><strong>{{ t(state.hash === "left" ? "Links" : state.hash === "right" ? "Rechts" : "Mitte") }}</strong>
                  </button>
                  <button ref="fieldToggle" @click="toggleField" :aria-expanded="fieldOpen" :aria-label="t(fieldOpen ? 'Feld schließen' : 'Feld öffnen')">
                    <span class="field-label">{{ t("Spielfeld") }}</span><span class="short-field-label">{{ t("Feld") }}</span> <ChevronDown :size="15" />
                  </button>
                  <button type="button" class="game-controls" :aria-label="t('Timeouts & Quarter')" :aria-expanded="situationSection === 'controls'" @click="toggleSituation('controls')">
                    <Timer :size="17" /> <span>{{ t("Timeouts") }}</span>
                    <strong>{{ state.timeouts?.home ?? 3 }} · {{ state.timeouts?.away ?? 3 }}</strong>
                  </button>
                  <button v-if="state.phase === 'scrimmage'" type="button" class="fieldline-drive"
                    :aria-label="'Drive ' + series.number + ' · ' + playCount(driveCount) + ' · ' + driveYards + ' Yds'"
                    aria-haspopup="dialog" :aria-expanded="driveOpen" @click="driveOpen = true">
                    <small>{{ t("Drive") }} {{ series.number }}</small>
                    <span class="drive-progress">{{ playCount(driveCount) }} · {{ driveYards }} {{ Math.abs(driveYards) === 1 ? "Yd" : "Yds" }}</span> <ChevronRight :size="16" />
                  </button>
                  <button v-else type="button" class="fieldline-drive" :aria-label="t('Alle Drives')"
                    @click="startSide(state.possession, 'drives')">
                    <small>Drives</small><ChevronRight :size="16" />
                  </button>
                </div>
                <DriveSummary v-if="driveOpen" :plays="plays" :drive="currentDrive?.group ?? []" :number="series.number" :count="driveCount" :yards="driveYards" :state="state" :team="activeTeam"
                  :club="club" :roster="roster" :formation="draft.formation"
                  @close="driveOpen = false" @drives="startSide(state.possession, 'drives')" @analysis="startSide(state.possession)" @history="navigate('history')" @review="reviewPlay" />
                <FootballField v-if="fieldOpen" :state="state" :direction="fieldDirection"
                  :interactive="fieldEditable" :gain="fumbleEnd === undefined ? draft.yards : fumbleEnd - state.ball" :pending="inferCurrentYards"
                  :minimum="inferCurrentYards ? 1 : 0"
                  :maximum="lossOnly ? state.ball : inferCurrentYards && !touchdownGain ? 99 : 100"
                  :team="activeTeam" :opponent="defenseTeam" @face="face" @spot="chooseSpot" @close="toggleField" />
              </section>
              <div class="panel-heading capture-heading">
                <h2 id="capture-title">{{ t("Spielzug erfassen") }}</h2>
                <div class="capture-header-actions">
                  <OpponentDefense v-model:templates="templates" v-if="state.possession === 'home' && state.phase === 'scrimmage' && !state.ended"
                    :draft="draft" :entries="playbook" :team="club.opponentShort" :previous="opponentCall" side="defense" @select="selectCall" />
                  <HistoryButtons v-bind="historyControls" @undo="undoPlay" @redo="redoPlay()" />
                </div>
              </div>
              <section class="panel capture-panel" aria-labelledby="capture-title">
                <div
                  class="fieldline-entry"
                  :class="{ 'without-yards': !showYards && !kickPanel }"
                >
                  <div class="fieldline-choices">
                    <div class="play-type-grid" role="group" :aria-label="t('Spielzug')">
                      <button v-if="eligibleKick !== undefined" type="button" class="fair-catch-kick"
                        :class="{ selected: draft.fairCatchKick }" :aria-pressed="!!draft.fairCatchKick"
                        @click="selectKind(draft.fairCatchKick ? 'run' : 'faircatchkick')">
                        <Target :size="19" /> Fair Catch Kick · {{ eligibleKick }} Yds
                        <span v-if="draft.fairCatchKick">{{ t("Zurück") }}</span>
                      </button>
                      <button v-if="regulationTry(state) === 'optional'" type="button" class="skip-try"
                        @click="finishPeriod()">{{ t("Ohne Try beenden") }}</button>
                      <template v-for="kind in visibleKinds" :key="kind">
                      <button
                        :class="{ selected: selectedKind === kind }"
                        :aria-pressed="selectedKind === kind"
                        @click="selectedKind !== kind && selectKind(kind)"
                      >
                        <component
                          :is="
                            kind === 'run'
                              ? ArrowRight
                              : kind === 'pass'
                                ? ArrowUpRight
                                : kind === 'penalty'
                                  ? Flag
                                  : kind === 'sack'
                                    ? Shield
                                    : kind === 'kneel'
                                      ? ArrowLeft
                                      : kind === 'spike'
                                        ? ArrowDownToLine
                                        : Target
                          "
                          :size="22"
                        /><span>{{ t(kindLabel(kind)) }}</span
                        ><small>{{ availableKinds.indexOf(kind) + 1 }}</small>
                      </button>
                      <button v-if="kind === 'pass'" type="button" class="more-kinds" :aria-expanded="moreKinds" @click="moreKinds = !moreKinds">
                        <Minus v-if="moreKinds" :size="18" /><Plus v-else :size="18" />{{ t(moreKinds ? "Weniger" : "Mehr") }}
                      </button>
                      </template>
                    </div>
                  <div
                    v-if="['run', 'pass', 'sack'].includes(draft.kind)"
                    class="input-section fieldline-direction"
                  >
                    <div class="segmented direction" role="group" :aria-label="t('Richtung')">
                      <button
                        v-for="direction in ['Links', 'Mitte', 'Rechts']"
                        :key="direction"
                        :class="{ selected: draft.direction === direction }"
                        :aria-pressed="draft.direction === direction"
                        @click="draft.direction = draft.direction === direction ? 'Nicht erfasst' : direction"
                      >
                        <ArrowLeft v-if="direction === 'Links'" :size="16" />
                        <ArrowUp v-else-if="direction === 'Mitte'" :size="16" />
                        <ArrowRight v-else :size="16" />{{ t(direction) }}
                      </button>
                    </div>
                  </div>
                    <div class="capture-details" :class="{ 'pass-players': draft.kind === 'pass' && !draft.throwaway }">
                      <TryPlayers v-if="draft.kind === 'two'" :draft="draft" :players="offensePlayers" :quarterback="tryQuarterback" />
                      <div v-else class="input-section">
                        <label>{{ t(playerLabel) }}</label>
                        <div v-if="draft.kind === 'penalty'" class="segmented">
                          <button
                            :class="{ selected: draft.penaltyTeam === 'home' }"
                            @click="draft.penaltyTeam = 'home'"
                          >
                            {{ club.short }}</button
                          ><button
                            :class="{ selected: draft.penaltyTeam === 'away' }"
                            @click="draft.penaltyTeam = 'away'"
                          >
                            {{ club.opponentShort }}
                          </button>
                        </div>
                        <div
                          v-else-if="
                            draft.teamKick || [
                              'kneel',
                              'spike',
                              'grounding',
                              'wildsnap',
                            ].includes(draft.kind)
                          "
                          class="team-attribution"
                        >
                          {{ activeTeam }} {{ t("· Team-Statistik") }}
                        </div>
                        <QuickPlayer
                          v-else
                          v-model="draft.player"
                          :players="offensePlayers"
                          :label="playerLabel"
                          :suggestion="suggestions.player"
                          :preferred="
                            ['pass', 'sack', 'two'].includes(draft.kind)
                              ? ['QB', 'RB', 'WR']
                              : [
                                    'punt',
                                    'kickoff',
                                    'fieldgoal',
                                    'pat',
                                  ].includes(draft.kind)
                                ? ['K', 'P']
                                : ['RB', 'QB', 'WR']
                          "
                        />
                      </div>
                      <div v-if="draft.kind === 'pass' && !draft.throwaway" class="input-section">
                        <label>{{ t("Receiver") }}</label
                        ><QuickPlayer
                          v-model="draft.target"
                          :players="offensePlayers"
                          label="Receiver"
                          :suggestion="suggestions.target"
                          :preferred="['WR', 'TE', 'RB']"
                        />
                      </div>
                    </div>
                  </div>
                  <KickPanel v-if="kickPanel" :draft="draft" :state="state" :preview="preview?.after"
                    :home="club.short" :away="club.opponentShort" @returns="ruling = 'returns'" />
                  <div v-else-if="showYards" class="yard-entry" :class="{ 'scrimmage-yards': canInferYardage(draft) && !inferCurrentYards }">
                    <div class="yard-title">
                      <label>{{
                        t(
                          draft.kind === "penalty"
                            ? "TATSÄCHLICHE STRAF-YARDS"
                            : draft.kind === "punt"
                              ? "PUNT-YARDS"
                              : draft.kind === "fieldgoal"
                                ? "KICK-DISTANZ"
                                : "Raumgewinn",
                        )
                      }}</label>
                      <div v-if="canInferYardage(draft)" class="yard-mode" role="group" :aria-label="t('Raumgewinn-Zähler')">
                        <button type="button" :aria-pressed="!inferCurrentYards" @click="settings.showYardCounter = true">{{ t("Yards") }}</button>
                        <button type="button" :aria-pressed="inferCurrentYards" @click="settings.showYardCounter = false">{{ t("Spot") }}</button>
                      </div>
                      <span v-else>{{ t("Yards") }}</span>
                    </div>
                    <div v-if="fumbleEnd !== undefined" class="auto-instruction">
                      <strong>{{ spotLabel(fumbleEnd) }}</strong>
                      <p>{{ t("Endspot") }} · {{ fumbleEnd - state.ball }} Yds</p>
                    </div>
                    <div v-else-if="inferCurrentYards" class="auto-instruction">
                      <strong>{{ spotLabel(state.ball) }}</strong>
                      <p>{{ t("Der Raumgewinn wird aus der nächsten Ballposition berechnet.") }}</p>
                    </div>
                    <div v-else class="yard-controls">
                      <button
                        class="square-button"
                        :aria-label="t('Ein Yard weniger')"
                        @click="addYards(-1)"
                      >
                        <Minus :size="21" /></button
                      ><input
                        v-model.number="draft.yards"
                        type="number"
                        :aria-label="t('Yards')"
                        inputmode="numeric"
                        @focus="($event.target as HTMLInputElement).select()"
                        :min="penaltyYards ? 0 : -state.ball"
                        :max="penaltyYards ? 110 : lossOnly ? 0 : 100 - state.ball"
                      /><button
                        class="square-button"
                        :aria-label="t('Ein Yard mehr')"
                        @click="addYards(1)"
                      >
                        <Plus :size="21" />
                      </button>
                      <div class="quick-yards" :class="{ signed: !penaltyYards && !lossOnly }">
                        <button v-for="n in yardSteps" :key="n"
                          :class="{ 'extra-step': n === 1 || (n < 0 && n !== -5), 'loss-step': n === -5 }"
                          @click="addYards(n)">
                          {{ n > 0 ? "+" : "−" }}{{ Math.abs(n) }}
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
                <section class="fieldline-outcomes" aria-labelledby="play-results">
                  <h3 id="play-results" class="visually-hidden">{{ t("Ergebnisse") }}</h3>
                  <div class="result-options">
                    <template v-for="option in resultOptions" :key="option[0]">
                      <button type="button"
                        :class="{ selected: selectedResult === option[0] }"
                        :aria-pressed="selectedResult === option[0]"
                        @click="selectResult(option[0] as PlayInput['result'])"
                      >
                        <Check v-if="selectedResult === option[0]" :size="14" />
                        <template v-if="option[0] === 'interception'">
                          <span class="outcome-long">Interception</span><abbr aria-hidden="true">INT</abbr>
                        </template>
                        <template v-else>{{ t(option[1] ?? "") }}</template>
                      </button>
                      <button v-if="option[0] === 'normal' && draft.result === 'normal' && ['pass','run'].includes(draft.kind)"
                        type="button" class="lateral-disclosure" :aria-label="t('Laterals bearbeiten')"
                        aria-haspopup="dialog" :aria-expanded="ruling === 'laterals'" @click="ruling = 'laterals'">
                        <ChevronDown :size="16" /><span v-if="draft.laterals?.length">{{ draft.laterals.length }}</span>
                      </button>
                    </template>
                    <button v-if="offensiveTouchdown || (returnKind && !draft.returns?.at(-1)?.fumbled) || kickRecovery" type="button"
                      :class="{ selected: touchdownGain }" :aria-pressed="touchdownGain" @click="selectTouchdown()">
                      <Check v-if="touchdownGain" :size="14" /><span class="outcome-long">Touchdown</span><abbr aria-hidden="true">TD</abbr>
                    </button>
                    <button type="button" :class="{ selected: draft.penalties?.length }" aria-haspopup="dialog" :aria-expanded="ruling === 'penalties'" @click="ruling = 'penalties'">
                      <Flag :size="15" />{{ t("Strafe") }}<span v-if="draft.penalties?.length"> ({{ draft.penalties.length }})</span>
                    </button>
                  </div>
                  <button v-if="awardedTry"
                    type="button" class="subtle-button try-summary" @click="conversionOpen = true">
                    {{ conversion ? (conversion.kind === 'pat' ? 'PAT' : t('2-Point')) + ' · ' + t(conversion.result === 'good' ? 'Good' : 'Miss') : t('Try nach Touchdown') }}
                    <ChevronRight :size="15" />
                  </button>
                  <ReturnTouchdownSpot v-if="returnSpotOpen" :initial-spot="initialReturnSpot(state, draft)"
                    :allow-end-zone="returnKind === 'interception' || returnKind === 'fumble'"
                    @confirm="selectTouchdown" @close="returnSpotOpen = false" />
                  <TouchdownConversion v-if="conversionOpen" :choice="conversion" :two-only="(state.overtime?.round || 0) >= 2"
                    :players="tryPlayers" :kicker="tryKicker" :quarterback="tryQuarterback"
                    :team="tryTeam === 'home' ? club.short : club.opponentShort"
                    @choose="selectConversion" @close="conversionOpen = false" />
                  <RulingDialog v-if="ruling" :field-direction="fieldDirection" :section="ruling" :draft="draft" :state="state" :season="game.season.value"
                    :roster="fieldRoster" :home="club.short" :away="club.opponentShort" @close="ruling = null" @apply="applyRuling" />
                </section>
                <RuleChoice v-if="draft.kind === 'penalty'" v-model="draft.penaltyMode"
                  :label="t('Auswirkung auf den Down')"
                  :options="[['repeat', 'Down wiederholen · No Play'], ['first', 'Automatisches First Down'], ['loss', 'Loss of Down']]" />
                <FumbleRuling v-if="draft.result === 'fumble-kept' && ['run', 'pass', 'sack'].includes(draft.kind)"
                  :draft="draft" :state="state" :players="fieldRoster.filter(p => p.team === state.possession)" />
                <div v-if="!kickPanel && (showReturn || returnKind || draft.result === 'fumble-touchback')" class="return-row">
                  <BallSpotInput v-if="showReturn" :model-value="effectiveReturnSpot(draft, state)"
                    :label="t('Ballspot nach Ballbesitzwechsel')"
                    @update:model-value="draft.returnSpot = $event; draft.kickSpotOverride = true" />
                  <button v-if="draft.result === 'interception' && (!draft.returns?.length || draft.returns[0]?.endZone === 'touchback')"
                    type="button" class="button" :class="draft.returns?.length ? 'primary' : 'light'" :aria-pressed="!!draft.returns?.length"
                    @click="interceptionTouchback(draft, state.possession)">Touchback</button>
                  <button v-if="returnKind" type="button" class="button light" aria-haspopup="dialog" @click="ruling = 'returns'">
                    {{ t(draft.returns?.length ? 'Return ändern' : 'Return erfassen') }}
                  </button>
                  <button v-if="['fumble', 'fumble-touchback'].includes(draft.result)" type="button" class="button"
                    :class="draft.result === 'fumble-touchback' ? 'primary' : 'light'" :aria-pressed="draft.result === 'fumble-touchback'"
                    @click="selectResult(draft.result === 'fumble-touchback' ? 'fumble' : 'fumble-touchback')">
                    {{ t("Fumble in die Endzone") }}
                  </button>
                </div>
                <div ref="callTools" class="fieldline-tools">
                  <button
                    ref="callToggle"
                    class="call-summary"
                    :aria-expanded="callOpen"
                    :aria-controls="callOpen ? 'own-call' : undefined"
                    @click="toggleCalls"
                  >
                    <BookOpen :size="16" /><span
                      ><b>{{
                        unit === "offense" ? "Offense" : "Defense"
                      }}</b
                      >{{ callSummary }}</span
                    ><ChevronDown :size="16" />
                  </button>
                  <CallShortcut :draft="draft" :side="unit" :previous="ownCall" />
                  <button v-if="hasDetails" type="button" class="credits-button" aria-haspopup="dialog" :aria-expanded="detailsOpen" @click="detailsOpen = true">
                    <UserRoundCheck :size="18" /> {{ t("Details") }} <span v-if="assignedDetails">{{ assignedDetails }}</span>
                  </button>
                </div>
                <FieldlineDialog v-if="detailsOpen" :title="t('Spielzugdetails')" @close="detailsOpen = false">
                  <PlayDetails :draft="draft" :state="state" :roster="fieldRoster" :home="club.short" :away="club.opponentShort" :infer-yards="inferCurrentYards" />
                  <button class="button primary finish-details" type="button" @click="detailsOpen = false">{{ t("Übernehmen") }}</button>
                </FieldlineDialog>
                <LiveCalls
                  v-if="callOpen" v-model:templates="templates"
                  id="own-call"
                  :draft="draft"
                  :entries="playbook"
                  :side="unit"
                  @select="selectCall"
                  @done="finishCalls"
                />
                <OpponentDefense v-model:templates="templates" v-if="state.possession === 'away' && state.phase === 'scrimmage' && !state.ended"
                  :draft="draft" :entries="playbook" :team="club.opponentShort" :previous="opponentCall" side="offense" @select="selectCall" />
                <AudibleCall v-if="audibleOpen" :side="unit" :entries="playbook" :templates="templates" :draft="draft"
                  :original="callSummary || t(kindLabel(selectedKind))" @close="audibleOpen = false" />
                <PlayActionBar :summary="playSummary" :can-audible="state.phase === 'scrimmage'" @audible="audibleOpen = true" :draft="draft" :preview="previewLabel" :current="currentSituation" :show-timer="settings.showPlayTimer !== false"
                  :end-clock="settings.endClockEntry" :clock="state.clock"
                  :untimed="state.phase === 'try' || !!state.overtime || !!state.untimed || !!draft.penalties?.some((p) => p.timing === 'before')" :ended="!!state.ended" :locked="saveLocked"
                  :error="error" @save="savePlay" />
              </section>
            </div>
          </div>
        </template>

        <GameAnalysis v-else-if="page === 'dashboard'" :key="fieldMatch" :filters="filters.analysis"
          v-model:side="analysisSide" v-model:view="analysisView" v-model:period="analysisPeriod"
          :club="club" :plays="plays" :state="state" :roster="roster" editable
          @review="reviewPlay" @resume="navigate('live')" />
        <template v-else-if="page === 'history'">
          <GameLog :key="fieldMatch" :filters="filters.log" :plays="plays" :adjustments="adjustments" :roster="roster" :club="club" editable
            @review="reviewPlay" @resume="navigate('live')">
            <template #history><HistoryButtons v-bind="historyControls" @undo="undoPlay" @redo="redoPlay()" /></template>
          </GameLog>
        </template>
        <template v-else-if="page === 'season'">
          <SeasonOverview :transfer="game" :draft="serializeDraft" :archive="game.archive.value" v-model:season="game.season.value"
            :current="{ plays, roster, club, isDemo: game.isDemo.value, override: state, playedOn: game.playedOn.value }"
            @resume="navigate('live')" @analysis="startSide('home')" @notice="notify" @continue-game="askResume"
            @report="openReport" @export="exportFile('csv', $event)" />
        </template>
        <RosterPanel v-else-if="page === 'roster'" :game="game" :missing="missingProfiles" @renumber="updateDraftNumber" @notice="notify" />
        <footer class="workspace-footer">
          <span
            ><span class="footer-mark">MIDFIELD</span>
            <span class="muted-dot">/</span> {{ t("Every play counts.") }}</span
          ><span>{{ t("Auf diesem Gerät gespeichert · Ohne Cloud") }}</span>
        </footer>
      </main>
    </div>
    <AppNotice v-if="!drawer && !inlineNotice" :message="toast" :warning="toastWarning" />
    <FieldlineDrawer v-if="drawer" ref="drawerElement"
      :title="t(drawer === 'menu' ? 'Mehr' : drawer === 'settings' ? 'Einstellungen' : 'Kurzanleitung')"
      @close="drawer = null">
      <template #notice><AppNotice :message="toast" :warning="toastWarning" /></template>
      <template #default>
        <nav v-if="drawer === 'menu'" class="more-navigation" :aria-label="t('Ansichten')">
          <button
            v-for="item in nav.slice(4)"
            :key="item.id"
            class="button light"
            :aria-current="page === item.id ? 'page' : undefined"
            @click="navigate(item.id)"
          >
            <component :is="item.icon" :size="21" />{{ t(item.name) }}<ChevronRight :size="18" />
          </button>
          <button class="button light" @click="openSettings('club')"><Settings2 :size="21" />{{ t("Einstellungen") }}</button>
          <button class="button light" @click="drawer = 'help'"><CircleHelp :size="21" />{{ t("Kurzanleitung") }}</button>
        </nav>
        <template v-else-if="drawer === 'settings'">
          <div class="preference-tabs" role="group" :aria-label="t('Einstellungen')">
            <button type="button" v-for="tab in preferenceTabs" :key="tab.id" :aria-pressed="preference === tab.id"
              @click="openSettings(tab.id)">{{ t(tab.label) }}</button>
          </div>
          <div v-if="preference === 'club'" class="preference-body">
            <div class="team-fields">
              <label>{{ t("Clubname") }}<input :value="club.name" maxlength="40" @change="updateClubField('name', $event)" /></label>
              <label>{{ t("Kürzel") }}<input :value="club.short" maxlength="4" @change="updateClubField('short', $event)" /></label>
            </div>
            <div class="logo-control">
              <img v-if="club.logo" :src="club.logo" :alt="t('Aktuelles Clublogo')" />
              <input ref="logoInput" type="file" hidden accept="image/jpeg,image/png" @change="uploadLogo" />
              <button type="button" class="button light" @click="logoInput?.click()">
                <ImagePlus :size="19" /> {{ t(club.logo ? "Logo ändern" : "Logo wählen") }}
              </button>
              <button v-if="club.logo" type="button" class="button light" @click="club.logo = ''">{{ t("Logo entfernen") }}</button>
              <span>{{ t("JPEG oder PNG bis 2 MB") }}</span>
            </div>
            <h3>{{ t("Clubfarben") }}</h3>
          <div class="color-settings">
            <label
              v-for="color in [
                {
                  key: 'primary',
                  name: 'Primär',
                  description: 'Marke & Navigation',
                },
                {
                  key: 'secondary',
                  name: 'Sekundär',
                  description: 'Aktionen & Highlights',
                },
                {
                  key: 'accent',
                  name: 'Akzent',
                  description: 'Flächen & Kacheln',
                },
              ] as const"
              :key="color.key"
              ><input
                v-model="club[color.key]"
                type="color"
                :aria-label="t(color.name + 'farbe')" /><strong>{{
                t(color.name)
              }}</strong
              ><span>{{ t(color.description) }}</span
              ><input
                class="hex-input"
                :value="club[color.key]"
                :aria-label="t(color.name + 'farbe als Hexcode')"
                maxlength="7"
                @change="setHex(color.key, $event)"
            /></label>
          </div>
          <span class="eyebrow preset-label">{{ t("FARBVORLAGEN") }}</span>
            <div class="theme-presets">
              <button v-for="palette in palettes" :key="palette.name" type="button"
                :aria-pressed="club.primary === palette.primary && club.secondary === palette.secondary && club.accent === palette.accent"
                @click="game.setColors(palette.primary, palette.secondary, palette.accent)">
                <span aria-hidden="true">
                  <i v-for="color in [palette.primary, palette.secondary, palette.accent]" :key="color" :style="{ background: color }"></i>
                </span>
                {{ t(palette.name) }}
              </button>
            </div>
            <p>{{ t("Änderungen werden auf diesem Gerät gespeichert.") }}</p>
          </div>
          <div v-else-if="preference === 'game'" class="preference-body">
            <div class="team-fields">
              <label>{{ t("Gegner") }}<input :value="club.opponent" maxlength="40" @change="updateClubField('opponent', $event)" /></label>
              <label>{{ t("Kürzel") }}<input :value="club.opponentShort" maxlength="4" @change="updateClubField('opponentShort', $event)" /></label>
            </div>
            <label v-if="!game.isDemo.value">{{ t("Spieldatum") }}<input type="date" :value="game.playedOn.value" @change="updateMatchDate" /></label>
            <p>{{ t("Hier änderst du den aktuellen Gegner. Wähle für den nächsten Gegner „Neues Spiel“.") }}</p>
          <div class="drawer-section">
            <h3>{{ t("Spielregeln") }}</h3>
            <label
              >{{ t("Quarterlänge")
              }}<select v-model.number="settings.quarterMinutes">
                <option :value="8">{{ t("8 Minuten") }}</option>
                <option :value="10">{{ t("10 Minuten") }}</option>
                <option :value="12">{{ t("12 Minuten") }}</option>
                <option :value="15">{{ t("15 Minuten (NCAA)") }}</option>
              </select></label
            ><label
              >{{ t("Play-Clock-Vorgabe")
              }}<select v-model.number="settings.playClock">
                <option :value="25">{{ t("25 Sekunden") }}</option>
                <option :value="40">{{ t("40 Sekunden") }}</option>
              </select></label
            >
            <p>
              {{
                t(
                  "Die Quarterlänge gilt ab dem nächsten Quarter. Die Play Clock verwendet vor jedem Play die Vorgabe. Die aktuelle Zeit lässt sich im Scoreboard anpassen.",
                )
              }}
            </p>
          </div>
            <button class="button primary launch-new" @click="openNewGame"><Plus :size="18" /> {{ t("Neues Spiel") }}</button>
          <div class="drawer-section">
            <h3>{{ t("Demospiel") }}</h3>
            <p>
              {{
                t(
                  "Die Demo nutzt einen Beispielkader. Dein Spiel wird zuvor lokal gesichert. Eine laufende Partie kannst du über „Spiel“ fortsetzen.",
                )
              }}
            </p>
            <button
              v-if="!demoConfirm"
              class="button light"
              @click="demoConfirm = true"
            >
              {{ t("Demo laden") }}
            </button>
            <div v-else class="backup-preview">
              <p>{{ t("Das aktuelle Spiel durch Beispieldaten ersetzen?") }}</p>
              <p v-if="backupError" role="alert" class="error-message">{{ t(backupError) }}</p>
              <div class="drawer-actions">
                <button class="button primary" @click="newMatch(true)">
                  {{ t("Demo starten") }}</button
                ><button class="button light" @click="demoConfirm = false">
                  {{ t("Abbrechen") }}
                </button>
              </div>
            </div>
          </div>
          </div>
          <TabletPreferences v-else-if="preference === 'tablet'" :settings="settings" :screen="screenAwake" :demo="game.isDemo.value"
            :can-update="!saveWarning" @help="drawer = 'help'" />
          <DeviceBackups v-else :game="game" :draft="serializeDraft" :receipt="lastExport"
            @report="openReport()" @csv="exportFile('csv')" @players="exportPlayers"
            @backup="exportFile('json')" @restored="showRestoredGame" />
        </template>
        <FieldlineGuide v-else :demo="game.isDemo.value" @navigate="navigate" @settings="openSettings" @start="openNewGame" />
      </template>
    </FieldlineDrawer>
    <MatchReport v-if="printReport" :report="printReport" @close="printReport = null" />
  </div>
</template>
