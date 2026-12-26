// Draws the last year of contributions as a city: one building for every active day.
// It only replaces what is between the two "city" comments in the pictures.
import { readFileSync, writeFileSync } from "node:fs";

const LOGIN = "Adan-Ghuman";
const query = `query($login: String!) { user(login: $login) { contributionsCollection { contributionCalendar {
  totalContributions weeks { contributionDays { date weekday contributionCount } } } } } }`;

const response = await fetch("https://api.github.com/graphql", {
  method: "POST",
  headers: { authorization: `bearer ${process.env.GITHUB_TOKEN}`, "content-type": "application/json", "user-agent": "profile-readme" },
  body: JSON.stringify({ query, variables: { login: LOGIN } }),
});
const calendar = (await response.json()).data?.user?.contributionsCollection.contributionCalendar;
if (!calendar?.weeks.length) throw new Error(`No contribution data (HTTP ${response.status})`);

const { totalContributions: total, weeks } = calendar;
const most = Math.max(1, ...weeks.flatMap((w) => w.contributionDays.map((d) => d.contributionCount)));
const n = (v) => +v.toFixed(1);

/** Front, side and roof of a building, from a quiet day to the busiest. */
const TONES = [
  ["#1d2b0b", "#131c07", "#3c5320"],
  ["#36520f", "#223409", "#6d9a26"],
  ["#628f1b", "#3f5d10", "#9bd430"],
  ["#8fc92a", "#5c851b", "#dcff8f"],
];

/** `x` and `y` are the front left corner of the city, `cell` the width of a day, `tall` the highest building. */
const city = (part, { x, y, cell, tall }) => {
  const [w, back, up] = [cell * 0.76, cell * 0.34, cell * 0.46];
  const box = (left, base, h, [front, side, roof]) =>
    `<path fill="${front}" d="M${n(left)} ${n(base)}v${n(-h)}h${n(w)}v${n(h)}z"/>` +
    `<path fill="${side}" d="M${n(left + w)} ${n(base)}v${n(-h)}l${n(back)} ${n(-up * 0.8)}v${n(h)}z"/>` +
    `<path fill="${roof}" d="M${n(left)} ${n(base - h)}l${n(back)} ${n(-up * 0.8)}h${n(w)}l${n(-back)} ${n(up * 0.8)}z"/>`;
  const windows = (left, base, h) => {
    let d = "";
    for (let v = base - h + cell * 0.32; v < base - cell * 0.3; v += cell * 0.42)
      for (const u of [0.17, 0.57]) d += `M${n(left + w * u)} ${n(v)}h${n(w * 0.26)}v${n(cell * 0.18)}h${n(-w * 0.26)}z`;
    return `<path fill="#f4ffdc" opacity=".85" d="${d}"/>`;
  };
  let ground = "";
  let blocks = "";
  part.forEach((week, i) => {
    let group = "";
    for (const { weekday, contributionCount: count } of week.contributionDays) {
      const depth = 6 - weekday;
      const left = x + i * cell + depth * back;
      const base = y - depth * up;
      if (!count) {
        ground += `M${n(left)} ${n(base)}l${n(back * 0.7)} ${n(-up * 0.6)}h${n(w)}l${n(-back * 0.7)} ${n(up * 0.6)}z`;
        continue;
      }
      const share = Math.sqrt(count / most);
      const h = cell * 0.5 + share * tall;
      group += box(left, base, h, TONES[Math.min(3, Math.floor(share * 4))]) + (h > cell * 1.5 ? windows(left, base, h) : "");
    }
    if (group) blocks += `<g class="rise" style="transform-origin:0 ${n(y)}px;animation-delay:${n(0.2 + i * 0.03)}s">${group}</g>`;
  });
  return `<path fill="#141c0b" d="${ground}"/>${blocks}`;
};

const month = new Intl.DateTimeFormat("en", { month: "short", timeZone: "UTC" });
const months = (part, { x, y, cell }, size) => {
  let last = -9;
  return part
    .map((week, i) => {
      const first = week.contributionDays.find((d) => d.date.endsWith("-01"));
      if (!first || i - last < 3 || i > part.length - 2) return "";
      last = i;
      return `<text x="${n(x + i * cell)}" y="${y}" font-size="${size}" class="m">${month.format(new Date(first.date))}</text>`;
    })
    .join("");
};

const write = (file, drawing) => {
  const path = new URL(`../assets/${file}`, import.meta.url);
  const picture = readFileSync(path, "utf8");
  const parts = picture.split(/<!--\/?city-->/);
  if (parts.length !== 3) throw new Error(`${file} has lost its city comments`);
  writeFileSync(path, `${parts[0]}<!--city-->${drawing}<!--/city-->${parts[2]}`);
};
const count = total.toLocaleString("en");

const wide = { x: 56, y: 300, cell: 19.9, tall: 116 };
write(
  "contributions.svg",
  `<text x="56" y="76" font-size="60" class="led">${count}</text><text x="${70 + count.length * 37}" y="74" font-size="21" class="w">contributions in the last year</text>` +
    city(weeks, wide) + months(weeks, { ...wide, y: 371 }, 17),
);

// Phones get the year in two rows.
const half = Math.ceil(weeks.length / 2);
const rows = [
  [weeks.slice(0, half), { x: 40, y: 306, cell: 20.3, tall: 112 }],
  [weeks.slice(half), { x: 40, y: 540, cell: 20.3, tall: 112 }],
];
write(
  "contributions-phone.svg",
  `<text x="40" y="96" font-size="76" class="led">${count}</text><text x="${56 + count.length * 47}" y="76" font-size="26" class="w">contributions</text><text x="${56 + count.length * 47}" y="106" font-size="26" class="m">in the last year</text>` +
    rows.map(([part, place]) => city(part, place) + months(part, { ...place, y: place.y + 34 }, 24)).join(""),
);
console.log(`${total} contributions drawn`);
