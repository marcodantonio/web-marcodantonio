/** Fixed public identity shared by the site, Worker and deployment configuration. */
export const siteName = "Marco D'Antonio"
/** Canonical HTTPS origin for public links. */
export const SITE_URL = 'https://marcodantonio.it'
/** Primary domain for routing and mail. */
const siteHost = new URL(SITE_URL).hostname
/** Only destination allowed for contact submissions. */
export const siteEmail = `me@${siteHost}`
/** Only sender allowed for contact submissions. */
export const contactSender = { name: 'Portfolio Contact', email: `contact@${siteHost}` }
/** Every address of the site. The search engines get `SITE_URL` as the main one. */
export const hosts = [siteHost, `www.${siteHost}`, 'marcodantonio.com', 'www.marcodantonio.com']
