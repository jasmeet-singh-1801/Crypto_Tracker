/** Daily data is stamped midnight UTC; local time would show the day before in the Americas. */
const day = new Intl.DateTimeFormat("en-IN", { dateStyle: "medium", timeZone: "UTC" });
const shortDay = new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", timeZone: "UTC" });

export const formatDay = (time: number) => day.format(time);
/** The same for a date as text, for example 2026-12-04. */
export const formatDate = (date: string) => formatDay(Date.parse(date));
export const formatShortDay = (time: number) => shortDay.format(time);

/** A moment in the visitor's own time zone. */
const moment = new Intl.DateTimeFormat("en-IN", { dateStyle: "medium", timeStyle: "short" });
export const formatMoment = (time: number) => moment.format(time);
