/** Restrict both browser runners to loopback, including redirects to literal IP addresses. */
export const localChrome = {
  args: [
    '--proxy-server=http://blocked.invalid:80',
    '--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1, EXCLUDE localhost',
    '--force-webrtc-ip-handling-policy=disable_non_proxied_udp',
  ],
}
