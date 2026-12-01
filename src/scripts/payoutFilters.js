import { fetchAllParkingZones } from './admin'

export const toDateString = (date) => {
    const month = String(date.getMonth() + 1).padStart(2, '0')
    const day = String(date.getDate()).padStart(2, '0')
    return `${date.getFullYear()}-${month}-${day}`
}

export const loadSuperAdminZones = async (zonesRef, toast) => {
    try {
        zonesRef.value = await fetchAllParkingZones()
    } catch (error) {
        toast.add({ severity: 'error', summary: 'Error', detail: 'Could not load parking zones.', life: 4000 })
    }
}
