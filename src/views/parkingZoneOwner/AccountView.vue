<template>
  <div class="card flex flex-row w-full gap-4">
    <Panel header="PAYOUT ACCOUNT" class="w-full max-w-lg">
      <div v-if="loading" class="flex flex-col gap-4">
        <div class="skeleton h-10 w-full" v-for="i in 5" :key="i"></div>
      </div>
      <div v-else-if="hasAccount" class="flex flex-col gap-4">
        <dl class="flex flex-col gap-3">
          <div class="flex flex-col gap-0.5">
            <dt class="text-sm font-medium text-surface-700">Linked account ID</dt>
            <dd>{{ account.razorpay_account_id }}</dd>
          </div>
          <div class="flex flex-col gap-0.5">
            <dt class="text-sm font-medium text-surface-700">Status</dt>
            <dd><Tag :value="statusLabel" :severity="statusSeverity" /></dd>
          </div>
          <div v-if="account.route_account_activated_at" class="flex flex-col gap-0.5">
            <dt class="text-sm font-medium text-surface-700">Activated at</dt>
            <dd>{{ activatedAtLabel }}</dd>
          </div>
        </dl>
        <Message v-if="isRecentlyActivated" severity="info" :closable="false">Transfers start 24 hours after activation</Message>
        <div v-if="account.requirements?.length" class="flex flex-col gap-1.5">
          <span class="text-sm font-medium text-surface-700">Outstanding requirements</span>
          <ul class="list-disc pl-5 text-sm">
            <li v-for="(requirement, index) in account.requirements" :key="index">{{ requirementText(requirement) }}</li>
          </ul>
        </div>
        <Button @click="getAccount(true)" :loading="refreshing" :disabled="refreshing" icon="pi pi-refresh" label="Refresh status" severity="secondary" />
      </div>
      <form v-else class="flex flex-col gap-5" @submit.prevent="submit" novalidate>
        <Message severity="info" :closable="false">Add your business and bank details to receive automatic payouts.</Message>
        <div v-for="field in fields" :key="field.name" class="flex flex-col gap-1.5">
          <label :for="field.name" class="text-sm font-medium text-surface-700">{{ field.label }}</label>
          <InputText
            :id="field.name"
            v-model="form[field.name]"
            :placeholder="field.placeholder"
            :maxlength="field.maxlength"
            :invalid="Boolean(errors[field.name])"
            :disabled="submitting" />
          <small v-if="errors[field.name]" class="text-red-500">{{ errors[field.name] }}</small>
        </div>
        <Button type="submit" :loading="submitting" :disabled="submitting" icon="pi pi-save" label="Save Account" class="mt-2" />
      </form>
    </Panel>
  </div>
</template>

<script setup>
import { computed, onMounted, ref } from "vue";
import { InputText, Message, Tag, useToast } from "primevue";
import api from "../../boot/api";

const toast = useToast();

const loading = ref(true);
const submitting = ref(false);
const refreshing = ref(false);
const account = ref(null);

const emptyForm = () => ({
  business_name: "",
  contact_name: "",
  email: "",
  phone: "",
  pan: "",
  address_street: "",
  address_city: "",
  address_state: "",
  address_postal_code: "",
  account_number: "",
  ifsc_code: "",
  beneficiary_name: "",
});

const form = ref(emptyForm());
const errors = ref({});

const fields = [
  { name: "business_name", label: "Business Name", placeholder: "Enter business name", maxlength: 200, message: "Enter the business name." },
  { name: "contact_name", label: "Contact Name", placeholder: "Enter contact person's name", maxlength: 200, message: "Enter the contact person's name." },
  { name: "email", label: "Email", placeholder: "Enter email address", maxlength: 200, pattern: /^[^\s@]+@[^\s@]+\.[^\s@]+$/, message: "Enter a valid email address." },
  { name: "phone", label: "Phone", placeholder: "10-digit phone number", maxlength: 10, pattern: /^[0-9]{10}$/, message: "The phone number must be 10 digits." },
  {
    name: "pan",
    label: "PAN",
    placeholder: "e.g. ABCDE1234F",
    maxlength: 10,
    pattern: /^[A-Z]{5}[0-9]{4}[A-Z]$/,
    message: "The PAN must be 5 capital letters, 4 digits and 1 capital letter, like ABCDE1234F.",
  },
  { name: "address_street", label: "Street Address", placeholder: "Enter street address", maxlength: 200, message: "Enter the street address." },
  { name: "address_city", label: "City", placeholder: "Enter city", maxlength: 100, message: "Enter the city." },
  { name: "address_state", label: "State", placeholder: "Enter state", maxlength: 100, message: "Enter the state." },
  { name: "address_postal_code", label: "Postal Code", placeholder: "6-digit postal code", maxlength: 6, pattern: /^[0-9]{6}$/, message: "The postal code must be 6 digits." },
  {
    name: "account_number",
    label: "Bank Account No.",
    placeholder: "Enter bank account number",
    maxlength: 20,
    pattern: /^[0-9]{5,20}$/,
    message: "The bank account number must be 5 to 20 digits.",
  },
  {
    name: "ifsc_code",
    label: "IFSC Code",
    placeholder: "e.g. HDFC0001234",
    maxlength: 11,
    pattern: /^[A-Z]{4}0[A-Z0-9]{6}$/,
    message: "The IFSC code must be 4 capital letters, a 0, then 6 letters or digits, like HDFC0001234.",
  },
  { name: "beneficiary_name", label: "Name on Bank Account", placeholder: "Enter name on the bank account", maxlength: 200, message: "Enter the name on the bank account." },
];

const hasAccount = computed(() => Boolean(account.value?.razorpay_account_id));

const statusLabel = computed(() => {
  const status = account.value?.route_account_status;
  if (status === "activated") return "Activated";
  if (["needs_clarification", "suspended", "rejected"].includes(status)) return "Needs attention";
  return "Pending";
});

const statusSeverity = computed(() => {
  if (statusLabel.value === "Activated") return "success";
  if (statusLabel.value === "Needs attention") return "danger";
  return "warn";
});

const activatedAtLabel = computed(() => new Date(account.value.route_account_activated_at).toLocaleString());

const isRecentlyActivated = computed(() => {
  if (account.value?.route_account_status !== "activated" || !account.value.route_account_activated_at) {
    return false;
  }
  return Date.now() - new Date(account.value.route_account_activated_at).getTime() < 24 * 60 * 60 * 1000;
});

const requirementText = (requirement) => {
  if (typeof requirement === "string") return requirement;
  return requirement?.reason ?? requirement?.field_reference ?? requirement?.description ?? JSON.stringify(requirement);
};

const validate = () => {
  const found = {};
  for (const field of fields) {
    const value = String(form.value[field.name] ?? "").trim();
    if (value === "") {
      found[field.name] = field.message.startsWith("Enter") ? field.message : `This field is required. ${field.message}`;
    } else if (field.pattern && !field.pattern.test(value)) {
      found[field.name] = field.message;
    } else if (field.maxlength && value.length > field.maxlength) {
      found[field.name] = `May not be longer than ${field.maxlength} characters.`;
    }
  }
  errors.value = found;
  return Object.keys(found).length === 0;
};

const submit = async () => {
  if (!validate()) {
    return;
  }
  submitting.value = true;
  try {
    const payload = Object.fromEntries(Object.entries(form.value).map(([key, value]) => [key, String(value).trim()]));
    const { data } = await api.post("owner/linked-account", payload);
    account.value = data.data ?? data;
    toast.add({ severity: "success", summary: "Success", detail: "Payout account submitted", life: 3000 });
  } catch (err) {
    const serverErrors = err.response?.data?.errors;
    if (serverErrors) {
      errors.value = Object.fromEntries(Object.entries(serverErrors).map(([key, messages]) => [key, messages[0]]));
    }
    if (err.response?.status === 409) {
      await getAccount();
    }
    toast.add({
      severity: "error",
      summary: "Error",
      detail: err.response?.data?.message ?? "Something went wrong. Please try again.",
      life: 4000,
    });
  } finally {
    submitting.value = false;
  }
};

const getAccount = async (isRefresh = false) => {
  if (isRefresh) {
    refreshing.value = true;
  } else {
    loading.value = true;
  }
  try {
    const { data } = await api.get("owner/linked-account");
    account.value = data.data ?? data;
  } catch (err) {
    if (!isRefresh) {
      account.value = null;
    }
    toast.add({
      severity: "error",
      summary: "Error",
      detail: err.response?.data?.message ?? "Failed to load account details",
      life: 3000,
    });
  } finally {
    loading.value = false;
    refreshing.value = false;
  }
};

onMounted(async () => {
  await getAccount();
});
</script>
