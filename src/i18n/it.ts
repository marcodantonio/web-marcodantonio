import type { Copy } from './index.ts'

/** Italian description and alternative text for the home page preview. */
export const homeSeo = {
  description:
    "Portfolio di Marco D'Antonio, software developer: sviluppo web, AI, computer vision e infrastrutture. Progetti, percorso e contatti.",
  imageText: "Marco D'Antonio, software developer. Portfolio con forme 3D fatte di blocchi.",
}

/** Italian page copy in the same order as the English catalog. */
export const it: Copy = {
  nav: {
    about: 'Chi sono',
    skills: 'Competenze',
    projects: 'Progetti',
    experience: 'Percorso',
    ask: 'Chiedi',
    contact: 'Contatti',
  },
  hero: {
    roles: ['Software Developer', 'AI e computer vision', 'infrastrutture', 'prototipi di prodotto'],
    ctaWork: 'Lavoriamo insieme',
    ctaCV: 'Scarica il CV',
  },
  about: {
    title: 'Chi sono',
    bio: [
      'Sono Marco, un <strong>Software Developer</strong> con esperienza in sistemi web, intelligenza artificiale e infrastrutture.',
      "In Netsons sviluppo servizi web, li integro con l'infrastruttura e automatizzo i rilasci con CI/CD e container.",
      "Mi sono laureato in Informatica all'Università degli Studi dell'Aquila, con una tesi su computer vision e mixed reality con Apple Vision Pro. Ora studio Ingegneria Informatica al Politecnico di Torino.",
    ],
  },
  skills: {
    title: 'Stack tecnico',
    categories: {
      'Development & Engineering': 'Sviluppo e progettazione software',
      Infrastructure: 'Infrastruttura',
      'Advanced Programming': 'AI, computer vision e 3D',
      'Algorithms & Data Structures': 'Algoritmi e strutture dati',
      Cybersecurity: 'Cybersecurity',
    },
  },
  projects: {
    title: 'Progetti',
    role: 'Ruolo',
    output: 'Risultato',
    items: [
      {
        title: 'Assistente AI personale',
        short: 'Agenti AI',
        description:
          'Estensioni Python per Hermes: agenti specializzati, memoria e attività automatiche. Risponde anche al telefono.',
        role: 'Agenti, connettori MCP, voce in tempo reale e telefonia SIP.',
        output: 'Richieste e risultati che non si perdono, con un controllo prima delle azioni.',
      },
      {
        title: 'Computer vision per Aptar',
        short: 'Visione',
        description: 'Un proof of concept per il marketing che riconosce i prodotti, online e offline.',
        role: 'Dataset sintetici con Python e Blender, addestramento di YOLO, app per web, mobile e Apple Vision Pro.',
        output: 'Una sola demo su tre piattaforme.',
      },
      {
        title: 'Infrastruttura self-hosted',
        short: 'Infrastruttura',
        description: 'La mia rete di casa ospita servizi veri: macchine virtuali, container, storage e domotica.',
        role: 'Proxmox, ZFS, reti VLAN, accessi con Traefik e Pocket ID.',
        output: 'Servizi privati con un accesso unico e automazioni Home Assistant.',
      },
      {
        title: 'Raccomandazioni e rete neurale',
        short: 'Raccomandazioni',
        description:
          'Un sistema Python che unisce preferenze fisse e del momento, più una piccola rete neurale scritta da zero.',
        role: 'Modello di ranking, preferenze e rete neurale.',
        output: 'Suggerimenti che cambiano con i gusti.',
      },
      {
        title: 'Piattaforma per aule universitarie',
        short: 'Aule',
        description: "Prenotazione di aule ed eventi ricorrenti per l'università, con API documentate.",
        role: 'Backend REST in Java, database MySQL e specifica OpenAPI.',
        output: 'Aule, eventi e prenotazioni in un solo posto.',
      },
    ],
  },
  path: {
    title: 'Percorso',
    items: {
      bsc: {
        when: 'Fino a marzo 2025',
        title: 'Laurea triennale in Informatica',
        where: "Università degli Studi dell'Aquila, 100/110",
        text: 'AI e machine learning, ingegneria del web e sviluppo web avanzato.',
      },
      aptar: {
        when: '2023-2024',
        title: 'Tirocinio in Aptar',
        where: 'Chieti',
        text: 'Proof of concept con Unity, Python, Blender, Angular/Ionic e Swift: creazione più veloce dei dataset, modello YOLO e app per web, mobile e Apple Vision Pro, online e offline.',
      },
      thesis: {
        when: 'Marzo 2025',
        title: 'Tesi su Apple Vision Pro',
        where: 'Computer vision e mixed reality',
        text: 'Prototipazione di prodotti con Apple Vision Pro.',
      },
      netsons: {
        when: 'Da gennaio 2025',
        title: 'Software Developer',
        where: 'Netsons',
        text: "Servizi web in PHP e JavaScript, integrati con l'infrastruttura insieme al reparto sistemi. Rilasci automatici con CI/CD e Docker.",
      },
      msc: {
        when: 'Da settembre 2026',
        title: 'Magistrale in Ingegneria Informatica',
        where: 'Politecnico di Torino',
        text: 'Infrastrutture di calcolo e di rete: cloud, sistemi distribuiti e reti aziendali.',
      },
    },
  },
  stage: { word: 'CIAO', thanks: 'GRAZIE' },
  controls: {
    skip: 'Vai al contenuto',
    sections: 'Sezioni',
    menu: 'Apri il menu',
    close: 'Chiudi il menu',
    language: 'Lingua',
    theme: 'Tema',
    themes: { auto: 'Auto', light: 'Chiaro', dark: 'Scuro' },
  },
  detector: {
    link: 'link',
    button: 'pulsante',
    field: 'campo',
    skill: 'competenza',
    crate: 'cassa',
    spray: 'spray',
    pump: 'dispenser',
    jar: 'vasetto',
    tube: 'tubetto',
    drone: 'drone',
    parrot: 'pappagallo',
  },
  ask: {
    title: 'Chiedi',
    sub: 'Marco.AI risponde a domande su esperienza, competenze, progetti e disponibilità.',
    placeholder: 'Fai una domanda...',
    chips: ['Raccontami di Marco', 'Quali competenze ha?', 'Quali progetti ha fatto?', 'È disponibile?'],
    send: 'Invia la domanda',
  },
  coins: { goal: "Con 5 monete diventa tutto d'oro", done: "Tutto d'oro!" },
  taste: {
    title: 'Cosa ti piace?',
    note: 'Esempio illustrativo: i pesi sono inventati, il riordino è reale.',
    tags: ['Musica', 'Viaggi', 'Cucina', 'Sport'],
    items: [
      "Concerto all'aperto",
      'Weekend a Lisbona',
      'Corso di pasta fresca',
      'Trekking in Abruzzo',
      'Festival di street food',
    ],
  },
  contact: {
    title: 'Hai un progetto',
    titleEm: 'interessante?',
    sub: "Sono aperto a collaborazioni su software, AI e infrastrutture. Se hai un'idea, parliamone.",
    email: 'Email',
    message: 'Messaggio',
    send: 'Invia messaggio',
    sending: 'Invio...',
    sent: 'Messaggio inviato ✓',
  },
  errors: {
    security: 'Verifica di sicurezza fallita. Riprova.',
    limit: 'Troppe richieste. Aspetta qualche minuto e riprova.',
    invalid: 'Controlla i dati inseriti e riprova.',
    failed: 'Qualcosa è andato storto. Riprova.',
    offline: 'Errore di connessione. Riprova.',
  },
  explore: {
    enter: "Scendi sull'isola",
    tug: 'Continua a tirare',
    up: 'Torna al sito',
    title: 'Esplora',
    sub: 'Un arcipelago di cubetti con dentro il mio mondo. Scegli dove andare.',
    loading: 'Costruisco le isole...',
    off: 'Il tuo browser non mostra il 3D. Scegli un luogo e leggi.',
    picture: 'La mappa: isole di cubetti nel mare, unite da ponti, con un vulcano al centro.',
    list: 'Luoghi',
    map: 'Mappa',
    enlarge: 'Apri la mappa',
    read: 'Leggi',
    here: 'Sei qui',
    more: 'Leggi tutto',
    close: 'Chiudi',
    coins: "Cubetti d'oro",
    help: {
      title: 'Aiuto',
      keys: [
        ['WASD', 'cammina o guida'],
        ['Shift', 'corri'],
        ['Frecce', 'gira la camera'],
        ['Spazio', 'salta'],
        ['E', 'usa quello che hai vicino'],
        ['I', 'leggi la scheda del luogo'],
        ['M', 'apri la mappa'],
        ['P', 'fai una foto'],
        ['1 - 9', 'viaggio rapido'],
        ['Esc', 'chiudi'],
      ],
      touch:
        'Con il dito: leva per muoverti, fino al bordo per correre. Trascina per girare la camera, pizzica per lo zoom, tocca un punto per andarci.',
      goals: "Trova i 50 cubetti d'oro: con tutti diventi d'oro anche tu.",
    },
    actions: {
      boat: 'Sali sulla barca',
      car: 'Sali sulla Tesla',
      dock: 'Approda',
      leave: 'Scendi',
      fire: 'Entra nel cannone',
      dance: 'Inizia a ballare',
    },
    hints: {
      keys: 'WASD per muoverti, Shift per correre, frecce per la camera',
      touch: 'Usa la leva per muoverti, o tocca un punto',
      boat: "A est c'è la pista. Per approdare, vai piano verso un'isola",
      car: 'Passa sulla linea a scacchi per iniziare la gara',
    },
    race: { lap: 'Giro', best: 'Migliore', go: 'Via!', title: 'Traguardo!' },
    dance: {
      round: 'Turno',
      ready: 'Pronti...',
      stand: 'Vai sul',
      well: 'Bravo!',
      title: 'Fuori ritmo!',
      tints: { pink: 'rosa', yellow: 'giallo', blue: 'blu', white: 'bianco' },
    },
    missions: {
      title: 'Missioni',
      intro: 'Cinque piccole missioni, una per progetto. Segui la luce gialla.',
      stop: 'Lascia la missione',
      again: 'Rifai',
      done: 'Fatta',
      end: 'Missione compiuta!',
      more: 'Vedi il progetto',
      items: {
        agents: {
          name: "Una chiamata per l'agente",
          steps: [
            'Il telefono squilla vicino alla casa-studio: rispondi',
            'La richiesta è per il faro: portala lì',
            'Risultato pronto: riportalo al porto',
          ],
        },
        vision: {
          name: 'Insegna a vedere',
          steps: [
            'Trova il primo prodotto per il dataset, sulla strada per la casa-studio',
            'Il secondo è vicino al palco',
            'Ora prova il modello ai piedi del vulcano',
          ],
        },
        network: {
          name: 'Riaccendi la rete',
          steps: [
            'Il primo server è spento: è vicino al laboratorio',
            "Ora il secondo, dall'altro lato del vulcano",
            "Manca solo il collegamento con l'osservatorio",
          ],
        },
        taste: {
          name: 'Indovina i gusti',
          steps: [
            'Prendi la barca: il primo consiglio è in mare, a sud del porto',
            'Ti è piaciuto il mare? Allora ti consiglio il ballo',
            "Movimento e calore: l'ultimo consiglio è vicino al vulcano",
          ],
        },
        rooms: {
          name: "Cerca un'aula libera",
          steps: [
            "Inizia dall'osservatorio: l'aula è occupata",
            'Prova verso la collina a gradini: occupata anche questa',
            "Ce n'è una libera al porto: prenotala",
          ],
        },
      },
    },
    photo: {
      title: 'Foto',
      hint: 'Trascina per girare, rotella o due dita per lo zoom',
      take: 'Scatta',
      leave: 'Esci',
      ready: 'La tua foto',
      save: 'Scarica',
      share: 'Condividi',
      again: "Un'altra",
      picture: 'La foto della mappa che hai appena scattato',
    },
    sound: 'Suoni',
    crowd: 'Sulla mappa',
    scores: {
      race: 'Classifica della gara',
      dance: 'Classifica del ballo',
      rounds: 'turni',
      empty: 'Ancora nessuno. Il primo posto è libero.',
      off: 'La classifica non risponde. Riprova più tardi.',
      name: 'Le tue tre lettere',
      save: 'Salva',
      saved: 'Salvato in classifica.',
      refused: 'Non salvato. Prova con altre lettere, o più tardi.',
      again: 'Riprova',
    },
    places: {
      welcome: {
        name: 'Porto',
        spot: 'Il porto di arrivo',
        text: "Benvenuto. Da qui partono i ponti, e al molo c'è una barca: la puoi guidare.",
      },
      about: {
        name: 'Chi sono',
        spot: 'La casa-studio',
        text: 'Sono Marco, un Software Developer con esperienza in sistemi web, intelligenza artificiale e infrastrutture.',
      },
      projects: {
        name: 'Progetti',
        spot: "L'isola volante",
        text: "Cinque luci davanti all'officina, una per progetto. A piedi si arriva solo con il cannone.",
      },
      path: { name: 'Esperienza', spot: 'La collina a gradini', text: 'Ogni gradino è una tappa del mio lavoro.' },
      education: {
        name: 'Formazione',
        spot: "L'osservatorio",
        text: 'Libri, un telescopio e gli studi che continuano.',
      },
      skills: { name: 'Competenze', spot: 'Il laboratorio', text: 'Gli strumenti che uso, divisi per area.' },
      tesla: {
        name: 'Tesla',
        spot: 'La pista e il garage',
        text: 'Tesla, modding e personalizzazione: una passione personale. La mia auto è una Model 3 del 2021. Sali e fai due giri a tempo.',
      },
      dance: {
        name: 'Danza',
        spot: 'Il palco',
        text: 'Danze standard e danza sportiva: le vivo come atleta e come insegnante. Sali sulla pista e resta sul colore giusto.',
      },
      contact: {
        name: 'Contatti',
        spot: 'Il faro',
        text: "Sono aperto a collaborazioni su software, AI e infrastrutture. Se hai un'idea, parliamone.",
      },
    },
  },
  missing: {
    title: 'Pagina non trovata',
    sub: 'Questa pagina non esiste o è stata spostata.',
    home: 'Torna alla home',
  },
  crash: { title: 'Qualcosa si è rotto', sub: 'La pagina ha avuto un problema. Riprova.', retry: 'Riprova' },
  consent: {
    title: 'Posso contare i clic?',
    text: 'Con il tuo sì, un cookie mi aiuta a capire quali sezioni guardi e quali pulsanti usi. Niente pubblicità.',
    yes: 'Accetta',
    no: 'Rifiuta',
    now: { yes: 'Ora le statistiche sono attive.', no: 'Ora le statistiche sono spente.' },
    settings: 'Cookie',
  },
  privacy: {
    title: 'Privacy e cookie',
    sub: 'Il sito funziona allo stesso modo anche se rifiuti le statistiche. Qui trovi cosa salvo, perché e per quanto.',
    link: 'Privacy',
    parts: [
      {
        title: 'Chi gestisce i dati',
        lines: ["Marco D'Antonio, titolare di questo sito. Per ogni domanda scrivi a me@marcodantonio.it."],
      },
      {
        title: 'Sempre, per far funzionare il sito',
        lines: [
          'Il cookie lang ricorda la lingua per un anno. Il cookie consent ricorda la tua scelta per 6 mesi. Il browser salva il tema.',
          'Cloudflare ospita il sito e, quando usi un modulo, controlla che tu non sia un robot. Per questo può usare il cookie tecnico cf_clearance. Contro gli abusi, il server tiene in memoria il tuo indirizzo IP per pochi minuti.',
        ],
      },
      {
        title: 'Sempre: il contatore di Cloudflare',
        lines: [
          'Cloudflare Web Analytics conta le visite e misura la velocità delle pagine, anche se rifiuti le mie statistiche. Non usa cookie. Cloudflare dichiara di non raccogliere dati personali.',
        ],
      },
      {
        title: 'Solo con il tuo sì: statistiche',
        lines: [
          'Salvo le pagine e le sezioni che vedi, per quanti secondi, i pulsanti che premi, la lingua, il tema, il tipo di dispositivo, il paese e il sito da cui arrivi. Mi serve per migliorare il sito.',
          'Il cookie visitor contiene un codice casuale e dura 6 mesi. Il cookie visit unisce i clic della stessa visita e dura 30 minuti. Nelle statistiche non salvo nome, indirizzo IP o testo che scrivi.',
          'I dati restano nel database del sito su Cloudflare per 12 mesi, poi si cancellano. Non li vendo e non li uso per la pubblicità.',
        ],
      },
      {
        title: 'Messaggi e chat',
        lines: [
          "Il messaggio e l'email del modulo mi arrivano con il servizio Resend. Li uso solo per risponderti.",
          'Un modello AI su Cloudflare legge le domande della chat e risponde. Il sito non le salva.',
        ],
      },
      {
        title: 'Il gioco della pagina Esplora',
        lines: [
          'Se salvi un risultato in classifica, tengo le tre lettere che scegli, il risultato e la data. Tutti li possono vedere. Restano finché sono tra i primi 100.',
          "I cubetti d'oro trovati, le missioni, la tua gara migliore, le tue tre lettere e la scelta dei suoni restano solo nel tuo browser.",
          'Mentre sei sulla mappa, gli altri visitatori vedono un omino nel punto in cui sei. Il server passa la posizione agli altri con un codice casuale, senza nome, e non la salva. Le foto restano sul tuo dispositivo.',
        ],
      },
      {
        title: 'Cambiare idea e i tuoi diritti',
        lines: [
          "Apri Cookie in fondo a ogni pagina, o nell'aiuto della mappa. Se rifiuti, cancello subito le statistiche legate al tuo codice.",
          'Puoi anche chiedermi per email di vedere, correggere o cancellare i tuoi dati, e fare reclamo al Garante per la protezione dei dati personali.',
        ],
      },
    ],
  },
}
