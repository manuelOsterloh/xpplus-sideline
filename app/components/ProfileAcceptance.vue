<script setup lang="ts">
import { UserPlus } from "@lucide/vue";
import type { PlayerProfile, ProfileReply } from "#shared/profiles";

const props = defineProps<{
  reply: ProfileReply;
  teamName: string;
  accept: (id: string, profile: PlayerProfile) => Promise<void>;
}>();
const emit = defineEmits<{ accepted: [name: string] }>();
const { t } = useMidfieldI18n();
const number = ref(props.reply.player.number);
const error = ref("");
const saving = ref(false);
async function submit() {
  if (saving.value) return;
  saving.value = true;
  error.value = "";
  try {
    await props.accept(props.reply.id, { ...props.reply.player, number: number.value });
    emit("accepted", props.reply.player.name);
  } catch (e) {
    error.value = (e as Error).message;
  } finally { saving.value = false; }
}
</script>

<template>
  <form class="profile-accept" @submit.prevent="submit">
    <strong>{{ reply.player.name }} · {{ reply.player.position }}</strong>
    <p v-if="reply.player.bio">{{ reply.player.bio }}</p>
    <p>{{ t("Team") }} · <b>{{ teamName }}</b></p>
    <label>{{ t("Trikotnummer") }}
      <input v-model="number" name="jersey" required pattern="[0-9]{1,2}" maxlength="2"
        inputmode="numeric" autocomplete="off" @input="error = ''" />
    </label>
    <p v-if="error" class="error-message" role="alert">{{ t(error) }}</p>
    <button type="submit" class="button primary" :disabled="saving">
      <UserPlus :size="19" /> {{ t("In den Kader aufnehmen") }}
    </button>
  </form>
</template>

<style scoped>
.profile-accept { display: grid; grid-template-columns: minmax(0, 1fr); gap: 14px; overflow-wrap: anywhere; }
.profile-accept strong { font: 700 26px/1.1 var(--sport-type); }
.profile-accept p { margin: 0; line-height: 1.4; }
.profile-accept label { display: grid; gap: 6px; font-size: 15px; font-weight: 650; }
.profile-accept input { font-size: 18px; min-height: 48px; }
.profile-accept button { width: 100%; min-height: 50px; white-space: normal; font-size: 16px; }
</style>
