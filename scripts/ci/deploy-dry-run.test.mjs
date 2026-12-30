import { dryRunCases } from './release-fixture.mjs'

const dummyDeploy = `
  import { mock } from 'node:test'
  import { pathToFileURL } from 'node:url'
  mock.module(pathToFileURL('scripts/ci/cf-command.mjs'), {
    exports: {
      runCf(args) {
        if (args[0] !== 'deploy') {
          throw new Error('Unexpected non-deploy command')
        }

        console.log(args.join(' '))
      },
    },
  })
`

dryRunCases(dummyDeploy)
