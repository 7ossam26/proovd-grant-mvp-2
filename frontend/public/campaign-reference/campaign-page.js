// Register the campaign component before the design runtime mounts its template.
window.__dcUpdate('Main', 'js', class CampaignPage extends window.DCLogic {
  constructor(props) {
    super(props);
    this.state = { yearly: false, slide: 0, hProgress: 0, hPlaying: true, update: 0, idea: '', typeIdx: 0, typeLen: 0, typeHold: 0, typeDeleting: false, page: window.ProovdPageContent ? window.ProovdPageContent.get() : null };
    // The public campaign page, the one a backer opens, frames this page with host=public (2026-11-20). It is the
    // only host where the Preorder buttons start a real preorder; see `tellHost`.
    const host = window.parent !== window ? new URLSearchParams(location.search).get('host') : null;
    this.publicHost = host === 'public';
    // The Founder's own view of their page as a backer sees it frames it with host=preview (2026-11-20). A press on
    // a Preorder button is said there too, and that view opens the checkout form as a preview that saves nothing.
    // It is told nothing else, and nothing else on the page changes for it.
    this.previewHost = host === 'preview';
  }
  /*
   * Says something to the public campaign page that holds this one. Nothing is said anywhere else (the editor, the
   * Founder's own view, Admin's review), so there the buttons stay as they were.
   *   proovd:page:drawn     the campaign's own content is on the page, so it can be uncovered (never the sample)
   *   proovd:page:preorder  a Preorder button was pressed; planId is the reward package it belongs to
   *   proovd:page:recover   "Already preordered?" in the footer was pressed
   */
  tellHost(message) {
    if (!this.publicHost && !(this.previewHost && message.type === 'proovd:page:preorder')) return;
    try { window.parent.postMessage(message, location.origin); } catch {}
  }
  tellDrawn() {
    if (!this.publicHost || this.drawnTold || !this.state.page) return;
    this.drawnTold = true;
    let told = false;
    const tell = () => { if (!told) { told = true; this.tellHost({ type: 'proovd:page:drawn' }); } };
    // Once it has been painted — or shortly after anyway, in a tab opened in the background, which is not painted
    // until somebody looks at it.
    requestAnimationFrame(() => requestAnimationFrame(tell));
    setTimeout(tell, 600);
  }
  /* A plan's own button starts that plan's preorder. The hero's does when there is one plan to start; with several
     it goes to the plans, as the closing button does, so the backer picks one. */
  preorder(planId) {
    if (!this.publicHost && !this.previewHost) return;
    if (planId) this.tellHost({ type: 'proovd:page:preorder', planId });
    else this.goToPlans();
  }
  goToPlans() {
    const heading = document.querySelector('#rewards h2');
    if (!heading) return;
    const navbar = document.querySelector('#campaign-page > header');
    const top = scrollY + heading.getBoundingClientRect().top - ((navbar ? navbar.offsetHeight : 0) + 24);
    heading.setAttribute('tabindex', '-1');
    heading.focus({ preventScroll: true });
    window.scrollTo({ top: Math.max(0, top), behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth' });
  }
  componentDidMount() {
    this.tellDrawn();
    this.drawHeroCard();
    // The Founder's own content (founder-content.js). It can arrive after the
    // first paint, so the page re-renders with it and the scenes it adds (one
    // card per product visual, one per plan or FAQ) join the entrance motion.
    this.unsubscribePage = window.ProovdPageContent ? window.ProovdPageContent.subscribe(page => this.setState({ page })) : null;
    // The check marks' icon is drawn from the page design (page-design.js), which the editor changes live.
    this.unsubscribeDesign = window.ProovdChecks ? window.ProovdChecks.subscribe(() => this.setState({ designAt: Date.now() })) : null;
    this.scheduleLogoAlignment = () => {
      cancelAnimationFrame(this.logoFrame);
      this.logoFrame = requestAnimationFrame(() => this.alignHeroLogo());
    };
    this.logoObserver = new ResizeObserver(this.scheduleLogoAlignment);
    ['hero', 'hero-media', 'campaign-logo'].forEach(id => {
      const element = document.getElementById(id);
      if (element) this.logoObserver.observe(element);
    });
    window.addEventListener('resize', this.scheduleLogoAlignment);
    this.scheduleLogoAlignment();
    if (window.ClipzyMotion) {
      this.motion = new window.ClipzyMotion(document.getElementById('campaign-page'), this.scheduleLogoAlignment);
      this.motion.start();
      if (window.ClipzyInteractions) {
        this.interactions = new window.ClipzyInteractions(document.getElementById('campaign-page'), this.motion);
        this.interactions.start();
      }
    }
    this.heroRequestedIndex = this.state.slide;
    this.heroChangeRequest = 0;
    this.heroImageCache = new Map();
    this.mediaMotion = new window.ClipzyMediaMotion(document.getElementById('hero-media'));
    this.mediaAlignment = new window.ClipzyHeroAlignment(document.getElementById('hero'));
    window.ClipzyHero = { goTo: (index, options = {}) => this.goToHero(index, options), getIndex: () => this.state.slide };
    this.loadHeroImage(1);
    this.heroDuration = 6500;
    this.heroLastTick = performance.now();
    this.restartHeroFill();
    this.heroTimer = setInterval(() => {
      const host = document.getElementById('hero-media');
      const box = host.getBoundingClientRect();
      const content = host.querySelector('.cp-content');
      const now = performance.now();
      const fill = this.ensureHeroFill();
      const blocked = this.heroAdvancing || !this.state.hPlaying || this.motion?.reduced || this.motion?.scrolling || document.hidden || box.bottom <= 0 || box.top >= innerHeight || content.matches(':hover') || host.closest('#hero').contains(document.activeElement);
      if (blocked) { fill?.pause(); this.heroLastTick = now; return; }
      if (fill) { if (fill.playState !== 'running' && fill.playState !== 'finished') fill.play(); this.heroElapsed = fill.currentTime || 0; }
      else this.heroElapsed += now - this.heroLastTick;
      this.heroLastTick = now;
      if (this.heroElapsed < this.heroDuration) return;
      this.heroAdvancing = true;
      this.navigateHero(1, false).then(ok => { if (!ok) this.restartHeroFill(); }, () => this.restartHeroFill());
    }, 250);
    this.onHeroKey = (e) => {
      if (!['ArrowLeft', 'ArrowRight'].includes(e.key) || !e.target.closest('#hero-carousel') || e.target.matches('input, textarea')) return;
      e.preventDefault(); this.navigateHero(e.key === 'ArrowRight' ? 1 : -1);
    };
    window.addEventListener('keydown', this.onHeroKey);
    this.heroPointerStart = null;
    this.onHeroPointerDown = e => { if (e.pointerType === 'touch' && e.isPrimary && !e.target.closest('button,input,a')) this.heroPointerStart = {x:e.clientX,y:e.clientY}; };
    this.onHeroPointerUp = e => { const start=this.heroPointerStart;this.heroPointerStart=null;if(!start)return;const dx=e.clientX-start.x,dy=e.clientY-start.y;if(Math.abs(dx)>48 && Math.abs(dx)>Math.abs(dy)*1.5)this.navigateHero(dx<0?1:-1); };
    const content = document.getElementById('hero-media-content');
    content.addEventListener('pointerdown',this.onHeroPointerDown);
    content.addEventListener('pointerup',this.onHeroPointerUp);
    this.onHeroPointerCancel = () => {this.heroPointerStart=null;};
    content.addEventListener('pointercancel',this.onHeroPointerCancel);
    if (window.ClipzyBenefitsBento) {
      this.benefitsBento = new window.ClipzyBenefitsBento(document.getElementById('workflow'));
    }
    if (window.ClipzyProductGallery) {
      this.productGallery = new window.ClipzyProductGallery(document.getElementById('product'));
    }
    this.founderInterview = new window.ClipzyFounderInterview(document.getElementById('maker'));
    this.founderInterview.setContent?.(this.interviewOf());
    if (window.ClipzyFeatureSuggestions) {
      this.featureSuggestions = new window.ClipzyFeatureSuggestions(document.getElementById('feature-suggestions'), {
        restoreDraft: idea => this.setState({ idea })
      });
    }
  }
  componentDidUpdate(prevProps, prevState) {
    this.tellDrawn();
    this.drawHeroCard();
    if (prevState && prevState.page !== this.state.page) {
      this.founderInterview?.setContent?.(this.interviewOf());
      requestAnimationFrame(() => {
        if (this.motion && this.motion.adopt) this.motion.adopt();
        this.scheduleLogoAlignment && this.scheduleLogoAlignment();
      });
    }
    if (this.motion) this.motion.sync(this.state);
    if (this.state.slide !== this.heroFillSlide) this.restartHeroFill();
    else this.ensureHeroFill();
    if (!this.state.hPlaying) this.heroFill?.pause();
  }
  /* The slide on show as the Founder dashboard's Live now card for its kind (2026-12-03, hero-cards.js). The hidden
     <x-dc> template keeps a copy of every id, so the card goes in the rendered page's own box. */
  drawHeroCard() {
    const box = [...document.querySelectorAll('#hero-live-card')].find(node => !node.closest('x-dc'));
    const slide = this.heroSlides()[this.state.slide];
    if (box && slide && window.ProovdHeroCards) window.ProovdHeroCards.render(box, slide, this.state.slide);
  }
  heroFillTarget() {
    return document.querySelector('#hero-media .cp-dot[aria-current="true"] .cp-dot-fill');
  }
  restartHeroFill() {
    this.heroFillSlide = this.state.slide;
    this.heroAdvancing = false;
    this.heroElapsed = 0;
    this.heroLastTick = performance.now();
    this.heroFill?.cancel();
    this.heroFill = null;
    this.ensureHeroFill();
  }
  ensureHeroFill() {
    const target = this.heroFillTarget();
    const current = this.heroFill;
    if (current && current.effect && current.effect.target === target) return current;
    const elapsed = current ? (current.currentTime || 0) : (this.heroElapsed || 0);
    current?.cancel();
    this.heroFill = null;
    if (!target || !target.animate) return null;
    const fill = target.animate([{ clipPath: 'inset(0 100% 0 0)' }, { clipPath: 'inset(0 0 0 0)' }], { duration: this.heroDuration || 6500, easing: 'linear', fill: 'forwards' });
    fill.pause();
    fill.currentTime = Math.min(elapsed, this.heroDuration || 6500);
    this.heroFill = fill;
    return fill;
  }
  componentWillUnmount() {
    if (this.unsubscribePage) this.unsubscribePage();
    if (this.unsubscribeDesign) this.unsubscribeDesign();
    if (this.mediaAlignment) this.mediaAlignment.destroy();
    if (this.mediaMotion) this.mediaMotion.destroy();
    const content = document.getElementById('hero-media-content');
    content?.removeEventListener('pointerdown',this.onHeroPointerDown);
    content?.removeEventListener('pointerup',this.onHeroPointerUp);
    content?.removeEventListener('pointercancel',this.onHeroPointerCancel);
    delete window.ClipzyHero;
    if (this.interactions) this.interactions.destroy();
    if (this.motion) this.motion.destroy();
    this.logoObserver.disconnect();
    cancelAnimationFrame(this.logoFrame);
    window.removeEventListener('resize', this.scheduleLogoAlignment);
    this.benefitsBento?.destroy();
    this.productGallery?.destroy();
    this.featureSuggestions?.destroy();
    this.founderInterview?.destroy();
    clearInterval(this.heroTimer);
    this.heroFill?.cancel();
    window.removeEventListener('keydown', this.onHeroKey);
  }
  loadHeroImage(index) {
    const item = this.heroSlides()[index], src = item.media || item.avatar;
    if (!src) return Promise.resolve();
    if (!this.heroImageCache.has(src)) {
      const image = new Image(); image.src = src;
      this.heroImageCache.set(src, image.decode().catch(() => {}));
    }
    return this.heroImageCache.get(src);
  }
  goToHero(index, options = {}) {
    const total = this.heroSlides().length;
    index = ((index % total) + total) % total;
    this.heroRequestedIndex = index;
    const request = ++this.heroChangeRequest;
    if (options.manual !== false) this.setState({ hPlaying: false });
    const commit = () => this.setState({ slide: index, hProgress: 0 });
    if (options.animate === false) { this.mediaMotion.finish(); commit(); return Promise.resolve(true); }
    return this.loadHeroImage(index).then(() => {
      if (request !== this.heroChangeRequest) return false;
      this.loadHeroImage((index + 1) % total);
      return this.mediaMotion.transition(commit, options.direction || 1);
    });
  }
  navigateHero(direction, manual = true) {
    return this.goToHero(this.heroRequestedIndex + direction, { direction, manual });
  }
  alignHeroLogo() {
    const logo = document.getElementById('campaign-logo');
    const media = document.getElementById('hero-media');
    if (!logo || !media) return;
    const header = logo.closest('header');
    const headerBox = header.getBoundingClientRect();
    const logoBox = logo.getBoundingClientRect();
    const navBox = header.querySelector('nav').getBoundingClientRect();
    // Use the layout position so entrance transforms cannot nudge the logo.
    const layoutLeft = (element) => {
      let left = 0;
      for (let node = element; node; node = node.offsetParent) left += node.offsetLeft;
      return left;
    };
    const mediaOffset = layoutLeft(media) - layoutLeft(header);
    let available = headerBox.width - logoBox.width;
    // Keep room for the navigation while it shares the logo's row.
    if (navBox.top < logoBox.bottom && navBox.bottom > logoBox.top) {
      available = Math.min(available, navBox.left - headerBox.left - logoBox.width - 28);
    }
    const offset = Math.max(0, Math.min(mediaOffset, available));
    logo.style.setProperty('--logo-offset', offset + 'px');
  }
  heroSlides() {
    return [
      { kind: 'tiktok', tab: 'TikTok', caption: 'Maya Chen’s video', link: '#', source: 'TikTok', who: '@mayaplays', media: '/assets/founder-home/demo-post-wallet.webp', mw: 787, mh: 1400, alt: 'Creator video 1', heading: '', body: '', meta: '' },
      { kind: 'tiktok', tab: 'TikTok', caption: 'Jordan Ellis’s video', link: '#', source: 'TikTok', who: '@jordanlive', media: '/assets/creator-matches/david-portrait.webp', mw: 690, mh: 1021, alt: 'Creator video 2', heading: '', body: '', meta: '' },
      { kind: 'youtube', tab: 'YouTube', caption: 'Stream Notes’ video', link: '#', source: 'YouTube', who: 'Stream Notes', handle: '@streamnotes', likes: '2.3K likes', comments: '396', comment: 'Sample comment. A viewer’s real comment about Clipzy goes here, cut off after about two lines.', channelAvatar: '/assets/founder-home/demo-post-youtube.webp', media: '/assets/founder-home/demo-post-youtube.webp', mw: 1400, mh: 792, alt: 'YouTube video', heading: 'How I turn one stream into a week of Shorts', body: '', meta: '48K views  3 days ago' },
      { kind: 'podcast', tab: 'Podcast', caption: 'The Blogpost clip', link: '#', source: 'Podcast', who: 'The Blogpost', creator: 'Jordan Pace', episodeTitle: 'The Blogpost podcast ep1', media: '/assets/founder-home/demo-podcast-art.webp', mw: 1024, mh: 1024, alt: 'The Blogpost podcast cover artwork', heading: '', body: '', meta: '' },
      { kind: 'club', tab: 'Club', caption: 'NYU Finance Club', link: '#', source: 'In person', who: 'NYU Finance Club', media: '/assets/founder-home/demo-post-club.webp', mw: 1400, mh: 792, alt: 'NYU Finance Club members at their first meeting', overlay: 'The NYU Finance Club’s 1st meeting', heading: '', body: '', meta: 'Sep 18, 2026' },
      { kind: 'tweet', tab: 'Post', caption: 'Ksenia’s post', link: '#', source: 'Post on X', who: 'Ksenia Moskalenko', media: '/assets/founder-home/x-thread-header.webp', mw: 824, mh: 199, alt: 'Ksenia Moskalenko, @kseniam0s', heading: '', body: 'Sample post. Ksenia’s real post about Clipzy goes here, word for word, at about this length.', meta: '9:41 AM  Oct 14, 2026  12.4K Views' },
      { kind: 'blog', tab: 'Blog', caption: 'The Creator Ledger', link: '#', source: 'Blog', who: 'The Creator Ledger', heading: 'The cheapest way to turn your streams into short videos', body: 'Sample excerpt. The sentence or two where the post mentions Clipzy goes here.', meta: 'Alex Morgan  Oct 2, 2026' },
      this.heroCommunity(),
      { kind: 'course', tab: 'Course', caption: 'Personal Finance Fundamentals', link: '#', source: 'Course', who: 'Taylor Brooks', media: '/assets/founder-home/demo-course-cover.webp', mw: 1400, mh: 961, alt: 'Course cover artwork', heading: 'Personal Finance Fundamentals', body: '', meta: '' }
    ];
  }
  /*
   * The hero's community card (2026-11-16): a chat-style card for the community the Founder linked on "Backers need
   * a community" — its name, logo and wording (communities.js) — rather than always Discord. The supplied reference
   * keeps its Discord server, Clip Lab; a campaign with no community linked shows a plain one.
   */
  /* The campaign's own updates (2026-11-17), as Admin wrote them, or null for the samples. An empty list is "none". */
  updatesOf() {
    const page = this.state.page && typeof this.state.page === 'object' ? this.state.page : null;
    const saved = page && page.design && page.design.updates;
    return saved && Array.isArray(saved.items) ? saved.items : null;
  }
  /* The campaign's founder interview (2026-11-16): the recording and transcript Admin added, or null for the sample. */
  interviewOf() {
    const page = this.state.page && typeof this.state.page === 'object' ? this.state.page : null;
    return page && page.interview && typeof page.interview === 'object' ? page.interview : null;
  }
  heroCommunity() {
    const page = this.state.page && typeof this.state.page === 'object' ? this.state.page : null;
    const C = window.ProovdCommunities;
    const card = { kind: 'discord', link: '#', who: 'nightowl', avatar: '/assets/founder-home/demo-avatar.webp', heading: '', meta: '' };
    if (!page || !C) {
      const discord = C && C.byId('discord');
      return Object.assign(card, { tab: 'Discord', caption: 'Clip Lab on Discord', source: 'Discord', body: 'Sample message. The member’s real message about Clipzy goes here.', community: 'Clip Lab', place: 'general', hash: true, composer: 'Message #general', icon: discord ? discord.icon : '', iconLabel: 'Discord logo' });
    }
    const name = typeof page.name === 'string' && page.name.trim() ? page.name.trim() : 'the product';
    const c = (typeof page.communityUrl === 'string' && C.forUrl(page.communityUrl.trim())) || C.other;
    const named = c.id !== 'other';
    return Object.assign(card, {
      tab: named ? c.name : 'Community', source: named ? c.name : 'Community',
      caption: named ? name + ' on ' + c.name : name + ' community',
      body: 'Sample message. The member’s real message about ' + name + ' goes here.',
      community: name, place: c.place, hash: c.hash, composer: c.composer, icon: c.icon, iconLabel: c.label
    });
  }
  renderVals() {
    const i = this.state.slide;
    const hList = this.heroSlides();
    const hN = hList.length;
    const hWindowStart = Math.max(0, Math.min(i - 2, hN - 5));
    const hP = this.state.hProgress;
    const hGo = (k) => () => this.goToHero(k, { manual: true });
    const hS = hList[i];
    const hCur = Object.assign({}, hS, {
      isTiktok: hS.kind === 'tiktok', isYoutube: hS.kind === 'youtube', isPodcast: hS.kind === 'podcast', isClub: hS.kind === 'club', isTweet: hS.kind === 'tweet',
      isBlog: hS.kind === 'blog', isDiscord: hS.kind === 'discord', isCourse: hS.kind === 'course', hasOverlay: !!hS.overlay,
      // The frame's kind for the page's styles: YouTube's own card (2026-12-03), every other slide the dashboard's card.
      frameKind: hS.kind === 'youtube' ? 'youtube' : 'card'
    });
    const saved = this.updatesOf();
    /* A saved day (`YYYY-MM-DD`) as the inbox writes it: "10 Oct" in the list, "Saturday, October 10, 2026" when open. */
    const day = (iso, style) => { const d = new Date(String(iso) + 'T00:00:00Z'); return isNaN(d.getTime()) ? '' : d.toLocaleDateString(style === 'short' ? 'en-GB' : 'en-US', style === 'short' ? { day: 'numeric', month: 'short', timeZone: 'UTC' } : { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric', timeZone: 'UTC' }); };
    const list = saved ? saved.map((item) => ({ title: item.title || '', short: day(item.date, 'short'), long: day(item.date, 'long'), lead: item.lead || '', body: item.body || '' })) : [
      { title: 'A closer look at the editor', short: '10 Oct', long: 'Saturday, October 10, 2026', lead: 'The screenshots show vertical framing, trimming, and editable captions.', body: 'Have a look through the gallery to see each part of the workflow.' },
      { title: 'Your clips. Your call.', short: '8 Oct', long: 'Thursday, October 8, 2026', lead: 'Choose what to keep from your own Twitch channel.', body: 'Download a keeper, shape the frame, and finish the captions before you export.' },
      { title: 'Start small. Follow the build.', short: '7 Oct', long: 'Wednesday, October 7, 2026', lead: 'Reserve now, with the $3 fee charged only if the campaign reaches its goal.', body: 'The plan’s price comes later, after the promised release is real and usable and you confirm the payment.' }
    ];
    const u = Math.min(this.state.update, Math.max(0, list.length - 1));
    const updates = list.map((item, n) => ({
      ...item,
      selected: n === u ? 'true' : 'false',
      bg: n === u ? 'var(--brand-raised,#ffffff)' : 'transparent',
      bar: n === u ? 'var(--brand-accent,#121212)' : 'transparent',
      select: () => this.setState({ update: n })
    }));
    const idea = this.state.idea;
    const hasIdea = idea.trim().length > 0;
    const examples = ['captions came in more styles', 'I could put my face-cam on top', 'clips could run past 30 seconds', 'it posted straight to TikTok'];
    const loveA = [
      { name: 'Maya R.', text: 'I can sort through a stream’s clips on my phone and keep the moments I actually want to post.' },
      { name: 'Alex T.', text: 'The best part is staying on my phone. I can pick a clip, trim it, and add captions without moving files around.' },
      { name: 'Jordan L.', text: 'Keep the good clips, archive the rest. That’s exactly the kind of simple workflow I wanted.' },
      { name: 'Sam K.', text: 'Being able to fix a caption before I share the clip makes a bigger difference than I expected.' },
      { name: 'Riley M.', text: 'I go through my clips from the couch after a stream. It’s nice to have everything in one place.' }
    ];
    const loveB = [
      { name: 'Jamie P.', text: 'I reserved because this fits the way I already work: short clips, quick edits, straight from my phone.' },
      { name: 'Casey W.', text: 'Finally, a place for the clips I keep meaning to do something with.' },
      { name: 'Taylor D.', text: 'The face-cam and gameplay layout makes both parts of the moment easy to follow on a vertical screen.' },
      { name: 'Morgan S.', text: 'I like being able to adjust the framing myself instead of hoping an automatic crop gets it right.' },
      { name: 'Chris B.', text: 'Having the finished clip in my camera roll makes the last step feel easy. Edit it, save it, share it.' }
    ];
    const loveWrap = (list) => list.concat(list);
    const sampleRow = (list) => loveWrap(list.map((q) => ({ text: q.text, name: q.name, hasName: true, label: 'Sample review', hasLabel: true, hasCaption: true })));
    const vals = this.pageVals();
    return Object.assign(vals, {
      rowA: vals.reviewRowA || sampleRow(loveA),
      rowB: vals.reviewRowA ? vals.reviewRowB : sampleRow(loveB),
      rowBShown: vals.reviewRowA ? vals.reviewRowB.length > 0 : true,
      ideaEmpty: this.state.idea.length === 0,
      idea: idea,
      ideaCount: idea.length,
      onIdea: (e) => { const idea = e.target.value.slice(0, 140); this.setState({ idea }); this.featureSuggestions?.saveDraft(idea); },
      submitFeatureIdea: (e) => { e.preventDefault(); this.featureSuggestions?.submit(); },
      ideaChips: examples.map((label) => ({
        label: label,
        pressed: idea === label ? 'true' : 'false',
        fg: idea === label ? 'var(--brand-accent)' : 'var(--brand-muted)',
        line: idea === label ? 'var(--brand-accent)' : 'var(--brand-control-border)',
        pick: () => this.setState({ idea: label })
      })),
      ideaShown: hasIdea ? idea : 'captions came in more styles',
      slotLine: hasIdea ? 'solid' : 'dashed',
      slotBorder: hasIdea ? 'var(--brand-accent)' : 'var(--brand-control-border)',
      slotBg: hasIdea ? 'var(--brand-raised)' : 'transparent',
      slotFg: hasIdea ? 'var(--brand-ink)' : 'var(--brand-muted)',
      updates: updates,
      updatesShown: list.length > 0,
      updateCount: list.length + (list.length === 1 ? ' update' : ' updates'),
      current: list[u] || { title: '', short: '', long: '', lead: '', body: '' },
      hCur: hCur,
      hDots: hList.map((item, k) => { return { current: k === i ? 'true' : 'false', go: hGo(k), label: 'Show ' + item.tab + ' media (' + (k + 1) + ' of ' + hN + ')' }; }),
      hNum: i + 1,
      hTotal: hN,
      hElapsed: '0:0' + Math.floor(hP * 3),
      hWave: Array.from({ length: 44 }, (_, k) => ({ h: 6 + Math.round(Math.abs(Math.sin(k * 1.7) + Math.sin(k * 0.55)) * 13), c: k / 44 < hP ? '#121212' : '#d6d6d6' })),
      hPercent: Math.round(hP * 100),
      hSegs: hList.map((x, k) => ({ w: k < i ? 100 : (k === i ? Math.round(hP * 100) : 0), go: hGo(k), label: 'Go to ' + x.tab + ' (' + (k + 1) + ' of ' + hN + ')' })),
      hPlaying: this.state.hPlaying,
      hPaused: !this.state.hPlaying,
      hPauseLabel: this.state.hPlaying ? 'Pause the carousel' : 'Play the carousel',
      hAutoLabel: this.state.hPlaying ? 'Pause auto-advance' : 'Start auto-advance',
      hCountLabel: 'Media item ' + (i + 1) + ' of ' + hN,
      hLive: this.state.hPlaying ? 'off' : 'polite',
      hDisplayCaption: hS.kind === 'podcast' ? hS.creator : hS.kind === 'course' ? 'Course preview' : hS.kind === 'blog' ? 'Blog article' : hS.caption,
      hDisplaySource: ['course','blog'].includes(hS.kind) ? '' : hS.source,
      hHasSource: !['course','blog'].includes(hS.kind),
      hTogglePlay: () => { this.heroLastTick = performance.now(); this.setState({ hPlaying: !this.state.hPlaying }); },
      hPrev: () => this.navigateHero(-1),
      hNext: () => this.navigateHero(1)
    });
  }
  /*
   * The Founder's own content, slot by slot (founder-content.js holds it). With
   * no content — the supplied reference at ?campaign=reference — every slot is
   * the original Clipzy copy, so the reference renders exactly as before. With
   * content, each slot shows what the Founder supplied; a section the Founder
   * has nothing for (no product visuals, plans or FAQs yet) is left out rather
   * than filled with Clipzy's.
   */
  pageVals() {
    const page = this.state.page && typeof this.state.page === 'object' ? this.state.page : null;
    const has = (v) => typeof v === 'string' && v.trim().length > 0;
    const list = (v) => Array.isArray(v) ? v : [];
    const safeImage = (src) => typeof src === 'string' && (/^\/(?!\/)/.test(src) || /^\.\//.test(src) || /^data:image\/(png|jpe?g|webp);base64,/i.test(src)) ? src : '';
    const safeLink = (href) => { try { const u = new URL(href); return /^https?:$/.test(u.protocol) ? u.href : ''; } catch { return ''; } };
    /* How often a plan is charged (2026-11-30, the rewards step's billing.ts): "/month", "/year", or the
       Founder's own words (" every 3 months", " once"). A plan saved before periods existed shows none. */
    const perOf = (period) => {
      if (!has(period)) return '';
      const words = period.trim().toLowerCase();
      if (words === 'month' || words === 'year') return '/' + words;
      // Offered monthly and yearly (2026-11-30): its prices are monthly; the toggle shows them by the year.
      if (words === 'both') return '/month';
      return ' ' + (/^\d/.test(words) ? 'every ' + words : words);
    };
    const money = (cents) => { const n = Number(cents) / 100; if (!Number.isFinite(n)) return ''; return '$' + (Number.isInteger(n) ? n.toLocaleString('en-US') : n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })); };
    // Two balanced lines for the hero's line-by-line entrance.
    const twoLines = (text) => {
      const words = text.trim().split(/\s+/);
      if (words.length < 2) return [text.trim(), ''];
      let best = 1, bestGap = Infinity;
      for (let k = 1; k < words.length; k++) {
        const gap = Math.abs(words.slice(0, k).join(' ').length - words.slice(k).join(' ').length);
        if (gap < bestGap) { bestGap = gap; best = k; }
      }
      return [words.slice(0, best).join(' '), words.slice(best).join(' ')];
    };

    const brand = page && has(page.name) ? page.name.trim() : 'Clipzy';
    // Admin's page editor (host=admin): what is still to write keeps a slot to click.
    const adminHost = new URLSearchParams(location.search).get('host') === 'admin';
    const logoSrc = page && page.logo ? safeImage(page.logo.src) : '';
    // The page copy is Proovd's to write: with a campaign behind the page, an
    // unwritten headline, description or story says so, never borrowing the
    // Founder's own answers or the sample's words (2026-11-15).
    const [headA, headB] = page ? twoLines(has(page.headline) ? page.headline : 'Headline not written yet') : ['Make captioned social media', 'videos, right from your phone.'];
    const founderName = page && page.founder && has(page.founder.name) ? page.founder.name.trim() : (page ? 'the founder' : 'FrOzair');
    const founderFirst = page && page.founder && has(page.founder.name) ? page.founder.name.trim().split(/\s+/)[0] : founderName;
    /* With no photo of the Founder, the first letter of their name (2026-11-30: the sample founder photo is gone).
       It is on the page's own neutral grey and ink, so it sits with any brand (a picture cannot take the brand's
       colours); with no name, the grey alone. Same idea as the app's initialPicture(). */
    const initialPhoto = (name) => {
      const letter = (Array.from(String(name || '').trim())[0] || '').toUpperCase().replace(/[<>&"']/g, '');
      const text = letter
        ? '<text x="50" y="50" dy=".35em" text-anchor="middle" font-family="DM Sans, Segoe UI, Arial, sans-serif" font-weight="600" font-size="46" fill="#121212">' + letter + '</text>'
        : '';
      return 'data:image/svg+xml,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><rect width="100" height="100" fill="#f5f5f5"/>' + text + '</svg>');
    };
    const founderPhoto = (page && page.founder && safeImage(page.founder.avatar))
      || initialPhoto(page ? (page.founder && has(page.founder.name) ? page.founder.name : '') : founderName);

    /* Product visuals: one card for each one the Founder approved. Each keeps its own shape (2026-11-20): the card
       shows the whole picture or video, sized from the width and height on file, then from the file's real size once
       it has loaded (product-gallery.js). A video's size is never on file, so it starts as 16 by 9. */
    const visuals = page ? list(page.visuals).filter((v) => v && safeImage(v.src)) : [];
    const sizeOf = (v, video) => Number(v.width) > 0 && Number(v.height) > 0 ? [Number(v.width), Number(v.height)] : (video ? [1600, 900] : [1200, 900]);
    const productTiles = visuals.map((v) => {
      const video = v.kind === 'video';
      const [shotWidth, shotHeight] = sizeOf(v, video);
      return {
        className: 'product-bento-tile product-bento-founder ' + (video ? 'product-bento-video' : 'product-bento-photo'),
        isImage: !video, isVideo: video,
        src: v.src, alt: has(v.alt) ? v.alt : brand + ' product visual',
        // Every card carries a heading and a description, as the original page's
        // do (2026-11-16) — the copy Proovd writes for this product shot, or a
        // "not written yet" placeholder, as the headline has, until it does.
        // The field each line is, for Admin's page editor (2026-11-16).
        titleKey: 'visual.' + v.id + '.title', bodyKey: 'visual.' + v.id + '.body',
        titleEmpty: has(v.title) ? 'false' : 'true', bodyEmpty: has(v.body) ? 'false' : 'true',
        hasTitle: true, title: has(v.title) ? v.title.trim() : 'Heading not written yet',
        // A shot with no description shows none (2026-11-16) — no placeholder, no empty line. Only Admin's editor,
        // where the description is written, keeps its "not written yet" slot to click.
        hasBody: has(v.body) || adminHost, body: has(v.body) ? v.body.trim() : 'Description not written yet.',
        hasText: true,
        width: shotWidth, height: shotHeight,
        // Taller than wide, it stands whole on the card's tint; otherwise it is the card's top, edge to edge
        // (product-gallery.css). Said again from the file's real size once it has loaded (product-gallery.js).
        shape: shotHeight > shotWidth ? 'tall' : 'wide'
      };
    });
    /* "Keep the moment" shows the Founder's product shot — their first picture — and the reference's own product
       shot until there is one (2026-11-16; it showed a launch email). The Founder's picture is shown whole, at its
       own shape, inside the frame (2026-11-20; it used to be cut to the frame). The reference's own shot keeps its
       design: a phone rising from the frame's foot. */
    const shotVisual = visuals.find((v) => v.kind !== 'video');
    /* Admin can put another picture here (2026-11-20, content.workflowShot): it stands where the Founder's would and
       is shown the same way. With none set, the Founder's first picture stays. */
    const adminShot = page && page.workflowShot && safeImage(page.workflowShot.src) ? page.workflowShot : null;
    const ownShot = adminShot || shotVisual;
    /* With neither, the frame stays empty and says it is a placeholder (2026-11-30: the sample product shot is gone;
       a product shot is something the Founder uploads). */
    const shot = ownShot
      ? { src: ownShot.src, alt: has(ownShot.alt) ? ownShot.alt : brand + ' product shot', width: sizeOf(ownShot, false)[0], height: sizeOf(ownShot, false)[1], kind: 'own' }
      : { src: '', alt: '', width: 636, height: 856, kind: 'empty' };
    /* "Good moments deserve another view" holds a video (2026-11-16): the Founder's first video, else a placeholder. */
    const storyVideo = visuals.find((v) => v.kind === 'video');
    // The frame takes the video's own shape (2026-11-17): the Founder's as uploaded, or the sample's, a phone video of
    // 540 by 800. A video's size is not on file, so a Founder's starts as 16:9 and takes its real shape once it has
    // loaded (2026-11-20, product-gallery.js).
    const storySize = storyVideo ? (Number(storyVideo.width) > 0 && Number(storyVideo.height) > 0 ? [Number(storyVideo.width), Number(storyVideo.height)] : [16, 9]) : [540, 800];

    /* Reviews (2026-11-16): a campaign's page shows its own, as Admin wrote them, and only once Admin switches the
       section on with at least one review — never the reference's samples. Few reviews make one row; each row
       repeats until it is long enough to drift without a gap. */
    const reviewsDesign = page && page.design && page.design.reviews && typeof page.design.reviews === 'object' ? page.design.reviews : null;
    const reviews = reviewsDesign ? list(reviewsDesign.items).filter((r) => r && has(r.quote)).map((r) => ({
      text: r.quote.trim(), name: has(r.name) ? r.name.trim() : '', hasName: has(r.name), label: has(r.label) ? r.label.trim() : '', hasLabel: has(r.label), hasCaption: has(r.name) || has(r.label)
    })) : [];
    const loveShown = !page || (!!reviewsDesign && reviewsDesign.on === true && reviews.length > 0);
    const fill = (row) => { if (!row.length) return row; let out = row; while (out.length < 6) out = out.concat(row); return out.concat(out); };
    const reviewRowA = page ? fill(reviews.length > 3 ? reviews.filter((_, i) => i % 2 === 0) : reviews) : null;
    const reviewRowB = page ? fill(reviews.length > 3 ? reviews.filter((_, i) => i % 2 === 1) : []) : null;

    /* Plans: the Founder's reward packages, the second one highlighted as the rewards step shows it. */
    const founderPlans = page ? list(page.plans).filter((p) => p && has(p.title)) : [];
    const highlight = founderPlans.length > 1 ? 1 : 0;
    /* A plan offered monthly and yearly (billingPeriod 'both', 2026-11-30, the owner: "in the campaign page that should
       translate to a yearly price toggle"): Monthly shows its prices as they are, Yearly twelve times them. */
    const isBoth = (p) => has(p.billingPeriod) && p.billingPeriod.trim().toLowerCase() === 'both';
    const plansBoth = founderPlans.some(isBoth);
    const yearly = plansBoth && this.state.yearly;
    const byYear = (p) => yearly && isBoth(p);
    const plans = founderPlans.map((p, i) => ({
      // The reward package this plan is, and its button's press (the public campaign page only; see `preorder`).
      id: has(p.id) ? p.id : '',
      preorder: () => this.preorder(has(p.id) ? p.id : null),
      headingId: 'plan-founder-' + i,
      titleKey: 'reward.' + p.id + '.title', featuresKey: 'reward.' + p.id + '.contents', descriptionKey: 'reward.' + p.id + '.fulfillment_commitment',
      order: i === highlight ? '0' : '1',
      title: p.title.trim(),
      price: money(byYear(p) ? Number(p.priceCents) * 12 : p.priceCents),
      per: byYear(p) ? '/year' : perOf(p.billingPeriod),
      // A perk can carry a description after " — " (perkLine.ts, 2026-11-16), shown smaller under its name. Admin's
      // editor keeps the whole line as one piece of text, so editing it there never drops the description.
      features: list(p.features).filter(has).map((line) => {
        const at = adminHost ? -1 : line.indexOf(' — ');
        return at < 0 ? { text: line, hasDetail: false, detail: '' } : { text: line.slice(0, at), hasDetail: true, detail: line.slice(at + 3) };
      }),
      hasDescription: has(p.description), description: has(p.description) ? p.description.trim() : '',
      buttonClass: i === highlight ? 'plan-preorder campaign-primary' : 'plan-preorder',
      hasLater: !!p.afterLaunchPriceCents && money(p.afterLaunchPriceCents) !== '', later: p.afterLaunchPriceCents ? money(byYear(p) ? Number(p.afterLaunchPriceCents) * 12 : p.afterLaunchPriceCents) + (byYear(p) ? '/year' : perOf(p.billingPeriod)) : ''
    }));

    const faqs = page ? list(page.faqs).filter((f) => f && has(f.question) && has(f.answer)).map((f, i) => ({ question: f.question.trim(), answer: f.answer.trim(), open: i === 0, questionKey: 'faq.' + f.id + '.question', answerKey: 'faq.' + f.id + '.answer' })) : [];

    /* Funding: the Founder's order threshold and the real backer count. Zero says
       "Be the first" (§30: no number nobody produced); the deadline needs a date. */
    const fmt = (n) => n.toLocaleString('en-US');
    const goal = page && Number(page.orderThreshold) > 0 ? Math.trunc(page.orderThreshold) : 0;
    const backers = page && Number(page.backers) > 0 ? Math.trunc(page.backers) : 0;
    const fundingPercent = page ? (goal ? Math.min(100, Math.round(backers / goal * 1000) / 10) : 0) : 82.4;
    const now = Date.now();
    const opensAt = page && page.opensAt ? Date.parse(page.opensAt) : NaN;
    const closesAt = page && page.closesAt ? Date.parse(page.closesAt) : NaN;
    const daysLeft = Number.isFinite(closesAt) && closesAt > now ? Math.ceil((closesAt - now) / 864e5) : 0;
    const fundingDays = Number.isFinite(opensAt) && opensAt > now
      ? 'Opens ' + new Date(opensAt).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })
      : daysLeft ? (daysLeft === 1 ? '1 day left' : daysLeft + ' days left') : '';
    const ofGoal = goal ? ' of ' + fmt(goal) : '';

    /* The community the Founder linked (communities.js): its name, logo, colour and wording, never assumed Discord
       (2026-11-16). With none linked a campaign shows no button; the reference keeps its disabled Discord one. */
    const communityHref = page && has(page.communityUrl) ? safeLink(page.communityUrl.trim()) : '';
    const community = communityHref && window.ProovdCommunities ? window.ProovdCommunities.forUrl(communityHref) : null;
    const checks = window.ProovdChecks ? window.ProovdChecks.current() : null;

    return {
      brandHomeLabel: brand + ' campaign home',
      logoImage: !!logoSrc, logoText: !logoSrc, logoSrc, logoAlt: page && page.logo && has(page.logo.alt) ? page.logo.alt : brand + ' logo',
      logoWord: page ? brand : 'clipzy.',
      heroCarouselLabel: 'Where ' + brand + ' has come up',
      headA, headB,
      // Which copy still shows its placeholder: the editor clears it as you start typing.
      headlineEmpty: page && !has(page.headline) ? 'true' : 'false',
      descriptionEmpty: page && !has(page.description) ? 'true' : 'false',
      storyEmpty: page && !has(page.story) ? 'true' : 'false',
      heroDescription: page ? (has(page.description) ? page.description.trim() : 'Description not written yet.') : 'You’ve already spent hours making the content. Give the best moments a life beyond the stream, without spending the rest of your night editing.',
      fundingSample: !page, fundingFounder: !!page,
      fundingLead: backers ? fmt(backers) : 'Be the first',
      fundingRest: backers ? ofGoal + ' preordered' : ofGoal + ' to preorder',
      plansRest: backers ? ofGoal + ' reserved' : ofGoal + ' to reserve',
      fundingDaysShown: !!fundingDays, fundingDays,
      fundingPercent: String(fundingPercent),
      fundingValueText: page ? fmt(backers) + ofGoal + ' preorders' : '412 of 500 preorders',
      plansValueText: page ? fmt(backers) + ofGoal + ' reserved' : '412 of 500 reserved',
      productShown: productTiles.length > 0,
      productTiles,
      productCount: String(productTiles.length),
      productLabel: brand + (page ? ' product visuals' : ' product screenshots'),
      storyText: page ? (has(page.story) ? page.story.trim() : 'Story not written yet.') : 'Your stream keeps moving. Clipzy helps you revisit the moments, pick your favorites, and make them ready for a vertical feed.',
      // Without the Founder's own video the story has no frame at all, its words alone (2026-12-03: the owner took
      // the sample video away). The frame stays in the page, hidden, so the motion set up before the content arrives
      // still has it when a video comes (choreography.js).
      storyHasVideo: Boolean(storyVideo),
      storyVideoPlaceholder: storyVideo ? 'false' : 'true',
      storyVideoRatio: storySize[0] + ' / ' + storySize[1],
      // The same shape as two numbers, which the frame is sized from (story-video.css).
      storyVideoWidth: storySize[0], storyVideoHeight: storySize[1],
      storyVideoShape: storySize[1] > storySize[0] ? 'tall' : 'wide',
      // A moment in, so the frame shows a picture before it plays (the URL's own fragment, never sent to the server).
      storyVideoSrc: storyVideo ? (storyVideo.src.includes('#') ? storyVideo.src : storyVideo.src + '#t=0.1') : '',
      storyVideoLabel: storyVideo ? (has(storyVideo.alt) ? storyVideo.alt : brand + ' video') : '',
      storyPlayLabel: 'Play the ' + brand + ' video',
      playStoryVideo: (e) => {
        const frame = e.currentTarget.closest('.story-aperture');
        const video = frame && frame.querySelector('video');
        if (!video) return;
        const stop = () => { frame.dataset.playing = 'false'; video.controls = false; };
        if (!video.dataset.wired) { video.dataset.wired = 'true'; video.addEventListener('ended', stop); }
        frame.dataset.playing = 'true';
        video.controls = true;
        const played = video.play();
        if (played && played.catch) played.catch(stop);
        video.focus({ preventScroll: true });
      },
      workflowShot: shot.src, workflowShotAlt: shot.alt, workflowShotWidth: shot.width, workflowShotHeight: shot.height,
      workflowShotKind: shot.kind,
      workflowShotShown: !!ownShot,
      // A campaign with no picture of its own shows the reference's, marked as a placeholder.
      workflowShotPlaceholder: !ownShot ? 'true' : 'false',
      workflowCaptionShown: !page || !!ownShot,
      // The caption is the first picture's own heading, so it goes only with that picture; Admin's carries the name.
      workflowCaption: page ? (!adminShot && shotVisual && has(shotVisual.title) ? shotVisual.title.trim() : brand) : 'Clipzy’s current app  iPhone & Android',
      checkPath: checks ? window.ProovdChecks.path(checks.icon) : 'm5 12 4 4L19 6',
      ideaStem: 'I wish ' + brand + ' could…',
      ideaLabel: 'Your feature suggestion for ' + brand,
      loveShown, reviewRowA, reviewRowB,
      loveHeading: reviewsDesign && has(reviewsDesign.heading) ? reviewsDesign.heading.trim() : 'Here’s what people like you are saying about ' + brand + '.',
      plansShown: !page || plans.length > 0,
      plansSample: !page,
      // The sample's own three plans (2026-11-20): each button says which was pressed, as a Founder's plans do, so a
      // demo's preview of the checkout form opens for it. Like theirs, it says so only to a host that listens.
      sampleFoundingPreorder: () => this.preorder('sample-founding'),
      sampleCreatorPreorder: () => this.preorder('sample-creator'),
      samplePlusPreorder: () => this.preorder('sample-plus'),
      plans,
      planCount: String(page ? plans.length : 3),
      plansBoth,
      plansMonthlyPressed: yearly ? 'false' : 'true',
      plansYearlyPressed: yearly ? 'true' : 'false',
      showMonthly: () => this.setState({ yearly: false }),
      showYearly: () => this.setState({ yearly: true }),
      interviewHeading: '3 mins with ' + founderFirst,
      interviewIntro: 'The story behind ' + brand + ', in 3 mins.',
      founderName, founderPhoto,
      mailName: page ? founderName : 'Fr0zair',
      founderPhotoAlt: founderName + ', creator of ' + brand,
      founderTopic: 'Why I’m building ' + brand,
      communityLinked: !!communityHref, communitySample: !page,
      communityHref,
      communityId: community ? community.id : 'other',
      communityLabel: community ? community.join : 'Join the community',
      communityIcon: community ? community.icon : '',
      communityColor: community ? community.color : 'var(--brand-solid,#121212)',
      communityInk: community ? community.ink : 'var(--brand-on-solid,#FFFFFF)',
      communityLine: page ? (communityHref ? founderFirst + ' shares every change ' + (community ? community.where : 'with the community') + ' before it lands here.' : founderFirst + ' will share every change here as the campaign moves.') : 'Fr0zair posts every change in the Discord before it lands here.',
      faqsShown: !page || faqs.length > 0,
      faqsSample: !page,
      faqs,
      // The hero's button: the one plan when there is only one, otherwise on to the plans (see `preorder`).
      heroPreorder: () => this.preorder(founderPlans.length === 1 && has(founderPlans[0].id) ? founderPlans[0].id : null),
      // On the public campaign page payments are live, so the footer says nothing else; it offers a backer whose
      // link is lost the way to a new one, which the page holding this one opens.
      paymentsNote: !this.publicHost,
      recoverShown: this.publicHost,
      recoverPreorder: () => this.tellHost({ type: 'proovd:page:recover' }),
      footerWord: page ? brand : 'clipzy',
      footerSample: !page,
      footerFounder: !!page,
      footerNote: brand + ' campaign preview. Reviews and updates shown here are illustrative until the campaign opens.'
    };
  }
});
