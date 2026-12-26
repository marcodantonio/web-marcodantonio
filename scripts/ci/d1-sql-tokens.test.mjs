import assert from 'node:assert/strict'
import { test } from 'node:test'
import { sqlTokens } from './d1-sql-tokens.mjs'

test('ignores layout and comments between SQL tokens only', () => {
  const tokens = [...sqlTokens('CREATE TABLE t(id INTEGER\n, /* note */ name TEXT -- detail\n)')]
  assert.deepEqual(tokens, [...sqlTokens('CREATE TABLE t(id INTEGER, name TEXT)')])
  assert.notDeepEqual(tokens, [...sqlTokens('CREATE TABLE t(id INTEGER, name BLOB)')])
  assert.notDeepEqual([...sqlTokens('a/**/b')], [...sqlTokens('ab')])
})

test('preserves spaces and comment markers inside values, quoted names and blob literals', () => {
  const source = `"n"" a" [b  c] 'a  b' 'don''t -- trim /* */' X'0FAB' ->> 'x'`
  assert.deepEqual(
    [...sqlTokens(source)],
    ['"n"" a"', '[b  c]', "'a  b'", "'don''t -- trim /* */'", "X'0FAB'", '->>', "'x'"]
  )
  assert.notDeepEqual([...sqlTokens("DEFAULT 'a  b'")], [...sqlTokens("DEFAULT 'a b'")])
  assert.notDeepEqual([...sqlTokens('a >= b')], [...sqlTokens('a > = b')])
})

test('rejects truncated SQLite text without echoing its contents', () => {
  for (const invalid of ["'private", '[private', '/* private', 'SELECT 1\0private']) {
    assert.throws(
      () => [...sqlTokens(invalid)],
      (error) => {
        assert.doesNotMatch(error.message, /private/u)

        return true
      }
    )
  }
})
