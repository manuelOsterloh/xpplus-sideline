import type { Ref } from "vue";
import { fieldAnchor, fieldDirection, readFieldAnchor, type FieldDirection } from "#shared/field";
import type { State } from "#shared/game";

// An observer may sit on the other sideline. This view belongs to this
// device and never changes the game, its backups, or the observer's session.
const KEY = "midfield-field-view";
export function useFieldDirection(game: Ref<string>, state: Ref<State>) {
  const anchor = shallowRef<ReturnType<typeof fieldAnchor>>(null);
  const directionFor = (situation: State) => fieldDirection(game.value, situation, anchor.value);
  const direction = computed(() => directionFor(state.value));
  onMounted(() => {
    try { anchor.value = readFieldAnchor(localStorage.getItem(KEY)); } catch { /* optional */ }
  });
  function face(value: FieldDirection) {
    anchor.value = fieldAnchor(game.value, state.value, value);
    try {
      if (anchor.value) localStorage.setItem(KEY, JSON.stringify(anchor.value));
      else localStorage.removeItem(KEY);
    } catch { /* keep using the selected direction in memory */ }
  }
  return { direction, directionFor, face, left: computed(() => direction.value === "left") };
}
