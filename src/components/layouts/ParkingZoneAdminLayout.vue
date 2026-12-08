<template>
  <AdminLayout
    :title="parking_zone?.name || 'Parking Zone'"
    subtitle="Owner Admin Panel"
    :menuItems="menuItems"
    :viewKey="selectedZoneId"
    @logout="logout"
  >
    <template #toolbar>
      <div v-if="ownedZones.length > 1" class="flex items-center justify-end gap-2 mb-4">
        <label for="zone-switcher" class="text-sm text-surface-600">Parking zone</label>
        <Select
          inputId="zone-switcher"
          :modelValue="selectedZoneId"
          :options="ownedZones"
          optionLabel="name"
          optionValue="id"
          class="w-64"
          @update:modelValue="switchZone"
        />
      </div>
    </template>
  </AdminLayout>
</template>

<script setup>
import { onMounted, ref } from "vue";
import { useToast } from "primevue/usetoast";
import AdminLayout from "./AdminLayout.vue";
import useAuth from "../../scripts/auth";
import { useParkingZone } from "../../scripts/parkingZone";

const { parking_zone, ownedZones, selectedZoneId, selectZone, getParkingZone } = useParkingZone();
const { logout } = useAuth();
const toast = useToast();

const switchZone = async (id) => {
  try {
    await selectZone(id);
  } catch (error) {
    toast.add({
      severity: "error",
      summary: "Error",
      detail: error.response?.data?.message || "Failed to switch parking zone",
      life: 3000,
    });
  }
};

onMounted(async () => {
  if (!parking_zone.value?.id) {
    await getParkingZone();
  }
});

const menuItems = ref([
  {
    label: "Home",
    items: [
      {
        label: "Dashboard",
        route: "/parking-zone",
        icon: "pi pi-home",
      },
    ],
  },
  {
    label: "Settings",
    items: [
      {
        label: "Account",
        route: "/parking-zone/account",
        icon: "pi pi-user",
      },
      {
        label: "Carwash Settings",
        route: "/parking-zone/carwash",
        icon: "pi pi-th-large",
      },
      {
        label: "Managers",
        route: "/parking-zone/managers",
        icon: "pi pi-users",
      },
      {
        label: "Rates",
        route: "/parking-zone/rates",
        icon: "pi pi-dollar",
      },
      {
        label: "Subscription Rates",
        route: "/parking-zone/subscription-rates",
        icon: "pi pi-tag",
      },
      {
        label: "Subscriptions",
        route: "/parking-zone/subscriptions",
        icon: "pi pi-id-card",
      },
      {
        label: "Earnings Report",
        route: "/parking-zone/earnings",
        icon: "pi pi-chart-line",
      },
      {
        label: "Payouts",
        route: "/parking-zone/payouts",
        icon: "pi pi-money-bill",
      },
      {
        label: "Payout Transfers",
        route: "/parking-zone/payout-transfers",
        icon: "pi pi-send",
      },
      {
        label: "Closed Days",
        route: "/parking-zone/closed-days",
        icon: "pi pi-ban",
      },
      {
        label: "Free Parking Lists",
        route: "/parking-zone/free-parking-lists",
        icon: "pi pi-list",
      },
      {
        label: "Zone Management",
        route: "/parking-zone/floors",
        icon: "pi pi-building",
      },
      {
        label: "Driver Instructions",
        route: "/parking-zone/driver-instructions",
        icon: "pi pi-bell",
      },
      {
        label: "Overcapacity",
        route: "/parking-zone/overcapacity",
        icon: "pi pi-unlock",
      },
      {
        label: "Long Parking Alert",
        route: "/parking-zone/long-parking-alert",
        icon: "pi pi-clock",
      },
      {
        label: "Bookable Vehicle Types",
        route: "/parking-zone/bookable-vehicle-types",
        icon: "pi pi-car",
      },
    ],
  },
]);
</script>
