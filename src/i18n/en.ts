import type { Copy } from './index.ts'

/** English description and alternative text for the home page preview. */
export const homeSeo = {
  description:
    "Portfolio of Marco D'Antonio, software developer: web development, AI, computer vision and infrastructure. Projects, timeline and contact.",
  imageText: "Marco D'Antonio, software developer. Portfolio with 3D shapes made of blocks.",
}

/** English page copy and source for the assistant's project descriptions. */
export const en: Copy = {
  nav: {
    about: 'About',
    skills: 'Skills',
    projects: 'Projects',
    experience: 'Timeline',
    ask: 'Ask',
    contact: 'Contact',
  },
  hero: {
    roles: ['Software Developer', 'AI and computer vision', 'infrastructure', 'product prototyping'],
    ctaWork: "Let's work together",
    ctaCV: 'Download CV',
  },
  about: {
    title: 'About me',
    bio: [
      "I'm Marco, a <strong>Software Developer</strong> with experience in web systems, artificial intelligence and infrastructure.",
      'At Netsons I build web services, integrate them with the infrastructure and automate releases with CI/CD and containers.',
      "I have a degree in Computer Science from the University of L'Aquila, with a thesis on computer vision and mixed reality with Apple Vision Pro. I now study Computer Engineering at the Polytechnic University of Turin.",
    ],
  },
  skills: {
    title: 'Skills',
    categories: {
      'Development & Engineering': 'Software development and design',
      Infrastructure: 'Infrastructure',
      'Advanced Programming': 'AI, computer vision and 3D',
      'Algorithms & Data Structures': 'Algorithms and data structures',
      Cybersecurity: 'Cybersecurity',
    },
  },
  projects: {
    title: 'Projects',
    role: 'Role',
    output: 'Outcome',
    items: [
      {
        title: 'Personal AI assistant',
        short: 'AI agents',
        description:
          'Python extensions for Hermes: specialist agents, memory and automatic tasks. It also answers the phone.',
        role: 'Agents, MCP connectors, real-time voice and SIP telephony.',
        output: 'Requests and results that do not get lost, with a check before each action.',
      },
      {
        title: 'Computer vision for Aptar',
        short: 'Vision',
        description: 'A proof of concept for marketing that recognizes products, online and offline.',
        role: 'Synthetic datasets with Python and Blender, YOLO training, web, mobile and Apple Vision Pro apps.',
        output: 'One demo on three platforms.',
      },
      {
        title: 'Self-hosted infrastructure',
        short: 'Infrastructure',
        description: 'My home network runs real services: virtual machines, containers, storage and home automation.',
        role: 'Proxmox, ZFS, VLAN networks, access through Traefik and Pocket ID.',
        output: 'Private services with one login and Home Assistant automations.',
      },
      {
        title: 'Recommendations and neural network',
        short: 'Recommendations',
        description:
          'A Python system that combines fixed and current preferences, plus a small neural network written from scratch.',
        role: 'Ranking model, preferences and neural network.',
        output: 'Suggestions that change with taste.',
      },
      {
        title: 'University rooms platform',
        short: 'Rooms',
        description: 'Booking for rooms and recurring events for the university, with documented APIs.',
        role: 'REST backend in Java, MySQL database and OpenAPI specification.',
        output: 'Rooms, events and bookings in one place.',
      },
    ],
  },
  path: {
    title: 'Timeline',
    items: {
      bsc: {
        when: 'Until March 2025',
        title: 'BSc in Computer Science',
        where: "University of L'Aquila, 100/110",
        text: 'AI and machine learning, web engineering and advanced web development.',
      },
      aptar: {
        when: '2023-2024',
        title: 'Aptar internship',
        where: 'Chieti, Italy',
        text: 'Proof of concept with Unity, Python, Blender, Angular/Ionic and Swift: faster datasets, a YOLO model, and apps for web, mobile and Apple Vision Pro, online and offline.',
      },
      thesis: {
        when: 'March 2025',
        title: 'Thesis on Apple Vision Pro',
        where: 'Computer vision and mixed reality',
        text: 'Product prototyping with Apple Vision Pro.',
      },
      netsons: {
        when: 'Since January 2025',
        title: 'Software Developer',
        where: 'Netsons',
        text: 'Web services in PHP and JavaScript, integrated with the infrastructure together with the systems team. Automatic releases with CI/CD and Docker.',
      },
      msc: {
        when: 'Since September 2026',
        title: 'MSc in Computer Engineering',
        where: 'Polytechnic University of Turin',
        text: 'Computing and network infrastructures: cloud, distributed systems and enterprise networks.',
      },
    },
  },
  stage: { word: 'HELLO', thanks: 'THANKS' },
  controls: {
    skip: 'Skip to content',
    sections: 'Sections',
    menu: 'Open the menu',
    close: 'Close the menu',
    language: 'Language',
    theme: 'Theme',
    themes: { auto: 'Auto', light: 'Light', dark: 'Dark' },
  },
  detector: {
    link: 'link',
    button: 'button',
    field: 'field',
    skill: 'skill',
    crate: 'crate',
    spray: 'spray',
    pump: 'dispenser',
    jar: 'jar',
    tube: 'tube',
    drone: 'drone',
    parrot: 'parrot',
  },
  ask: {
    title: 'Ask',
    sub: 'Marco.AI answers questions about experience, skills, projects and availability.',
    placeholder: 'Ask a question...',
    chips: ['Tell me about Marco', 'What are his skills?', 'Recent projects?', 'Is he available?'],
    send: 'Send the question',
  },
  coins: { goal: '5 coins turn everything to gold', done: 'Everything is gold!' },
  taste: {
    title: 'What do you like?',
    note: 'Illustrative example: the weights are made up, the reordering is real.',
    tags: ['Music', 'Travel', 'Food', 'Sport'],
    items: ['Open-air concert', 'Weekend in Lisbon', 'Fresh pasta class', 'Hiking in Abruzzo', 'Street food festival'],
  },
  contact: {
    title: 'Got an interesting',
    titleEm: 'project?',
    sub: "I'm open to collaborations on software, AI and infrastructure. If you have an idea, let's talk.",
    email: 'Email',
    message: 'Message',
    send: 'Send message',
    sending: 'Sending...',
    sent: 'Message sent ✓',
  },
  errors: {
    security: 'Security check failed. Please try again.',
    limit: 'Too many requests. Please wait a few minutes and try again.',
    invalid: 'Please check what you entered and try again.',
    failed: 'Something went wrong. Please try again.',
    offline: 'Connection error. Please try again.',
  },
  explore: {
    enter: 'Down to the island',
    tug: 'Keep pulling',
    up: 'Back to the site',
    title: 'Explore',
    sub: 'An archipelago of blocks with my world inside. Choose where to go.',
    loading: 'Building the islands...',
    off: 'Your browser does not show 3D. Choose a place and read.',
    picture: 'The map: islands of blocks in the sea, joined by bridges, with a volcano in the middle.',
    list: 'Places',
    map: 'Map',
    enlarge: 'Open the map',
    read: 'Read',
    here: 'You are here',
    more: 'Read more',
    close: 'Close',
    coins: 'Golden blocks',
    help: {
      title: 'Help',
      keys: [
        ['WASD', 'walk or drive'],
        ['Shift', 'run'],
        ['Arrows', 'turn the camera'],
        ['Space', 'jump'],
        ['E', 'use what is near you'],
        ['I', 'read the card of the place'],
        ['M', 'open the map'],
        ['P', 'take a photo'],
        ['1 - 9', 'quick trip'],
        ['Esc', 'close'],
      ],
      touch:
        'By touch: use the stick to move, push it to the edge to run. Drag to turn the camera, pinch to zoom, tap a point to go there.',
      goals: 'Find the 50 golden blocks: with all of them, you turn to gold too.',
    },
    actions: {
      boat: 'Get in the boat',
      car: 'Get in the Tesla',
      dock: 'Go ashore',
      leave: 'Get out',
      fire: 'Climb in the cannon',
      dance: 'Start to dance',
    },
    hints: {
      keys: 'WASD to move, Shift to run, arrows for the camera',
      touch: 'Use the stick to move, or tap a point',
      boat: 'The track is in the east. To land, go slowly to an island',
      car: 'Drive over the checkered line to start the race',
    },
    race: { lap: 'Lap', best: 'Best', go: 'Go!', title: 'Finish!' },
    dance: {
      round: 'Round',
      ready: 'Ready...',
      stand: 'Stand on',
      well: 'Well done!',
      title: 'Off the beat!',
      tints: { pink: 'pink', yellow: 'yellow', blue: 'blue', white: 'white' },
    },
    missions: {
      title: 'Missions',
      intro: 'Five small missions, one for each project. Follow the yellow light.',
      stop: 'Leave the mission',
      again: 'Play again',
      done: 'Done',
      end: 'Mission complete!',
      more: 'See the project',
      items: {
        agents: {
          name: 'A call for the agent',
          steps: [
            'The phone rings near the home studio: answer it',
            'The request is for the lighthouse: take it there',
            'The result is ready: bring it back to the harbor',
          ],
        },
        vision: {
          name: 'Teach it to see',
          steps: [
            'Find the first product for the dataset, on the road to the home studio',
            'The second one is near the stage',
            'Now test the model at the foot of the volcano',
          ],
        },
        network: {
          name: 'Bring the network back',
          steps: [
            'The first server is down: it is near the lab',
            'Now the second one, on the other side of the volcano',
            'Only the link to the observatory is missing',
          ],
        },
        taste: {
          name: 'Guess the taste',
          steps: [
            'Take the boat: the first tip is at sea, south of the harbor',
            'Did you like the sea? Then I suggest the dance',
            'Movement and heat: the last tip is near the volcano',
          ],
        },
        rooms: {
          name: 'Find a free room',
          steps: [
            'Start at the observatory: that room is taken',
            'Try near the stepped hill: taken too',
            'There is a free one at the harbor: book it',
          ],
        },
      },
    },
    photo: {
      title: 'Photo',
      hint: 'Drag to turn, wheel or two fingers to zoom',
      take: 'Take it',
      leave: 'Leave',
      ready: 'Your photo',
      save: 'Download',
      share: 'Share',
      again: 'One more',
      picture: 'The photo of the map that you just took',
    },
    sound: 'Sounds',
    crowd: 'On the map',
    scores: {
      race: 'Best races',
      dance: 'Best dancers',
      rounds: 'rounds',
      empty: 'Nobody yet. First place is free.',
      off: 'The list does not answer. Try again later.',
      name: 'Your three letters',
      save: 'Save',
      saved: 'Saved in the list.',
      refused: 'Not saved. Try other letters, or try later.',
      again: 'Try again',
    },
    places: {
      welcome: {
        name: 'Harbor',
        spot: 'The arrival harbor',
        text: 'Welcome. The bridges start here, and a boat waits at the pier: you can drive it.',
      },
      about: {
        name: 'About',
        spot: 'The home studio',
        text: "I'm Marco, a Software Developer with experience in web systems, artificial intelligence and infrastructure.",
      },
      projects: {
        name: 'Projects',
        spot: 'The flying island',
        text: 'Five lights in front of the workshop, one for each project. On foot, only the cannon takes you here.',
      },
      path: { name: 'Experience', spot: 'The hill of steps', text: 'Each step is a stage of my work.' },
      education: { name: 'Education', spot: 'The observatory', text: 'Books, a telescope and studies that go on.' },
      skills: { name: 'Skills', spot: 'The laboratory', text: 'The tools that I use, by area.' },
      tesla: {
        name: 'Tesla',
        spot: 'The race track and garage',
        text: 'Tesla, modding and customization: a personal passion. My car is a 2021 Model 3. Get in and race two laps against the clock.',
      },
      dance: {
        name: 'Dance',
        spot: 'The stage',
        text: 'Standard ballroom and competitive dance: I do both as an athlete and as a teacher. Step on the floor and stay on the right color.',
      },
      contact: {
        name: 'Contact',
        spot: 'The lighthouse',
        text: "I'm open to collaborations on software, AI and infrastructure. If you have an idea, let's talk.",
      },
    },
  },
  missing: { title: 'Page not found', sub: 'This page does not exist or has moved.', home: 'Back to home' },
  crash: { title: 'Something broke', sub: 'This page had a problem. Please try again.', retry: 'Try again' },
  consent: {
    title: 'May I count the clicks?',
    text: 'If you agree, a cookie helps me see which sections you view and which buttons you use. No advertising.',
    yes: 'Accept',
    no: 'Decline',
    now: { yes: 'Statistics are on now.', no: 'Statistics are off now.' },
    settings: 'Cookies',
  },
  privacy: {
    title: 'Privacy and cookies',
    sub: 'The site works the same if you decline statistics. This page says what I save, why and for how long.',
    link: 'Privacy',
    parts: [
      {
        title: 'Who controls the data',
        lines: ["Marco D'Antonio, owner of this site. For any question, write to me@marcodantonio.it."],
      },
      {
        title: 'Always, to make the site work',
        lines: [
          'The cookie lang keeps the language for one year. The cookie consent keeps your choice for 6 months. The browser saves the theme.',
          'Cloudflare hosts the site and, when you use a form, checks that you are not a robot. For this it can use the technical cookie cf_clearance. Against abuse, the server keeps your IP address in memory for a few minutes.',
        ],
      },
      {
        title: 'Always: the Cloudflare counter',
        lines: [
          'Cloudflare Web Analytics counts visits and measures the speed of the pages, also if you decline my statistics. It uses no cookies. Cloudflare states that it collects no personal data.',
        ],
      },
      {
        title: 'Only if you agree: statistics',
        lines: [
          'I save the pages and sections that you see, for how many seconds, the buttons that you press, the language, the theme, the type of device, the country and the site that you come from. It helps me improve the site.',
          'The cookie visitor holds a random code and lasts 6 months. The cookie visit joins the clicks of one visit and lasts 30 minutes. The statistics hold no name, no IP address and no text that you type.',
          'The data stays in the database of the site on Cloudflare for 12 months, then it is deleted. I do not sell it or use it for advertising.',
        ],
      },
      {
        title: 'Messages and chat',
        lines: [
          'The message and the email of the form reach me through the service Resend. I use them only to answer you.',
          'An AI model on Cloudflare reads the questions of the chat and answers. The site does not save them.',
        ],
      },
      {
        title: 'The game on the Explore page',
        lines: [
          'If you save a result in the list, I keep the three letters that you choose, the result and the date. Everybody can see them. They stay while they are in the best 100.',
          'The golden blocks that you found, the missions, your best race, your three letters and your choice for the sounds stay only in your browser.',
          'While you are on the map, the other visitors see a small person at the point where you are. The server passes your position to them with a random code, without a name, and does not save it. The photos stay on your device.',
        ],
      },
      {
        title: 'Changing your mind, and your rights',
        lines: [
          'Open Cookies at the bottom of any page, or in the help of the map. If you decline, I delete the statistics of your code at once.',
          'You can also ask me by email to see, correct or delete your data, and complain to the data protection authority of your country.',
        ],
      },
    ],
  },
}
