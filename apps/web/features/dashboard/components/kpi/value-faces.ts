// The two text trims the KPI row shares with the rest of ReUI
// solution-bookings-4.

/** Trims a label to its cap height, so items-center centres the letters. */
export const CAP_BOX = "[text-box:trim-both_cap_alphabetic]"
/** CAP_BOX that still ellipsizes, clipping only sideways. */
export const CAP_TRUNCATE = `${CAP_BOX} overflow-x-clip text-ellipsis whitespace-nowrap`
