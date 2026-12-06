/**
 * Pure appointment display helpers shared across patient-facing components.
 * Extracted from the patient dashboard so UI sections stay presentational.
 */

export function isTerminalApptStatus(rawStatus?: string): boolean {
  const st = String(rawStatus || "").toUpperCase();
  return st === "COMPLETED" || st === "CANCELLED" || st === "NO_SHOW";
}

export function formatApptDateDisplay(appt: any): string {
  const rawDate = appt?.scheduled_date;
  if (rawDate && /^\d{4}-\d{2}-\d{2}$/.test(String(rawDate))) {
    const [y, m, d] = String(rawDate).split("-").map(Number);
    return new Date(y, m - 1, d).toLocaleDateString("en-US", {
      month: "short",
      day: "numeric",
      year: "numeric",
    });
  }
  if (!appt?.start_time) return "Scheduled Date";
  const matchDate = String(appt.start_time).match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (matchDate) {
    const y = Number(matchDate[1]);
    const m = Number(matchDate[2]);
    const d = Number(matchDate[3]);
    return new Date(y, m - 1, d).toLocaleDateString("en-US", {
      month: "short",
      day: "numeric",
      year: "numeric",
    });
  }
  const dt = new Date(appt.start_time);
  return isNaN(dt.getTime())
    ? "Scheduled Date"
    : dt.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
}

export function formatApptTimeSlotDisplay(appt: any): string {
  const rawSlot = appt?.time_slot ? String(appt.time_slot).trim() : "";
  if (rawSlot) {
    const m24 = rawSlot.match(/^(\d{2}):(\d{2})$/);
    if (m24) {
      const h = parseInt(m24[1], 10);
      const meridiem = h >= 12 ? "PM" : "AM";
      const displayH = h % 12 === 0 ? 12 : h % 12;
      return `${String(displayH).padStart(2, "0")}:${m24[2]} ${meridiem}`;
    }
    return rawSlot;
  }
  if (!appt?.start_time) return "Scheduled";
  const matchTime = String(appt.start_time).match(/[T ](\d{2}):(\d{2})/);
  if (matchTime) {
    const h = parseInt(matchTime[1], 10);
    const min = matchTime[2];
    const meridiem = h >= 12 ? "PM" : "AM";
    const displayH = h % 12 === 0 ? 12 : h % 12;
    return `${String(displayH).padStart(2, "0")}:${min} ${meridiem}`;
  }
  const dt = new Date(appt.start_time);
  return isNaN(dt.getTime())
    ? "Scheduled"
    : dt.toLocaleTimeString("en-US", { hour: "2-digit", minute: "2-digit", hour12: true });
}

export function getAppointmentDateTime(appt: any): Date | null {
  if (!appt) return null;
  const rawDate = appt.scheduled_date;
  const rawSlot = appt.time_slot;
  if (rawDate && /^\d{4}-\d{2}-\d{2}$/.test(String(rawDate)) && rawSlot) {
    const [y, m, d] = String(rawDate).split("-").map(Number);
    const slotClean = String(rawSlot).trim().toUpperCase();
    const match = slotClean.match(/(\d{1,2}):(\d{2})(?:\s*(AM|PM))?/);
    if (match) {
      let h = parseInt(match[1], 10);
      const min = parseInt(match[2], 10);
      const mer = match[3];
      if (mer === "PM" && h < 12) h += 12;
      if (mer === "AM" && h === 12) h = 0;
      return new Date(y, m - 1, d, h, min, 0);
    }
  }
  if (appt.start_time) {
    const mIso = String(appt.start_time).match(/^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})/);
    if (mIso) {
      return new Date(
        Number(mIso[1]),
        Number(mIso[2]) - 1,
        Number(mIso[3]),
        Number(mIso[4]),
        Number(mIso[5]),
        0
      );
    }
    const parsed = new Date(appt.start_time);
    return isNaN(parsed.getTime()) ? null : parsed;
  }
  return null;
}

export function getReportingTimeLabel(appt: any): string {
  const dt = getAppointmentDateTime(appt);
  if (!dt) return "";
  const reporting = new Date(dt.getTime() - 15 * 60 * 1000);
  return reporting.toLocaleTimeString("en-US", { hour: "2-digit", minute: "2-digit", hour12: true });
}

export function getHoursUntilVisit(appt: any): number {
  const dt = getAppointmentDateTime(appt);
  if (!dt) return 0;
  return (dt.getTime() - Date.now()) / (1000 * 60 * 60);
}

export function formatRemainingHoursLabel(hours: number): string {
  if (hours <= 0) return "Visit time passed";
  const totalMins = Math.floor(hours * 60);
  const h = Math.floor(totalMins / 60);
  const m = totalMins % 60;
  return `${h}h ${m}m remaining — eligible for free cancellation`;
}