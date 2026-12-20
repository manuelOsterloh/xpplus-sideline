<script setup lang="ts">
import { Check, CircleAlert } from "@lucide/vue";
defineProps<{ message: string; warning: boolean }>();
const { t } = useMidfieldI18n();
</script>

<template>
  <Transition name="toast">
    <div v-if="message" class="toast-message" :class="{ warning }" :role="warning ? 'alert' : 'status'">
      <CircleAlert v-if="warning" :size="20" /><Check v-else :size="18" />{{ t(message) }}
    </div>
  </Transition>
</template>
