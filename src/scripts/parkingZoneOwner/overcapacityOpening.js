import { ref } from "vue";
import api from "../../boot/api";

export const MAX_DURATION_MINUTES = 1440;

const isOpen = ref(false);
const openUntil = ref(null);
const loading = ref(false);
const saving = ref(false);

/**
 * Today's overcapacity opening for one zone, read from the /user payload:
 * every zone the user owns or staffs carries is_open_today and open_until.
 */
export const openingStatusFor = (user, parkingZoneId) => {
  const zones = [
    ...(user?.parking_zone_managed ?? []),
    ...(user?.parking_zones_owned ?? []),
    user?.parking_zone_owned,
  ].filter(Boolean);
  const zone = zones.find(
    (item) => Number(item.id) === Number(parkingZoneId) && "is_open_today" in item,
  );

  return {
    isOpen: Boolean(zone?.is_open_today),
    openUntil: zone?.is_open_today ? (zone.open_until ?? null) : null,
  };
};

const applyStatus = (status) => {
  isOpen.value = status.isOpen;
  openUntil.value = status.openUntil;
};

/**
 * Fetch whether operators may currently park vehicles over capacity in the zone.
 */
const getOvercapacityOpening = async (parkingZoneId) => {
  try {
    loading.value = true;
    const { data } = await api.get("user");
    applyStatus(openingStatusFor(data, parkingZoneId));
    return data;
  } finally {
    loading.value = false;
  }
};

/**
 * Let operators park vehicles over capacity for a number of minutes, or for
 * the rest of today when minutes is null. Opening again replaces the end time.
 */
const openForOvercapacity = async (parkingZoneId, minutes = null) => {
  try {
    saving.value = true;
    const { data } = await api.post(
      `parking-zones/${parkingZoneId}/open`,
      minutes === null ? {} : { duration_minutes: minutes },
    );
    if (data?.success) {
      applyStatus({ isOpen: true, openUntil: data.open_until ?? null });
    }
    return data;
  } finally {
    saving.value = false;
  }
};

/**
 * Stop operators parking over capacity for the rest of today; managers still can.
 */
const closeForOvercapacity = async (parkingZoneId) => {
  try {
    saving.value = true;
    const { data } = await api.post(`parking-zones/${parkingZoneId}/close`);
    if (data?.success) {
      applyStatus({ isOpen: false, openUntil: null });
    }
    return data;
  } finally {
    saving.value = false;
  }
};

/**
 * Mark the zone closed locally once a timed opening has run out.
 */
const markRunOut = () => {
  applyStatus({ isOpen: false, openUntil: null });
};

export default function useOvercapacityOpening() {
  return {
    isOpen,
    openUntil,
    loading,
    saving,
    getOvercapacityOpening,
    openForOvercapacity,
    closeForOvercapacity,
    markRunOut,
  };
}
