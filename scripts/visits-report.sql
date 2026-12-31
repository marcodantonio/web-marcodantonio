SELECT date(at / 1000, 'unixepoch') AS day, count(DISTINCT visitor) AS visitors, count(DISTINCT visit) AS visits FROM visit_events WHERE at > (unixepoch() - 2592000) * 1000 GROUP BY day ORDER BY day DESC;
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
  END AS came_from, country, device, language, count(DISTINCT visit) AS visits
FROM (
  SELECT lower(trim(source)) AS label,
    CASE WHEN country IN ('', 'T1') OR (instr(country, char(0)) = 0 AND country GLOB '[A-Z][A-Z]')
      THEN country ELSE 'other' END AS country,
    CASE WHEN device IN ('desktop', 'phone', 'tablet') THEN device ELSE 'other' END AS device,
    CASE WHEN language IN ('it', 'en') THEN language ELSE 'other' END AS language, visit
  FROM visit_events WHERE at > (unixepoch() - 2592000) * 1000 AND kind = 'open'
)
GROUP BY came_from, country, device, language ORDER BY visits DESC LIMIT 20;
SELECT CASE WHEN instr(name, char(0)) = 0 AND label IN (/* views */
      'home', 'about', 'skills', 'projects', 'path', 'ask',
      'contact', 'projects: AI agents', 'projects: Vision', 'projects: Infrastructure', 'projects: Recommendations', 'projects: Rooms',
      '/it', '/en', '/it/privacy', '/en/privacy', '/it/explore', '/en/explore',
      '/it/404', '/en/404'
    ) THEN label ELSE 'other' END AS seen,
 count(DISTINCT visit) AS visits, sum(seconds) / count(DISTINCT visit) AS seconds_each
 FROM (SELECT name, visit, seconds, substr(name, 1, min(instr(name || '?', '?'), instr(name || '#', '#')) - 1) AS label FROM visit_events WHERE at > (unixepoch() - 2592000) * 1000 AND kind = 'view')
 GROUP BY seen ORDER BY visits DESC, seconds_each DESC;
SELECT CASE
    WHEN instr(name, char(0)) > 0 THEN 'other'
    WHEN lower(substr(name, 1, 7)) = 'mailto:' THEN 'mailto'
    WHEN lower(substr(name, 1, 5)) = 'blob:' THEN 'blob'
    WHEN name IN (/* clickTargets */
      '/it', '/en', '/it/privacy', '/en/privacy', '/it/explore', '/en/explore',
      '/cv/it', '/cv/en', 'https://linkedin.com/in/marcodantonio00', 'https://github.com/marcodantonio', 'mailto', 'blob',
      'play', '3D scene', 'Send message', 'Send the question', 'Tell me about Marco', 'What are his skills?',
      'Recent projects?', 'Is he available?', 'About', 'Skills', 'Projects', 'Timeline',
      'Ask', 'Contact', 'Skip to content', 'Sections', 'Open the menu', 'Close the menu',
      'Language', 'Theme', '#content', '/#content', '/it#content', '/en#content',
      '#home', '/#home', '/it#home', '/en#home', '#about', '/#about',
      '/it#about', '/en#about', '#projects', '/#projects', '/it#projects', '/en#projects',
      '#experience', '/#experience', '/it#experience', '/en#experience', '#skills', '/#skills',
      '/it#skills', '/en#skills', '#ask', '/#ask', '/it#ask', '/en#ask',
      '#contact', '/#contact', '/it#contact', '/en#contact'
    ) THEN name
    WHEN target IN (/* clickTargets */
      '/it', '/en', '/it/privacy', '/en/privacy', '/it/explore', '/en/explore',
      '/cv/it', '/cv/en', 'https://linkedin.com/in/marcodantonio00', 'https://github.com/marcodantonio', 'mailto', 'blob',
      'play', '3D scene', 'Send message', 'Send the question', 'Tell me about Marco', 'What are his skills?',
      'Recent projects?', 'Is he available?', 'About', 'Skills', 'Projects', 'Timeline',
      'Ask', 'Contact', 'Skip to content', 'Sections', 'Open the menu', 'Close the menu',
      'Language', 'Theme', '#content', '/#content', '/it#content', '/en#content',
      '#home', '/#home', '/it#home', '/en#home', '#about', '/#about',
      '/it#about', '/en#about', '#projects', '/#projects', '/it#projects', '/en#projects',
      '#experience', '/#experience', '/it#experience', '/en#experience', '#skills', '/#skills',
      '/it#skills', '/en#skills', '#ask', '/#ask', '/it#ask', '/en#ask',
      '#contact', '/#contact', '/it#contact', '/en#contact'
    ) THEN target ELSE 'other' END AS clicked,
    CASE WHEN instr(place, char(0)) > 0 THEN 'other'
      WHEN place = '' THEN '' WHEN place IN (/* places */
      'home', 'about', 'skills', 'projects', 'path', 'ask',
      'contact', 'projects: AI agents', 'projects: Vision', 'projects: Infrastructure', 'projects: Recommendations', 'projects: Rooms'
    ) THEN place ELSE 'other' END AS place,
    count(*) AS clicks, count(DISTINCT visit) AS visits
    FROM (SELECT name, place, visit, substr(name, 1, min(instr(name || '?', '?'), instr(name || '#', '#')) - 1) AS target, CASE WHEN substr(place, 1, 1) = '/' THEN substr(place, 1, min(instr(place || '?', '?'), instr(place || '#', '#')) - 1) ELSE place END AS location
    FROM visit_events WHERE at > (unixepoch() - 2592000) * 1000 AND kind = 'click')
    GROUP BY 1, 2 ORDER BY clicks DESC LIMIT 30;
