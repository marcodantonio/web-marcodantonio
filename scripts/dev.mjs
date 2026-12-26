import { developmentPort } from './ci/web-options.mjs'
import { migrate } from './cf.mjs'
import { runCf } from './ci/cf-command.mjs'

const port = developmentPort()
migrate('local')
runCf(port ? ['dev', '--port', String(port)] : ['dev'], { stdio: 'inherit' })
