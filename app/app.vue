<script setup lang="ts">
import {
  Activity,
  ArrowDownToLine,
  ArrowLeft,
  ArrowRight,
  ArrowUpRight,
  Check,
  CheckCheck,
  ChevronDown,
  ChevronRight,
  CircleHelp,
  ClipboardList,
  Flag,
  LayoutDashboard,
  ListFilter,
  Maximize2,
  Menu,
  Minus,
  MoreHorizontal,
  Palette,
  Plus,
  Radio,
  RotateCcw,
  Settings2,
  Pencil,
  Sun,
  Moon,
  BookOpen,
  Home,
  Shield,
  Target,
  TrendingUp,
  Timer,
  Users,
  X,
  Zap,
} from "@lucide/vue";
import {
  labels,
  captureKinds,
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
  teamStats,
  filterHalf,
  defensiveCredits,
  statisticalPlays,
  individualYards,
  type Play,
  type State,
  type Kind,
  type PlayInput,
  type Team,
  type TryChoice,
} from "#shared/game";
import { playerPositions } from "#shared/profiles";
import type { GameSnapshot } from "#shared/storage";
import { MAX_BACKUP_BYTES } from "#shared/storage";
import { categories, describeCall } from "#shared/playbook";
import { filterPlayLog, playLog } from "#shared/play-log";
import { buildGameCsv } from "#shared/export-csv";
import { foreground } from "#shared/theme";
const { t, locale, setLocale } = useMidfieldI18n();
function changeLanguage(event: Event) {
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
function rosterCount(count: number) {
  return t(count === 1 ? "1 Spieler im Kader" : "{count} Spieler im Kader", {
    count,
  });
}
function downLabel(down: number) {
  return locale.value === "en"
    ? ["1st", "2nd", "3rd", "4th"][down - 1] || String(down)
    : down + ".";
}
const game = useGame();
const offline = useOffline();
const penaltiesOpen = ref(false);
const lateralsOpen = ref(false);
const conversionOpen = ref(false);
const returnSpotOpen = ref(false);
const conversion = ref<TryChoice | null>(null);
const reviewing = ref<Play | null>(null);
const reviewError = ref("");
function correctPlay(input: PlayInput, reason: string) {
  try {
    game.correct(reviewing.value!.id, input, reason);
    reviewing.value = null;
    notify("Review gespeichert");
  } catch (e) {
    reviewError.value = (e as Error).message;
  }
}
function runAction(fn: () => void) {
  try {
    fn();
    persistDraft();
    error.value = "";
  } catch (e) {
    notify((e as Error).message);
  }
}
const { plays, state, club, roster, status, settings, playbook, adjustments } =
  game;
const focusMode = ref(false),
  fieldOpen = ref(false),
  moreKinds = ref(false);
const page = ref("live"),
  menuOpen = ref(false),
  drawer = ref<"settings" | "help" | null>(null);
const toast = ref(""),
  error = ref(""),
  historyFilter = ref("all"),
  analysisSide = ref<"offense" | "defense">("offense");

const draft = reactive(game.blankInput());
let draftReady = false;
onMounted(() => {
  try {
    const saved = JSON.parse(localStorage.getItem("sideline-draft") || "null");
    if (saved && JSON.stringify(saved.anchor) === JSON.stringify(state.value)) {
      Object.assign(draft, editableInput(saved.input));
      const choice = saved.conversion;
      if (choice && ["pat", "two"].includes(choice.kind) && ["good", "missed"].includes(choice.result))
        conversion.value = choice;
      penaltiesOpen.value = !!draft.penalties?.length;
      lateralsOpen.value = !!draft.laterals?.length;
    }
  } catch {}
  draftReady = true;
});
function persistDraft() {
  if (!draftReady) return;
  try {
    localStorage.setItem("sideline-draft", JSON.stringify({
      anchor: state.value, input: draft, conversion: conversion.value,
    }));
  } catch {
    notify("Entwurf nicht gesichert. Speicher prüfen.");
  }
}
watch([draft, conversion], persistDraft, { deep: true });
const analysisDown = ref("all"),
  analysisDistance = ref("all");
const half = ref<"all" | "first" | "second" | "ot">("all"),
  callOpen = ref(false),
  analysisCategory = ref("formation"),
  analysisTerm = ref("all");
const periodPlays = computed(() => filterHalf(plays.value, half.value));
const analysisPlays = computed(() => statisticalPlays(periodPlays.value));
const homeStats = computed(() =>
  teamStats(
    page.value === "dashboard" ? periodPlays.value : plays.value,
    "home",
  ),
);
const awayStats = computed(() =>
  teamStats(
    page.value === "dashboard" ? periodPlays.value : plays.value,
    "away",
  ),
);
const statsTeam = computed<Team>(() =>
  analysisSide.value === "offense" ? "home" : "away",
);
const periodLabel = computed(() =>
  half.value === "all"
    ? "GESAMTES SPIEL"
    : half.value === "first"
      ? "1. HALBZEIT"
      : half.value === "ot"
        ? "OVERTIME"
        : "2. HALBZEIT",
);
type SituationSection = "field" | "score" | "clock" | "controls";
const situationSection = ref<SituationSection | null>(null);
function toggleSituation(section: SituationSection) {
  situationSection.value = situationSection.value === section ? null : section;
}
function openGameControls() {
  menuOpen.value = false;
  situationSection.value = "controls";
  nextTick(() => document.getElementById("inline-situation")?.scrollIntoView({ block: "nearest" }));
}
function changeSituation(values: Partial<State>) {
  try {
    const next = { ...state.value, ...values };
    if (values.ball !== undefined && next.phase === "scrimmage") {
      next.distance = state.value.goalToGo ? 100 - next.ball : Math.min(next.distance, 100 - next.ball);
    }
    if (next.phase === "scrimmage" && (values.ball !== undefined || values.distance !== undefined)) {
      next.goalToGo = next.distance === 100 - next.ball;
    }
    if (Object.keys(next).every((key) => next[key as keyof State] === state.value[key as keyof State])) return;
    game.adjustSituation(next);
    persistDraft();
  } catch (e) {
    notify((e as Error).message);
  }
}
function startSide(team: Team) {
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
const callSummary = computed(() => describeCall(draft, state.value.possession === "home" ? "offense" : "defense") || t("Spielzugansage"));
function setHex(key: "primary" | "secondary" | "accent", event: Event) {
  const value = (event.target as HTMLInputElement).value.trim();
  if (/^#[0-9a-f]{6}$/i.test(value)) club.value[key] = value;
  else {
    (event.target as HTMLInputElement).value = club.value[key];
    notify("Farbe bitte als #RRGGBB eingeben.");
  }
}
async function uploadLogo(event: Event) {
  const file = (event.target as HTMLInputElement).files?.[0];
  if (!file) return;
  if (
    !["image/jpeg", "image/png"].includes(file.type) ||
    file.size > 2 * 1024 * 1024
  ) {
    notify("Bitte JPEG oder PNG bis 2 MB wählen.");
    return;
  }
  try {
    const bitmap = await createImageBitmap(file);
    const canvas = document.createElement("canvas");
    const scale = Math.min(1, 256 / Math.max(bitmap.width, bitmap.height));
    canvas.width = Math.round(bitmap.width * scale);
    canvas.height = Math.round(bitmap.height * scale);
    canvas
      .getContext("2d")
      ?.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    club.value.logo = canvas.toDataURL("image/png");
    bitmap.close();
    notify("Clublogo lokal gespeichert");
  } catch {
    notify("Das Bild konnte nicht gelesen werden.");
  }
}

onMounted(() => {
  focusMode.value = true;
});
const drawerElement = ref<HTMLElement | null>(null);
let previousFocus: HTMLElement | null = null;
watch(drawer, async (value, previous) => {
  document.body.style.overflow = value ? "hidden" : "";
  if (value) {
    if (!previous) previousFocus = document.activeElement as HTMLElement;
    await nextTick();
    drawerElement.value?.focus();
  } else {
    await nextTick();
    previousFocus?.focus();
  }
});
function trapFocus(event: KeyboardEvent) {
  if (event.key !== "Tab") return;
  const elements = Array.from(
    drawerElement.value?.querySelectorAll<HTMLElement>(
      'button:not(:disabled),input:not(:disabled),select:not(:disabled),textarea,[tabindex="0"]',
    ) || [],
  ).filter(
    (e) =>
      e.getClientRects().length && !e.classList.contains("visually-hidden"),
  );
  if (!elements?.length) return;
  const first = elements[0]!,
    last = elements[elements.length - 1]!;
  if (
    event.shiftKey &&
    (document.activeElement === first ||
      document.activeElement === drawerElement.value)
  ) {
    event.preventDefault();
    last.focus();
  } else if (!event.shiftKey && document.activeElement === last) {
    event.preventDefault();
    first.focus();
  }
}
const profileHash = ref("");
const newPlayer = reactive({
  bio: "",
  number: "",
  name: "",
  position: "WR",
  team: "home" as Team,
});
const editingPlayer = ref<{ number: string; team: Team } | null>(null);
const showPlayerForm = ref(false),
  resetConfirm = ref(false),
  importInput = ref<HTMLInputElement | null>(null);
const nav = [
  { id: "setup", name: "Spiel", icon: Home },
  { id: "live", name: "Erfassen", icon: Radio },
  { id: "dashboard", name: "Analyse", icon: LayoutDashboard },
  { id: "history", name: "Verlauf", icon: ClipboardList },
  { id: "roster", name: "Kader", icon: Users },
  { id: "playbook", name: "Playbook", icon: BookOpen },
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
const offensePlayers = computed(() =>
  roster.value.filter((p) => p.team === state.value.possession),
);
const defenders = computed(() =>
  roster.value.filter((p) => p.team !== state.value.possession),
);
const logEntries = computed(() => playLog(plays.value, adjustments.value));
const filteredLog = computed(() => filterPlayLog(logEntries.value, historyFilter.value));
const liveStats = computed(() =>
  teamStats(plays.value, state.value.possession),
);
const selectedStats = computed(() =>
  statsTeam.value === "home" ? homeStats.value : awayStats.value,
);
const selectedKind = computed<CaptureKind>(() => draft.throwaway ? "throwaway" : draft.kind);
const availableKinds = computed(() => captureKinds(state.value));
const visibleKinds = computed(() =>
  !moreKinds.value && state.value.phase === "scrimmage"
    ? availableKinds.value.filter((kind, i) => i < 2 || kind === selectedKind.value)
    : availableKinds.value,
);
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
          ["normal", "Ballträger gestoppt"],
          ["fumble", "Fumble · lost"],
          ["fumble-kept", "Fumble · own"],
          ]
      : ["fieldgoal", "pat", "two"].includes(draft.kind)
        ? [
            ["good", "Good"],
            ["missed", "Miss"],
            ["blocked", "Block"],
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
                : [["onside", "Onside"]]),
            ]
          : [],
);
const showYards = computed(
  () =>
    !["pat", "two", "spike", "kickoff"].includes(draft.kind) &&
    !["incomplete", "interception"].includes(draft.result),
);
const showReturn = computed(() => needsReturnSpot(draft));
const preview = computed(() => {
  try {
    return applyPreview();
  } catch {
    return null;
  }
});
function applyPreview() {
  return gamePreview(state.value, { ...draft });
}
import { applyPlay as gamePreview } from "#shared/game";
const previewLabel = computed(() =>
  state.value.ended
    ? "Final"
    : !preview.value
      ? t("Eingabe prüfen")
      : preview.value.after.ended
        ? "Final"
        : preview.value?.after.overtime &&
            (preview.value.after.overtime.series !==
              state.value.overtime?.series ||
              preview.value.after.overtime.round !==
                state.value.overtime?.round)
          ? `OT${preview.value.after.overtime.round} · ${preview.value.after.possession === "home" ? club.value.short : club.value.opponentShort}`
          : preview.value?.touchdown
            ? conversion.value && preview.value.after.phase === "try"
              ? `Touchdown · ${conversion.value.kind === "pat" ? "PAT" : t("2-Point")} ${t(conversion.value.result === "good" ? "Good" : "Nicht erfolgreich")}`
              : t("Touchdown · +6 Punkte")
            : preview.value?.safety
              ? t("Safety · +2 Punkte")
              : preview.value?.after.phase === "try"
                ? t("Conversion folgt")
                : preview.value?.after.phase === "kickoff"
                  ? t("Kickoff folgt")
                  : preview.value?.after.possession !== state.value.possession
                    ? t("Ballbesitz wechselt")
                    : `${downLabel(preview.value?.after.down ?? state.value.down)} & ${preview.value?.after.goalToGo ? "Goal" : (preview.value?.after.distance ?? state.value.distance)} · ${spotLabel(preview.value?.after.ball ?? state.value.ball)}`,
);
const theme = computed(() => ({
  "--club-primary": club.value.primary,
  "--club-secondary": club.value.secondary,
  "--club-accent": club.value.accent,
  "--on-primary": foreground(club.value.primary),
  "--on-secondary": foreground(club.value.secondary),
  "--on-accent": foreground(club.value.accent),
}));
function notify(message: string) {
  toast.value = message;
  setTimeout(() => {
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
    event.ctrlKey ||
    event.metaKey ||
    event.altKey ||
    (event.target as HTMLElement)?.closest("input,select,textarea")
  )
    return;
  const n = Number(event.key) - 1;
  if (/^[1-8]$/.test(event.key) && availableKinds.value[n]) {
    event.preventDefault();
    selectKind(availableKinds.value[n]!);
    if (n >= 2) moreKinds.value = true;
  }
}
onMounted(() => window.addEventListener("keydown", keyboard));
onBeforeUnmount(() => window.removeEventListener("keydown", keyboard));
function navigate(id: string) {
  if (!nav.some((n) => n.id === id)) return;
  page.value = id;
  situationSection.value = null;
  menuOpen.value = false;
  if (import.meta.client && location.hash !== "#" + id) location.hash = id;
  nextTick(() => {
    document.getElementById("main-content")?.focus({ preventScroll: true });
    window.scrollTo({ top: 0 });
  });
}
function readLocation() {
  const id = location.hash.slice(1);
  profileHash.value = /^midfield-(?:invite|player)=/.test(id) ? location.hash : "";
  page.value = nav.some((n) => n.id === id) ? id : "live";
  drawer.value = null;
  menuOpen.value = false;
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
      `${t(nav.find((n) => n.id === page.value)?.name || "MIDFIELD")} · MIDFIELD`,
  ),
});
function selectKind(choice: CaptureKind) {
  const kind = choice === "throwaway" ? "pass" : choice;
  draft.throwaway = choice === "throwaway";
  conversion.value = null;
  conversionOpen.value = false;
  lateralsOpen.value = false;
  draft.kind = kind;
  clearReturnDetails(draft);
  returnSpotOpen.value = false;
  draft.laterals = [];
  draft.yards = kind === "sack" ? -5 : kind === "kneel" ? -1 : 0;
  draft.result = draft.throwaway ? "incomplete" : ["pat", "two", "fieldgoal"].includes(kind) ? "good" : "normal";
  draft.penaltyTeam = state.value.possession;
  const position = ["pass", "sack", "spike", "kneel", "two"].includes(kind)
    ? "QB"
    : ["pat", "punt", "kickoff", "fieldgoal"].includes(kind)
      ? "K"
      : "RB";
  draft.player =
    offensePlayers.value.find((p) => p.position === position)?.number || "";
  draft.target =
    draft.throwaway ? "" : offensePlayers.value.find((p) => p.position === "WR")?.number || "";
  error.value = "";
}
watch(
  () => state.value.phase,
  () => selectKind(availableKinds.value[0] || "run"),
  { flush: "sync" },
);
watch(
  () => state.value.possession,
  () => {
    for (const { id } of categories) draft[id] = "";
    draft.coverageType = "";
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
  ["normal", "fumble-kept"].includes(draft.result),
);
const kickRecovery = computed(() => ["fieldgoal", "punt"].includes(draft.kind) &&
  draft.result === "blocked" && draft.recoveryTeam === state.value.possession);
const touchdownGain = computed(() => !!(
  (offensiveTouchdown.value && draft.yards === 100 - state.value.ball) ||
  (returnKind.value && draft.returns?.at(-1)?.to === 100 && !draft.returns.at(-1)?.fumbled) ||
  (kickRecovery.value && draft.returnSpot === 100)
));
watch(touchdownGain, (active) => {
  if (!active) {
    conversion.value = null;
    conversionOpen.value = false;
  }
});
function selectResult(result: PlayInput["result"]) {
  const wasOffensiveTouchdown = offensiveTouchdown.value && touchdownGain.value;
  if (result === draft.result && !wasOffensiveTouchdown) return;
  if (wasOffensiveTouchdown) draft.yards = 0;
  draft.result = result;
  clearReturnDetails(draft);
  if (["incomplete", "interception"].includes(result)) draft.laterals = [];
  if (!["run", "pass"].includes(draft.kind) || result !== "normal") lateralsOpen.value = false;
}
function selectTouchdown(firstSpot?: number) {
  if (returnKind.value) {
    if (!markReturnTouchdown(draft, state.value, firstSpot)) {
      if (!draft.returns?.length) returnSpotOpen.value = true;
      return;
    }
  } else if (kickRecovery.value) {
    draft.returnSpot = 100;
    draft.kickSpotOverride = true;
  } else if (offensiveTouchdown.value) {
    draft.yards = 100 - state.value.ball;
    draft.creditedYards = null;
  } else {
    return;
  }
  returnSpotOpen.value = false;
  if (preview.value?.touchdown && !preview.value.after.ended && preview.value.after.phase === "try") {
    conversionOpen.value = true;
  }
}
function selectConversion(choice: TryChoice | null) {
  conversion.value = choice;
  conversionOpen.value = false;
}
const gains = [1, 5, 10, 20, 50];
const losses = gains.map((yards) => -yards);
const kickDistance = computed(() => ["punt", "fieldgoal", "penalty"].includes(draft.kind));
const lossOnly = computed(() => ["sack", "kneel", "grounding", "wildsnap"].includes(draft.kind));
const yardSteps = computed(() => kickDistance.value ? gains : lossOnly.value ? losses : [...gains, ...losses]);
function addYards(change: number) {
  const minimum = kickDistance.value ? 0 : -state.value.ball;
  const maximum = kickDistance.value ? 110 : lossOnly.value ? 0 : 100 - state.value.ball;
  draft.yards = Math.min(maximum, Math.max(minimum, (Number(draft.yards) || 0) + change));
}
function chooseSpot(spot: number) {
  if (["run", "pass", "sack", "kneel"].includes(draft.kind))
    draft.yards = spot - state.value.ball;
}
function savePlay() {
  try {
    if (draft.tackler && draft.tackler === draft.assist)
      throw new Error("Tackler und Assist müssen verschiedene Spieler sein.");
    const p = game.save({
      ...draft,
      airYards:
        draft.airYards === null || String(draft.airYards) === ""
          ? null
          : Number(draft.airYards),
    }, conversion.value);
    const next = availableKinds.value[0] || "run";
    Object.assign(draft, game.blankInput());
    selectKind(next);
    penaltiesOpen.value = false;
    lateralsOpen.value = false;
    callOpen.value = false;
    moreKinds.value = false;
    error.value = "";
    notify(
      t("{play} {yards} Yards gespeichert{score}", {
        play: t(labels[p.kind]),
        yards: (p.yards > 0 ? "+" : "") + p.yards,
        score: p.touchdown ? " · TOUCHDOWN!" : "",
      }),
    );
  } catch (e) {
    error.value = (e as Error).message;
  }
}
function undoPlay() {
  if (game.canUndoControl.value) {
    game.undoControl();
    persistDraft();
    notify("Letzte Spielkontrolle zurückgenommen.");
    return;
  }
  const last = game.undo();
  if (last) {
    Object.assign(draft, editableInput(last));
    penaltiesOpen.value = !!draft.penalties?.length;
    lateralsOpen.value = !!draft.laterals?.length;
    notify(
      "Letzten Spielzug zurückgenommen. Eingabe zur Korrektur wiederhergestellt.",
    );
    navigate("live");
  }
}
function playerName(number: string, team: Team) {
  return (
    roster.value.find((p) => p.number === number && p.team === team)?.name ||
    t("Spieler offen")
  );
}
function playDescription(p: Play) {
  const who = p.player ? `#${p.player} ${playerName(p.player, p.before.possession)}` : "";
  const parts: string[] = [];
  if (p.countsStats === false && p.kind !== "penalty") {
    parts.push(t("Kein Spielzug"));
  } else if (p.kind === "penalty" && !p.penalties?.length) {
    parts.push(p.penaltyTeam === "home" ? club.value.short : club.value.opponentShort, p.note || t("Strafe"), `${p.yards} yds`);
  } else if (p.kind === "spike" || p.kind === "kneel") {
    parts.push(t("Team-Spielzug"));
  } else if (p.kind === "pass") {
    if (p.player) parts.push(`#${p.player}` + (p.target ? ` → #${p.target}` : ""));
    parts.push(t(p.throwaway ? "Throwaway" : p.result === "incomplete" ? "Incomplete" : p.result === "interception" ? "Interception" : "Complete"));
  } else if (who) {
    parts.push(who);
  }
  if (p.touchdown) parts.push("Touchdown");
  if (p.countsStats !== false) {
    if (p.result === "fumble" || p.result === "fumble-touchback") parts.push(t("Fumble · lost"));
    if (p.result === "fumble-kept") parts.push(t("Fumble · own"));
    if (p.result === "good") parts.push(t("Good"));
    if (p.result === "missed") parts.push(t("Nicht erfolgreich"));
    if (p.result === "touchback") parts.push("Touchback");
  }
  for (const foul of p.penalties || []) {
    const team = foul.team === "home" ? club.value.short : club.value.opponentShort;
    const status = t({ accepted: "Accepted", declined: "Declined", offsetting: "Offsetting" }[foul.status]);
    parts.push(`${team} · ${foul.name || t("Strafe")} (${status}${foul.status === "accepted" ? `, ${foul.yards} yds` : ""})`);
  }
  return parts.join(" · ");
}
const halftimeComparison = computed(() =>
  ["first", "second"].map((h) => ({
    half: h,
    stats: teamStats(
      filterHalf(plays.value, h as "first" | "second"),
      statsTeam.value,
    ),
  })),
);
const breakdownRows = computed(() => {
  const events = analysisPlays.value.filter(
    (p) =>
      p.before.possession === statsTeam.value &&
      ["run", "pass", "sack", "kneel", "spike"].includes(p.kind),
  );
  const filtered = events.filter(
    (p) =>
      (analysisDown.value === "all" ||
        p.before.down === Number(analysisDown.value)) &&
      (analysisDistance.value === "all" ||
        (analysisDistance.value === "short" && p.before.distance <= 3) ||
        (analysisDistance.value === "medium" &&
          p.before.distance >= 4 &&
          p.before.distance <= 6) ||
        (analysisDistance.value === "long" && p.before.distance >= 7)),
  );
  const key = analysisCategory.value as keyof PlayInput;
  const names = [
    ...new Set(filtered.map((p) => String(p[key] || "Nicht erfasst"))),
  ];
  return names
    .filter(
      (name) => analysisTerm.value === "all" || name === analysisTerm.value,
    )
    .map((name) => {
      const items = filtered.filter(
        (p) => String(p[key] || "Nicht erfasst") === name,
      );
      const runs = items.filter((p) =>
          ["run", "sack", "kneel"].includes(p.kind),
        ),
        passes = items.filter((p) => ["pass", "spike"].includes(p.kind));
      return {
        name,
        plays: items.length,
        ypp: (items.reduce((n, p) => n + p.yards, 0) / items.length).toFixed(1),
        run: items.length ? Math.round((runs.length / items.length) * 100) : 0,
        runYpp: runs.length
          ? (runs.reduce((n, p) => n + p.yards, 0) / runs.length).toFixed(1)
          : "—",
        passYpp: passes.length
          ? (passes.reduce((n, p) => n + p.yards, 0) / passes.length).toFixed(1)
          : "—",
        success: Math.round(
          (items.filter((p) => p.success).length / items.length) * 100,
        ),
      };
    });
});
const breakdownOptions = computed(() => [
  ...new Set(
    analysisPlays.value
      .filter((p) => p.before.possession === statsTeam.value)
      .map((p) =>
        String(p[analysisCategory.value as keyof PlayInput] || "Nicht erfasst"),
      ),
  ),
]);
watch(
  [half, analysisCategory, analysisSide, analysisDown, analysisDistance],
  () => (analysisTerm.value = "all"),
);
const currentDrive = computed(() =>
  plays.value.filter((p) => p.before.drive === state.value.drive),
);
const driveYards = computed(() =>
  currentDrive.value
    .filter((p) => ["run", "pass", "sack", "kneel"].includes(p.kind))
    .reduce((s, p) => s + p.yards, 0),
);
const defenseCredits = computed(() =>
  roster.value
    .filter((p) => p.team === "home")
    .map((p) => ({
      ...p,
      ...defensiveCredits(analysisPlays.value, "home", p.number),
    })),
);
const returnCredits = computed(() => {
  const rows = new Map<
    string,
    {
      team: Team;
      player: string;
      kind: string;
      yards: number;
      attempts: number;
      td: number;
    }
  >();
  for (const p of analysisPlays.value.filter((p) => p.before.phase !== "try")) {
    let category = "";
    for (const r of p.returns || []) {
      if (r.type !== "lateral") category = r.type;
      const key = `${r.team}:${r.player}:${category}`;
      const row = rows.get(key) || {
        team: r.team,
        player: r.player,
        kind: category,
        yards: 0,
        attempts: 0,
        td: 0,
      };
      row.yards += r.to - r.from;
      row.attempts += r.type === "lateral" ? 0 : 1;
      row.td += r.to === 100 ? 1 : 0;
      rows.set(key, row);
    }
  }
  return [...rows.values()];
});
const playerStats = computed(() =>
  roster.value
    .filter((p) => p.team === statsTeam.value)
    .map((player) => {
      const personal = analysisPlays.value.filter(
        (p) =>
          p.before.possession === statsTeam.value &&
          p.player === player.number &&
          !["kneel", "spike", "penalty"].includes(p.kind),
      );
      const runs = personal.filter((p) => ["run", "sack"].includes(p.kind));
      const teamRuns = analysisPlays.value.filter(
        (p) =>
          p.before.possession === statsTeam.value &&
          ["run", "sack"].includes(p.kind),
      );
      const teamPasses = analysisPlays.value.filter(
        (p) => p.before.possession === statsTeam.value && p.kind === "pass",
      );
      const passes = personal.filter((p) => p.kind === "pass");
      const receptions = analysisPlays.value.filter(
        (p) =>
          p.before.possession === statsTeam.value &&
          p.kind === "pass" &&
          p.target === player.number &&
          !["interception", "incomplete"].includes(p.result),
      );
      const credits = defensiveCredits(
        analysisPlays.value,
        statsTeam.value,
        player.number,
      );
      return {
        ...player,
        rushYards: teamRuns.reduce(
          (n, p) => n + individualYards(p, player.number),
          0,
        ),
        rushAtt: runs.length,
        passYards: passes.reduce((n, p) => n + p.yards, 0),
        attempts: passes.length,
        completions: passes.filter(
          (p) => !["incomplete", "interception"].includes(p.result),
        ).length,
        receptions: receptions.length,
        recYards: teamPasses.reduce(
          (n, p) => n + individualYards(p, player.number),
          0,
        ),
        tackles: credits.solo,
        assists: credits.assists,
        sacks: credits.sacks,
      };
    }),
);
const tendencies = computed(() =>
  ["Links", "Mitte", "Rechts"].map((direction) => {
    const entries = analysisPlays.value.filter(
      (p) =>
        p.before.possession === statsTeam.value &&
        ["run", "pass", "sack"].includes(p.kind) &&
        p.direction === direction,
    );
    return {
      direction,
      count: entries.length,
      yards: entries.reduce((n, p) => n + p.yards, 0),
      success: entries.length
        ? Math.round(
            (entries.filter((p) => p.success).length / entries.length) * 100,
          )
        : 0,
    };
  }),
);
const advancedStats = computed(() => {
  const entries = analysisPlays.value.filter(
    (p) => p.before.possession === statsTeam.value,
  );
  const air = entries.filter(
    (p) =>
      p.kind === "pass" &&
      p.airYards !== null &&
      !["incomplete", "interception"].includes(p.result),
  );
  const kicks = entries.filter((p) => p.kind === "fieldgoal");
  return {
    airPlays: air.length,
    airYards: air.reduce((n, p) => n + (p.airYards || 0), 0),
    yac: air.reduce((n, p) => n + p.yards - (p.airYards || 0), 0),
    fieldGoals: kicks.length,
    fieldGoalsMade: kicks.filter((p) => p.result === "good").length,
    punts: entries.filter((p) => p.kind === "punt").length,
    puntYards: entries
      .filter((p) => p.kind === "punt")
      .reduce((n, p) => n + p.yards, 0),
  };
});
const comparison = computed(() => [
  {
    label: "Total Yards",
    home: homeStats.value.yards,
    away: awayStats.value.yards,
  },
  {
    label: "Passing",
    home: homeStats.value.passYards,
    away: awayStats.value.passYards,
  },
  {
    label: "Rushing",
    home: homeStats.value.rushYards,
    away: awayStats.value.rushYards,
  },
  {
    label: "First Downs",
    home: homeStats.value.firstDowns,
    away: awayStats.value.firstDowns,
  },
]);
function exportFile(format: "json" | "csv") {
  const content =
    format === "json"
      ? game.exportSnapshot()
      : buildGameCsv(plays.value, club.value, locale.value);
  const url = URL.createObjectURL(
    new Blob([content], {
      type: format === "json" ? "application/json" : "text/csv;charset=utf-8",
    }),
  );
  const a = document.createElement("a");
  a.href = url;
  a.download = `midfield-${club.value.short.toLowerCase()}.${format}`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  notify(t("{format}-Download gestartet", { format: format.toUpperCase() }));
}
const backupFile = ref("");
const backupText = ref("");
const backupPreview = ref<GameSnapshot | null>(null);
const backupError = ref("");
const demoConfirm = ref(false);
const rosterError = ref("");
function downloadText(content: string, filename: string) {
  const url = URL.createObjectURL(
    new Blob([content], { type: "application/json" }),
  );
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
async function readBackup(event: Event) {
  const input = event.target as HTMLInputElement,
    file = input.files?.[0];
  backupPreview.value = null;
  backupError.value = "";
  backupText.value = "";
  if (!file) return;
  try {
    if (file.size > MAX_BACKUP_BYTES)
      throw new Error(
        "Datei zu groß. Eine MIDFIELD-JSON-Datei bis 8 MB wählen.",
      );
    backupText.value = await file.text();
    backupPreview.value = game.previewRestore(backupText.value);
    backupFile.value = file.name;
  } catch (e) {
    backupError.value = (e as Error).message;
  }
  input.value = "";
}
function restoreBackup() {
  try {
    game.restore(backupText.value);
    backupPreview.value = null;
    backupText.value = "";
    backupError.value = "";
    Object.assign(draft, game.blankInput());
    selectKind(availableKinds.value[0] || "run");
    notify("Sicherung wiederhergestellt");
  } catch (e) {
    backupError.value = (e as Error).message;
  }
}
function newMatch(demo = false) {
  try {
    if (demo) game.loadDemo();
    else game.reset();
    resetConfirm.value = false;
    demoConfirm.value = false;
    drawer.value = null;
    Object.assign(draft, game.blankInput());
    selectKind(availableKinds.value[0] || "run");
    navigate("live");
    notify(demo ? "Demospiel geladen" : "Neues Spiel angelegt");
  } catch (e) {
    backupError.value = (e as Error).message;
  }
}
function editPlayer(p: (typeof roster.value)[number]) {
  editingPlayer.value = { number: p.number, team: p.team };
  Object.assign(newPlayer, { bio: "", ...p });
  showPlayerForm.value = true;
}
function addPlayer() {
  rosterError.value = "";
  if (!/^\d{1,2}$/.test(newPlayer.number) || !newPlayer.name.trim()) {
    rosterError.value = "Name und Trikotnummer 0–99 eingeben.";
    return;
  }
  if (editingPlayer.value) {
    const current = roster.value.find(
      (p) =>
        p.number === editingPlayer.value?.number &&
        p.team === editingPlayer.value?.team,
    );
    if (current) {
      current.name = newPlayer.name.trim();
      current.position = newPlayer.position;
      current.bio = newPlayer.bio.trim();
    }
    editingPlayer.value = null;
    showPlayerForm.value = false;
    notify("Spieler aktualisiert");
    return;
  }
  if (
    roster.value.some(
      (p) => p.team === newPlayer.team && p.number === newPlayer.number,
    )
  ) {
    rosterError.value = "Diese Trikotnummer ist bereits vergeben.";
    return;
  }
  if (roster.value.length >= 500) { rosterError.value = "Der Kader ist voll."; return; }
  roster.value.push({ ...newPlayer, name: newPlayer.name.trim(), bio: newPlayer.bio.trim() });
  showPlayerForm.value = false;
  Object.assign(newPlayer, {
    bio: "",
    number: "",
    name: "",
    position: "WR",
    team: "home",
  });
  notify("Spieler zum Kader hinzugefügt");
}
function advanceQuarter() {
  try {
    game.nextQuarter();
    persistDraft();
    notify("Nächstes Quarter gestartet");
  } catch (e) {
    notify((e as Error).message);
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
    @close="navigate('roster')"
  />
  <div
    v-else
    class="app-shell"
    :data-ready="game.ready.value"
    :data-offline-phase="offline.phase.value"
    :class="{
      'focus-mode': focusMode && page === 'live',
      'field-open': fieldOpen,
      'night-mode': settings.night,
      'native-live': page === 'live',
    }"
    :style="theme"
  >
    <ReviewPlay
      v-if="reviewing"
      :key="reviewing.id"
      :play="reviewing"
      :roster="roster"
      :home="club.short"
      :away="club.opponentShort"
      @close="reviewing = null"
      @save="correctPlay"
      ><p v-if="reviewError" class="error-message" role="alert">
        {{ t(reviewError) }}
      </p></ReviewPlay
    >
    <div
      v-if="menuOpen"
      class="sidebar-backdrop"
      @click="menuOpen = false"
    ></div>
    <aside class="sidebar" :inert="!!drawer" :class="{ open: menuOpen }">
      <button
        class="brand"
        :aria-label="t('MIDFIELD Startseite')"
        @click="navigate('setup')"
      >
        <span class="brand-mark" aria-hidden="true">M</span
        ><span class="brand-name"
          >MIDFIELD<span>{{ t("EVERY PLAY COUNTS.") }}</span></span
        >
      </button>
      <button class="club-switch" @click="drawer = 'settings'">
        <div class="club-emblem"><Shield :size="21" /></div>
        <span
          >{{ club.name }}<small>{{ t("Club Workspace") }}</small></span
        ><ChevronDown :size="15" />
      </button>
      <span class="nav-label">{{ t("GAMEDAY") }}</span>
      <nav :aria-label="t('Hauptnavigation')">
        <button
          v-for="item in nav"
          :key="item.id"
          :class="{ active: page === item.id }"
          :aria-label="t(item.name)"
          :title="t(item.name)"
          @click="navigate(item.id)"
        >
          <component :is="item.icon" :size="19" /><span>{{ t(item.name) }}</span
          ><span v-if="item.id === 'live'" class="nav-live-dot"></span>
        </button>
      </nav>
      <div class="sidebar-game">
        <span class="eyebrow">{{ t("AKTUELLES SPIEL") }}</span>
        <div class="mini-match">
          {{ club.short }} <span>vs.</span> {{ club.opponentShort }}
        </div>
        <small>{{
          t(game.isDemo.value ? "Demospiel · Beispieldaten" : "Aktuelles Spiel")
        }}</small>
        <div class="game-status">
          <span class="tiny-dot"></span> {{ t("Erfassung aktiv") }}
        </div>
      </div>
      <div class="sidebar-bottom">
        <button @click="openGameControls"><Timer :size="19" /> {{ t("Timeouts & Quarter") }}</button>
        <button @click="drawer = 'settings'">
          <Settings2 :size="19" /> {{ t("Einstellungen") }}</button
        ><button @click="drawer = 'help'">
          <CircleHelp :size="19" /> {{ t("Kurzanleitung") }}
        </button>
        <div class="operator">
          <div class="avatar">MC</div>
          <span
            >{{ t("MIDFIELD Crew")
            }}<small>{{ t("Lokaler Arbeitsbereich") }}</small></span
          ><span class="operator-dot"></span>
        </div>
      </div>
    </aside>
    <div class="workspace" :inert="!!drawer">
      <header class="topbar">
        <div class="breadcrumb">
          <button
            class="icon-button menu-toggle"
            :aria-label="t('Menü öffnen')"
            @click="menuOpen = true"
          >
            <Menu :size="22" /></button
          ><button
            class="app-wordmark"
            :aria-label="t('MIDFIELD Spielübersicht')"
            @click="navigate('setup')"
          >
            MIDFIELD</button
          ><span class="topbar-divider"></span
          ><strong class="current-view">{{
            t(nav.find((n) => n.id === page)?.name ?? "")
          }}</strong
          ><span v-if="game.isDemo.value" class="demo-pill">DEMO</span>
        </div>
        <nav class="tab-dock" :aria-label="t('Ansichten')">
          <button
            v-for="item in nav"
            :key="item.id"
            :class="{ active: page === item.id }"
            :aria-current="page === item.id ? 'page' : undefined"
            @click="navigate(item.id)"
          >
            <component :is="item.icon" :size="22" /><span>{{
              t(item.name)
            }}</span>
          </button>
        </nav>
        <div class="topbar-right">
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
            v-if="page === 'live'"
            class="icon-button focus-access"
            :aria-label="t('Fokusmodus umschalten')"
            @click="focusMode = !focusMode"
          >
            <Maximize2 :size="18" /></button
          ><button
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
            <Sun v-if="settings.night" :size="19" /><Moon
              v-else
              :size="19"
            /></button
          ><span class="save-state"
            ><CheckCheck :size="16" />
            {{ t(status === "Lokal gespeichert" ? "Gesichert" : status) }}</span
          ><span
            class="offline-state"
            :class="{ ready: offline.available.value }"
            >{{ t(offline.label.value) }}</span
          ><button
            class="icon-button settings-access"
            :aria-label="t('Clubfarben einstellen')"
            @click="drawer = 'settings'"
          >
            <Palette :size="19" /></button
          ><button
            class="icon-button"
            :aria-label="t('Anleitung öffnen')"
            @click="drawer = 'help'"
          >
            <CircleHelp :size="20" />
          </button>
          <div class="avatar small">SC</div>
        </div>
      </header>
      <div v-if="game.storageError.value" class="storage-alert" role="alert">
        <div>
          <strong>{{ t("Speicherung prüfen") }}</strong>
          <p>{{ t(game.storageError.value) }}</p>
        </div>
        <button class="button light" @click="game.retrySave()">
          {{ t("Erneut") }}
        </button>
        <button class="button light" @click="exportFile('json')">
          {{ t("Sichern") }}
        </button>
      </div>
      <main
        id="main-content"
        tabindex="-1"
        :aria-label="t(nav.find((n) => n.id === page)?.name ?? '')"
      >
        <div class="page-heading">
          <div>
            <div class="eyebrow">
              <span class="tiny-dot"></span> {{ t("GAMEDAY WORKSPACE") }}
              <span v-if="game.isDemo.value" class="demo-label">{{
                t("DEMOSPIEL")
              }}</span>
            </div>
            <h1>
              {{
                t(
                  page === "setup"
                    ? "Bereit für den nächsten Play."
                    : page === "playbook"
                      ? "Playbook"
                      : page === "live"
                        ? "Nah am Spiel. Jeder Play zählt."
                        : page === "dashboard"
                          ? "Spielanalyse"
                          : page === "history"
                            ? "Spielverlauf"
                            : "Gameday-Kader",
                )
              }}
            </h1>
            <p>
              {{
                t(
                  page === "setup"
                    ? game.isDemo.value
                      ? "Demospiel mit Beispieldaten. Alle Funktionen sind direkt ausprobierbar."
                      : "Erfassung fortsetzen oder das Spiel auswerten."
                    : page === "playbook"
                      ? "Einmal vorbereiten. Im Spiel nur noch antippen."
                      : page === "live"
                        ? "Schnell erfassen. Sofort verstehen."
                        : page === "dashboard"
                          ? "Alle Auswertungen aktualisieren sich mit jedem erfassten Spielzug."
                          : page === "history"
                            ? "Das Protokoll ist die gemeinsame Grundlage aller Statistiken."
                            : "Spieler auswählen statt Namen tippen – direkt an der Sideline.",
                )
              }}
            </p>
          </div>
          <div class="heading-actions">
            <button
              v-if="page === 'live'"
              class="button light focus-button"
              :class="{ enabled: focusMode }"
              @click="focusMode = !focusMode"
            >
              <Maximize2 :size="17" />
              {{ t(focusMode ? "Übersicht" : "Fokusmodus") }}</button
            ><button
              class="button light export-button"
              @click="exportFile('csv')"
            >
              <ArrowDownToLine :size="17" /> {{ t("Export") }}
            </button>
          </div>
        </div>
        <FieldlineScore
          :state="state"
          :club="club"
          @settings="drawer = 'settings'"
          :expanded="situationSection"
          @situation="toggleSituation"
          @spot="changeSituation({ ball: $event })"
        />
        <SituationEditor
          v-if="situationSection" :section="situationSection" :state="state" :home="club.short" :away="club.opponentShort"
          :clock-limit="Math.max(settings.quarterMinutes * 60, state.clock)" :play-clock-default="settings.playClock" :can-undo="game.canUndoControl.value"
          @close="situationSection = null" @section="situationSection = $event" @change="changeSituation"
          @timeout="runAction(() => game.timeout($event))" @next-first="runAction(() => game.nextOvertimeFirst($event))" @undo="runAction(() => game.undoControl())"
          @advance="advanceQuarter" @overtime="runAction(() => game.overtime($event))" @end="runAction(() => game.endGame())"
          @end-clock="draft.elapsed = $event; draft.timeEstimated = false; situationSection = null"
        />

        <template v-if="page === 'setup'">
          <section class="game-launch">
            <div>
              <span class="eyebrow">{{
                t(state.ended ? "SPIEL BEENDET" : "AKTUELLER SPIELSTAND")
              }}</span>
              <h2>{{ club.short }} vs. {{ club.opponentShort }}</h2>
              <p>
                {{ plays.length }} {{ t("Plays erfasst ·") }}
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
              ><span class="eyebrow">{{ t("UNSERE OFFENSE") }}</span
              ><strong>{{ t("Offense") }}</strong>
              <p>
                {{ t("Yards, Conversions und Playcalls.") }}<br />{{
                  t("So kommt eure Offense voran.")
                }}
              </p>
              <span class="setup-card-footer"
                >{{ homeStats.plays }} {{ t("Plays") }} <i>·</i>
                {{ formatAverage(homeStats.ypp) }} {{ t("Yds / Play") }}
                <ArrowRight :size="22"
              /></span></button
            ><button class="setup-card defense-card" @click="startSide('away')">
              <span class="setup-card-icon"><Shield :size="34" /></span
              ><span class="eyebrow">{{ t("UNSERE DEFENSE") }}</span
              ><strong>{{ t("Defense") }}</strong>
              <p>
                {{ t("Zugelassene Yards und Defense-Credits.") }}<br />{{
                  t("So stoppt ihr den Gegner.")
                }}
              </p>
              <span class="setup-card-footer"
                >{{ awayStats.plays }} {{ t("Plays") }} <i>·</i>
                {{ formatAverage(awayStats.ypp) }} {{ t("Yds zugelassen") }}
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
            ><button class="panel" @click="drawer = 'settings'">
              <Palette :size="24" /><span
                ><strong>{{ t("Club & Spiel") }}</strong
                ><small>{{
                  t("Logo, Farben, Gegner und Quarterlänge")
                }}</small></span
              ><ChevronRight :size="18" />
            </button></div
        ></template>
        <template v-else-if="page === 'playbook'"
          ><PlaybookEditor v-model="playbook"
        /></template>
        <template v-else-if="page === 'live'">
          <div class="live-layout">
            <div class="capture-column">
              <section
                class="fieldline-context"
                :aria-label="t('Spielsituation')"
              >
                <div class="fieldline-context-row">
                  <button
                    @click="toggleSituation('field')" :aria-expanded="situationSection === 'field'"
                    :aria-label="t('Down und Distanz bearbeiten')"
                  >
                    <small>{{ t("Down") }}</small
                    ><strong>{{
                      state.ended
                        ? "Final"
                        : state.phase === "try"
                          ? "Conversion"
                          : state.phase === "kickoff"
                            ? "Kickoff"
                            : downLabel(state.down) +
                              " & " +
                              (state.goalToGo ? "Goal" : state.distance)
                    }}</strong>
                  </button>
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
                  <button @click="fieldOpen = !fieldOpen" :aria-expanded="fieldOpen" :aria-label="t('Feld öffnen')">
                    {{ t("Spielfeld") }} <ChevronDown :size="15" />
                  </button>
                  <span
                    ><small>{{ t("Angriff") }}</small
                    ><strong>{{ activeTeam }}</strong></span
                  >
                  <span class="fieldline-drive"
                    ><small>{{ t("Drive") }} {{ state.drive }}</small
                    >{{ currentDrive.length }} {{ t("Plays ·") }}
                    {{ driveYards }} {{ t("Yds") }}</span
                  >
                </div>
                <FootballField
                  v-if="fieldOpen"
                  :ball="state.ball"
                  :hash="state.hash"
                  :distance="state.distance"
                  :gain="
                    showYards &&
                    !['penalty', 'punt', 'fieldgoal'].includes(draft.kind)
                      ? draft.yards
                      : 0
                  "
                  :team="activeTeam"
                  :opponent="defenseTeam"
                  @spot="chooseSpot"
                />
                <OpponentDefense v-if="state.possession === 'home' && state.phase === 'scrimmage' && !state.ended"
                  :draft="draft" :entries="playbook" @select="selectCall" />
              </section>
              <section class="panel capture-panel">
                <div class="panel-heading">
                  <h2>{{ t("Spielzug erfassen") }}</h2>
                  <div class="capture-header-actions">
                    <button
                      class="subtle-button"
                      :disabled="!plays.length && !game.canUndoControl.value"
                      @click="undoPlay"
                    >
                      <RotateCcw :size="15" /> {{ t("Rückgängig") }}
                    </button>
                  </div>
                </div>
                <div
                  class="fieldline-entry"
                  :class="{ 'without-yards': !showYards }"
                >
                  <div class="fieldline-choices">
                    <strong class="fieldline-label">{{ t("Spielzug") }}</strong>
                    <div class="play-type-grid">
                      <template v-for="kind in visibleKinds" :key="kind">
                      <button
                        :class="{ selected: selectedKind === kind }"
                        :aria-pressed="selectedKind === kind"
                        @click="selectKind(kind)"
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
                        /><span>{{ t(kind === 'throwaway' ? 'Throwaway' : labels[kind]) }}</span
                        ><small>{{ availableKinds.indexOf(kind) + 1 }}</small>
                      </button>
                      <button v-if="kind === 'pass'" type="button" class="more-kinds" :aria-expanded="moreKinds" @click="moreKinds = !moreKinds">
                        <Minus v-if="moreKinds" :size="18" /><Plus v-else :size="18" />{{ t(moreKinds ? "Weniger" : "Mehr") }}
                      </button>
                      </template>
                    </div>
                    <div class="capture-details">
                      <div class="input-section">
                        <label>{{
                          t(
                            draft.kind === "penalty"
                              ? "STRAFE GEGEN"
                              : [
                                    "kneel",
                                    "spike",
                                    "grounding",
                                    "wildsnap",
                                  ].includes(draft.kind)
                                ? "ZUORDNUNG"
                                : draft.kind === "run"
                                  ? "Ballträger"
                                  : draft.kind === "pass"
                                    ? "Quarterback"
                                    : "Spieler",
                          )
                        }}</label>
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
                            [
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
                          :label="t('Spieler')"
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
                          :preferred="['WR', 'TE', 'RB']"
                        />
                      </div>
                    </div>
                  </div>
                  <div v-if="showYards" class="yard-entry">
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
                      }}</label
                      ><span>{{ t("Yards") }}</span>
                    </div>
                    <div class="yard-controls">
                      <button
                        class="square-button"
                        :aria-label="t('Ein Yard weniger')"
                        @click="addYards(-1)"
                      >
                        <Minus :size="21" /></button
                      ><input
                        v-model.number="draft.yards"
                        type="number"
                        aria-label="Yards"
                        :min="kickDistance ? 0 : -state.ball"
                        :max="kickDistance ? 110 : lossOnly ? 0 : 100 - state.ball"
                      /><button
                        class="square-button"
                        :aria-label="t('Ein Yard mehr')"
                        @click="addYards(1)"
                      >
                        <Plus :size="21" />
                      </button>
                      <div class="quick-yards">
                        <button v-for="n in yardSteps" :key="n" @click="addYards(n)">
                          {{ n > 0 ? "+" : "−" }}{{ Math.abs(n) }}
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
                <div class="fieldline-tools">
                  <button
                    class="call-summary"
                    :aria-expanded="callOpen"
                    @click="callOpen = !callOpen"
                  >
                    <BookOpen :size="16" /><span
                      ><b>{{
                        state.possession === "home"
                          ? "OFFENSE CALL"
                          : "DEFENSE CALL"
                      }}</b
                      >{{ callSummary }}</span
                    ><ChevronDown :size="16" />
                  </button>
                </div>
                <CallPicker
                  v-if="callOpen"
                  :draft="draft"
                  :entries="playbook"
                  :side="state.possession === 'home' ? 'offense' : 'defense'"
                  @select="selectCall"
                  @done="callOpen = false"
                />
                <section class="fieldline-outcomes" aria-labelledby="play-results">
                  <h3 id="play-results" class="fieldline-label">{{ t("Ergebnisse") }}</h3>
                  <div class="result-options">
                    <template v-for="option in resultOptions" :key="option[0]">
                      <button type="button"
                        :class="{ selected: draft.result === option[0] && !(touchdownGain && draft.kind === 'run') }"
                        :aria-pressed="draft.result === option[0] && !(touchdownGain && draft.kind === 'run')"
                        @click="selectResult(option[0] as PlayInput['result'])"
                      >
                        <Check v-if="draft.result === option[0] && !(touchdownGain && draft.kind === 'run')" :size="14" />{{ t(option[1] ?? "") }}
                      </button>
                      <button v-if="option[0] === 'normal' && draft.result === 'normal' && ['pass','run'].includes(draft.kind)"
                        type="button" class="lateral-disclosure" :aria-label="t('Laterals bearbeiten')"
                        :aria-expanded="lateralsOpen" @click="lateralsOpen = !lateralsOpen">
                        <ChevronDown :size="16" /><span v-if="draft.laterals?.length">{{ draft.laterals.length }}</span>
                      </button>
                    </template>
                    <button v-if="offensiveTouchdown || (returnKind && !draft.returns?.at(-1)?.fumbled) || kickRecovery" type="button"
                      :class="{ selected: touchdownGain }" :aria-pressed="touchdownGain" @click="selectTouchdown()">
                      <Check v-if="touchdownGain" :size="14" />Touchdown
                    </button>
                    <button type="button" :class="{ selected: draft.penalties?.length }" :aria-expanded="penaltiesOpen" @click="penaltiesOpen = !penaltiesOpen">
                      <Flag :size="15" />{{ t("Strafe") }}<span v-if="draft.penalties?.length"> ({{ draft.penalties.length }})</span>
                    </button>
                  </div>
                  <button v-if="touchdownGain && preview?.touchdown && preview.after.phase === 'try' && !preview.after.ended"
                    type="button" class="subtle-button try-summary" @click="conversionOpen = true">
                    {{ conversion ? (conversion.kind === 'pat' ? 'PAT' : t('2-Point')) + ' · ' + t(conversion.result === 'good' ? 'Good' : 'Nicht erfolgreich') : t('Try nach Touchdown') }}
                    <ChevronRight :size="15" />
                  </button>
                  <ReturnTouchdownSpot v-if="returnSpotOpen" :initial-spot="draft.result === 'fumble' ? Math.min(99, Math.max(0, 100 - state.ball - draft.yards)) : 0"
                    @confirm="selectTouchdown" @close="returnSpotOpen = false" />
                  <TouchdownConversion v-if="conversionOpen" :choice="conversion" :two-only="(state.overtime?.round || 0) >= 2" @choose="selectConversion" @close="conversionOpen = false" />
                  <PlayRuling live :penalties-open="penaltiesOpen" :laterals-open="lateralsOpen" :draft="draft" :state="state" :roster="roster" :home="club.short" :away="club.opponentShort" />
                  <div
                    v-if="draft.kind !== 'pass'"
                    class="input-section fieldline-direction"
                  >
                    <label>{{ t("Richtung") }}</label>
                    <div class="segmented direction">
                      <button
                        v-for="direction in ['Links', 'Mitte', 'Rechts']"
                        :key="direction"
                        :class="{ selected: draft.direction === direction }"
                        :aria-pressed="draft.direction === direction"
                        @click="draft.direction = direction"
                      >
                        {{ t(direction) }}
                      </button>
                    </div>
                  </div>
                </section>
                <RuleChoice v-if="draft.kind === 'penalty'" v-model="draft.penaltyMode"
                  :label="t('Auswirkung auf den Down')"
                  :options="[['repeat', 'Down wiederholen · No Play'], ['first', 'Automatisches First Down'], ['loss', 'Loss of Down']]" />
                <BallSpotInput v-if="showReturn" class="input-section return-input"
                  :model-value="effectiveReturnSpot(draft, state)"
                  :label="t('Ballspot nach Ballbesitzwechsel')"
                  :max="draft.result === 'blocked' && draft.recoveryTeam === state.possession ? 100 : 99"
                  @update:model-value="draft.returnSpot = $event; draft.kickSpotOverride = true"
                />
                <BallSpotInput v-if="draft.result === 'faircatch'" class="input-section return-input"
                  v-model="draft.fairCatchSpot" :label="t('Catch-Spot')" :min="0" />
                <div
                  v-if="['onside', 'blocked', 'muff'].includes(draft.result)"
                  class="ruling-grid return-input"
                >
                  <label
                    >{{ t("Recovery")
                    }}<select v-model="draft.recoveryTeam">
                      <option :value="undefined">{{ t("Empfangendes Team") }}</option>
                      <option value="home">{{ club.short }}</option>
                      <option value="away">{{ club.opponentShort }}</option>
                    </select></label
                  >
                  <label v-if="draft.result === 'blocked'"
                    >{{ t("Block durch")
                    }}<select v-model="draft.blockedBy">
                      <option value="">{{ t("Offen") }}</option>
                      <option
                        v-for="p in defenders"
                        :key="p.number"
                        :value="p.number"
                      >
                        #{{ p.number }} {{ p.name }}
                      </option>
                    </select></label
                  >
                </div>
                <PlayActionBar :draft="draft" :preview="previewLabel" :clock="state.clock"
                  :untimed="state.phase === 'try' || !!state.overtime" :ended="!!state.ended"
                  :error="error" @save="savePlay" />
              </section>
            </div>
            <aside class="insights-column">
              <section class="panel live-stats">
                <div class="panel-heading">
                  <h2>{{ t("Live Insights") }}</h2>
                  <span class="live-badge"
                    ><span class="tiny-dot"></span> LIVE</span
                  >
                </div>
                <div class="stats-caption">
                  {{ activeTeam }}
                  <span>{{
                    t(
                      state.possession === "home"
                        ? "OFFENSE"
                        : "GEGNER · DEFENSE-VIEW",
                    )
                  }}</span>
                </div>
                <div class="hero-stat">
                  <strong>{{ liveStats.yards }}</strong
                  ><span
                    >{{
                      t(
                        state.possession === "home"
                          ? "Total Yards"
                          : "Yards zugelassen",
                      )
                    }}<small
                      >{{ liveStats.plays }} {{ t("erfasste Plays") }}</small
                    ></span
                  ><TrendingUp :size="30" :stroke-width="1.4" />
                </div>
                <div class="split-stats">
                  <div>
                    <span>{{ t("Passing") }}</span
                    ><strong
                      >{{ liveStats.passYards }}<small>YDS</small></strong
                    >
                  </div>
                  <div>
                    <span>{{ t("Rushing") }}</span
                    ><strong
                      >{{ liveStats.rushYards }}<small>YDS</small></strong
                    >
                  </div>
                </div>
                <div class="stat-meter">
                  <div>
                    <span>{{ t("3rd Down") }}</span
                    ><strong
                      >{{ liveStats.thirdMade }}/{{ liveStats.thirdAttempts }}
                      <small
                        >{{
                          liveStats.thirdAttempts
                            ? Math.round(
                                (liveStats.thirdMade /
                                  liveStats.thirdAttempts) *
                                  100,
                              )
                            : 0
                        }}%</small
                      ></strong
                    >
                  </div>
                  <div class="meter-track">
                    <div
                      :style="{
                        width: `${liveStats.thirdAttempts ? (liveStats.thirdMade / liveStats.thirdAttempts) * 100 : 0}%`,
                      }"
                    ></div>
                  </div>
                </div>
                <div class="stat-meter">
                  <div>
                    <span
                      >{{
                        t(state.possession === "home" ? "Success Rate" : "Stop Rate")
                      }}
                      <button
                        :aria-label="t('Success Rate erklären')"
                        @click="drawer = 'help'"
                      >
                        <CircleHelp :size="13" /></button></span
                    ><strong
                      >{{
                        liveStats.plays
                          ? state.possession === "home"
                            ? liveStats.success
                            : 100 - liveStats.success
                          : "—"
                      }}<small>%</small></strong
                    >
                  </div>
                  <div class="meter-track">
                    <div
                      :style="{
                        width: `${liveStats.plays ? (state.possession === 'home' ? liveStats.success : 100 - liveStats.success) : 0}%`,
                      }"
                    ></div>
                  </div>
                </div>
                <div class="insight-bottom">
                  <span><Zap :size="16" /> {{ t("Explosive Plays") }}</span
                  ><strong>{{ liveStats.explosive }}</strong>
                </div>
                <button
                  class="full-width-button"
                  @click="navigate('dashboard')"
                >
                  {{ t("Analyse") }} <ArrowUpRight :size="17" />
                </button>
              </section>
              <section class="panel recent-panel">
                <div class="panel-heading">
                  <h2>{{ t("Letzte Spielzüge") }}</h2>
                  <span class="count-badge">{{ plays.length }}</span>
                </div>
                <div v-if="!plays.length" class="empty-state">
                  {{ t("Dein erster Spielzug startet hier.") }}
                </div>
                <div
                  v-for="p in [...plays].reverse().slice(0, 4)"
                  :key="p.id"
                  class="recent-play"
                >
                  <div class="recent-type" :class="{ pass: p.kind === 'pass' }">
                    <ArrowUpRight
                      v-if="p.kind === 'pass'"
                      :size="19"
                    /><ArrowRight v-else :size="19" />
                  </div>
                  <div>
                    <strong
                      >{{ t(labels[p.kind]) }}
                      <span v-if="p.firstDown" class="first-down-tag">{{
                        t("1ST")
                      }}</span></strong
                    >
                    <p>{{ playDescription(p) }}</p>
                    <small
                      >{{
                        p.before.overtime
                          ? `OT${p.before.overtime.round}`
                          : `Q${p.before.quarter}`
                      }}
                      · {{ clockLabel(p.before.clock) }} ·
                      {{
                        p.before.possession === "home"
                          ? club.short
                          : club.opponentShort
                      }}</small
                    >
                  </div>
                  <b v-if="p.countsStats !== false || p.kind === 'penalty'" :class="{ negative: p.yards < 0 }">
                    {{ p.yards > 0 ? "+" : "" }}{{ p.yards }}<small>YDS</small>
                  </b>
                </div>
                <button class="full-width-button" @click="navigate('history')">
                  {{ t("Alle Spielzüge") }} <ArrowRight :size="17" />
                </button>
              </section>
              <div class="sideline-note">
                <Shield :size="20" />
                <div>
                  <strong>{{ t("Auch ohne Netz am Ball.") }}</strong>
                  <p>
                    {{
                      t(
                        "Erfasste Plays bleiben auf diesem Gerät gespeichert. Regelmäßig exportieren.",
                      )
                    }}
                  </p>
                </div>
              </div>
            </aside>
          </div>
        </template>

        <template v-else-if="page === 'dashboard'">
          <div class="dashboard-toolbar">
            <div class="segmented">
              <button
                :class="{ selected: analysisSide === 'offense' }"
                :aria-pressed="analysisSide === 'offense'"
                @click="analysisSide = 'offense'"
              >
                {{ t("Offense") }}</button
              ><button
                :class="{ selected: analysisSide === 'defense' }"
                :aria-pressed="analysisSide === 'defense'"
                @click="analysisSide = 'defense'"
              >
                {{ t("Defense") }}
              </button>
            </div>
            <div class="segmented half-toggle">
              <button
                v-for="option in [
                  { id: 'all', label: 'Gesamt' },
                  { id: 'first', label: '1. Halbzeit' },
                  { id: 'second', label: '2. Halbzeit' },
                  { id: 'ot', label: 'OT' },
                ] as const"
                :key="option.id"
                :class="{ selected: half === option.id }"
                :aria-pressed="half === option.id"
                @click="half = option.id"
              >
                {{ t(option.label) }}
              </button>
            </div>
            <span>{{ analysisPlays.length }} {{ t("Ereignisse") }}</span>
          </div>
          <div class="metric-grid">
            <section
              v-for="m in [
                {
                  name:
                    analysisSide === 'offense'
                      ? 'Total Offense'
                      : 'Yards zugelassen',
                  value: selectedStats.yards,
                  suffix: 'YDS',
                  detail: t('{count} Plays · {average} Yds / Play', {
                    count: selectedStats.plays,
                    average: formatAverage(selectedStats.ypp),
                  }),
                },
                {
                  name: 'Pass Completions',
                  value: `${selectedStats.completions}/${selectedStats.attempts}`,
                  suffix: '',
                  detail: t('{yards} Passing Yards', {
                    yards: selectedStats.passYards,
                  }),
                },
                {
                  name:
                    analysisSide === 'offense' ? 'Success Rate' : 'Stop Rate',
                  value: selectedStats.plays
                    ? analysisSide === 'offense'
                      ? selectedStats.success
                      : 100 - selectedStats.success
                    : '—',
                  suffix: '%',
                  detail: 'Coaching-Metrik · 50 / 70 / 100 %',
                },
                {
                  name: 'Explosive Plays',
                  value: selectedStats.explosive,
                  suffix: '',
                  detail: 'Run ≥ 10 · Pass ≥ 20 Yards',
                },
              ]"
              :key="m.name"
              class="panel metric"
            >
              <span>{{ t(m.name) }}</span
              ><strong
                >{{ m.value }}<small>{{ m.suffix }}</small></strong
              >
              <p>{{ t(m.detail) }}</p>
            </section>
          </div>
          <div class="dashboard-columns">
            <section class="panel comparison-panel">
              <div class="panel-heading">
                <h2>{{ t("Teamvergleich") }}</h2>
                <span class="neutral-badge">{{ t(periodLabel) }}</span>
              </div>
              <div class="comparison-teams">
                <strong>{{ club.short }}</strong
                ><span>{{ club.opponentShort }}</span>
              </div>
              <div
                v-for="row in comparison"
                :key="row.label"
                class="comparison-row"
              >
                <div>
                  <strong>{{ row.home }}</strong
                  ><span>{{ t(row.label) }}</span
                  ><strong>{{ row.away }}</strong>
                </div>
                <div class="comparison-bars">
                  <i
                    :style="{
                      width: `${(Math.max(0, row.home) / Math.max(1, Math.max(0, row.home) + Math.max(0, row.away))) * 100}%`,
                    }"
                  ></i
                  ><i></i>
                </div>
              </div>
            </section>
            <section class="panel efficiency-panel">
              <div class="panel-heading">
                <h2>{{ t("Situational Football") }}</h2>
                <Target :size="19" />
              </div>
              <div
                v-for="item in [
                  {
                    name: '3rd Down Conversions',
                    value: `${selectedStats.thirdMade} / ${selectedStats.thirdAttempts}`,
                  },
                  {
                    name: '4th Down Conversions',
                    value: `${selectedStats.fourthMade} / ${selectedStats.fourthAttempts}`,
                  },
                  {
                    name: 'Red Zone Scoring',
                    value: `${selectedStats.redzoneScored} / ${selectedStats.redzone}`,
                  },
                  { name: 'Turnovers', value: selectedStats.turnovers },
                  {
                    name: 'Strafen / Yards',
                    value: `${selectedStats.penaltyCount} / ${selectedStats.penaltyYards}`,
                  },
                  {
                    name: 'NCAA Pass Efficiency',
                    value: formatAverage(selectedStats.rating),
                  },
                  {
                    name: 'Erfasste Possession-Zeit',
                    value: clockLabel(selectedStats.possession),
                  },
                  {
                    name: 'Field Goals',
                    value: `${advancedStats.fieldGoalsMade} / ${advancedStats.fieldGoals}`,
                  },
                  {
                    name: 'Punts / Brutto-Yards',
                    value: `${advancedStats.punts} / ${advancedStats.puntYards}`,
                  },
                ]"
                :key="item.name"
                class="efficiency-row"
              >
                <span>{{ t(item.name) }}</span
                ><strong>{{ item.value }}</strong>
              </div>
            </section>
          </div>
          <section class="panel special-teams">
            <h2>{{ t("Special Teams & Returns") }}</h2>
            <div class="ruling-grid">
              <div
                v-for="item in [
                  [
                    'Punts / Yards',
                    `${selectedStats.punts} / ${selectedStats.puntYards}`,
                  ],
                  ['Netto / Punt', formatAverage(selectedStats.puntNet)],
                  ['Inside 20', selectedStats.inside20],
                  ['Touchbacks', selectedStats.touchbacks],
                  ['Punt Return Yds', selectedStats.puntReturnYards],
                  ['Kick Return Yds', selectedStats.kickReturnYards],
                  ['INT Return Yds', selectedStats.intReturnYards],
                  ['Fumble Return Yds', selectedStats.fumbleReturnYards],
                  ['Return TD', selectedStats.returnTD],
                ]"
                :key="item[0]"
              >
                <span>{{ t(String(item[0])) }}</span
                ><strong>{{ item[1] }}</strong>
              </div>
            </div>
          </section>
          <section v-if="returnCredits.length" class="panel special-teams">
            <h2>{{ t("Returner") }}</h2>
            <div class="table-scroll">
              <table>
                <thead>
                  <tr>
                    <th>{{ t("Spieler") }}</th>
                    <th>{{ t("Typ") }}</th>
                    <th>RET</th>
                    <th>YDS</th>
                    <th>TD</th>
                  </tr>
                </thead>
                <tbody>
                  <tr v-for="(r, i) in returnCredits" :key="i">
                    <td>
                      {{ r.team === "home" ? club.short : club.opponentShort }}
                      · #{{ r.player || "?" }}
                      {{ playerName(r.player, r.team) }}
                    </td>
                    <td>{{ r.kind }}</td>
                    <td>{{ r.attempts }}</td>
                    <td>{{ r.yards }}</td>
                    <td>{{ r.td }}</td>
                  </tr>
                </tbody>
              </table>
            </div>
          </section>
          <section class="panel halftime-panel">
            <div class="panel-heading">
              <h2>{{ t("Halftime Adjustments") }}</h2>
              <span class="neutral-badge">{{
                t("BEIDE HALBZEITEN IM VERGLEICH")
              }}</span>
            </div>
            <div class="halftime-grid">
              <div v-for="entry in halftimeComparison" :key="entry.half">
                <span>{{
                  t(entry.half === "first" ? "1. Halbzeit" : "2. Halbzeit")
                }}</span
                ><strong
                  >{{
                    entry.stats.plays ? formatAverage(entry.stats.ypp) : "—"
                  }}
                  <small>{{
                    t(
                      analysisSide === "offense"
                        ? "Yds / Play"
                        : "Yds zugelassen / Play",
                    )
                  }}</small></strong
                >
                <p>
                  {{ entry.stats.plays }} {{ t("Plays ·") }}
                  {{
                    entry.stats.plays
                      ? (analysisSide === "offense"
                          ? entry.stats.success
                          : 100 - entry.stats.success) + " %"
                      : "—"
                  }}
                  {{ analysisSide === "offense" ? "Success" : "Stops" }}
                </p>
              </div>
            </div>
          </section>
          <section class="panel breakdown-panel">
            <div class="panel-heading">
              <h2>{{ t("Playcall-Analyse") }}</h2>
              <span class="neutral-badge">{{ t(periodLabel) }}</span>
            </div>
            <div class="breakdown-controls">
              <label
                >{{ t("Auswerten nach")
                }}<select v-model="analysisCategory">
                  <option value="formation">{{ t("Formation") }}</option>
                  <option value="concept">{{ t("Konzept") }}</option>
                  <option value="personnel">{{ t("Personnel") }}</option>
                  <option value="coverage">{{ t("Coverage") }}</option>
                  <option value="blitz">{{ t("Blitz") }}</option>
                  <option value="alignment">{{ t("Alignment") }}</option>
                  <option value="stunt">{{ t("Stunt") }}</option>
                  <option value="motion">{{ t("Motion") }}</option>
                  <option value="tag">{{ t("Tag") }}</option>
                </select></label
              ><label
                >{{ t("Begriff auswählen")
                }}<select v-model="analysisTerm">
                  <option value="all">{{ t("Alle Begriffe") }}</option>
                  <option v-for="term in breakdownOptions" :key="term" :value="term">
                    {{ term === "Nicht erfasst" ? t("Nicht erfasst") : term }}
                  </option>
                </select></label
              ><label
                >{{ t("Down")
                }}<select v-model="analysisDown">
                  <option value="all">{{ t("Alle Downs") }}</option>
                  <option v-for="d in 4" :key="d" :value="String(d)">
                    {{ downLabel(d) }} {{ t("Down") }}
                  </option>
                </select></label
              ><label
                >{{ t("Distanz")
                }}<select v-model="analysisDistance">
                  <option value="all">{{ t("Alle Distanzen") }}</option>
                  <option value="short">{{ t("Short · 1–3 Yds") }}</option>
                  <option value="medium">{{ t("Medium · 4–6 Yds") }}</option>
                  <option value="long">{{ t("Long · 7+ Yds") }}</option>
                </select></label
              >
            </div>
            <div class="table-scroll">
              <table>
                <thead>
                  <tr>
                    <th>CALL</th>
                    <th>PLAYS</th>
                    <th>{{ t("YDS / PLAY") }}</th>
                    <th>{{ t("RUN %") }}</th>
                    <th>{{ t("YDS / RUN") }}</th>
                    <th>{{ t("YDS / PASS") }}</th>
                    <th>{{ t("SUCCESS") }}</th>
                  </tr>
                </thead>
                <tbody>
                  <tr v-for="row in breakdownRows" :key="row.name">
                    <td>
                      {{
                        row.name === "Nicht erfasst"
                          ? t("Nicht erfasst")
                          : row.name
                      }}
                    </td>
                    <td>{{ row.plays }}</td>
                    <td>{{ formatAverage(row.ypp) }}</td>
                    <td>{{ row.run }} %</td>
                    <td>{{ formatAverage(row.runYpp) }}</td>
                    <td>{{ formatAverage(row.passYpp) }}</td>
                    <td>
                      <div class="breakdown-success">
                        {{ row.success }} %
                        <div class="meter-track">
                          <div :style="{ width: row.success + '%' }"></div>
                        </div>
                      </div>
                    </td>
                  </tr>
                </tbody>
              </table>
              <div v-if="!breakdownRows.length" class="empty-state">
                {{ t("Für diesen Abschnitt sind noch keine Plays erfasst.") }}
              </div>
            </div>
          </section>
          <section class="panel tendencies-panel">
            <div class="panel-heading">
              <h2>{{ t("Richtung & Passing-Details") }}</h2>
              <span class="neutral-badge">{{ t("COACHING") }}</span>
            </div>
            <div class="tendency-grid">
              <div v-for="row in tendencies" :key="row.direction">
                <span>{{ t(row.direction) }}</span
                ><strong
                  >{{ row.yards }} <small>{{ t("Yds") }}</small></strong
                >
                <p>
                  {{ row.count }} {{ t("Plays ·") }} {{ row.success }}
                  {{ t("% Success") }}
                </p>
                <div class="meter-track">
                  <div :style="{ width: `${row.success}%` }"></div>
                </div>
              </div>
              <div>
                <span>{{ t("Air Yards / YAC") }}</span
                ><strong
                  >{{ advancedStats.airYards }} <small>/</small>
                  {{ advancedStats.yac }}</strong
                >
                <p>
                  {{ advancedStats.airPlays }} {{ t("vollständige Pass-Tags") }}
                </p>
              </div>
            </div>
          </section>
          <section
            v-if="analysisSide === 'defense'"
            class="panel defense-credits"
          >
            <div class="panel-heading">
              <h2>{{ t("Defense Credits ·") }} {{ club.short }}</h2>
              <span class="neutral-badge">{{ t(periodLabel) }}</span>
            </div>
            <div class="table-scroll">
              <table>
                <thead>
                  <tr>
                    <th>{{ t("SPIELER") }}</th>
                    <th>SOLO</th>
                    <th>{{ t("ASSISTS") }}</th>
                    <th>SACKS</th>
                    <th>TFL</th>
                    <th>INT</th>
                    <th>FF</th>
                    <th>FR</th>
                    <th>PBU</th>
                    <th>HURRY</th>
                    <th>BLOCK</th>
                  </tr>
                </thead>
                <tbody>
                  <tr v-for="p in defenseCredits" :key="p.number">
                    <td>#{{ p.number }} {{ p.name }}</td>
                    <td>{{ p.solo }}</td>
                    <td>{{ p.assists }}</td>
                    <td>{{ p.sacks }}</td>
                    <td>{{ p.tfl }}</td>
                    <td>{{ p.interceptions }}</td>
                    <td>{{ p.forced }}</td>
                    <td>{{ p.recoveries }}</td>
                    <td>{{ p.breakups }}</td>
                    <td>{{ p.hurries }}</td>
                    <td>{{ p.blocks }}</td>
                  </tr>
                </tbody>
              </table>
            </div>
          </section>
          <section class="panel">
            <div class="panel-heading">
              <h2>
                {{ t("Player Box Score") }}
                <span class="neutral-badge">{{
                  statsTeam === "home" ? club.short : club.opponentShort
                }}</span>
              </h2>
              <button class="subtle-button" @click="exportFile('csv')">
                <ArrowDownToLine :size="16" /> CSV
              </button>
            </div>
            <div class="table-scroll">
              <table>
                <thead>
                  <tr>
                    <th>{{ t("Spieler") }}</th>
                    <th>POS</th>
                    <th>{{ t("PASS C/A") }}</th>
                    <th>{{ t("PASS YDS") }}</th>
                    <th>{{ t("RUSH ATT") }}</th>
                    <th>{{ t("RUSH YDS") }}</th>
                    <th>REC</th>
                    <th>{{ t("REC YDS") }}</th>
                    <th>{{ t("SOLO / AST") }}</th>
                    <th>SACKS</th>
                  </tr>
                </thead>
                <tbody>
                  <tr v-for="p in playerStats" :key="p.number">
                    <td>
                      <b class="jersey-inline">{{ p.number }}</b
                      >{{ p.name }}
                    </td>
                    <td>{{ p.position }}</td>
                    <td>{{ p.completions }}/{{ p.attempts }}</td>
                    <td>{{ p.passYards }}</td>
                    <td>{{ p.rushAtt }}</td>
                    <td>{{ p.rushYards }}</td>
                    <td>{{ p.receptions }}</td>
                    <td>{{ p.recYards }}</td>
                    <td>{{ p.tackles }} / {{ p.assists }}</td>
                    <td>{{ p.sacks }}</td>
                  </tr>
                </tbody>
              </table>
            </div>
            <p class="table-note">
              {{
                t(
                  "Team-Kneels und Spikes fließen ausschließlich in Teamwerte ein. Unbekannte Spieler bleiben bis zur Zuordnung offen.",
                )
              }}
            </p>
          </section>
        </template>

        <template v-else-if="page === 'history'"
          ><section class="panel history-panel">
            <div class="panel-heading">
              <h2>
                {{ t("Play-by-Play") }}
                <span class="count-badge">{{ logEntries.length }}</span>
              </h2>
              <button
                class="button light"
                :disabled="!plays.length && !game.canUndoControl.value"
                @click="undoPlay"
              >
                <RotateCcw :size="16" /> {{ t("Zurücknehmen") }}
              </button>
            </div>
            <div class="history-filters">
              <button
                v-for="f in [
                  { id: 'all', name: 'Alle' },
                  { id: 'home', name: club.short },
                  { id: 'away', name: club.opponentShort },
                  { id: 'scoring', name: 'Scores' },
                  { id: 'timeouts', name: 'Timeouts' },
                ]"
                :key="f.id"
                :class="{ selected: historyFilter === f.id }"
                :aria-pressed="historyFilter === f.id"
                @click="historyFilter = f.id"
              >
                {{ f.id === "all" || f.id === "scoring" ? t(f.name) : f.name }}
              </button>
            </div>
            <div class="table-scroll">
              <table>
                <thead>
                  <tr>
                    <th>{{ t("Q / ZEIT") }}</th>
                    <th>TEAM</th>
                    <th>{{ t("SITUATION") }}</th>
                    <th>{{ t("SPIELZUG") }}</th>
                    <th>YARDS</th>
                    <th>{{ t("ERGEBNIS") }}</th>
                    <th>{{ t("REVIEW") }}</th>
                  </tr>
                </thead>
                <tbody>
                  <template v-for="entry in filteredLog" :key="entry.id">
                    <tr v-if="entry.type === 'timeout'">
                      <td>{{ entry.before.overtime ? 'OT' + entry.before.overtime.round : 'Q' + entry.before.quarter }}
                        <strong>{{ clockLabel(entry.before.clock) }}</strong></td>
                      <td>{{ entry.team === "home" ? club.short : club.opponentShort }}</td>
                      <td>{{ downLabel(entry.before.down) }} &amp; {{ entry.before.distance }}</td>
                      <td><strong>Timeout</strong></td>
                      <td>—</td>
                      <td>{{ t("Verbleibend: {count}", { count: entry.remaining }) }}</td>
                      <td>—</td>
                    </tr>
                  <tr v-else>
                    <td>
                      {{
                        entry.play.before.overtime
                          ? `OT${entry.play.before.overtime.round}`
                          : `Q${entry.play.before.quarter}`
                      }}
                      <strong>{{ clockLabel(entry.play.before.clock) }}</strong>
                    </td>
                    <td>
                      {{
                        entry.play.before.possession === "home"
                          ? club.short
                          : club.opponentShort
                      }}
                    </td>
                    <td>
                      {{ downLabel(entry.play.before.down) }} & {{ entry.play.before.distance
                      }}<small class="table-secondary">{{
                        spotLabel(entry.play.before.ball)
                      }}</small>
                    </td>
                    <td>
                      <strong>{{ t(labels[entry.play.kind]) }}</strong
                      ><small class="table-secondary">{{
                        playDescription(entry.play)
                      }}</small
                      ><small v-if="describeCall(entry.play, 'offense')" class="table-secondary">
                        {{ t("Offense-Spielzug") }} · {{ describeCall(entry.play, "offense") }}
                      </small><small v-if="describeCall(entry.play, 'defense')" class="table-secondary">
                        {{ t(entry.play.before.possession === "home" ? "Gegnerische Defense" : "Defense-Spielzug") }} · {{ describeCall(entry.play, "defense") }}
                      </small><small v-if="entry.play.note" class="table-secondary">{{
                        entry.play.note
                      }}</small>
                    </td>
                    <td class="yard-cell">
                      {{ entry.play.countsStats === false && entry.play.kind !== 'penalty' ? "—" : (entry.play.yards > 0 ? "+" : "") + entry.play.yards }}
                    </td>
                    <td>
                      <span
                        :class="{
                          'outcome-tag':
                            entry.play.touchdown || entry.play.firstDown || entry.play.turnover,
                        }"
                        >{{
                          entry.play.countsStats === false
                            ? t("Kein Spielzug")
                            : entry.play.touchdown
                            ? "Touchdown"
                            : entry.play.safety
                              ? "Safety"
                              : entry.play.turnover
                                ? "Turnover"
                                : entry.play.firstDown
                                  ? "First Down"
                                  : entry.play.result === "incomplete"
                                    ? t("Incomplete")
                                    : "—"
                        }}</span
                      >
                    </td>
                    <td>
                      <button
                        class="button light"
                        @click="
                          reviewing = entry.play;
                          reviewError = '';
                        "
                      >
                        {{ t("Prüfen") }}
                      </button>
                    </td>
                  </tr>
                  </template>
                </tbody>
              </table>
              <div v-if="!filteredLog.length" class="empty-state">
                {{ t("Keine Spielzüge für diesen Filter.") }}
              </div>
            </div>
          </section></template
        >
        <template v-else-if="page === 'roster'"
          ><section class="panel roster-panel">
            <div class="panel-heading">
              <h2>{{ t("Gameday Roster") }}</h2>
              <button
                class="button primary"
                @click="
                  rosterError = '';
                  editingPlayer = null;
                  Object.assign(newPlayer, {
                    bio: '',
                    number: '',
                    name: '',
                    position: 'WR',
                    team: 'home',
                  });
                  showPlayerForm = !showPlayerForm;
                "
              >
                <Plus :size="18" /> {{ t("Spieler") }}
              </button>
            </div>
            <div v-if="showPlayerForm" class="player-form">
              <label
                >{{ t("Nummer")
                }}<input
                  v-model="newPlayer.number"
                  :disabled="!!editingPlayer"
                  inputmode="numeric"
                  maxlength="2" /></label
              ><label
                >{{ t("Name")
                }}<input v-model="newPlayer.name" maxlength="60" /></label
              ><label
                >{{ t("Position")
                }}<select v-model="newPlayer.position">
                  <option
                    v-for="pos in playerPositions"
                    :key="pos"
                  >
                    {{ pos }}
                  </option>
                </select></label
              ><label
                >{{ t("Team")
                }}<select v-model="newPlayer.team" :disabled="!!editingPlayer">
                  <option value="home">{{ club.short }}</option>
                  <option value="away">{{ club.opponentShort }}</option>
                </select></label
              ><label>{{ t("Kurzprofil (optional)") }}<input v-model="newPlayer.bio" maxlength="240" /></label
              ><button class="button primary" @click="addPlayer">
                {{ t("Speichern") }}
              </button>
              <button
                class="button light"
                @click="
                  showPlayerForm = false;
                  rosterError = '';
                "
              >
                {{ t("Abbrechen") }}
              </button>
            </div>
            <p
              v-if="rosterError && showPlayerForm"
              class="error-message"
              role="alert"
            >
              {{ t(rosterError) }}
            </p>
            <div class="roster-teams">
              <div v-for="team in ['home', 'away'] as const" :key="team">
                <h3>
                  {{ team === "home" ? club.name : club.opponent }}
                  <span>{{
                    rosterCount(roster.filter((p) => p.team === team).length)
                  }}</span>
                </h3>
                <TeamProfilePanel
                  :team="team"
                  :name="team === 'home' ? club.name : club.opponent"
                  :short="team === 'home' ? club.short : club.opponentShort"
                  :profiles="game.profiles.value"
                  :save-profile="game.saveTeamProfile"
                  :create-invitation="game.invitePlayer"
                  :revoke-invitation="game.revokeInvite"
                />
                <div
                  v-if="!roster.some((p) => p.team === team)"
                  class="empty-state"
                >
                  {{
                    t("Noch keine Spieler. Über „Spieler“ den Kader ergänzen.")
                  }}
                </div>
                <div
                  v-for="p in roster.filter((p) => p.team === team)"
                  :key="p.number"
                  class="roster-player"
                >
                  <span class="jersey">{{ p.number }}</span>
                  <div>
                    <strong>{{ p.name }}</strong
                    ><small>{{ p.position }}{{ p.bio ? ' · ' + p.bio : '' }}</small>
                  </div>
                  <button
                    class="icon-button"
                    :aria-label="t('{name} bearbeiten', { name: p.name })"
                    @click="editPlayer(p)"
                  >
                    <Pencil :size="16" />
                  </button>
                </div>
              </div>
            </div></section
        ></template>
        <footer class="workspace-footer">
          <span
            ><span class="footer-mark">MIDFIELD</span>
            <span class="muted-dot">/</span> {{ t("Every play counts.") }}</span
          ><span>{{ t("Auf diesem Gerät gespeichert · Ohne Cloud") }}</span>
        </footer>
      </main>
    </div>
    <Transition name="toast"
      ><div v-if="toast" class="toast-message" role="status">
        <Check :size="18" />{{ t(toast) }}
      </div></Transition
    >
    <div
      v-if="drawer"
      class="drawer-backdrop"
      @click.self="drawer = null"
      @keydown.esc="drawer = null"
    >
      <section
        ref="drawerElement"
        class="drawer"
        @keydown="trapFocus"
        role="dialog"
        aria-modal="true"
        :aria-label="
          t(
            drawer === 'settings'
              ? 'Club Einstellungen'
              : 'Kurzanleitung',
          )
        "
        tabindex="-1"
      >
        <div class="drawer-heading">
          <h2>
            {{
              t(
                drawer === "settings"
                  ? "Dein Club. Deine Farben."
                  : "Schneller am nächsten Play.",
              )
            }}
          </h2>
          <button
            class="icon-button"
            :aria-label="t('Schließen')"
            @click="drawer = null"
          >
            <X :size="22" />
          </button>
        </div>
        <template v-if="drawer === 'settings'"
          ><p>
            {{
              t(
                "Ein Workspace in euren drei Hauptfarben. Änderungen werden sofort auf diesem Gerät gespeichert.",
              )
            }}
          </p>
          <label class="logo-upload"
            >{{ t("Clublogo (JPEG/PNG, max. 2 MB)")
            }}<input
              type="file"
              accept="image/jpeg,image/png"
              @change="uploadLogo" /><img
              v-if="club.logo"
              :src="club.logo"
              :alt="t('Aktuelles Clublogo')" /></label
          ><button
            v-if="club.logo"
            class="button light"
            @click="club.logo = ''"
          >
            {{ t("Logo entfernen") }}</button
          ><label
            >{{ t("Clubname")
            }}<input v-model="club.name" maxlength="40" /></label
          ><label
            >{{ t("Kürzel") }}<input v-model="club.short" maxlength="4"
          /></label>
          <section class="drawer-section">
            <h3>{{ t("Auf dem Tablet") }}</h3>
            <p>
              {{ t(offline.label.value)
              }}{{
                t(
                  ". Einmal online laden, bis „Offline bereit“ erscheint. Safari: Teilen → Zum Home-Bildschirm. Chrome: Menü → App installieren.",
                )
              }}
            </p>
            <p>
              {{
                t(
                  "Updates werden erst nach Schließen aller App-Fenster aktiv. Alternativ hier laden; der Entwurf bleibt erhalten.",
                )
              }}
            </p>
            <button class="button light" @click="drawer = 'help'">
              <CircleHelp :size="17" /> {{ t("Anleitung") }}
            </button>
            <button
              v-if="offline.update.value"
              class="button primary"
              :disabled="offline.busy.value"
              @click="offline.activate"
            >
              {{ t("Update laden") }}
            </button>
          </section>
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
            <button
              @click="
                club.primary = '#193c32';
                club.secondary = '#dbf479';
                club.accent = '#f4f2eb';
              "
            >
              <i style="background: #193c32"></i
              ><i style="background: #dbf479"></i> MIDFIELD</button
            ><button
              @click="
                club.primary = '#801f2b';
                club.secondary = '#f3c569';
                club.accent = '#f6efeb';
              "
            >
              <i style="background: #801f2b"></i
              ><i style="background: #f3c569"></i> {{ t("Red zone") }}</button
            ><button
              @click="
                club.primary = '#16365d';
                club.secondary = '#8ed9f2';
                club.accent = '#eef2f6';
              "
            >
              <i style="background: #16365d"></i
              ><i style="background: #8ed9f2"></i> {{ t("Away blue") }}
            </button>
          </div>
          <label
            >{{ t("Gegner")
            }}<input v-model="club.opponent" maxlength="40" /></label
          ><label
            >{{ t("Gegner-Kürzel")
            }}<input v-model="club.opponentShort" maxlength="4"
          /></label>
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
          <div class="drawer-section">
            <h3>{{ t("Spiel sichern") }}</h3>
            <p>
              {{
                t(
                  "CSV für die Analyse, JSON als vollständige Sicherung. Die Speicherung ist lokal; ein weiterer Tab desselben Browsers erhält Änderungen live.",
                )
              }}
            </p>
            <div class="drawer-actions">
              <button class="button light" @click="exportFile('csv')">
                <ArrowDownToLine :size="17" /> CSV</button
              ><button class="button light" @click="exportFile('json')">
                {{ t("Sicherung") }}
              </button>
            </div>
          </div>
          <div class="drawer-section backup-section">
            <h3>{{ t("Sicherung laden") }}</h3>
            <p>
              {{
                t(
                  "JSON-Datei prüfen und anschließend übernehmen. Der aktuelle Stand bleibt als vorherige Sicherung auf diesem Gerät.",
                )
              }}
            </p>
            <input
              ref="importInput"
              class="visually-hidden"
              type="file"
              accept=".json,application/json"
              :aria-label="t('MIDFIELD-Sicherung auswählen')"
              @change="readBackup"
            />
            <button class="button light" @click="importInput?.click()">
              <ArrowDownToLine :size="17" />{{ t("Datei wählen") }}
            </button>
            <p v-if="backupError" role="alert" class="error-message">
              {{ t(backupError) }}
            </p>
            <div v-if="backupPreview" class="backup-preview">
              <strong
                >{{ backupPreview.club.short }} vs.
                {{ backupPreview.club.opponentShort }}</strong
              >
              <p>
                {{ backupPreview.plays.length }} {{ t("Plays ·") }}
                {{ rosterCount(backupPreview.roster.length)
                }}{{ backupPreview.isDemo ? " · Demo" : "" }}
              </p>
              <small>{{ backupFile }}</small>
              <p>
                {{
                  t(
                    "Ersetzt das aktuelle Spiel, Kader, Playbook und Club-Einstellungen.",
                  )
                }}
              </p>
              <div class="drawer-actions">
                <button class="button primary" @click="restoreBackup">
                  {{ t("Übernehmen") }}</button
                ><button
                  class="button light"
                  @click="
                    backupPreview = null;
                    backupText = '';
                  "
                >
                  {{ t("Abbrechen") }}
                </button>
              </div>
            </div>
            <button
              v-if="game.previousBackup.value"
              class="button light recovery-download"
              @click="
                downloadText(
                  game.previousBackup.value!,
                  'midfield-vorheriger-stand.json',
                )
              "
            >
              {{ t("Vorherigen Stand sichern") }}
            </button>
            <button
              v-if="game.recoveryData.value"
              class="button light recovery-download"
              @click="
                downloadText(
                  game.recoveryData.value!,
                  'midfield-originaldaten.json',
                )
              "
            >
              {{ t("Originaldaten sichern") }}
            </button>
          </div>
          <div class="drawer-section">
            <h3>{{ t("Demospiel") }}</h3>
            <p>
              {{
                t(
                  "Beispielspiel mit vorbereiteten Plays für Training und Präsentationen. Der aktuelle Stand wird zuvor lokal gesichert.",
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
              <div class="drawer-actions">
                <button class="button primary" @click="newMatch(true)">
                  {{ t("Demo starten") }}</button
                ><button class="button light" @click="demoConfirm = false">
                  {{ t("Abbrechen") }}
                </button>
              </div>
            </div>
          </div>
          <div class="drawer-section">
            <h3>{{ t("Neues Spiel") }}</h3>
            <p>
              {{
                t(
                  "Kickoff an der eigenen 35 im ersten Quarter. Das kickende Team lässt sich in der Spielsituation wählen.",
                )
              }}
            </p>
            <button
              v-if="!resetConfirm"
              class="button light"
              @click="resetConfirm = true"
            >
              {{ t("Neues Spiel") }}
            </button>
            <div v-else>
              <p>
                {{
                  t(
                    "Aktuelle Plays werden ersetzt. Vorher bei Bedarf Sicherung.",
                  )
                }}
              </p>
              <div class="drawer-actions">
                <button class="button primary" @click="newMatch()">
                  {{ t("Neu starten") }}</button
                ><button class="button light" @click="resetConfirm = false">
                  {{ t("Abbrechen") }}
                </button>
              </div>
            </div>
          </div></template
        >
        <template v-else-if="drawer === 'help'"
          ><div class="help-step">
            <b>01</b>
            <div>
              <h3>{{ t("Spielzug wählen") }}</h3>
              <p>
                {{
                  t(
                    "Lauf oder Pass, Spieler auswählen. Der Quarterback bleibt beim Pass vorausgewählt.",
                  )
                }}
              </p>
            </div>
          </div>
          <div class="help-step">
            <b>02</b>
            <div>
              <h3>{{ t("Ergebnis antippen") }}</h3>
              <p>
                {{
                  t(
                    "Yards über die großen Tasten oder den Endpunkt auf dem Feld erfassen. Incomplete, Turnover und Strafen haben eigene Optionen.",
                  )
                }}
              </p>
            </div>
          </div>
          <div class="help-step">
            <b>03</b>
            <div>
              <h3>{{ t("Speichern. Weiter geht’s.") }}</h3>
              <p>
                {{
                  t(
                    "Down, Distanz, Score und Auswertungen ändern sich sofort. Ein Touchdown führt zur Conversion, danach zum Kickoff.",
                  )
                }}
              </p>
            </div>
          </div>
          <div class="drawer-section">
            <h3>{{ t("Was wird automatisch berechnet?") }}</h3>
            <p>
              {{
                t(
                  "Passing, Rushing, First Downs, Conversions, Red-Zone-Scoring und NCAA Pass Efficiency aus deinen Plays. Sacks zählen zu Rushing; Kneel und Spike zum Team.",
                )
              }}
            </p>
            <h3>{{ t("Coaching-Metriken") }}</h3>
            <p>
              {{
                t(
                  "Success Rate: mindestens 50 % der Distanz beim 1. Down, 70 % beim 2. und 100 % beim 3./4. Down. Explosive Play: Run ≥ 10, Pass ≥ 20 Yards. Das sind hier festgelegte Coaching-Definitionen.",
                )
              }}
            </p>
            <h3>{{ t("Ehrliche Daten") }}</h3>
            <p>
              {{
                t(
                  "Tippe auf die Uhr im Scoreboard, um die Stadionzeit einzutragen. Für die Zeit in Ballbesitz zählt die erfasste Dauer der Plays.",
                )
              }}
            </p>
            <p>
              {{
                t(
                  "Dies ist ein lokaler Prototyp für die NCAA-orientierte Erfassung. Bei besonderen Spielsituationen gilt die Entscheidung der Officials.",
                )
              }}
            </p>
          </div></template
        >
      </section>
    </div>
  </div>
</template>
