import { isValidDateStr } from "../time/dates.js";

// How every line of an ICS file ends (RFC 5545). The "\r\n" in TEXT_ESCAPES and in the checks of
// escapeText and serializeEvent is different: there it is a line break in the INPUT text.
const LINE_END = "\r\n";

const TEXT_ESCAPES = {
  "\\": "\\\\",
  ";": "\\;",
  ",": "\\,",
  "\r\n": "\\n",
  "\r": "\\n",
  "\n": "\\n",
};

export function escapeText(text) {
  if (typeof text !== "string") {
    throw new RangeError("text must be a string");
  }
  return text.replace(/\\|;|,|\r\n|\r|\n/g, (match) => TEXT_ESCAPES[match]);
}

export function formatDate(dateStr) {
  if (!isValidDateStr(dateStr)) {
    throw new RangeError("dateStr must be a valid YYYY-MM-DD string");
  }
  return dateStr.replaceAll("-", "");
}

function assertValidNow(now) {
  if (!(now instanceof Date) || Number.isNaN(now.getTime())) {
    throw new RangeError("now must be a valid Date");
  }
}

export function formatTimestampUtc(now) {
  assertValidNow(now);
  return now
    .toISOString()
    .replace(/[-:]/g, "")
    .replace(/\.\d{3}/, "");
}

const MAX_LINE_OCTETS = 75;
const textEncoder = new TextEncoder();

export function foldLine(line) {
  const physicalLines = [];
  let current = "";
  let currentOctets = 0;
  let limit = MAX_LINE_OCTETS;

  for (const character of line) {
    const characterOctets = textEncoder.encode(character).length;
    if (currentOctets + characterOctets > limit) {
      physicalLines.push(current);
      current = "";
      currentOctets = 0;
      // A continuation line starts with one space (the join at the end adds it). That space
      // counts towards the 75 octets, so the line has one octet less for text.
      limit = MAX_LINE_OCTETS - 1;
    }
    current += character;
    currentOctets += characterOctets;
  }
  physicalLines.push(current);

  return physicalLines.join(`${LINE_END} `);
}

export function serializeEvent(event, now) {
  if (event === null || typeof event !== "object") {
    throw new RangeError("event must be an object");
  }
  if (typeof event.uid !== "string" || event.uid === "") {
    throw new RangeError("event.uid must be a non-empty string");
  }
  // The uid is written as it is (unlike the summary, it is not escaped), so a line break in it
  // would start a new line of the calendar that the caller did not mean to write.
  if (/[\r\n]/.test(event.uid)) {
    throw new RangeError("event.uid must not contain a line break");
  }

  const lines = [
    "BEGIN:VEVENT",
    `UID:${event.uid}`,
    `DTSTAMP:${formatTimestampUtc(now)}`,
    `DTSTART;VALUE=DATE:${formatDate(event.date)}`,
    `SUMMARY:${escapeText(event.summary)}`,
    "END:VEVENT",
  ];
  return lines.map(foldLine).join(LINE_END) + LINE_END;
}

const PRODID = "-//watchpapa//Calendar feed//EN";

export function serializeCalendar(events, now) {
  if (!Array.isArray(events)) {
    throw new RangeError("events must be an array");
  }
  // Checked here as well as per event: with no events nothing else would read `now`.
  assertValidNow(now);

  const header = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    `PRODID:${PRODID}`,
    "CALSCALE:GREGORIAN",
  ];
  const body = events.map((event) => serializeEvent(event, now)).join("");

  return (
    header.map(foldLine).join(LINE_END) +
    LINE_END +
    body +
    "END:VCALENDAR" +
    LINE_END
  );
}
