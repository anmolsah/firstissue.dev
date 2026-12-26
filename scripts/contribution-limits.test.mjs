import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { load } from 'js-yaml'

// Exercise the exact github-script step with fake, paginated API responses.
const workflow = load(readFileSync(new URL('../.github/workflows/contribution-limits.yml', import.meta.url), 'utf8'))
const step = workflow.jobs.remind.steps[0]
const AsyncFunction = (async () => {}).constructor
const run = new AsyncFunction('github', 'context', step.with.script)
const first = 'first-timers-only'
const good = 'good first issue'
const beginner = 'beginner friendly'
const user = { id: 42, login: 'sam' }
const repo = { owner: 'example', repo: 'project' }
const repository = { full_name: 'example/project', html_url: 'https://github.com/example/project', default_branch: 'main' }
const labels = (...names) => ({ nodes: names.map(name => ({ name })) })
const linked = (...names) => ({ repository: { nameWithOwner: repository.full_name }, labels: labels(...names) })

function pull(number, label, overrides = {}) {
  return {
    number, user, pull_request: {}, state: 'open', labels: labels(),
    links: [linked(label)], ...overrides,
  }
}

async function check(current, history = [], comments = []) {
  const posted = []
  const issues = {
    listForRepo: 'history',
    listComments: 'comments',
    createComment: async ({ issue_number, body }) => {
      assert.equal(issue_number, current.number)
      posted.push(body)
    },
  }
  const github = {
    rest: { issues },
    async graphql(query, { number }) {
      assert.match(query, /closingIssuesReferences/)
      const pr = [current, ...history].find(item => item.number === number)
      return { repository: { pullRequest: {
        state: pr.state.toUpperCase(), labels: pr.labels, closingIssuesReferences: { nodes: pr.links },
      } } }
    },
    paginate: {
      async *iterator(method, params) {
        if (method === issues.listComments) {
          assert.equal(params.issue_number, current.number)
          for (const comment of comments) yield { data: [comment] }
        } else {
          assert.equal(method, issues.listForRepo)
          assert.equal(params.creator, user.login)
          for (const item of history) {
            if (params.state === 'all' || item.state === 'open') yield { data: [item] }
          }
        }
      },
    },
  }
  await run(github, { repo, payload: { repository, pull_request: current } })
  return posted
}

test('only new PRs trigger a non-blocking metadata check without a checkout', () => {
  assert.deepEqual(workflow.on, { pull_request_target: { types: ['opened'] } })
  assert.deepEqual(workflow.permissions, { 'pull-requests': 'read', issues: 'write' })
  assert.equal(workflow.jobs.remind.steps.length, 1)
  assert.equal(step['continue-on-error'], true)
  assert.doesNotMatch(step.with.script, /\$\{\{/)
})

test('first submission ignores ordinary issues, other authors and later submissions', async () => {
  const current = pull(10, first)
  assert.deepEqual(await check(current, [
    pull(2, good, { pull_request: undefined }), pull(4, first, { user: { id: 9 } }),
    current, pull(11, first),
  ]), [])
})

test('first-timers-only uses PR history even if GitHub still displays a newcomer badge', async () => {
  for (const state of ['open', 'closed']) {
    const result = await check(pull(10, first), [pull(3, good, { state })])
    assert.equal(result.length, 1)
    assert.match(result[0], /very first PR/)
  }
})

for (const label of [good, beginner]) {
  test(label + ' counts earlier open drafts and warns only above two', async () => {
    const current = pull(10, label)
    const earlier = [pull(2, label, { draft: true }), pull(3, label, { state: 'closed' }), pull(11, label)]
    assert.deepEqual(await check(current, earlier), [])
    const result = await check(current, [...earlier, pull(4, label)])
    assert.equal(result.length, 1)
    assert.ok(result[0].includes(label))
    assert.match(result[0], /stays open/)
  })
}

test('counts PRs once per label and ignores unrelated or cross-repository issues', async () => {
  const other = { ...linked(good), repository: { nameWithOwner: 'another/project' } }
  const earlier = [pull(1, good, { labels: labels(good), links: [linked(good), linked(good)] }),
    pull(2, beginner), pull(3, beginner), pull(4, good, { links: [other] })]
  assert.deepEqual(await check(pull(10, good), earlier), [])
  assert.deepEqual(await check(pull(10, 'help wanted'), earlier), [])
  assert.deepEqual(await check(pull(10, good, { links: [], body: 'See #2' }), earlier), [])
  const result = await check(pull(10, good, { labels: labels(beginner) }), earlier)
  assert.equal(result.length, 1)
  assert.ok(result[0].includes(beginner))
  assert.ok(!result[0].includes(good))
})

test('one reminder for both limits, none on rerun or if the PR has closed', async () => {
  const current = pull(10, good, { labels: labels(beginner) })
  const earlier = [1, 2].map(number => pull(number, good, { links: [linked(good, beginner)] }))
  const posted = await check(current, earlier)
  assert.equal(posted.length, 1)
  assert.ok(posted[0].includes(good) && posted[0].includes(beginner))
  const bot = { user: { login: 'github-actions[bot]' }, body: posted[0] }
  assert.deepEqual(await check(current, earlier, [{ user, body: 'Thanks' }, bot]), [])
  assert.deepEqual(await check({ ...current, state: 'closed' }, earlier), [])
})
