// temps. 문의 폼 → 메일 발송 + 구글 캘린더 기록
// tempsmake@gmail.com 계정의 Apps Script 프로젝트에 붙여넣어 웹 앱으로 배포한다.
// 스크립트 속성(프로젝트 설정 → 스크립트 속성)에 SECRET 값을 넣고,
// 사이트의 INQUIRY_SECRET 환경변수와 같은 값으로 맞춘다.

const RECIPIENTS = ["tempsmake@gmail.com", "eelobjects@gmail.com"];

function doPost(e) {
  try {
    const data = JSON.parse(e.postData.contents);
    const secret = PropertiesService.getScriptProperties().getProperty("SECRET");
    if (!secret || data.secret !== secret) {
      return json({ ok: false, error: "unauthorized" });
    }

    const drink =
      data.drinkOrder === "yes" ? `O (${data.drinkTime})` : "X";
    const title = `[문의] ${data.name} · ${data.space || "스튜디오"} · ${data.guests}명 · 음료 ${drink}`;
    const body = [
      `이름: ${data.name}`,
      `연락처: ${data.contact}`,
      `희망 날짜: ${data.date}`,
      `이용 시간: ${data.time || "(미정)"}`,
      `인원: ${data.guests}명`,
      `이용 공간: ${data.space || "스튜디오"}`,
      `추가 옵션: ${data.options || "없음"}`,
      `음료 주문: ${drink}`,
      "",
      "예상 견적:",
      data.estimate || "(이용 시간 미선택)",
      "",
      "촬영 정보:",
      data.message || "(없음)",
    ].join("\n");

    const email = /\S+@\S+\.\S+/.test(data.contact) ? data.contact : undefined;
    MailApp.sendEmail({
      to: RECIPIENTS.join(","),
      subject: `${title} · ${data.date}`,
      body,
      replyTo: email,
    });

    // Block out the booked hours; fall back to an all-day event for
    // inquiries sent before the time fields existed.
    const [y, m, d] = data.date.split("-").map(Number);
    const calendar = CalendarApp.getDefaultCalendar();
    const start = toDate(y, m, d, data.startTime);
    const end = toDate(y, m, d, data.endTime);
    if (start && end && end > start) {
      calendar.createEvent(title, start, end, { description: body });
    } else {
      calendar.createAllDayEvent(title, new Date(y, m - 1, d), {
        description: body,
      });
    }

    return json({ ok: true });
  } catch (err) {
    return json({ ok: false, error: String(err) });
  }
}

// "HH:MM" on the given day; "24:00" rolls over to midnight.
function toDate(y, m, d, time) {
  const match = /^(\d{1,2}):(\d{2})$/.exec(time || "");
  if (!match) return null;
  return new Date(y, m - 1, d, Number(match[1]), Number(match[2]));
}

function json(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(
    ContentService.MimeType.JSON,
  );
}
