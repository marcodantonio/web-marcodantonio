import type { Copy } from "./index.ts";

export const en: Copy = {
  nav: {
    about: "About",
    skills: "Skills",
    projects: "Projects",
    experience: "Timeline",
    ask: "Ask",
    contact: "Contact",
  },
  hero: {
    roles: ["Software Developer", "AI and computer vision", "infrastructure", "product prototyping"],
    ctaWork: "Let's work together",
    ctaCV: "Download CV",
  },
  about: {
    title: "About me",
    bio: [
      "I'm Marco, a <strong>Software Developer</strong> with experience in web systems, artificial intelligence and infrastructure.",
      "At Netsons I build web services, integrate them with the infrastructure and automate releases with CI/CD and containers.",
      "I have a degree in Computer Science from the University of L'Aquila, with a thesis on computer vision and mixed reality with Apple Vision Pro. I now study Computer Engineering at the Polytechnic University of Turin.",
    ],
  },
  skills: {
    title: "Skills",
    categories: {
      "Development & Engineering": "Software development and design",
      Infrastructure: "Infrastructure",
      "Advanced Programming": "AI, computer vision and 3D",
      "Algorithms & Data Structures": "Algorithms and data structures",
      Cybersecurity: "Cybersecurity",
    },
  },
  projects: {
    title: "Projects",
    role: "Role",
    output: "Outcome",
    items: [
      {
        title: "Personal AI assistant",
        short: "AI agents",
        description: "Python extensions for Hermes: specialist agents, memory and automatic tasks. It also answers the phone.",
        role: "Agents, MCP connectors, real-time voice and SIP telephony.",
        output: "Requests and results that do not get lost, with a check before each action.",
      },
      {
        title: "Computer vision for Aptar",
        short: "Vision",
        description: "A proof of concept for marketing that recognizes products, online and offline.",
        role: "Synthetic datasets with Python and Blender, YOLO training, web, mobile and Apple Vision Pro apps.",
        output: "One demo on three platforms.",
      },
      {
        title: "Self-hosted infrastructure",
        short: "Infrastructure",
        description: "My home network runs real services: virtual machines, containers, storage and home automation.",
        role: "Proxmox, ZFS, VLAN networks, access through Traefik and Pocket ID.",
        output: "Private services with one login and Home Assistant automations.",
      },
      {
        title: "Recommendations and neural network",
        short: "Recommendations",
        description: "A Python system that combines fixed and current preferences, plus a small neural network written from scratch.",
        role: "Ranking model, preferences and neural network.",
        output: "Suggestions that change with taste.",
      },
      {
        title: "University rooms platform",
        short: "Rooms",
        description: "Booking for rooms and recurring events for the university, with documented APIs.",
        role: "REST backend in Java, MySQL database and OpenAPI specification.",
        output: "Rooms, events and bookings in one place.",
      },
    ],
  },
  path: {
    title: "Timeline",
    items: {
      bsc: { when: "Until March 2025", title: "BSc in Computer Science", where: "University of L'Aquila, 100/110", text: "AI and machine learning, web engineering and advanced web development." },
      aptar: { when: "2023-2024", title: "Aptar internship", where: "Chieti, Italy", text: "Proof of concept with Unity, Python, Blender, Angular/Ionic and Swift: faster datasets, a YOLO model, and apps for web, mobile and Apple Vision Pro, online and offline." },
      thesis: { when: "March 2025", title: "Thesis on Apple Vision Pro", where: "Computer vision and mixed reality", text: "Product prototyping with Apple Vision Pro." },
      netsons: { when: "Since January 2025", title: "Software Developer", where: "Netsons", text: "Web services in PHP and JavaScript, integrated with the infrastructure together with the systems team. Automatic releases with CI/CD and Docker." },
      msc: { when: "Since September 2026", title: "MSc in Computer Engineering", where: "Polytechnic University of Turin", text: "Computing and network infrastructures: cloud, distributed systems and enterprise networks." },
    },
  },
  stage: { word: "HELLO", thanks: "THANKS" },
  controls: {
    skip: "Skip to content",
    sections: "Sections",
    menu: "Open the menu",
    close: "Close the menu",
    language: "Language",
    theme: "Theme",
    themes: { auto: "Auto", light: "Light", dark: "Dark" },
  },
  detector: { link: "link", button: "button", field: "field", skill: "skill", crate: "crate", spray: "spray", pump: "dispenser", jar: "jar", tube: "tube", drone: "drone", parrot: "parrot" },
  ask: {
    title: "Ask",
    sub: "Marco.AI answers questions about experience, skills, projects and availability.",
    placeholder: "Ask a question...",
    chips: ["Tell me about Marco", "What are his skills?", "Recent projects?", "Is he available?"],
    send: "Send the question",
  },
  coins: { goal: "5 coins turn everything to gold", done: "Everything is gold!" },
  taste: {
    title: "What do you like?",
    note: "Illustrative example: the weights are made up, the reordering is real.",
    tags: ["Music", "Travel", "Food", "Sport"],
    items: ["Open-air concert", "Weekend in Lisbon", "Fresh pasta class", "Hiking in Abruzzo", "Street food festival"],
  },
  contact: {
    title: "Got an interesting",
    titleEm: "project?",
    sub: "I'm open to collaborations on software, AI and infrastructure. If you have an idea, let's talk.",
    email: "Email",
    message: "Message",
    send: "Send message",
    sending: "Sending...",
    sent: "Message sent ✓",
  },
  errors: {
    security: "Security check failed. Please try again.",
    limit: "Too many requests. Please wait a few minutes and try again.",
    invalid: "Please check what you entered and try again.",
    failed: "Something went wrong. Please try again.",
    offline: "Connection error. Please try again.",
  },
  missing: { title: "Page not found", sub: "This page does not exist or has moved.", home: "Back to home" },
  crash: { title: "Something broke", sub: "This page had a problem. Please try again.", retry: "Try again" },
  consent: {
    title: "May I count the clicks?",
    text: "If you agree, a cookie helps me see which sections you view and which buttons you use. No advertising.",
    yes: "Accept",
    no: "Decline",
    now: { yes: "Statistics are on now.", no: "Statistics are off now." },
    settings: "Cookies",
  },
  privacy: {
    title: "Privacy and cookies",
    sub: "The site works the same if you decline statistics. This page says what I save, why and for how long.",
    link: "Privacy",
    parts: [
      { title: "Who controls the data", lines: ["Marco D'Antonio, owner of this site. For any question, write to me@marcodantonio.it."] },
      {
        title: "Always, to make the site work",
        lines: [
          "The cookie lang keeps the language for one year. The cookie consent keeps your choice for 6 months. The browser saves the theme.",
          "Cloudflare hosts the site and, when you use a form, checks that you are not a robot. For this it can use the technical cookie cf_clearance. Against abuse, the server keeps your IP address in memory for a few minutes.",
        ],
      },
      {
        title: "Always: the Cloudflare counter",
        lines: ["Cloudflare Web Analytics counts visits and measures the speed of the pages, also if you decline my statistics. It uses no cookies. Cloudflare states that it collects no personal data."],
      },
      {
        title: "Only if you agree: statistics",
        lines: [
          "I save the pages and sections that you see, for how many seconds, the buttons that you press, the language, the theme, the type of device, the country and the site that you come from. It helps me improve the site.",
          "The cookie visitor holds a random code and lasts 6 months. The cookie visit joins the clicks of one visit and lasts 30 minutes. The statistics hold no name, no IP address and no text that you type.",
          "The data stays in the database of the site on Cloudflare for 12 months, then it is deleted. I do not sell it or use it for advertising.",
        ],
      },
      {
        title: "Messages and chat",
        lines: [
          "The message and the email of the form reach me through the service Resend. I use them only to answer you.",
          "An AI model on Cloudflare reads the questions of the chat and answers. The site does not save them.",
        ],
      },
      {
        title: "Changing your mind, and your rights",
        lines: [
          "Open Cookies at the bottom of any page. If you decline, I delete the statistics of your code at once.",
          "You can also ask me by email to see, correct or delete your data, and complain to the data protection authority of your country.",
        ],
      },
    ],
  },
};
