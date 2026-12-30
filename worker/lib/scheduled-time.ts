/** Keep retries anchored to the UTC trigger time, even when execution starts late. */
export function scheduledTime(event: Pick<ScheduledController, 'scheduledTime'>) {
  const time = new Date(event.scheduledTime).getTime()

  return Number.isNaN(time) ? Date.now() : time
}
