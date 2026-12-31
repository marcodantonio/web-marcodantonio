/** Values that the router sets for one request. */
export type ContextVariables = { requestId: string }

/** Worker bindings and request values for the shared router. */
export type AppEnv = { Bindings: Env; Variables: ContextVariables }
