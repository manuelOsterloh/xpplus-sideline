import type { CheckArea } from "#shared/checklist";
import type { Team } from "#shared/game";
import type { StatSort } from "#shared/player-table";
import type { Category } from "#shared/playbook";

// Owned by the current match view, never exported or sent to other tabs.
// Read-only reports instantiate their own filters.
export function logFilters() {
  return {
    checking: false,
    area: "all" as CheckArea | "all",
    filter: "all",
    period: "",
    search: "",
    limit: 40,
  };
}

function sideFilters(team: Team) {
  return {
    calls: {
      category: (team === "home" ? "formation" : "alignment") as Category | "coverageType",
      term: "",
      byCall: false,
      down: 0,
      distance: "all" as "all" | "short" | "medium" | "long",
    },
    players: {
      query: "",
      showAll: false,
      offenseSort: null as StatSort | null,
      defenseSort: null as StatSort | null,
    },
  };
}

export function analysisFilters() {
  return {
    home: sideFilters("home"),
    away: sideFilters("away"),
    driveTeam: "all" as "all" | Team,
  };
}

export type LogFilters = ReturnType<typeof logFilters>;
export type AnalysisFilters = ReturnType<typeof analysisFilters>;
export type SideFilters = ReturnType<typeof sideFilters>;
