import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { ref } from 'vue'
import PrimeVue from 'primevue/config'

const api = vi.hoisted(() => ({ get: vi.fn(), post: vi.fn() }))
const toastAdd = vi.hoisted(() => vi.fn())
const selectedZoneId = vi.hoisted(() => ({ current: null }))

vi.mock('../../boot/api', () => ({ default: api }))
vi.mock('../../scripts/parkingZone', () => ({
    useParkingZone: () => ({ selectedZoneId: selectedZoneId.current }),
}))
vi.mock('primevue', () => ({ useToast: () => ({ add: toastAdd }) }))

const ZONE_ID = 3
const at = (hours, minutes = 0) => new Date(2026, 11, 8, hours, minutes)
const timeText = (date) => date.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })

const userWithZone = (zone) => ({
    data: { id: 1, parking_zone_managed: [{ id: ZONE_ID, ...zone }] },
})
const closedZone = userWithZone({ is_open_today: false, open_until: null })

/**
 * Mount the page fresh: the composable keeps its state at module level, so
 * each test re-imports it to start closed.
 */
const mountPage = async (userResponse = closedZone) => {
    api.get.mockResolvedValue(userResponse)
    const { default: OvercapacityView } = await import('./OvercapacityView.vue')
    const wrapper = mount(OvercapacityView, {
        global: { plugins: [[PrimeVue, { theme: 'none' }]] },
    })
    await flushPromises()
    return wrapper
}

const button = (wrapper, label) =>
    wrapper.findAll('button').find((item) => item.text().trim() === label)

const choose = async (wrapper, label) => {
    await button(wrapper, label).trigger('click')
}

const setCustom = async (wrapper, hours, minutes) => {
    await choose(wrapper, 'Custom')
    const [hoursInput, minutesInput] = wrapper.findAllComponents({ name: 'InputNumber' })
    await hoursInput.vm.$emit('update:modelValue', hours)
    await minutesInput.vm.$emit('update:modelValue', minutes)
}

const submit = async (wrapper, label = 'Open for overcapacity') => {
    await button(wrapper, label).trigger('click')
    await flushPromises()
}

beforeEach(() => {
    vi.resetModules()
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval', 'Date'] })
    vi.setSystemTime(at(10))
    selectedZoneId.current = ref(ZONE_ID)
    api.get.mockReset()
    api.post.mockReset()
    toastAdd.mockReset()
})

afterEach(() => {
    vi.useRealTimers()
})

describe('OvercapacityView loading', () => {
    it('shows a closed zone with only the open action', async () => {
        const wrapper = await mountPage()

        expect(api.get).toHaveBeenCalledWith('user')
        expect(wrapper.text()).toContain('Closed for overcapacity')
        expect(wrapper.text()).toContain('Only managers can park vehicles over capacity.')
        expect(button(wrapper, 'Open for overcapacity')).toBeTruthy()
        expect(button(wrapper, 'Close now')).toBeUndefined()
    })

    it('shows a timed opening with its end time and the close action', async () => {
        const until = at(11, 30)
        const wrapper = await mountPage(userWithZone({ is_open_today: true, open_until: until.toISOString() }))

        expect(wrapper.text()).toContain('Open for overcapacity')
        expect(wrapper.text()).toContain(`Operators can park over capacity until ${timeText(until)}.`)
        expect(button(wrapper, 'Update')).toBeTruthy()
        expect(button(wrapper, 'Close now')).toBeTruthy()
    })

    it('shows an all-day opening as open until midnight', async () => {
        const wrapper = await mountPage(userWithZone({ is_open_today: true, open_until: null }))

        expect(wrapper.text()).toContain('Operators can park over capacity until midnight.')
    })

    it('reads the status of the selected zone only', async () => {
        const wrapper = await mountPage({
            data: {
                parking_zone_managed: [
                    { id: 99, is_open_today: true, open_until: null },
                    { id: ZONE_ID, is_open_today: false, open_until: null },
                ],
            },
        })

        expect(wrapper.text()).toContain('Closed for overcapacity')
    })

    it('reports a missing zone without calling the API', async () => {
        selectedZoneId.current = ref(null)
        const wrapper = await mountPage()

        expect(api.get).not.toHaveBeenCalled()
        expect(wrapper.text()).toContain('Parking zone not found.')
    })

    it('reports a failed load', async () => {
        api.get.mockRejectedValue({ response: { data: { message: 'Server unavailable' } } })
        const { default: OvercapacityView } = await import('./OvercapacityView.vue')
        const wrapper = mount(OvercapacityView, { global: { plugins: [[PrimeVue, { theme: 'none' }]] } })
        await flushPromises()

        expect(wrapper.text()).toContain('Server unavailable')
    })
})

describe('OvercapacityView opening', () => {
    it('opens for the rest of today without a duration', async () => {
        api.post.mockResolvedValue({
            data: { success: true, message: 'Parking zone opened for overcapacity today', is_open_today: true, open_until: null },
        })
        const wrapper = await mountPage()

        expect(wrapper.text()).toContain('Stays open until midnight, unless you close it earlier.')
        await submit(wrapper)

        expect(api.post).toHaveBeenCalledWith(`parking-zones/${ZONE_ID}/open`, {})
        expect(wrapper.text()).toContain('Operators can park over capacity until midnight.')
        expect(button(wrapper, 'Close now')).toBeTruthy()
        expect(toastAdd).toHaveBeenCalledWith(expect.objectContaining({
            severity: 'success',
            detail: 'Parking zone opened for overcapacity today',
        }))
    })

    it('opens for a preset duration and previews the end time', async () => {
        const until = at(11)
        api.post.mockResolvedValue({ data: { success: true, open_until: until.toISOString() } })
        const wrapper = await mountPage()

        await choose(wrapper, '1 hour')
        expect(wrapper.text()).toContain(`Closes at about ${timeText(until)}.`)

        await submit(wrapper)

        expect(api.post).toHaveBeenCalledWith(`parking-zones/${ZONE_ID}/open`, { duration_minutes: 60 })
        expect(wrapper.text()).toContain(`Operators can park over capacity until ${timeText(until)}.`)
    })

    it('opens for a custom duration in hours and minutes', async () => {
        api.post.mockResolvedValue({ data: { success: true, open_until: at(11, 30).toISOString() } })
        const wrapper = await mountPage()

        await setCustom(wrapper, 1, 30)
        await submit(wrapper)

        expect(api.post).toHaveBeenCalledWith(`parking-zones/${ZONE_ID}/open`, { duration_minutes: 90 })
    })

    it('updates an open zone with a new duration', async () => {
        api.post.mockResolvedValue({ data: { success: true, open_until: at(12).toISOString() } })
        const wrapper = await mountPage(userWithZone({ is_open_today: true, open_until: at(10, 30).toISOString() }))

        await choose(wrapper, '2 hours')
        await submit(wrapper, 'Update')

        expect(api.post).toHaveBeenCalledWith(`parking-zones/${ZONE_ID}/open`, { duration_minutes: 120 })
        expect(wrapper.text()).toContain(`until ${timeText(at(12))}.`)
    })

    it('warns when the duration runs past midnight', async () => {
        vi.setSystemTime(at(23, 30))
        const wrapper = await mountPage()

        await choose(wrapper, '1 hour')

        expect(wrapper.text()).toContain('Runs past midnight, so it will close at midnight.')
    })

    it.each([
        ['zero', 0, 0],
        ['over 24 hours', 24, 1],
    ])('refuses a custom duration of %s without calling the API', async (_, hours, minutes) => {
        const wrapper = await mountPage()

        await setCustom(wrapper, hours, minutes)
        expect(wrapper.text()).toContain('Between 1 minute and 24 hours.')
        await submit(wrapper)

        expect(api.post).not.toHaveBeenCalled()
        expect(wrapper.text()).toContain('The duration must be between 1 minute and 24 hours.')
        expect(wrapper.text()).toContain('Closed for overcapacity')
    })

    it('accepts exactly 24 hours', async () => {
        api.post.mockResolvedValue({ data: { success: true, open_until: null } })
        const wrapper = await mountPage()

        await setCustom(wrapper, 24, 0)
        await submit(wrapper)

        expect(api.post).toHaveBeenCalledWith(`parking-zones/${ZONE_ID}/open`, { duration_minutes: 1440 })
    })

    it('shows the server validation message', async () => {
        api.post.mockRejectedValue({
            response: {
                data: {
                    message: 'The given data was invalid.',
                    errors: { duration_minutes: ['The duration must be at least 1 minute.'] },
                },
            },
        })
        const wrapper = await mountPage()

        await choose(wrapper, '30 min')
        await submit(wrapper)

        expect(wrapper.text()).toContain('The duration must be at least 1 minute.')
        expect(wrapper.text()).toContain('Closed for overcapacity')
        expect(toastAdd).toHaveBeenCalledWith(expect.objectContaining({ severity: 'error' }))
    })

    it('shows a refusal from the server and stays closed', async () => {
        api.post.mockRejectedValue({ response: { status: 403, data: { success: false, message: 'Unauthorized' } } })
        const wrapper = await mountPage()

        await submit(wrapper)

        expect(wrapper.text()).toContain('Unauthorized')
        expect(button(wrapper, 'Close now')).toBeUndefined()
    })
})

describe('OvercapacityView closing', () => {
    it('closes an open zone', async () => {
        api.post.mockResolvedValue({ data: { success: true, message: 'Parking zone closed for overcapacity today' } })
        const wrapper = await mountPage(userWithZone({ is_open_today: true, open_until: null }))

        await submit(wrapper, 'Close now')

        expect(api.post).toHaveBeenCalledWith(`parking-zones/${ZONE_ID}/close`)
        expect(wrapper.text()).toContain('Closed for overcapacity')
        expect(button(wrapper, 'Close now')).toBeUndefined()
        expect(toastAdd).toHaveBeenCalledWith(expect.objectContaining({ severity: 'success' }))
    })

    it('stays open when closing fails', async () => {
        api.post.mockRejectedValue({ response: { data: { message: 'Network error' } } })
        const wrapper = await mountPage(userWithZone({ is_open_today: true, open_until: null }))

        await submit(wrapper, 'Close now')

        expect(wrapper.text()).toContain('Network error')
        expect(button(wrapper, 'Close now')).toBeTruthy()
    })
})

describe('OvercapacityView running out', () => {
    it('switches to closed when a timed opening runs out', async () => {
        const wrapper = await mountPage(userWithZone({ is_open_today: true, open_until: at(10, 30).toISOString() }))

        await vi.advanceTimersByTimeAsync(29 * 60 * 1000)
        expect(button(wrapper, 'Close now')).toBeTruthy()

        await vi.advanceTimersByTimeAsync(60 * 1000)
        expect(wrapper.text()).toContain('Closed for overcapacity')
        expect(button(wrapper, 'Close now')).toBeUndefined()
    })

    it('switches an all-day opening to closed at midnight', async () => {
        vi.setSystemTime(at(23, 50))
        const wrapper = await mountPage(userWithZone({ is_open_today: true, open_until: null }))

        await vi.advanceTimersByTimeAsync(9 * 60 * 1000)
        expect(button(wrapper, 'Close now')).toBeTruthy()

        await vi.advanceTimersByTimeAsync(60 * 1000)
        expect(wrapper.text()).toContain('Closed for overcapacity')
    })

    it('ends a timed opening at midnight when it would run past it', async () => {
        vi.setSystemTime(at(23, 50))
        const wrapper = await mountPage(userWithZone({
            is_open_today: true,
            open_until: new Date(2026, 11, 9, 1, 0).toISOString(),
        }))

        await vi.advanceTimersByTimeAsync(10 * 60 * 1000)

        expect(wrapper.text()).toContain('Closed for overcapacity')
    })

    it('stops its timers when the page is left', async () => {
        const wrapper = await mountPage(userWithZone({ is_open_today: true, open_until: at(10, 30).toISOString() }))

        wrapper.unmount()

        expect(vi.getTimerCount()).toBe(0)
    })
})
