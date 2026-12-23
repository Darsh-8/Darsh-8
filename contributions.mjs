// Draws my last year of GitHub contributions into contributions.svg.
// .github/workflows/contributions.yml runs it every day. To try it with saved numbers: node contributions.mjs calendar.json
import { readFileSync, writeFileSync } from 'node:fs'

const file = new URL('contributions.svg', import.meta.url)
const saved = process.argv[2]

async function load() {
  const query = `query($login: String!) { user(login: $login) { contributionsCollection { contributionCalendar {
    totalContributions weeks { contributionDays { date contributionCount contributionLevel } } } } } }`
  const response = await fetch('https://api.github.com/graphql', {
    method: 'POST',
    headers: { authorization: `bearer ${process.env.TOKEN}`, 'user-agent': 'contributions.mjs' },
    body: JSON.stringify({ query, variables: { login: process.env.GITHUB_REPOSITORY_OWNER } }),
  })
  const { data, errors, message } = await response.json()
  if (!data?.user) throw new Error(`GitHub did not send the numbers: ${message ?? errors?.[0]?.message ?? response.status}`)
  return data.user.contributionsCollection.contributionCalendar
}

const colours = { NONE: '#2b3dd2', FIRST_QUARTILE: '#5b6ff0', SECOND_QUARTILE: '#8d9dff', THIRD_QUARTILE: '#c4cdff', FOURTH_QUARTILE: '#fff' }
const show = (date, options, locale = 'en-US') => new Date(date).toLocaleDateString(locale, { timeZone: 'UTC', ...options })
const monthOf = week => show(week.contributionDays[0].date, { month: 'short' })

function draw({ totalContributions, weeks }) {
  const left = 46, top = 186, step = 22.4, size = 18
  // the first month gets no label when only a week or two of it is left
  let month = monthOf(weeks[0]) === monthOf(weeks[2]) ? '' : monthOf(weeks[0]), free = 0
  const columns = weeks.map(({ contributionDays: days }, week) => {
    const x = +(left + week * step).toFixed(1)
    const name = monthOf(weeks[week])
    // a label at each new month, unless the one before it is too close
    const label = name !== month && week >= free && week < weeks.length - 1 ? `<text class="month" x="${x}" y="${top - 16}">${name}</text>` : ''
    if (label) free = week + 3
    month = name
    const squares = days.map(({ date, contributionLevel }) =>
      `<rect x="${x}" y="${+(top + new Date(date).getUTCDay() * step).toFixed(1)}" width="${size}" height="${size}" rx="4.5" fill="${colours[contributionLevel]}"/>`)
    return `${label}<g class="week" style="animation-delay:${week * 20}ms">${squares.join('')}</g>`
  })
  const total = totalContributions.toLocaleString('en-US')
  return `<text class="total" x="44" y="102">${total}<tspan class="what" dx="18">contributions in the last year</tspan></text>
${columns.join('\n')}
<text class="month" x="${left}" y="${top + 7 * step + 34}">Updated ${show(weeks.at(-1).contributionDays.at(-1).date, { day: 'numeric', month: 'long', year: 'numeric' }, 'en-GB')}</text>`
}

const calendar = saved ? JSON.parse(readFileSync(saved, 'utf8')) : await load()
// A hidden profile answers 0 to everyone but its owner. Stop, so the last good picture stays and the run shows a red cross.
if (!calendar.totalContributions) throw new Error('GitHub answered 0 contributions, so the picture stays as it is. Check the CONTRIBUTIONS_TOKEN secret.')
const svg = readFileSync(file, 'utf8')
const graph = /(<!--graph-->)[\s\S]*(<!--\/graph-->)/
if (!graph.test(svg)) throw new Error('contributions.svg has lost its <!--graph--> marks')
writeFileSync(file, svg.replace(graph, (_, open, close) => `${open}\n${draw(calendar)}\n${close}`))
console.log(`Drew ${calendar.totalContributions} contributions`)
