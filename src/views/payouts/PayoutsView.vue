<template>
    <div class="flex flex-col gap-4">
        <Panel>
            <template #header>
                <div class="flex flex-col gap-1">
                    <span class="font-semibold text-lg">Payouts</span>
                    <span class="text-sm text-gray-500 font-normal">
                        Every paid payment with how and when the owner share was paid out.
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
                        v-model="filters.type"
                        class="w-full"
                        placeholder="Type"
                        :options="typeOptions"
                        optionLabel="label"
                        optionValue="value"
                        showClear
                    />
                    <Select
                        v-model="filters.payment_method"
                        class="w-full"
                        placeholder="Method"
                        :options="methodOptions"
                        optionLabel="label"
                        optionValue="value"
                        showClear
                    />
                    <Select
                        v-model="filters.payout_status"
                        class="w-full"
                        placeholder="Payout Status"
                        :options="statusOptions"
                        optionLabel="label"
                        optionValue="value"
                        showClear
                    />
                    <Select
                        v-model="filters.payout_method"
                        class="w-full"
                        placeholder="Paid By"
                        :options="payoutMethodOptions"
                        optionLabel="label"
                        optionValue="value"
                        showClear
                    />
                </div>

                <div v-if="filters.owner_transfer_id" class="flex items-center gap-2">
                    <Tag :value="`Transfer #${filters.owner_transfer_id}`" />
                    <Button label="Show all payments" text size="small" @click="clearTransferFilter" />
                </div>

                <div class="flex flex-row gap-2 justify-end">
                    <Button label="Apply Filters" severity="info" :loading="loading" @click="applyFilters" />
                    <Button label="Clear Filters" severity="secondary" outlined @click="clearFilters" />
                </div>
            </div>
        </Panel>

        <Panel>
            <DataTable
                :value="payments"
                :loading="loading"
                lazy
                paginator
                :rows="pagination.per_page"
                :first="(pagination.page - 1) * pagination.per_page"
                :totalRecords="pagination.total"
                :rowsPerPageOptions="[10, 25, 50, 100]"
                tableStyle="min-width: 90rem"
                @page="onPage"
            >
                <template #empty>
                    <div class="text-center py-6 text-gray-500">No payments found.</div>
                </template>

                <Column header="Date" style="min-width: 10rem">
                    <template #body="{ data }">{{ data.paid_at ?? '-' }}</template>
                </Column>
                <Column header="Zone" style="min-width: 10rem">
                    <template #body="{ data }">{{ data.zone?.name ?? '-' }}</template>
                </Column>
                <Column header="Type" style="width: 8rem">
                    <template #body="{ data }"><span class="capitalize">{{ data.type }}</span></template>
                </Column>
                <Column header="Customer" style="min-width: 11rem">
                    <template #body="{ data }">
                        <div v-if="data.customer" class="flex flex-col">
                            <span class="font-medium">{{ data.customer.name }}</span>
                            <span class="text-sm text-gray-500">{{ data.customer.phone }}</span>
                        </div>
                        <span v-else>-</span>
                    </template>
                </Column>
                <Column header="Method" style="width: 8rem">
                    <template #body="{ data }">{{ methodLabel(data.payment_method) }}</template>
                </Column>
                <Column header="Amount" style="width: 8rem">
                    <template #body="{ data }"><div class="text-end">{{ money(data.amount) }}</div></template>
                </Column>
                <Column header="Real amount" style="width: 8rem">
                    <template #body="{ data }"><div class="text-end">{{ money(data.real_amount) }}</div></template>
                </Column>
                <Column header="Commission" style="width: 8rem">
                    <template #body="{ data }"><div class="text-end">{{ money(data.commission_amount) }}</div></template>
                </Column>
                <Column header="Owner share" style="width: 8rem">
                    <template #body="{ data }"><div class="text-end font-semibold">{{ money(data.owner_share) }}</div></template>
                </Column>
                <Column header="Paid by" style="min-width: 11rem">
                    <template #body="{ data }">{{ paidBy(data) }}</template>
                </Column>
                <Column header="Status" style="width: 8rem">
                    <template #body="{ data }">
                        <Tag
                            v-if="data.payout_status"
                            :severity="statusSeverity(data.payout_status)"
                            :value="statusLabel(data.payout_status)"
                        />
                        <span v-else>-</span>
                    </template>
                </Column>
                <Column header="Razorpay transfer" style="min-width: 12rem">
                    <template #body="{ data }">{{ data.transfer?.razorpay_transfer_id ?? '-' }}</template>
                </Column>

                <ColumnGroup type="footer">
                    <Row>
                        <Column footer="Totals (all filtered)" :colspan="5" footerStyle="text-align:right" />
                        <Column :footer="money(totals.amount)" />
                        <Column :footer="money(totals.real_amount)" />
                        <Column :footer="money(totals.commission_amount)" />
                        <Column :footer="money(totals.owner_share)" />
                        <Column :colspan="3" />
                    </Row>
                </ColumnGroup>
            </DataTable>
        </Panel>
    </div>
</template>

<script setup>
import { computed, onMounted, reactive, ref } from 'vue';
import { useRoute } from 'vue-router';
import { useToast } from 'primevue/usetoast';
import api from '../../boot/api';
import useAuth from '../../scripts/auth';
import { useParkingZone } from '../../scripts/parkingZone';

const route = useRoute();
const toast = useToast();
const { user } = useAuth();
const { selectedZoneId, ownedZones } = useParkingZone();

const isSuperAdmin = computed(() => user.value?.roles?.some((role) => role.name === 'superadmin') ?? false);
const showZoneFilter = computed(() => isSuperAdmin.value || ownedZones.value.length > 1);

const loading = ref(false);
const payments = ref([]);
const superAdminZones = ref([]);
const totals = ref({ amount: null, real_amount: null, commission_amount: null, owner_share: null });
const pagination = ref({ page: 1, per_page: 25, total: 0 });
const dateRange = ref(null);

const filters = reactive({
    parking_zone_id: null,
    owner_transfer_id: route.query.owner_transfer_id ?? null,
    type: null,
    payment_method: null,
    payout_status: null,
    payout_method: null,
});

const zoneOptions = computed(() => (isSuperAdmin.value ? superAdminZones.value : ownedZones.value));

const typeOptions = [
    { label: 'Parking', value: 'parking' },
    { label: 'Booking', value: 'booking' },
    { label: 'Subscription', value: 'subscription' },
];
const methodOptions = [
    { label: 'Razorpay', value: 'rzp' },
    { label: 'Park Coins', value: 'park_coins' },
    { label: 'Cash', value: 'cash' },
];
const statusOptions = [
    { label: 'Pending', value: 'pending' },
    { label: 'Processed', value: 'processed' },
    { label: 'Failed', value: 'failed' },
    { label: 'Held', value: 'held' },
    { label: 'Not applicable', value: 'not_applicable' },
];
const payoutMethodOptions = [
    { label: 'Split at payment', value: 'split' },
    { label: 'Nightly', value: 'nightly' },
    { label: 'Cash', value: 'cash' },
];

const methodLabel = (value) => methodOptions.find((option) => option.value === value)?.label ?? value ?? '-';
const statusLabel = (value) => statusOptions.find((option) => option.value === value)?.label ?? value;
const statusSeverity = (status) =>
    ({ pending: 'warn', processed: 'success', failed: 'danger', held: 'danger', not_applicable: 'secondary' })[status] ??
    'secondary';

const money = (value) => (value === null || value === undefined ? '-' : `₹ ${Number(value).toFixed(2)}`);

const paidBy = (payment) => {
    if (payment.payout_method === 'split') {
        return 'Split at payment';
    }
    if (payment.payout_method === 'nightly') {
        const processedAt = payment.transfer?.processed_at;
        return processedAt ? `Nightly ${processedAt.slice(0, 10)}` : 'Nightly';
    }
    if (payment.payout_method === 'cash') {
        return 'Cash';
    }
    return '-';
};

const toDateString = (date) => {
    const month = String(date.getMonth() + 1).padStart(2, '0');
    const day = String(date.getDate()).padStart(2, '0');
    return `${date.getFullYear()}-${month}-${day}`;
};

const buildParams = () => {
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
    return params;
};

const loadPayments = async () => {
    loading.value = true;
    try {
        const { data } = await api.get('payouts/payments', { params: buildParams() });
        payments.value = data.data;
        pagination.value = { page: data.current_page, per_page: data.per_page, total: data.total };
        totals.value = data.totals;
    } catch (error) {
        toast.add({
            severity: 'error',
            summary: 'Error',
            detail: error.response?.data?.message ?? 'Could not load payouts.',
            life: 4000,
        });
    } finally {
        loading.value = false;
    }
};

const applyFilters = () => {
    pagination.value.page = 1;
    return loadPayments();
};

const onPage = (event) => {
    pagination.value.page = event.page + 1;
    pagination.value.per_page = event.rows;
    return loadPayments();
};

const clearTransferFilter = () => {
    filters.owner_transfer_id = null;
    return applyFilters();
};

const clearFilters = () => {
    Object.keys(filters).forEach((key) => {
        filters[key] = null;
    });
    filters.parking_zone_id = isSuperAdmin.value ? null : selectedZoneId.value;
    dateRange.value = null;
    return applyFilters();
};

const loadSuperAdminZones = async () => {
    try {
        const { data } = await api.get('parking-zones', { params: { pagination: { page: 1, per_page: 100 } } });
        superAdminZones.value = data.parking_zones.data;
    } catch (error) {
        toast.add({ severity: 'error', summary: 'Error', detail: 'Could not load parking zones.', life: 4000 });
    }
};

onMounted(async () => {
    if (isSuperAdmin.value) {
        loadSuperAdminZones();
    } else {
        filters.parking_zone_id = selectedZoneId.value;
    }
    await loadPayments();
});
</script>
