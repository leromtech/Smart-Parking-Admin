<template>
  <div class="card flex flex-col w-full gap-4">
    <Panel header="OVERCAPACITY" class="w-full max-w-2xl">
      <div class="flex flex-col gap-4">
        <div class="flex flex-row gap-2 border border-neutral-200 p-2 rounded-md">
          <p class="text-blue-500 font-semibold">Note:</p>
          <p>
            Operators can always check vehicles in while there is space. When
            the zone is full, only managers can park more vehicles, unless you
            open the zone for overcapacity: then operators can too. An opening
            always ends at midnight, and every day starts closed.
          </p>
        </div>

        <div v-if="loading" class="flex flex-col gap-4">
          <div class="skeleton h-24 w-full"></div>
        </div>

        <div v-else class="flex flex-col gap-4">
          <div
            class="flex flex-wrap items-center gap-3 border border-neutral-200 p-3 rounded-md">
            <Tag
              :severity="isOpen ? 'success' : 'secondary'"
              :value="isOpen ? 'Open for overcapacity' : 'Closed for overcapacity'" />
            <span class="text-sm text-surface-700">{{ statusText }}</span>
          </div>

          <div class="flex flex-col gap-2">
            <p class="text-sm font-medium text-surface-700">
              {{ isOpen ? "Change how long it stays open" : "Open for" }}
            </p>
            <SelectButton
              v-model="choice"
              :options="choices"
              option-label="label"
              option-value="value"
              :allow-empty="false"
              :disabled="saving" />

            <div v-if="choice === CUSTOM" class="flex flex-wrap items-end gap-4">
              <div class="flex flex-col gap-1">
                <label for="overcapacity-hours" class="text-xs text-gray-500">
                  Hours
                </label>
                <InputNumber
                  v-model="hours"
                  input-id="overcapacity-hours"
                  :min="0"
                  :max="24"
                  show-buttons
                  :disabled="saving" />
              </div>
              <div class="flex flex-col gap-1">
                <label for="overcapacity-minutes" class="text-xs text-gray-500">
                  Minutes
                </label>
                <InputNumber
                  v-model="minutes"
                  input-id="overcapacity-minutes"
                  :min="0"
                  :max="59"
                  show-buttons
                  :disabled="saving" />
              </div>
            </div>

            <p class="text-xs text-gray-500">{{ previewText }}</p>
          </div>

          <Message v-if="submitError" severity="error" variant="simple">
            {{ submitError }}
          </Message>

          <div class="flex flex-wrap gap-2">
            <Button
              :label="isOpen ? 'Update' : 'Open for overcapacity'"
              icon="pi pi-unlock"
              :loading="saving"
              :disabled="saving"
              @click="open" />
            <Button
              v-if="isOpen"
              label="Close now"
              icon="pi pi-lock"
              severity="secondary"
              :disabled="saving"
              @click="close" />
          </div>
        </div>
      </div>
    </Panel>
  </div>
</template>

<script setup>
import { computed, onBeforeUnmount, onMounted, ref, watch } from "vue";
import { useParkingZone } from "../../scripts/parkingZone";
import { useToast } from "primevue";
import useOvercapacityOpening, {
  MAX_DURATION_MINUTES,
} from "../../scripts/parkingZoneOwner/overcapacityOpening";

const REST_OF_DAY = "rest-of-day";
const CUSTOM = "custom";

const choices = [
  { label: "Rest of today", value: REST_OF_DAY },
  { label: "30 min", value: 30 },
  { label: "1 hour", value: 60 },
  { label: "2 hours", value: 120 },
  { label: "4 hours", value: 240 },
  { label: "Custom", value: CUSTOM },
];

const toast = useToast();
const { selectedZoneId } = useParkingZone();

const {
  isOpen,
  openUntil,
  loading,
  saving,
  getOvercapacityOpening,
  openForOvercapacity,
  closeForOvercapacity,
  markRunOut,
} = useOvercapacityOpening();

const choice = ref(REST_OF_DAY);
const hours = ref(1);
const minutes = ref(0);
const submitError = ref(null);
const now = ref(new Date());

const parkingZoneId = computed(() => selectedZoneId.value);

const nextMidnight = (from) => {
  const midnight = new Date(from);
  midnight.setHours(24, 0, 0, 0);
  return midnight;
};

const formatTime = (date) =>
  date.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });

const durationMinutes = computed(() => {
  if (choice.value === REST_OF_DAY) {
    return null;
  }
  if (choice.value === CUSTOM) {
    return (hours.value ?? 0) * 60 + (minutes.value ?? 0);
  }
  return choice.value;
});

const statusText = computed(() => {
  if (!isOpen.value) {
    return "Only managers can park vehicles over capacity.";
  }
  if (!openUntil.value) {
    return "Operators can park over capacity until midnight.";
  }
  return `Operators can park over capacity until ${formatTime(new Date(openUntil.value))}.`;
});

const previewText = computed(() => {
  const total = durationMinutes.value;
  if (total === null) {
    return "Stays open until midnight, unless you close it earlier.";
  }
  if (total < 1 || total > MAX_DURATION_MINUTES) {
    return "Between 1 minute and 24 hours.";
  }
  const end = new Date(now.value.getTime() + total * 60000);
  const midnight = nextMidnight(now.value);
  return end >= midnight
    ? "Runs past midnight, so it will close at midnight."
    : `Closes at about ${formatTime(end)}.`;
});

let runOutTimer = null;

/**
 * Show the zone as closed as soon as the opening ends: at open_until, or at
 * midnight for an all-day opening.
 */
const scheduleRunOut = () => {
  clearTimeout(runOutTimer);
  runOutTimer = null;
  if (!isOpen.value) {
    return;
  }
  const midnight = nextMidnight(new Date());
  const until = openUntil.value ? new Date(openUntil.value) : midnight;
  const endsAt = until < midnight ? until : midnight;
  runOutTimer = setTimeout(markRunOut, Math.max(endsAt.getTime() - Date.now(), 0));
};

watch([isOpen, openUntil], scheduleRunOut);

const errorMessage = (e, fallback) =>
  e?.response?.data?.errors?.duration_minutes?.[0] ||
  e?.response?.data?.message ||
  fallback;

const notify = (data, fallback) => {
  toast.add({
    severity: data?.success ? "success" : "error",
    summary: data?.success ? "Success" : "Error",
    detail: data?.message || fallback,
    life: 3000,
  });
};

const fail = (e, fallback) => {
  submitError.value = errorMessage(e, fallback);
  toast.add({
    severity: "error",
    summary: "Error",
    detail: submitError.value,
    life: 3000,
  });
};

const open = async () => {
  submitError.value = null;
  now.value = new Date();

  if (!parkingZoneId.value) {
    submitError.value = "Parking zone not found.";
    return;
  }

  const total = durationMinutes.value;
  if (total !== null && (total < 1 || total > MAX_DURATION_MINUTES)) {
    submitError.value = "The duration must be between 1 minute and 24 hours.";
    return;
  }

  try {
    const data = await openForOvercapacity(parkingZoneId.value, total);
    notify(data, "Parking zone opened for overcapacity");
  } catch (e) {
    fail(e, "Failed to open the zone for overcapacity");
  }
};

const close = async () => {
  submitError.value = null;

  try {
    const data = await closeForOvercapacity(parkingZoneId.value);
    notify(data, "Parking zone closed for overcapacity");
  } catch (e) {
    fail(e, "Failed to close the zone for overcapacity");
  }
};

let clockTimer = null;

onMounted(async () => {
  clockTimer = setInterval(() => {
    now.value = new Date();
  }, 30000);

  if (!parkingZoneId.value) {
    submitError.value = "Parking zone not found.";
    return;
  }

  try {
    await getOvercapacityOpening(parkingZoneId.value);
    scheduleRunOut();
  } catch (e) {
    submitError.value = errorMessage(e, "Failed to load the overcapacity status");
  }
});

onBeforeUnmount(() => {
  clearTimeout(runOutTimer);
  clearInterval(clockTimer);
});
</script>
