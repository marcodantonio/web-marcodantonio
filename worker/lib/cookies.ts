/** A cookie that only the server reads. Zero seconds deletes it. */
export const writeCookie = (name: string, value: string, seconds: number) =>
  `${name}=${value}; Path=/; Max-Age=${seconds}; HttpOnly; SameSite=Lax${import.meta.env.PROD ? '; Secure' : ''}`
