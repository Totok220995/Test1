package com.wtpmonitor.app.data

import java.util.Calendar
import java.util.TimeZone
import kotlin.math.max
import kotlin.math.round

enum class ShiftCode(val code: String, val label: String, val hours: String, val colorHex: Long) {
    P("P", "Pagi", "07:00–14:30", 0xFFE8A317),
    S("S", "Siang", "14:30–22:00", 0xFF2F86EE),
    M("M", "Malam", "22:00–07:00", 0xFF6A5BE2),
    L("L", "Libur", "libur", 0xFF8A94A3)
}

data class CrewMember(val name: String, val offset: Int)

data class DutyInfo(val name: String, val shift: ShiftCode)

data class SlotInfo(val shift: ShiftCode, val dayNumber: Int)

/**
 * 8-day shift rotation: 2 Pagi, 2 Siang, 2 Malam, 2 Libur.
 * Day 0 anchored to 13 December 2026.
 * Night shift (22:00-07:00) belongs to the date it started.
 */
object ShiftSchedule {
    private val PATTERN = listOf(
        ShiftCode.P, ShiftCode.P,
        ShiftCode.S, ShiftCode.S,
        ShiftCode.M, ShiftCode.M,
        ShiftCode.L, ShiftCode.L
    )

    private val BASE_DAY_EPOCH: Double = run {
        val cal = Calendar.getInstance(TimeZone.getTimeZone("UTC")).apply {
            clear()
            set(2026, Calendar.DECEMBER, 13)
        }
        cal.timeInMillis / 86_400_000.0
    }

    val CREW_UTL = listOf(
        CrewMember("Sandra", 0),
        CrewMember("Wahid", 2),
        CrewMember("Totok", 4),
        CrewMember("Amir", 6)
    )

    val CREW_WWT = listOf(
        CrewMember("Ferry", 1),
        CrewMember("Riyan", 3),
        CrewMember("Teddy", 5),
        CrewMember("Ari", 7)
    )

    fun crewFor(area: Area): List<CrewMember> = if (area == Area.WWT) CREW_WWT else CREW_UTL

    fun dayNumber(epochMillis: Long): Int {
        val local = Calendar.getInstance().apply { timeInMillis = epochMillis }
        val utcMidnight = Calendar.getInstance(TimeZone.getTimeZone("UTC")).apply {
            clear()
            set(local.get(Calendar.YEAR), local.get(Calendar.MONTH), local.get(Calendar.DAY_OF_MONTH))
        }
        return round(utcMidnight.timeInMillis / 86_400_000.0 - BASE_DAY_EPOCH).toInt()
    }

    fun shiftOf(memberOffset: Int, dayNo: Int): ShiftCode {
        val idx = (((memberOffset + dayNo) % 8) + 8) % 8
        return PATTERN[idx]
    }

    fun slotAt(epochMillis: Long): SlotInfo {
        val cal = Calendar.getInstance().apply { timeInMillis = epochMillis }
        val minutes = cal.get(Calendar.HOUR_OF_DAY) * 60.0 +
            cal.get(Calendar.MINUTE) +
            cal.get(Calendar.SECOND) / 60.0
        val dn = dayNumber(epochMillis)
        return when {
            minutes >= 420.0 && minutes < 870.0 -> SlotInfo(ShiftCode.P, dn)
            minutes >= 870.0 && minutes < 1320.0 -> SlotInfo(ShiftCode.S, dn)
            else -> SlotInfo(ShiftCode.M, if (minutes >= 1320.0) dn else dn - 1)
        }
    }

    fun dutyName(area: Area, shift: ShiftCode, dayNo: Int): String {
        return crewFor(area).firstOrNull { shiftOf(it.offset, dayNo) == shift }?.name ?: "-"
    }

    fun dutyAt(area: Area, epochMillis: Long): DutyInfo {
        val slot = slotAt(epochMillis)
        return DutyInfo(dutyName(area, slot.shift, slot.dayNumber), slot.shift)
    }

    private fun boundariesNear(epochMillis: Long): List<Long> {
        val base = Calendar.getInstance().apply { timeInMillis = epochMillis }
        val list = mutableListOf<Long>()
        val times = listOf(7 to 0, 14 to 30, 22 to 0)
        for (dayOffset in -2..2) {
            for ((hour, minute) in times) {
                val c = Calendar.getInstance().apply {
                    set(
                        base.get(Calendar.YEAR),
                        base.get(Calendar.MONTH),
                        base.get(Calendar.DAY_OF_MONTH) + dayOffset,
                        hour,
                        minute,
                        0
                    )
                    set(Calendar.MILLISECOND, 0)
                }
                list.add(c.timeInMillis)
            }
        }
        return list.sorted()
    }

    fun previousBoundary(epochMillis: Long): Long =
        boundariesNear(epochMillis).lastOrNull { it <= epochMillis } ?: epochMillis

    fun nextBoundary(epochMillis: Long): Long =
        boundariesNear(epochMillis).firstOrNull { it > epochMillis } ?: (epochMillis + 3_600_000L)

    fun formatCountdown(diffMillis: Long): String {
        val totalSec = max(0L, round(diffMillis / 1000.0).toLong())
        val h = totalSec / 3600L
        val m = (totalSec % 3600L) / 60L
        val s = totalSec % 60L
        return "%02d:%02d:%02d".format(h, m, s)
    }

    fun formatClock(epochMillis: Long): String {
        val c = Calendar.getInstance().apply { timeInMillis = epochMillis }
        return "%02d:%02d:%02d".format(
            c.get(Calendar.HOUR_OF_DAY),
            c.get(Calendar.MINUTE),
            c.get(Calendar.SECOND)
        )
    }
}
