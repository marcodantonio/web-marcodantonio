import type { AppEnv } from '../lib/types/context.ts'
import { type Batch, readBatch } from '../../src/lib/visit-batch.ts'
import { visitHandlers } from './visit-http.ts'
import { visitStore } from './visit-store.ts'

export const visits = visitHandlers<AppEnv['Bindings'], Batch>({
  parse: readBatch,
  save: visitStore.save,
  forget: visitStore.forget,
})
