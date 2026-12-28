const DB_KEY = "dentabran_appointments_v2";

function loadAppointments() {
  try { return JSON.parse(localStorage.getItem(DB_KEY) || "[]"); }
  catch { return []; }
}
function saveAppointments(list) {
  localStorage.setItem(DB_KEY, JSON.stringify(list));
}
function toCalStamp(dateStr, timeStr) {
  const [y, m, d] = dateStr.split("-");
  const [hh, mm] = timeStr.split(":");
  return `${y}${m}${d}T${hh}${mm}00`;
}
function addHoursStamp(dateStr, timeStr, hours = 1) {
  const dt = new Date(`${dateStr}T${timeStr}:00`);
  dt.setHours(dt.getHours() + hours);
  const pad = (n) => String(n).padStart(2, "0");
  return `${dt.getFullYear()}${pad(dt.getMonth()+1)}${pad(dt.getDate())}T${pad(dt.getHours())}${pad(dt.getMinutes())}00`;
}
function buildGoogleCalendarUrl(appt) {
  const start = toCalStamp(appt.date, appt.time);
  const end = addHoursStamp(appt.date, appt.time, 1);
  const params = new URLSearchParams({
    action: "TEMPLATE",
    text: `Programare Denta Bran - ${appt.service}`,
    dates: `${start}/${end}`,
    details: `Medic: ${appt.doctor}\nPacient: ${appt.patientName}\nCod reprogramare: ${appt.code}`,
    location: "Bd. Ferdinand I, Nr. 39B, Alba Iulia, România"
  });
  return `https://calendar.google.com/calendar/render?${params.toString()}`;
}
function buildOutlookCalendarUrl(appt) {
  const startIso = `${appt.date}T${appt.time}:00`;
  const endDate = new Date(`${appt.date}T${appt.time}:00`);
  endDate.setHours(endDate.getHours() + 1);
  const params = new URLSearchParams({
    path: "/calendar/action/compose",
    rru: "addevent",
    subject: `Programare Denta Bran - ${appt.service}`,
    startdt: startIso,
    enddt: endDate.toISOString().slice(0, 19),
    body: `Medic: ${appt.doctor} | Cod: ${appt.code}`,
    location: "Bd. Ferdinand I, Nr. 39B, Alba Iulia"
  });
  return `https://outlook.live.com/calendar/0/deeplink/compose?${params.toString()}`;
}
function downloadICS(appt) {
  const start = toCalStamp(appt.date, appt.time);
  const end = addHoursStamp(appt.date, appt.time, 1);
  const ics = [
    "BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Clinica Denta Bran//RO",
    "BEGIN:VEVENT", `UID:${appt.code}@dentabran.ro`,
    `DTSTART:${start}`, `DTEND:${end}`,
    `SUMMARY:Programare Denta Bran - ${appt.service}`,
    `DESCRIPTION:Medic: ${appt.doctor}. Cod reprogramare: ${appt.code}`,
    "LOCATION:Bd. Ferdinand I, Nr. 39B, Alba Iulia",
    "END:VEVENT", "END:VCALENDAR"
  ].join("\r\n");
  const blob = new Blob([ics], { type: "text/calendar;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `programare-${appt.code}.ics`;
  a.click();
  URL.revokeObjectURL(url);
}
function buildWhatsAppReminderLink(appt) {
  const cleanPhone = (appt.phone || "40721858983").replace(/[^0-9]/g, "");
  const msg = `Clinica Denta Bran: Reamintire programare ${appt.service} cu ${appt.doctor} pe ${appt.date} la ${appt.time}. Cod: ${appt.code}.`;
  return `https://wa.me/${cleanPhone}?text=${encodeURIComponent(msg)}`;
}
function initBookingForm(formId, outputId) {
  const form = document.getElementById(formId);
  if (!form) return;
  let selectedSlot = "10:30";
  form.querySelectorAll(".slot-btn").forEach(btn => {
    btn.addEventListener("click", () => {
      form.querySelectorAll(".slot-btn").forEach(b => b.classList.remove("active"));
      btn.classList.add("active");
      selectedSlot = btn.dataset.slot;
    });
  });
  form.addEventListener("submit", (e) => {
    e.preventDefault();
    const data = Object.fromEntries(new FormData(form).entries());
    const code = "DB-" + Math.random().toString(36).substring(2, 7).toUpperCase();
    const appt = {
      code,
      service: data.service,
      doctor: data.doctor,
      date: data.date || "2027-01-15",
      time: selectedSlot,
      patientName: data.patientName,
      phone: data.phone,
      email: data.email || "",
      channel: data.channel || "SMS + WhatsApp (24h & 2h)",
      status: "Confirmată"
    };
    const list = loadAppointments();
    list.unshift(appt);
    saveAppointments(list);
    document.getElementById(outputId).innerHTML = `
      <div class="toast">
        <strong>Programare confirmată!</strong> Cod unic: <code>${appt.code}</code> (${appt.date} · ${appt.time} · ${appt.doctor})<br>
        Reminder programat via <strong>${appt.channel}</strong>.
        <div style="display:flex;flex-wrap:wrap;gap:8px;margin-top:12px;">
          <a class="btn btn-teal" href="${buildGoogleCalendarUrl(appt)}" target="_blank" rel="noopener">Google Calendar</a>
          <a class="btn btn-outline" href="${buildOutlookCalendarUrl(appt)}" target="_blank" rel="noopener">Outlook</a>
          <button type="button" class="btn btn-outline" onclick='downloadICS(${JSON.stringify(appt)})'>Descarcă .ICS</button>
          <a class="btn btn-outline" href="${buildWhatsAppReminderLink(appt)}" target="_blank" rel="noopener">WhatsApp</a>
          <a class="btn btn-outline" href="portal.html?code=${appt.code}">Portal Reprogramare</a>
        </div>
      </div>`;
  });
}
function initPortal() {
  const container = document.getElementById("portal-list");
  if (!container) return;
  const highlightCode = new URLSearchParams(window.location.search).get("code") || "";
  const render = () => {
    const list = loadAppointments();
    if (!list.length) {
      container.innerHTML = `<div class="toast">Nu există programări salvate local încă. Creează una din <a href="programari.html" style="font-weight:700;text-decoration:underline;">Programări Online</a>.</div>`;
      return;
    }
    container.innerHTML = `
      <div class="table-wrap"><table>
        <thead><tr><th>Cod</th><th>Pacient</th><th>Serviciu & Medic</th><th>Data / Ora</th><th>Reminder</th><th>Status</th><th>Acțiuni</th></tr></thead>
        <tbody>
          ${list.map((a, idx) => `
            <tr style="${a.code === highlightCode ? "background:#e6f5f3;" : ""}">
              <td><strong>${a.code}</strong></td>
              <td>${a.patientName}<br><small>${a.phone}</small></td>
              <td>${a.service}<br><small>${a.doctor}</small></td>
              <td>
                <input type="date" id="d-${idx}" value="${a.date}" style="width:142px;padding:6px;">
                <input type="time" id="t-${idx}" value="${a.time}" style="width:104px;padding:6px;margin-top:4px;">
              </td>
              <td><small>${a.channel}</small></td>
              <td><strong>${a.status}</strong></td>
              <td style="display:flex;gap:6px;flex-wrap:wrap;">
                <button class="btn btn-teal" style="padding:7px 11px;font-size:12px;" onclick="rescheduleAppt(${idx})">Reprogramează</button>
                <button class="btn btn-outline" style="padding:7px 11px;font-size:12px;" onclick="cancelAppt(${idx})">Anulează</button>
              </td>
            </tr>`).join("")}
        </tbody>
      </table></div>`;
  };
  window.rescheduleAppt = (idx) => {
    const list = loadAppointments();
    list[idx].date = document.getElementById(`d-${idx}`).value;
    list[idx].time = document.getElementById(`t-${idx}`).value;
    list[idx].status = "Reprogramată";
    saveAppointments(list);
    render();
  };
  window.cancelAppt = (idx) => {
    const list = loadAppointments();
    list[idx].status = "Anulată";
    saveAppointments(list);
    render();
  };
  render();
}
document.addEventListener("DOMContentLoaded", () => {
  initBookingForm("booking-form", "booking-result");
  initPortal();
});
