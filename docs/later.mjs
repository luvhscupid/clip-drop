// When YouTube may be asked again after it took no more videos. Its help pages say: a channel gets so many in 24 hours, however
// they are sent, and "you can upload more videos in 24 hours". They don't say how many, or whether that is counted from the
// first one or the last, so a place can come free sooner. One question every four hours finds that out. It is only the small
// request an upload begins with, and costs one of the 100 this page has a day.
const HOUR = 3600e3;
const LONGEST = 4 * HOUR;

// The page's own allowance starts again at midnight in California.
function midnightThere(now) {
  const parts = new Intl.DateTimeFormat("en-US", { timeZone: "America/Los_Angeles", hourCycle: "h23", hour: "numeric", minute: "numeric", second: "numeric" }).formatToParts(now);
  const [hours, minutes, seconds] = ["hour", "minute", "second"].map((type) => Number(parts.find((part) => part.type === type).value));
  return now + 24 * HOUR - ((hours * 60 + minutes) * 60 + seconds) * 1000;
}

// why: YouTube's own word for it. tries: how often it said so in a row before this.
export function nextTry(why, tries, now) {
  if (why === "quotaExceeded") return midnightThere(now) + 5 * 60e3;
  if (why === "rateLimitExceeded") return now + Math.min(LONGEST, 10 * 60e3 * 2 ** tries);
  return now + LONGEST;
}
