// game/calendar.js — Etapa 46: CALENDÁRIO DO REINO. Ano de 400 dias, 4 estações de 100 dias e 12 meses (o ano começa em Março, como no antigo calendário romano).
// Fonte única da verdade: gameEngine, contentEngine, festas, campanha e a interface leem daqui.
const SEASONS = ['primavera', 'verao', 'outono', 'inverno'];
const SEASON_DAYS = 100, YEAR_DAYS = 400;
const MONTHS = [['Março', 33], ['Abril', 33], ['Maio', 34], ['Junho', 33], ['Julho', 33], ['Agosto', 34], ['Setembro', 33], ['Outubro', 33], ['Novembro', 34], ['Dezembro', 33], ['Janeiro', 33], ['Fevereiro', 34]];
const MONTH_START = (() => { let a = 0; return MONTHS.map(([, n]) => { const s = a; a += n; return s; }); })();
const dayOfYear = (day) => ((Math.max(1, day) - 1) % YEAR_DAYS) + 1;
const yearOf = (day) => Math.floor((Math.max(1, day) - 1) / YEAR_DAYS) + 1;
const seasonIndex = (day) => Math.floor((dayOfYear(day) - 1) / SEASON_DAYS);
const seasonOf = (day) => SEASONS[seasonIndex(day)];
function monthIndex(day) { const d = dayOfYear(day) - 1; for (let i = MONTHS.length - 1; i >= 0; i--) if (d >= MONTH_START[i]) return i; return 0; }
function dateOf(day) { const mi = monthIndex(day); const doy = dayOfYear(day); return { day, year: yearOf(day), dayOfYear: doy, season: seasonOf(day), seasonIndex: seasonIndex(day), seasonDay: ((doy - 1) % SEASON_DAYS) + 1, daysLeftInSeason: SEASON_DAYS - (((doy - 1) % SEASON_DAYS) + 1), month: mi + 1, monthName: MONTHS[mi][0], dayOfMonth: doy - MONTH_START[mi], monthDays: MONTHS[mi][1] }; }
const fields = (day) => { const d = dateOf(day); return { month: d.month, monthName: d.monthName, dayOfMonth: d.dayOfMonth, monthDays: d.monthDays, seasonDay: d.seasonDay, daysLeftInSeason: d.daysLeftInSeason, dayOfYear: d.dayOfYear }; };
// primeiro dia absoluto de um mês (1..12) no ano `year`
const firstDayOf = (year, month) => (year - 1) * YEAR_DAYS + MONTH_START[month - 1] + 1;
module.exports = { SEASONS, SEASON_DAYS, YEAR_DAYS, MONTHS, MONTH_START, dayOfYear, yearOf, seasonIndex, seasonOf, monthIndex, dateOf, fields, firstDayOf };
