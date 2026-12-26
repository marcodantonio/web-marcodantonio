SELECT date(at / 1000, 'unixepoch') AS day, count(DISTINCT visitor) AS visitors, count(DISTINCT visit) AS visits FROM events WHERE at > (unixepoch() - 2592000) * 1000 GROUP BY day ORDER BY day DESC;
SELECT CASE
    WHEN label = '' THEN 'direct'
    WHEN instr(label, char(0)) > 0 THEN 'other'
    WHEN label IN (/* fixedSources */
      'direct', 'social/post', 'bing.com', 'www.bing.com', 'duckduckgo.com', 'google.com',
      'www.google.com', 'google.it', 'www.google.it', 'github.com', 'linkedin.com', 'www.linkedin.com',
      'instagram.com', 'www.instagram.com', 'l.instagram.com', 'facebook.com', 'www.facebook.com', 'l.facebook.com',
      'reddit.com', 'www.reddit.com', 't.co', 'x.com', 'youtube.com', 'www.youtube.com',
      'marcodantonio.it', 'marcodantonio.com', 'audio.marcodantonio.com'
    ) THEN label
    WHEN CASE WHEN substr(label, -5) GLOB '[-_]20[0-9][0-9]' THEN substr(label, 1, length(label) - 5)
              ELSE label END IN (/* channels */
      'app', 'blog', 'campaign', 'cv', 'email', 'launch',
      'newsletter', 'portfolio', 'qr', 'referral', 'search', 'social',
      'bing', 'facebook', 'github', 'google', 'instagram', 'linkedin',
      'reddit', 'telegram', 'tiktok', 'twitter', 'whatsapp', 'x',
      'youtube'
    ) THEN label
    ELSE 'other'
  END AS came_from, country, device, lang, count(DISTINCT visit) AS visits
FROM (
  SELECT lower(trim(source)) AS label,
    CASE WHEN country IN ('', 'T1') OR (instr(country, char(0)) = 0 AND country GLOB '[A-Z][A-Z]')
      THEN country ELSE 'other' END AS country,
    CASE WHEN device IN ('desktop', 'phone', 'tablet') THEN device ELSE 'other' END AS device,
    CASE WHEN lang IN ('it', 'en') THEN lang ELSE 'other' END AS lang, visit
  FROM events WHERE at > (unixepoch() - 2592000) * 1000 AND kind = 'open'
)
GROUP BY came_from, country, device, lang ORDER BY visits DESC LIMIT 20;
SELECT CASE
    WHEN label IN (/* pages */
      '/', '/en', '/privacy', '/en/privacy', '/esplora', '/en/explore',
      '/404', '/en/404'
    ) OR label IN (/* places */
      'home', 'about', 'skills', 'projects', 'path', 'ask',
      'contact', 'projects: AI agents', 'projects: Vision', 'projects: Infrastructure', 'projects: Recommendations', 'projects: Rooms'
    ) THEN label
    ELSE 'other'
  END AS seen, count(DISTINCT visit) AS visits, sum(seconds) / count(DISTINCT visit) AS seconds_each
FROM (
  SELECT visit, seconds, CASE WHEN instr(name, char(0)) = 0
    THEN substr(name, 1, min(instr(name || '?', '?'), instr(name || '#', '#')) - 1)
  END AS label
  FROM events WHERE at > (unixepoch() - 2592000) * 1000 AND kind = 'view'
)
GROUP BY seen ORDER BY visits DESC, seconds_each DESC;
SELECT CASE /* Apply visit-click rules before grouping historical rows. */
    WHEN instr(name, char(0)) > 0 THEN 'other'
    WHEN lower(substr(name, 1, 7)) = 'mailto:' THEN 'mailto'
    WHEN lower(substr(name, 1, 5)) = 'blob:' THEN 'blob'
    WHEN target IN ('', '/', '/en') AND substr(name, length(target) + 1) IN (
      '#content', '#home', '#about', '#projects', '#experience', '#skills', '#ask', '#contact'
    ) THEN name
    WHEN target IN (
      '/', '/en', '/privacy', '/en/privacy', '/esplora', '/en/explore', '/cv/it', '/cv/en',
      'https://linkedin.com/in/marcodantonio00', 'https://github.com/marcodantonio'
    ) THEN target
    WHEN name GLOB '*[a-zA-Z]*' AND name NOT GLOB '*[^a-zA-Z0-9 ,.''!()+&?-]*'
      AND instr(name, '?') IN (0, length(name)) THEN name
    ELSE 'other'
  END AS clicked,
  CASE WHEN location = '' OR location IN (/* places */
      'home', 'about', 'skills', 'projects', 'path', 'ask',
      'contact', 'projects: AI agents', 'projects: Vision', 'projects: Infrastructure', 'projects: Recommendations', 'projects: Rooms'
    ) THEN location ELSE 'other' END AS place,
  count(*) AS clicks, count(DISTINCT visit) AS visits
FROM (
  SELECT name, place AS location, visit,
    substr(name, 1, min(instr(name || '?', '?'), instr(name || '#', '#')) - 1) AS target
  FROM events WHERE at > (unixepoch() - 2592000) * 1000 AND kind = 'click'
)
GROUP BY clicked, place ORDER BY clicks DESC LIMIT 30;
