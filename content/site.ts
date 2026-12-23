/** Facts that do not change with the language. */

export const SITE_URL = "https://marcodantonio.it";
export const absoluteUrl = (path: string) => new URL(path, SITE_URL).toString();

export const siteProfile = {
  name: "Marco D'Antonio",
  jobTitle: "Software Developer",
  location: "Pescara, Italy",
  focus: "Web development, AI and infrastructure",
  availability: "Open to opportunities",
  email: "me@marcodantonio.it",
};

// Public site key for Cloudflare Turnstile. This is safe to ship to the client.
// The real key works only on the live domains, so development uses the public Cloudflare test key.
export const turnstileSiteKey = process.env.NODE_ENV === "development" ? "1x00000000000000000000BB" : "0x4AAAAAAAHDJccxT4ArHOdv";

export const socialLinks = [
  { href: "https://linkedin.com/in/marcodantonio00", label: "LinkedIn" },
  { href: "https://github.com/marcodantonio", label: "GitHub" },
];

/** Tools of each project, in the order of the dictionaries. */
export const projectTags = [
  ["Python", "Hermes", "MCP", "SIP", "Docker"],
  ["Python", "Blender", "YOLO", "Angular", "Ionic", "Swift"],
  ["Proxmox", "LXC", "ZFS", "VLAN", "Traefik", "Pocket ID"],
  ["Python", "Machine Learning"],
  ["Java", "REST", "MySQL", "OpenAPI"],
] as const;

/** Names of the skills, in the order of the drawing. The titles of the categories are in the dictionaries. */
export const skillGroups = [
  {
    category: "Development & Engineering",
    skills: [
      "Java",
      "Python",
      "Swift for iOS & visionOS",
      "PHP",
      "HTML5, CSS, JavaScript",
      "Angular",
      "Ionic",
      "OpenAPI",
      "Agile Methodologies",
      "Design Patterns",
      "Responsive Design",
      "Object-Oriented Programming",
      "REST APIs",
    ],
  },
  {
    category: "Infrastructure",
    skills: [
      "MySQL",
      "Redis",
      "Git",
      "GitHub",
      "Docker",
      "Linux",
      "Nginx",
      "CI/CD Pipelines",
      "Proxmox",
      "ZFS",
      "VLANs",
      "VPNs",
      "Routing",
    ],
  },
  {
    category: "Advanced Programming",
    skills: [
      "Blender",
      "Unity",
      "TensorFlow",
      "PyTorch",
      "YOLO",
      "Object Detection",
      "Machine Learning",
      "Computer Vision",
      "Generative AI",
      "HoloLens Development",
      "Apple Vision Pro prototyping",
    ],
  },
  {
    category: "Algorithms & Data Structures",
    skills: [
      "Data Structures",
      "Algorithms",
      "Operational Research",
      "Combinatorial Optimization",
    ],
  },
  {
    category: "Cybersecurity",
    skills: [
      "Network Security",
      "Cryptography",
      "SSL/TLS",
      "Firewalls",
      "SSH Tunneling",
    ],
  },
] as const;
