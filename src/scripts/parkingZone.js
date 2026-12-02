import { computed, ref, watch } from "vue";
import api from "../boot/api";
import useAuth from "./auth";

const { user } = useAuth()

const SELECTED_ZONE_STORAGE_KEY = 'selectedParkingZoneId'

const parking_zone = ref([])
const rates = ref(null)
const intervals = ref(null)
const selectedZoneId = ref(null)

// Every zone the signed-in owner owns; parking_zone_owned is only one of them.
const ownedZones = computed(() => {
    const zones = user.value?.parking_zones_owned ?? []
    if (zones.length > 0) {
        return zones
    }
    return user.value?.parking_zone_owned ? [user.value.parking_zone_owned] : []
})

// Keep the chosen zone if the owner still owns it, else the remembered one, else the first.
const syncSelectedZone = () => {
    const ids = ownedZones.value.map((zone) => zone.id)
    if (ids.includes(selectedZoneId.value)) {
        return
    }
    const remembered = Number(localStorage.getItem(SELECTED_ZONE_STORAGE_KEY))
    selectedZoneId.value = ids.includes(remembered) ? remembered : (ids[0] ?? null)
}

// A different account must never see the previous account's zone.
watch(user, (current, previous) => {
    if (!current || current.id !== previous?.id) {
        parking_zone.value = []
        rates.value = null
        selectedZoneId.value = null
    }
    if (current) {
        syncSelectedZone()
    }
}, { immediate: true })

const pagination = ref({
    per_page: 5,
    page: 0,
    total_records: 0
})

const refresh = async () => {
    await getParkingZone(parking_zone.value.id)
    await getRates()
}

const getParkingZone = async () => {
    syncSelectedZone()
    if (!selectedZoneId.value) {
        return
    }
    const { data } = await api.get(`parking-zones/${selectedZoneId.value}`)
    parking_zone.value = data
}

// Load the zone before switching to it, so pages that remount on the switch see it.
const selectZone = async (id) => {
    if (id === selectedZoneId.value || !ownedZones.value.some((zone) => zone.id === id)) {
        return
    }
    const { data } = await api.get(`parking-zones/${id}`)
    parking_zone.value = data
    selectedZoneId.value = id
    localStorage.setItem(SELECTED_ZONE_STORAGE_KEY, String(id))
}

const getIntevalSettings = async () => {
    const { data } = await api.get('settings', { params: { key: 'intervals' } })
    intervals.value = [...Object.keys(data.value)]
}

const updateParkingZone = async (item) => {
    if (!parking_zone.value) {
        return 'Parking Zone is not defined'
    }

    const fd = new FormData()
    for (let key in item) {
        fd.append(key, item[key])
    }
    fd.append('_method', 'PATCH')
    const { data } = await api.post(`parking-zones/${parking_zone.value.id}`, fd)

    await getParkingZone(parking_zone.value.id)

    return data
}

const removeManager = async (id) => {
    const fd = new FormData()
    fd.append('_method', 'DELETE')
    const { data } = await api.post(`managers/${id}`, fd)

    await getParkingZone(parking_zone.value.id)

    return data
}

const addManager = async (id) => {
    const fd = new FormData()
    fd.append('user_id', id)
    fd.append('parking_zone_id', parking_zone.value.id)
    const { data } = await api.post('managers', fd)

    await getParkingZone(parking_zone.value.id)

    return data
}

const getRates = async () => {
    const { data } = await api.get('rates', { params: { parking_zone_id: parking_zone.value.id } })
    rates.value = data
}

const newRateForm = ref({
    rate_amount: 0,
    duration: 0,
    interval: ''
})

const addFreeParkingUser = async (id) => {
    const fd = new FormData()
    fd.append('user_id', id)
    fd.append('parking_zone_id', parking_zone.value.id)
    const { data } = await api.post('free-parking-users', fd)

    await refresh()

    return data
}

export function useParkingZone() {
    return {
        newRateForm,
        parking_zone,
        ownedZones,
        selectedZoneId,
        selectZone,
        rates,
        intervals,
        refresh,
        getParkingZone,
        updateParkingZone,
        addManager,
        removeManager,
        getRates,
        pagination,
        addFreeParkingUser
    }
}
