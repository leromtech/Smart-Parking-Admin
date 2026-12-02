<template>
    <div class="flex flex-col gap-4">
        <Panel>
            <template #header>
                <div class="flex flex-col gap-1">
                    <span class="font-semibold text-lg">Payout Transfers</span>
                    <span class="text-sm text-gray-500 font-normal">
                        Nightly transfers to owners. Select a transfer to see the payments it covers.
                    </span>
                </div>
            </template>

            <div class="flex flex-col gap-4">
                <div class="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
                    <Select
                        v-if="showZoneFilter"
                        v-model="filters.parking_zone_id"
                        class="w-full"
                        placeholder="Parking Zone"
                        :options="zoneOptions"
                        optionLabel="name"
                        optionValue="id"
                        :showClear="isSuperAdmin"
                        filter
                    />
                    <DatePicker
                        v-model="dateRange"
                        selectionMode="range"
                        :manualInput="false"
                        class="w-full"
                        dateFormat="dd/mm/yy"
                        placeholder="Date range"
                        showButtonBar
                    />
                    <Select
                        v-model="filters.status"
                        class="w-full"
                        placeholder="Status"
                        :options="statusOptions"
                        optionLabel="label"
                        optionValue="value"
                        showClear
                    />
                </div>
                <div class="flex flex-row gap-2 justify-end">
                    <Button label="Apply Filters" severity="info" :loading="loading" @click="applyFilters" />
                    <Button label="Clear Filters" severity="secondary" outlined @click="clearFilters" />
                </div>
            </div>
        </Panel>

        <Panel>
            <DataTable
                :value="transfers"
                :loading="loading"
                dataKey="id"
                lazy
                paginator
                :rows="pagination.per_page"
                :first="(pagination.page - 1) * pagination.per_page"
                :totalRecords="pagination.total"
                :rowsPerPageOptions="[10, 25, 50, 100]"
                tableStyle="min-width: 60rem"
                selectionMode="single"
                @page="onPage"
                @row-click="openTransfer"
            >
                <template #empty>
                    <div class="text-center py-6 text-gray-500">No transfers found.</div>
                </template>

                <Column header="Created" style="min-width: 10rem">
                    <template #body="{ data }">{{ data.created_at ?? '-' }}</template>
                </Column>
                <Column header="Zone" style="min-width: 10rem">
                    <template #body="{ data }">{{ data.zone?.name ?? '-' }}</template>
                </Column>
                <Column header="Amount" style="width: 9rem">
                    <template #body="{ data }">
                        <div class="text-end font-semibold">₹ {{ Number(data.amount).toFixed(2) }}</div>
                    </template>
                </Column>
                <Column header="Payments" style="width: 7rem">
                    <template #body="{ data }"><div class="text-end">{{ data.payments_count }}</div></template>
                </Column>
                <Column header="Status" style="width: 8rem">
                    <template #body="{ data }">
                        <Tag :severity="statusSeverity(data.status)" :value="data.status" />
                    </template>
                </Column>
                <Column header="Processed" style="min-width: 10rem">
                    <template #body="{ data }">{{ data.processed_at ?? '-' }}</template>
                </Column>
                <Column header="Razorpay transfer" style="min-width: 12rem">
                    <template #body="{ data }">{{ data.razorpay_transfer_id ?? '-' }}</template>
                </Column>
                <Column header="Error" style="min-width: 12rem">
                    <template #body="{ data }">
                        <span v-if="data.error" class="text-red-600 text-sm">{{ data.error }}</span>
                        <span v-else>-</span>
                    </template>
                </Column>
            </DataTable>
        </Panel>
    </div>
</template>

<script setup>
import { computed, onMounted, reactive, ref } from 'vue';
import { useRouter } from 'vue-router';
import { useToast } from 'primevue/usetoast';
import api from '../../boot/api';
import useAuth from '../../scripts/auth';
import { useParkingZone } from '../../scripts/parkingZone';
import { loadSuperAdminZones, toDateString } from '../../scripts/payoutFilters';

const router = useRouter();
const toast = useToast();
const { user } = useAuth();
const { selectedZoneId, ownedZones } = useParkingZone();

const isSuperAdmin = computed(() => user.value?.roles?.some((role) => role.name === 'superadmin') ?? false);
const showZoneFilter = computed(() => isSuperAdmin.value || ownedZones.value.length > 1);
const payoutsPath = computed(() => (isSuperAdmin.value ? '/admin/payouts' : '/parking-zone/payouts'));

const loading = ref(false);
const transfers = ref([]);
const superAdminZones = ref([]);
const dateRange = ref(null);
const pagination = ref({ page: 1, per_page: 25, total: 0 });
const filters = reactive({ parking_zone_id: null, status: null });

const zoneOptions = computed(() => (isSuperAdmin.value ? superAdminZones.value : ownedZones.value));
const statusOptions = [
    { label: 'Pending', value: 'pending' },
    { label: 'Processed', value: 'processed' },
    { label: 'Failed', value: 'failed' },
    { label: 'Held', value: 'held' },
];

const statusSeverity = (status) =>
    ({ pending: 'warn', processed: 'success', failed: 'danger', held: 'danger' })[status] ?? 'secondary';

const loadTransfers = async () => {
    loading.value = true;
    try {
        const params = {
            'pagination[page]': pagination.value.page,
            'pagination[per_page]': pagination.value.per_page,
        };
        Object.entries(filters).forEach(([key, value]) => {
            if (value !== null && value !== '') {
                params[key] = value;
            }
        });
        if (dateRange.value?.[0]) {
            params.from = toDateString(dateRange.value[0]);
            params.to = toDateString(dateRange.value[1] ?? dateRange.value[0]);
        }
        const { data } = await api.get('payouts/transfers', { params });
        transfers.value = data.data;
        pagination.value = { page: data.current_page, per_page: data.per_page, total: data.total };
    } catch (error) {
        toast.add({
            severity: 'error',
            summary: 'Error',
            detail: error.response?.data?.message ?? 'Could not load transfers.',
            life: 4000,
        });
    } finally {
        loading.value = false;
    }
};

const applyFilters = () => {
    pagination.value.page = 1;
    return loadTransfers();
};

const onPage = (event) => {
    pagination.value.page = event.page + 1;
    pagination.value.per_page = event.rows;
    return loadTransfers();
};

const clearFilters = () => {
    filters.status = null;
    filters.parking_zone_id = isSuperAdmin.value ? null : selectedZoneId.value;
    dateRange.value = null;
    return applyFilters();
};

const openTransfer = (event) => {
    router.push({ path: payoutsPath.value, query: { owner_transfer_id: event.data.id } });
};

onMounted(async () => {
    if (isSuperAdmin.value) {
        loadSuperAdminZones(superAdminZones, toast);
    } else {
        filters.parking_zone_id = selectedZoneId.value;
    }
    await loadTransfers();
});
</script>
