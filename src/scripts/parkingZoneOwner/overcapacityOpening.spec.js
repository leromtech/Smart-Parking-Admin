import { describe, expect, it } from 'vitest'
import { openingStatusFor } from './overcapacityOpening'

describe('openingStatusFor', () => {
    const until = '2026-12-08T11:30:00.000000Z'

    it('reads a timed opening from the managed zones', () => {
        const user = { parking_zone_managed: [{ id: 3, is_open_today: true, open_until: until }] }

        expect(openingStatusFor(user, 3)).toEqual({ isOpen: true, openUntil: until })
    })

    it('reads an all-day opening as open with no end time', () => {
        const user = { parking_zone_managed: [{ id: 3, is_open_today: true, open_until: null }] }

        expect(openingStatusFor(user, '3')).toEqual({ isOpen: true, openUntil: null })
    })

    it('falls back to owned zones and ignores entries without the flag', () => {
        const user = {
            parking_zone_managed: [{ id: 4 }],
            parking_zones_owned: [{ id: 4, is_open_today: false, open_until: null }],
        }

        expect(openingStatusFor(user, 4)).toEqual({ isOpen: false, openUntil: null })
    })

    it('ignores open_until when the zone is closed', () => {
        const user = { parking_zone_owned: { id: 5, is_open_today: false, open_until: until } }

        expect(openingStatusFor(user, 5)).toEqual({ isOpen: false, openUntil: null })
    })

    it('treats an unknown zone or missing user as closed', () => {
        expect(openingStatusFor({ parking_zone_managed: [] }, 9)).toEqual({ isOpen: false, openUntil: null })
        expect(openingStatusFor(null, 9)).toEqual({ isOpen: false, openUntil: null })
    })
})
