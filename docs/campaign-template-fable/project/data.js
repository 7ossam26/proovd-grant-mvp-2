/* Proovd paid-preorder campaign template, illustrative data.
   Everything here is fictional: Tidewater, its founder, every affiliate, post, number and date.
   Tidewater is not built. A prototype and designs exist; the app ships in March 2027.
   Dates on the page read "11 Dec"; the year appears only on the receipt card and in post credits. */
(function () {
  'use strict';

  var product = {
    name: 'Tidewater',
    promise: 'See the thin month coming.',
    headline: 'Know which months will be thin before they arrive.',
    description: 'Tidewater reads the invoices you have already sent and shows what lands when. It learns how each client actually pays and draws the next twelve weeks, with the thin ones marked. No budget to keep up, no categories, no bank login.',
    how: 'Export a CSV, or connect FreshBooks or Wave. Tidewater learns when each client actually pays. Every Monday it shows the next twelve weeks, the thin ones marked.',
    builtWithDesigns: 'A clickable prototype and the designs above. Nothing to download yet.',
    builtPlain: 'A clickable prototype. Nothing to download yet.',
    beingBuilt: 'Tidewater 1.0 for macOS and Windows. This is what the reservations pay for.',
    ships: 'March 2027, Ines Okafor’s estimate. Licence key and download link by email.',
    expected: 'March 2027',
    delivery: 'Licence key and download link by email. Expected March 2027.',
    access: 'Licence key and download link by email.'
  };

  var founder = {
    name: 'Ines Okafor',
    first: 'Ines',
    entity: 'Okafor Software LLC',
    place: 'Portland, Oregon',
    roleLine: 'Founder, and the only engineer on Tidewater. Portland, Oregon.',
    note: 'I started this the autumn I nearly missed rent while owed eleven thousand dollars. The money was all coming; it just was not coming that month. Every tool wanted a budget from me, and I did not need a budget, I needed to know which weeks would be thin. The prototype has been in front of 38 freelancers since September, and it has been right about the thin months more often than I have.',
    thanks: 'Thank you. I will write to you every month until it ships.',
    supportEmail: 'hello@tidewater.app',
    descriptor: 'PROOVD* TIDEWATER',
    initials: 'IO'
  };

  /* Plans. Every plan is reserved for the same $3. `title` is the long name used alone; `short` is the
     12-character name used when several plans share a control. */
  var offers = [
    {
      id: 'founding', title: 'Founding licence', short: 'Founding', price: 120, fee: 3, later: 160, limit: null, remaining: null,
      who: 'Keep it for good.',
      features: ['Tidewater 1.0 for macOS and Windows', 'Every 1.x update', 'One person, two computers', 'FreshBooks, Wave, Stripe and bank CSV import']
    },
    {
      id: 'year', title: 'First year', short: 'First year', price: 60, fee: 3, later: null, limit: null, remaining: null,
      who: 'Twelve months, then renew or stop.',
      features: ['Twelve months from the day 1.0 ships', 'One computer', 'Email support']
    },
    {
      id: 'studio', title: 'Studio', short: 'Studio', price: 300, fee: 3, later: 390, limit: 15, remaining: 7,
      who: 'Three seats on one licence.',
      features: ['Three licences', 'One shared forecast', 'CSV and QBO export for your accountant', 'Every 1.x update']
    }
  ];

  var campaign = {
    goal: 150,
    count: 112,
    opened: '13 Nov',
    today: '27 Nov',
    todayFull: '27 Nov 2026',
    closesDay: '11 Dec',
    closesFull: '11 Dec 2026',
    closesTime: '23:00 UTC',
    closesIso: '2026-12-11T23:00:00Z'
  };

  var art = {
    macWindow: { kind: 'app', ratio: '16/10', tone: 'teal', label: 'Design of the forecast window' },
    phone: { kind: 'app', ratio: '9/19.5', tone: 'teal', label: 'Design of the month view on a phone' },
    chart: { kind: 'chart', ratio: '2/1', tone: 'sand', label: 'Design of the twelve-week chart' },
    video: { kind: 'video', ratio: '16/9', tone: 'slate', label: 'Prototype walkthrough, 0:48' }
  };

  var shots = [
    { id: 'shot-window', kind: 'image', width: 1600, height: 1000, art: art.macWindow, caption: 'Design, not a screenshot. The forecast window: invoices on the left, what lands when on the right.' },
    { id: 'shot-phone', kind: 'image', width: 1170, height: 2532, art: art.phone, caption: 'Design, not a screenshot. Month view on a phone, planned for 1.0.' },
    { id: 'shot-chart', kind: 'image', width: 2000, height: 1000, art: art.chart, caption: 'Design, not a screenshot. Twelve weeks ahead, the two invoices most likely to slip marked.' },
    { id: 'shot-video', kind: 'video', width: 1920, height: 1080, art: art.video, caption: 'Prototype walkthrough, 0:48', duration: '0:48' }
  ];

  /* Affiliates. One person can have several posts; a post belongs to one person. */
  var people = {
    noor: { id: 'noor', name: 'Noor Haddad', first: 'Noor', handle: 'The Slow Ledger', initials: 'NH' },
    marcus: { id: 'marcus', name: 'Marcus Lindqvist', first: 'Marcus', handle: '@marcusbuilds', initials: 'ML' },
    dana: { id: 'dana', name: 'Dana Okoye', first: 'Dana', handle: '@dana.books', initials: 'DO' },
    priya: { id: 'priya', name: 'Priya Raman', first: 'Priya', handle: '@priya.freelances', initials: 'PR' },
    kenji: { id: 'kenji', name: 'Kenji Mori', first: 'Kenji', handle: '@kenji_writes', initials: 'KM' },
    solo: { id: 'solo', name: 'Theo Alvarez and Rae Kim', first: 'Theo', handle: 'Solo Money', initials: 'SM' },
    mara: { id: 'mara', name: 'Mara Okonkwo-Castellanos de la Fuente', first: 'Mara', handle: 'mara.ocf', initials: 'MO' },
    amaka: { id: 'amaka', name: 'Dr. Amaka Eze', first: 'Amaka', handle: 'Freelance Finance Basics', initials: 'AE' },
    psu: { id: 'psu', name: 'Portland State Entrepreneurs Club', first: 'The club', handle: 'PSU Entrepreneurs', initials: 'PE' },
    sam: { id: 'sam', name: 'Sam Whitfield', first: 'Sam', handle: 'Whitfield Consulting', initials: 'SW' },
    jules: { id: 'jules', name: 'Jules Barrow', first: 'Jules', handle: 'Fieldwork Finances', initials: 'JB' },
    ftw: { id: 'ftw', name: 'Freelance Tools Weekly', first: 'Freelance Tools Weekly', handle: 'freelancetools.weekly', initials: 'FT' }
  };

  var P = function (p) { return p; };

  var posts = [
    P({
      id: 'noor-112', by: 'noor', format: 'article', platform: 'newsletter', platformLabel: 'Newsletter',
      site: 'The Slow Ledger', issue: 'Issue 112', date: '12 Nov 2026', minutes: 4, cover: null,
      title: 'The forecast I have been waiting for does not exist yet',
      quote: 'It starts from the invoices you have already sent, not a budget you will abandon by February. I reserved it.',
      excerpt: [
        'I spent an hour last week with Ines Okafor and a prototype of Tidewater, which is not an app yet and will not be until March. I am writing about it anyway, because of what it refuses to do.',
        'It does not ask for a budget. It does not want your bank login. It reads the invoices you have already sent, learns when each client actually pays, and draws the next twelve weeks. In the prototype, with my own invoices from this autumn, it put the thin month exactly where the thin month was.',
        'Reserving costs three dollars, charged only if 150 people do the same by 11 December. I did. I want the version with the Windows build to exist, and I want more software people to talk about the unglamorous parts the way she does.'
      ],
      cut: true,
      action: 'read', sourceAction: 'Open the issue', url: 'https://theslowledger.example/112'
    }),
    P({
      id: 'noor-113', by: 'noor', format: 'article', platform: 'newsletter', platformLabel: 'Newsletter',
      site: 'The Slow Ledger', issue: 'Issue 113', date: '19 Nov 2026', minutes: 3, cover: null,
      title: 'Three readers asked the same question',
      quote: 'Does it need your bank login? It does not. You export a CSV, or connect FreshBooks or Wave, and that is all it sees.',
      excerpt: [
        'Last week’s note on Tidewater brought the same question from three of you: does it need your bank login? It does not. You export a CSV, or you connect FreshBooks or Wave, and that is all it sees.',
        'The other question was whether a forecast makes you anxious. In the prototype it did the opposite for me. Knowing in October that January looked fine let me stop checking.'
      ],
      cut: true,
      action: 'read', sourceAction: 'Open the issue', url: 'https://theslowledger.example/113'
    }),
    P({
      id: 'marcus-review', by: 'marcus', format: 'video', platform: 'youtube', platformLabel: 'YouTube',
      ratio: '16/9', duration: '14:02', mention: '6:12', date: '15 Nov 2026', tone: 'teal',
      title: 'Four forecasting apps, and the one I am actually waiting for',
      quote: 'The one I would pay for is the one that is not out yet. It starts from the invoices, which is the only place a freelancer’s forecast can honestly start.',
      channel: 'Marcus Lindqvist', views: '48K views',
      action: 'watch', sourceAction: 'Watch on YouTube', url: 'https://youtube.example/watch?v=tidewater'
    }),
    P({
      id: 'marcus-short', by: 'marcus', format: 'video', platform: 'youtube', platformLabel: 'YouTube Short',
      ratio: '9/16', duration: '0:48', mention: null, date: '18 Nov 2026', tone: 'slate',
      title: 'The one chart every freelancer should look at on Mondays',
      quote: null,
      channel: 'Marcus Lindqvist', views: '112K views',
      action: 'watch', sourceAction: 'Watch on YouTube', url: 'https://youtube.example/shorts/tidewater'
    }),
    P({
      id: 'marcus-live', by: 'marcus', format: 'video', platform: 'youtube', platformLabel: 'YouTube live replay',
      ratio: '16/9', duration: '1:12:30', mention: '41:10', date: '21 Nov 2026', tone: 'sand', embedFailed: true,
      title: 'Office hours: planning a feast-or-famine Q1 (replay)',
      quote: null,
      channel: 'Marcus Lindqvist', views: '3.1K views',
      action: 'watch', sourceAction: 'Watch on YouTube', url: 'https://youtube.example/live/tidewater'
    }),
    P({
      id: 'dana-tiktok', by: 'dana', format: 'video', platform: 'tiktok', platformLabel: 'TikTok',
      ratio: '9/16', duration: '0:37', mention: null, date: '16 Nov 2026', tone: 'plum',
      title: 'bookkeeper reacts to a forecasting app that will never ask for your bank login',
      quote: 'As a bookkeeper: this is the first one of these I would let a client use without supervision.',
      channel: '@dana.books', views: '210K views',
      action: 'watch', sourceAction: 'Watch on TikTok', url: 'https://tiktok.example/@dana.books/video/1'
    }),
    P({
      id: 'dana-slides', by: 'dana', format: 'photos', platform: 'tiktok', platformLabel: 'TikTok photo post',
      ratio: '9/16', date: '20 Nov 2026',
      title: 'six screens from the Tidewater prototype, with my notes',
      quote: null,
      channel: '@dana.books',
      photos: [
        { tone: 'plum', label: 'Import screen' }, { tone: 'teal', label: 'Twelve-week view' }, { tone: 'sand', label: 'An invoice marked likely late' },
        { tone: 'slate', label: 'The thin month' }, { tone: 'teal', label: 'Export for the accountant' }, { tone: 'plum', label: 'Settings' }
      ],
      action: 'photos', sourceAction: 'Open on TikTok', url: 'https://tiktok.example/@dana.books/photo/2'
    }),
    P({
      id: 'priya-carousel', by: 'priya', format: 'photos', platform: 'instagram', platformLabel: 'Instagram',
      ratio: '4/5', date: '17 Nov 2026',
      title: 'Four things the Tidewater prototype shows on a Monday. Swipe. The last one is the quiet-month warning.',
      quote: 'The last slide is the quiet-month warning. I have never had a tool tell me that three weeks early.',
      channel: '@priya.freelances',
      photos: [
        { tone: 'sand', label: 'Monday checklist' }, { tone: 'teal', label: 'Invoices due this week' }, { tone: 'plum', label: 'Who pays late' }, { tone: 'slate', label: 'The quiet-month warning' }
      ],
      action: 'photos', sourceAction: 'Open on Instagram', url: 'https://instagram.example/p/tidewater'
    }),
    P({
      id: 'priya-reel', by: 'priya', format: 'video', platform: 'instagram', platformLabel: 'Instagram Reel',
      ratio: '9/16', duration: '0:29', mention: null, date: '19 Nov 2026', tone: 'sand',
      title: 'POV: a forecast says January is fine and you believe it',
      quote: null,
      channel: '@priya.freelances', views: '31K plays',
      action: 'watch', sourceAction: 'Watch on Instagram', url: 'https://instagram.example/reel/tidewater'
    }),
    P({
      id: 'priya-photo', by: 'priya', format: 'photos', platform: 'instagram', platformLabel: 'Instagram',
      ratio: '1/1', date: '22 Nov 2026',
      title: 'Desk, coffee, and the first forecast that did not scare me.',
      quote: null,
      channel: '@priya.freelances',
      photos: [{ tone: 'teal', label: 'Desk photo' }],
      action: 'photos', sourceAction: 'Open on Instagram', url: 'https://instagram.example/p/tidewater-2'
    }),
    P({
      id: 'priya-story', by: 'priya', format: 'capture', platform: 'instagram', platformLabel: 'Instagram Story',
      ratio: '9/16', date: '14 Nov 2026', tone: 'plum',
      title: 'Story from 14 November. The Story has expired; this capture was approved by its author.',
      quote: null,
      channel: '@priya.freelances',
      action: null, sourceAction: null, url: null
    }),
    P({
      id: 'priya-igtv', by: 'priya', format: 'video', platform: 'instagram', platformLabel: 'Instagram video',
      ratio: '4/5', duration: '3:10', mention: '1:02', date: '10 Nov 2026', tone: 'slate',
      title: 'Walking through the invoice import in the prototype, slowly, for the people who asked',
      quote: null,
      channel: '@priya.freelances', views: '9.8K plays',
      action: 'watch', sourceAction: 'Watch on Instagram', url: 'https://instagram.example/tv/tidewater'
    }),
    P({
      id: 'kenji-x-photos', by: 'kenji', format: 'x', platform: 'x', platformLabel: 'X',
      date: '13 Nov 2026', handle: '@kenji_writes', name: 'Kenji Mori',
      text: 'Saw the Tidewater prototype this week.\n\nIt does one thing: reads your sent invoices and tells you which weeks are thin.\n\nTwo screens, no commentary. The second one is why I reserved it.',
      quote: 'It does one thing: reads your sent invoices and tells you which weeks are thin. The second screen is why I reserved it.',
      media: [{ type: 'photo', tone: 'teal', label: 'Twelve-week view' }, { type: 'photo', tone: 'slate', label: 'The thin week' }],
      stats: '212 reposts, 1.4K likes',
      action: 'photos', sourceAction: 'Open on X', url: 'https://x.example/kenji_writes/status/1'
    }),
    P({
      id: 'kenji-x-text', by: 'kenji', format: 'x', platform: 'x', platformLabel: 'X',
      date: '14 Nov 2026', handle: '@kenji_writes', name: 'Kenji Mori',
      text: 'A small thing about Tidewater that I keep thinking about:\n\nit will never ask for your bank login. CSV in, forecast out.\n\nThat is a design decision, not a missing feature. More tools should make it.',
      quote: 'It will never ask for your bank login. CSV in, forecast out. That is a design decision, not a missing feature.',
      media: [], thread: true,
      stats: '88 reposts, 640 likes',
      action: null, sourceAction: 'Open on X', url: 'https://x.example/kenji_writes/status/2'
    }),
    P({
      id: 'kenji-x-gif', by: 'kenji', format: 'x', platform: 'x', platformLabel: 'X',
      date: '18 Nov 2026', handle: '@kenji_writes', name: 'Kenji Mori',
      text: '',
      quote: null,
      media: [{ type: 'gif', tone: 'sand', label: 'Twelve weeks scrolling by' }],
      stats: '41 reposts, 300 likes',
      action: 'watch', sourceAction: 'Open on X', url: 'https://x.example/kenji_writes/status/3'
    }),
    P({
      id: 'solo-48', by: 'solo', format: 'podcast', platform: 'spotify', platformLabel: 'Spotify',
      show: 'Solo Money', episode: 'Episode 48', title: 'Forecasting a feast-or-famine year', duration: '52:18', mention: '31:40',
      quote: 'Thirty minutes in we get to the only forecasting idea that has ever made sense to me: start from what you have already billed.',
      hosts: 'Theo Alvarez and Rae Kim', date: '11 Nov 2026', tone: 'plum',
      action: 'listen', sourceAction: 'Listen on Spotify', url: 'https://spotify.example/episode/solo-48'
    }),
    P({
      id: 'solo-apple', by: 'solo', format: 'podcast', platform: 'apple', platformLabel: 'Apple Podcasts',
      show: 'Solo Money', episode: 'Episode 49', title: 'Listener questions: tools we are waiting for', duration: '44:05', mention: null,
      quote: null,
      hosts: 'Theo Alvarez and Rae Kim', date: '18 Nov 2026', tone: 'slate',
      action: 'listen', sourceAction: 'Listen on Apple Podcasts', url: 'https://podcasts.apple.example/solo-49'
    }),
    P({
      id: 'mara-discord', by: 'mara', format: 'message', platform: 'discord', platformLabel: 'Discord',
      community: 'Freelancers’ Guild', channelName: '#tools-we-use', date: '15 Nov 2026', username: 'mara.ocf', restricted: true,
      text: 'For the people asking in #money last week: I sat in on the Tidewater prototype demo on Thursday. It is the first forecast I would not abandon after a month, because there is nothing to maintain. You export a CSV, it reads your sent invoices, and it tells you which weeks look thin. It ships in March. The founder answers email herself.',
      quote: 'It is the first forecast I would not abandon after a month, because there is nothing to maintain.',
      action: null, sourceAction: null, url: null
    }),
    P({
      id: 'mara-reddit', by: 'mara', format: 'message', platform: 'reddit', platformLabel: 'Reddit',
      community: 'r/freelance', channelName: null, date: '20 Nov 2026', username: 'u/mara_ocf', restricted: false,
      text: 'Long post, sorry. I have tried five cash-flow tools in three years and dropped all of them, usually because they wanted a budget from me and I do not have a budget, I have invoices.\n\nTidewater is not shipped yet; I used the prototype. It is the first one that starts from the invoices. You import what you have sent, it learns when each client actually pays, and it draws twelve weeks ahead. When a client slips, the chart moves. That is the whole product.\n\nWhat it does not do: categorise spending, connect to your bank, or tell you what to do. I like that. Some of you will not.\n\nThe founder is running a preorder for 1.0 (Windows, Stripe import). I reserved the single licence for three dollars. Not sponsored; the link in my profile is an affiliate link and I will say so every time.',
      quote: 'I have tried five cash-flow tools in three years and dropped all of them. This is the first one that starts from the invoices.',
      action: 'read', sourceAction: 'Open on Reddit', url: 'https://reddit.example/r/freelance/tidewater'
    }),
    P({
      id: 'amaka-lesson', by: 'amaka', format: 'course', platform: 'course', platformLabel: 'Course lesson',
      course: 'Freelance Finance Basics', lesson: 'Lesson 4: Forecasting your runway', instructor: 'Dr. Amaka Eze', date: '9 Nov 2026', tone: 'sand', duration: '18:40', preview: true,
      text: 'At 11:20 in this lesson I use the Tidewater prototype to show what a twelve-week forecast looks like when you build it from invoices instead of a budget.',
      quote: null,
      action: 'watch', sourceAction: 'Open the lesson preview', url: 'https://ffb.example/lesson-4'
    }),
    P({
      id: 'amaka-restricted', by: 'amaka', format: 'course', platform: 'course', platformLabel: 'Course mention',
      course: 'Freelance Finance Basics', lesson: 'Lesson 7: Tools', instructor: 'Dr. Amaka Eze', date: '23 Nov 2026', tone: 'teal', duration: null, preview: false,
      text: 'Approved excerpt from a lesson available only to enrolled students: “If you invoice, start the forecast from the invoices. Tidewater is the one I use in class because it refuses to be more than that.”',
      quote: null,
      action: null, sourceAction: null, url: null
    }),
    P({
      id: 'psu-night', by: 'psu', format: 'event', platform: 'club', platformLabel: 'Club event',
      event: 'Founder night, 18 November', place: 'Portland State University', date: '18 Nov 2026',
      photos: [{ tone: 'sand', label: 'Ines demoing the prototype' }, { tone: 'slate', label: 'The room' }, { tone: 'plum', label: 'Q and A' }],
      recap: 'Ines Okafor demoed the Tidewater prototype to about forty members and answered questions on pricing and the Windows build. The club shared these photos with her permission; the event had no public page.',
      quote: null,
      action: 'photos', sourceAction: null, url: null
    }),
    P({
      id: 'sam-loom', by: 'sam', format: 'video', platform: 'loom', platformLabel: 'Recording',
      ratio: '16/9', duration: '4:20', mention: null, date: '21 Nov 2026', tone: 'teal',
      title: 'Setting up a client’s forecast in the Tidewater prototype, in four minutes',
      quote: null,
      channel: 'Sam Whitfield', views: null,
      action: 'watch', sourceAction: 'Open the recording', url: 'https://loom.example/share/tidewater'
    }),
    P({
      id: 'jules-blog', by: 'jules', format: 'article', platform: 'blog', platformLabel: 'Blog',
      site: 'Fieldwork Finances', issue: null, date: '20 Nov 2026', minutes: 7, cover: { tone: 'sand', label: 'Cover' },
      title: 'Tidewater, before it exists: a review of the prototype from someone who bills by the day',
      quote: 'I fed six weeks of my invoices into the prototype. It was wrong twice, both times because a client paid early.',
      excerpt: [
        'Day-rate work makes forecasting strange. You know what a day is worth; you do not know how many you will sell in March. Tidewater does not pretend to know either. It starts from what you have billed and when those people pay.',
        'I fed six weeks of my invoices into the prototype. It was wrong twice, both times because a client paid early. I will take that kind of wrong.'
      ],
      cut: true,
      action: 'read', sourceAction: 'Open the article', url: 'https://fieldworkfinances.example/tidewater'
    }),
    P({
      id: 'ftw-link', by: 'ftw', format: 'link', platform: 'web', platformLabel: 'Web page',
      site: 'freelancetools.weekly', date: '24 Nov 2026',
      title: 'Tidewater (in development): forecasting from invoices, not budgets',
      quote: null,
      text: 'Listed in issue 61 under “Coming soon”. Only the destination is available; the page has no readable excerpt or artwork.',
      action: null, sourceAction: 'Open the page', url: 'https://freelancetools.weekly.example/61'
    })
  ];

  /* Updates, newest first. The newest date is the hero's status date. */
  var updates = [
    { date: '27 Nov 2026', short: '27 Nov', title: 'Reservations are open', body: 'Thirty-eight people have tried the prototype since September. This page is the first public look. If 150 people reserve by 11 December, the $3 is charged and I start building in January.' },
    { date: '20 Nov 2026', short: '20 Nov', title: 'Stripe import, a first look', body: 'The Stripe invoice import now runs in the prototype on my own account. It reads paid, open and overdue invoices and places them on the forecast. I will share a short recording once it survives a week.' },
    { date: '13 Nov 2026', short: '13 Nov', title: 'What the money pays for', body: 'A macOS and Windows build, Stripe import, and a shared view for the person who does your books. Nothing else until those three work.' }
  ];

  /* Questions. Money answers reuse the How paying works sentences word for word. */
  var faqs = [
    { q: 'What exactly do I get, and when?', a: 'Tidewater 1.0 for macOS and Windows, expected March 2027. Licence key and download link by email.' },
    { q: 'What if it is late?', a: 'Ines writes an update at least every 30 days. If the estimate moves, you hear why. Before release she emails a reminder and you confirm the remaining balance, or you do not.' },
    { q: 'Can I cancel?', a: 'Cancel free any time before 11 Dec from your private link. If 150 people have reserved, the $3 is charged. It is then not refunded and counts toward the price. If fewer have, nothing is charged and the reservation ends.' },
    { q: 'Does it need my bank login?', a: 'No. It reads invoices from FreshBooks, Wave and, in 1.0, Stripe, and CSV exports you download from your bank.' }
  ];

  var interview = {
    title: 'Why I am building this, 6:12',
    duration: '6:12',
    seconds: 372,
    pairs: [
      { q: 'What does Tidewater refuse to do?', a: 'Budget. Categorise. Connect to your bank. Every one of those is a product on its own and every one of them is why people stop using these tools. Tidewater reads invoices. That is the whole surface.' },
      { q: 'What does the reservation money pay for?', a: 'The build. Mac and Windows first, because half the waiting list is on Windows. Then Stripe import. Then the shared view, which is really for bookkeepers.' },
      { q: 'What exists today?', a: 'A prototype I can click through with you, and the designs. Nothing you can download. I would rather say that plainly than show a screenshot that is not real.' }
    ]
  };

  var community = { label: 'Tidewater on Discord', url: 'https://discord.example/tidewater' };

  /* Variants: which content exists, who referred the visitor, how many plans, the campaign state and the brand. */
  var variants = {
    base: { shots: 0, posts: ['noor-112'], referral: 'noor', offers: ['founding'], state: 'open', rich: false },
    threePlans: { shots: 0, posts: ['noor-112'], referral: 'noor', offers: ['founding', 'year', 'studio'], state: 'open', rich: false },
    withShots: { shots: 4, posts: ['noor-112'], referral: 'noor', offers: ['founding', 'year', 'studio'], state: 'open', rich: false },
    direct: { shots: 0, posts: ['noor-112'], referral: null, offers: ['founding'], state: 'open', rich: false },
    full: {
      shots: 4, posts: ['noor-112', 'marcus-review', 'kenji-x-photos', 'solo-48', 'priya-carousel', 'noor-113', 'marcus-short'],
      referral: 'marcus', offers: ['founding', 'year', 'studio'], state: 'goal-reached', rich: true, count: 158,
      availability: { studio: 7, year: 0 }
    },
    brandedLight: { shots: 1, posts: ['noor-112', 'kenji-x-photos'], referral: 'noor', offers: ['founding'], state: 'open', rich: false, brand: 'light' },
    /* The nine content combinations. */
    c00: { shots: 0, posts: [], referral: null, offers: ['founding'], state: 'open', rich: false },
    c01: { shots: 0, posts: ['noor-112'], referral: 'noor', offers: ['founding'], state: 'open', rich: false },
    c0n: { shots: 0, posts: ['noor-112', 'marcus-review', 'kenji-x-photos', 'noor-113'], referral: 'kenji', offers: ['founding'], state: 'open', rich: false },
    c10: { shots: 1, posts: [], referral: null, offers: ['founding'], state: 'open', rich: false },
    c11: { shots: 1, posts: ['marcus-review'], referral: 'marcus', offers: ['founding'], state: 'open', rich: false },
    c1n: { shots: 1, posts: ['noor-112', 'marcus-review', 'kenji-x-photos', 'noor-113'], referral: null, offers: ['founding'], state: 'open', rich: false },
    cn0: { shots: 4, posts: [], referral: null, offers: ['founding'], state: 'open', rich: false },
    cn1: { shots: 4, posts: ['solo-48'], referral: 'solo', offers: ['founding'], state: 'open', rich: false },
    cnn: { shots: 4, posts: ['noor-112', 'marcus-review', 'kenji-x-photos', 'noor-113', 'priya-carousel'], referral: 'noor', offers: ['founding'], state: 'open', rich: false },
    /* Availability and closed states. */
    soldOut: { shots: 0, posts: ['noor-112'], referral: 'noor', offers: ['founding', 'year', 'studio'], state: 'open', rich: false, availability: { founding: 0, year: 0, studio: 0 } },
    closedMet: { shots: 0, posts: ['noor-112'], referral: 'noor', offers: ['founding'], state: 'closed-met', rich: false, count: 158 },
    closedMissed: { shots: 0, posts: ['noor-112'], referral: 'noor', offers: ['founding'], state: 'closed-missed', rich: false, count: 112 },
    canceled: { shots: 0, posts: ['noor-112'], referral: null, offers: ['founding'], state: 'canceled', rich: false, count: 61 },
    suspended: { shots: 0, posts: ['noor-112'], referral: null, offers: ['founding'], state: 'suspended-after-charge', rich: false, count: 158 },
    loading: { shots: 0, posts: [], referral: null, offers: ['founding'], state: 'loading', rich: false },
    retry: { shots: 0, posts: [], referral: null, offers: ['founding'], state: 'retry', rich: false },
    unavailable: { shots: 0, posts: [], referral: null, offers: [], state: 'unavailable', rich: false },
    preview: { shots: 0, posts: ['noor-112'], referral: null, offers: ['founding'], state: 'preview', rich: false }
  };

  /* A founder's brand is one solid colour and a logo. */
  var brands = {
    light: { logo: true, accent: '#0F5E4C' }
  };

  window.PROOVD_CAMPAIGN = {
    product: product, founder: founder, offers: offers, campaign: campaign, shots: shots, people: people, posts: posts,
    updates: updates, faqs: faqs, interview: interview, community: community,
    variants: variants, brands: brands,
    postById: function (id) { for (var i = 0; i < posts.length; i++) if (posts[i].id === id) return posts[i]; return null; },
    offerById: function (id) { for (var i = 0; i < offers.length; i++) if (offers[i].id === id) return offers[i]; return null; }
  };
})();
