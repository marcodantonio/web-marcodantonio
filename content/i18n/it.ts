import type { Copy } from "./index.ts";

export const it: Copy = {
  nav: {
    about: "Chi sono",
    skills: "Competenze",
    projects: "Progetti",
    experience: "Percorso",
    ask: "Chiedi",
    contact: "Contatti",
  },
  hero: {
    roles: ["Software Developer", "AI e computer vision", "infrastrutture", "prototipi di prodotto"],
    ctaWork: "Lavoriamo insieme",
    ctaCV: "Scarica il CV",
  },
  about: {
    title: "Chi sono",
    bio: [
      "Sono Marco, un <strong>Software Developer</strong> con esperienza in sistemi web, intelligenza artificiale e infrastrutture.",
      "In Netsons sviluppo servizi web, li integro con l'infrastruttura e automatizzo i rilasci con CI/CD e container.",
      "Mi sono laureato in Informatica all'Università degli Studi dell'Aquila, con una tesi su computer vision e mixed reality con Apple Vision Pro. Ora studio Ingegneria Informatica al Politecnico di Torino.",
    ],
  },
  skills: {
    title: "Stack tecnico",
    categories: {
      "Development & Engineering": "Sviluppo e progettazione software",
      Infrastructure: "Infrastruttura",
      "Advanced Programming": "AI, computer vision e 3D",
      "Algorithms & Data Structures": "Algoritmi e strutture dati",
      Cybersecurity: "Cybersecurity",
    },
  },
  projects: {
    title: "Progetti",
    role: "Ruolo",
    output: "Risultato",
    items: [
      {
        title: "Assistente AI personale",
        short: "Agenti AI",
        description: "Estensioni Python per Hermes: agenti specializzati, memoria e attività automatiche. Risponde anche al telefono.",
        role: "Agenti, connettori MCP, voce in tempo reale e telefonia SIP.",
        output: "Richieste e risultati che non si perdono, con un controllo prima delle azioni.",
      },
      {
        title: "Computer vision per Aptar",
        short: "Visione",
        description: "Un proof of concept per il marketing che riconosce i prodotti, online e offline.",
        role: "Dataset sintetici con Python e Blender, addestramento di YOLO, app per web, mobile e Apple Vision Pro.",
        output: "Una sola demo su tre piattaforme.",
      },
      {
        title: "Infrastruttura self-hosted",
        short: "Infrastruttura",
        description: "La mia rete di casa ospita servizi veri: macchine virtuali, container, storage e domotica.",
        role: "Proxmox, ZFS, reti VLAN, accessi con Traefik e Pocket ID.",
        output: "Servizi privati con un accesso unico e automazioni Home Assistant.",
      },
      {
        title: "Raccomandazioni e rete neurale",
        short: "Raccomandazioni",
        description: "Un sistema Python che unisce preferenze fisse e del momento, più una piccola rete neurale scritta da zero.",
        role: "Modello di ranking, preferenze e rete neurale.",
        output: "Suggerimenti che cambiano con i gusti.",
      },
      {
        title: "Piattaforma per aule universitarie",
        short: "Aule",
        description: "Prenotazione di aule ed eventi ricorrenti per l'università, con API documentate.",
        role: "Backend REST in Java, database MySQL e specifica OpenAPI.",
        output: "Aule, eventi e prenotazioni in un solo posto.",
      },
    ],
  },
  path: {
    title: "Percorso",
    items: {
      bsc: { when: "Fino a marzo 2025", title: "Laurea triennale in Informatica", where: "Università degli Studi dell'Aquila, 100/110", text: "AI e machine learning, ingegneria del web e sviluppo web avanzato." },
      aptar: { when: "2023-2024", title: "Tirocinio in Aptar", where: "Chieti", text: "Proof of concept con Unity, Python, Blender, Angular/Ionic e Swift: creazione più veloce dei dataset, modello YOLO e app per web, mobile e Apple Vision Pro, online e offline." },
      thesis: { when: "Marzo 2025", title: "Tesi su Apple Vision Pro", where: "Computer vision e mixed reality", text: "Prototipazione di prodotti con Apple Vision Pro." },
      netsons: { when: "Da gennaio 2025", title: "Software Developer", where: "Netsons", text: "Servizi web in PHP e JavaScript, integrati con l'infrastruttura insieme al reparto sistemi. Rilasci automatici con CI/CD e Docker." },
      msc: { when: "Da settembre 2026", title: "Magistrale in Ingegneria Informatica", where: "Politecnico di Torino", text: "Infrastrutture di calcolo e di rete: cloud, sistemi distribuiti e reti aziendali." },
    },
  },
  stage: { word: "CIAO", thanks: "GRAZIE" },
  controls: {
    skip: "Vai al contenuto",
    sections: "Sezioni",
    menu: "Apri il menu",
    close: "Chiudi il menu",
    language: "Lingua",
    theme: "Tema",
    themes: { auto: "Auto", light: "Chiaro", dark: "Scuro" },
  },
  detector: { link: "link", button: "pulsante", field: "campo", skill: "competenza", crate: "cassa", spray: "spray", pump: "dispenser", jar: "vasetto", tube: "tubetto", drone: "drone", parrot: "pappagallo" },
  ask: {
    title: "Chiedi",
    sub: "Marco.AI risponde a domande su esperienza, competenze, progetti e disponibilità.",
    placeholder: "Fai una domanda...",
    chips: ["Raccontami di Marco", "Quali competenze ha?", "Quali progetti ha fatto?", "È disponibile?"],
    send: "Invia la domanda",
  },
  coins: { goal: "Con 5 monete diventa tutto d'oro", done: "Tutto d'oro!" },
  taste: {
    title: "Cosa ti piace?",
    note: "Esempio illustrativo: i pesi sono inventati, il riordino è reale.",
    tags: ["Musica", "Viaggi", "Cucina", "Sport"],
    items: ["Concerto all'aperto", "Weekend a Lisbona", "Corso di pasta fresca", "Trekking in Abruzzo", "Festival di street food"],
  },
  contact: {
    title: "Hai un progetto",
    titleEm: "interessante?",
    sub: "Sono aperto a collaborazioni su software, AI e infrastrutture. Se hai un'idea, parliamone.",
    email: "Email",
    message: "Messaggio",
    send: "Invia messaggio",
    sending: "Invio...",
    sent: "Messaggio inviato ✓",
  },
  errors: {
    security: "Verifica di sicurezza fallita. Riprova.",
    limit: "Troppe richieste. Aspetta qualche minuto e riprova.",
    invalid: "Controlla i dati inseriti e riprova.",
    failed: "Qualcosa è andato storto. Riprova.",
    offline: "Errore di connessione. Riprova.",
  },
  missing: { title: "Pagina non trovata", sub: "Questa pagina non esiste o è stata spostata.", home: "Torna alla home" },
  crash: { title: "Qualcosa si è rotto", sub: "La pagina ha avuto un problema. Riprova.", retry: "Riprova" },
  consent: {
    title: "Posso contare i clic?",
    text: "Con il tuo sì, un cookie mi aiuta a capire quali sezioni guardi e quali pulsanti usi. Niente pubblicità.",
    yes: "Accetta",
    no: "Rifiuta",
    now: { yes: "Ora le statistiche sono attive.", no: "Ora le statistiche sono spente." },
    settings: "Cookie",
  },
  privacy: {
    title: "Privacy e cookie",
    sub: "Il sito funziona allo stesso modo anche se rifiuti le statistiche. Qui trovi cosa salvo, perché e per quanto.",
    link: "Privacy",
    parts: [
      { title: "Chi gestisce i dati", lines: ["Marco D'Antonio, titolare di questo sito. Per ogni domanda scrivi a me@marcodantonio.it."] },
      {
        title: "Sempre, per far funzionare il sito",
        lines: [
          "Il cookie lang ricorda la lingua per un anno. Il cookie consent ricorda la tua scelta per 6 mesi. Il browser salva il tema.",
          "Cloudflare ospita il sito e, quando usi un modulo, controlla che tu non sia un robot. Per questo può usare il cookie tecnico cf_clearance. Contro gli abusi, il server tiene in memoria il tuo indirizzo IP per pochi minuti.",
        ],
      },
      {
        title: "Sempre: il contatore di Cloudflare",
        lines: ["Cloudflare Web Analytics conta le visite e misura la velocità delle pagine, anche se rifiuti le mie statistiche. Non usa cookie. Cloudflare dichiara di non raccogliere dati personali."],
      },
      {
        title: "Solo con il tuo sì: statistiche",
        lines: [
          "Salvo le pagine e le sezioni che vedi, per quanti secondi, i pulsanti che premi, la lingua, il tema, il tipo di dispositivo, il paese e il sito da cui arrivi. Mi serve per migliorare il sito.",
          "Il cookie visitor contiene un codice casuale e dura 6 mesi. Il cookie visit unisce i clic della stessa visita e dura 30 minuti. Nelle statistiche non salvo nome, indirizzo IP o testo che scrivi.",
          "I dati restano nel database del sito su Cloudflare per 12 mesi, poi si cancellano. Non li vendo e non li uso per la pubblicità.",
        ],
      },
      {
        title: "Messaggi e chat",
        lines: [
          "Il messaggio e l'email del modulo mi arrivano con il servizio Resend. Li uso solo per risponderti.",
          "Un modello AI su Cloudflare legge le domande della chat e risponde. Il sito non le salva.",
        ],
      },
      {
        title: "Cambiare idea e i tuoi diritti",
        lines: [
          "Apri Cookie in fondo a ogni pagina. Se rifiuti, cancello subito le statistiche legate al tuo codice.",
          "Puoi anche chiedermi per email di vedere, correggere o cancellare i tuoi dati, e fare reclamo al Garante per la protezione dei dati personali.",
        ],
      },
    ],
  },
};
