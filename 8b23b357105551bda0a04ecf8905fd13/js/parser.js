/* Free (₱0) built-in Filipino catering menu parser. Works offline, no AI needed.
   Understands lines like:
     Pancit Malabon - 850 / 1500
     Lumpiang Shanghai  Medium 450  Large 800
     Leche Flan ₱350
     Kare-Kare (Medium Bilao 8-10 pax) - Php 1,200
   and headings like "PANCIT", "Desserts:". */
(function () {
  const CATS = [
    ['Pancit & Noodles', /pancit|noodle|bihon|canton|sotanghon|palabok|malabon|lomi|mami|pasta|spaghetti|bam-?i/i],
    ['Lumpia & Merienda', /lumpia|lumpiang|empanada|siomai|sio mai|turon|banana cue|camote cue|meryenda|merienda|kikiam|fish ?ball|puto\b(?! ?cheese)|kutsinta\b.*merienda|sandwich|pandesal/i],
    ['Desserts & Kakanin', /dessert|kakanin|leche flan|flan|cake|biko|sapin|kutsinta|maja|suman|puto bumbong|cassava|ube|halo-?halo|leche|buko|pandan|bibingka|pichi|palitaw|mais|graham|leche plan|tart|brownie|cookie/i],
    ['Drinks', /drink|juice|gulaman|sago|iced tea|lemonade|shake|coffee|soda|buko juice|cucumber/i],
    ['Bilao & Party Trays', /bilao|party tray|tray|platter|bundle|package|package|feast/i],
    ['Viands / Ulam', /ulam|viand|adobo|kare|kaldereta|mechado|menudo|afritada|sisig|lechon|pork|chicken|beef|fish|bangus|tilapia|sinigang|bicol|dinuguan|pinakbet|chop suey|chopsuey|humba|pata|crispy|fried|inihaw|bbq|barbecue|giniling|embutido|galantina|relleno|morcon|tapa|longganisa|tocino|seafood|shrimp|hipon|squid|caldereta|estofado|igado|bistek|nilaga|bulalo|tinola/i],
  ];
  const HEADINGS = [
    ['Pancit & Noodles', /^(pancit|noodles?)\b/i], ['Lumpia & Merienda', /^(lumpia|merienda|meryenda|snacks?)\b/i],
    ['Desserts & Kakanin', /^(desserts?|kakanin|sweets)\b/i], ['Drinks', /^(drinks?|beverages?)\b/i],
    ['Bilao & Party Trays', /^(bilao|party trays?|trays?|packages?)\b/i], ['Viands / Ulam', /^(viands?|ulam|main( dishes)?|rice meals?)\b/i],
  ];
  function guessCategory(name, heading) {
    for (const [c, re] of CATS) if (re.test(name)) return c;
    return heading || 'Others';
  }
  const num = (s) => Math.round(parseFloat(String(s).replace(/,/g, '')));
  const PRICE = /(?:₱|php|p(?=\s?\d))?\s*(\d{1,3}(?:,\d{3})+|\d{2,6})(?:\.\d{1,2})?/gi;

  function defaultSizes(cat, prices, labels) {
    if (prices.length === 0) {
      if (cat === 'Desserts & Kakanin') return [{ label: 'Small Bilao', price: 0 }, { label: 'Large Bilao', price: 0 }];
      if (cat === 'Drinks') return [{ label: '1 Litre', price: 0 }, { label: '1 Gallon', price: 0 }];
      if (cat === 'Lumpia & Merienda') return [{ label: 'Small Tray (30 pcs)', price: 0 }, { label: 'Large Tray (60 pcs)', price: 0 }];
      return [{ label: 'Medium Bilao (8-10 pax)', price: 0 }, { label: 'Large Bilao (15-20 pax)', price: 0 }];
    }
    if (labels && labels.length === prices.length) return prices.map((p, i) => ({ label: labels[i], price: p }));
    if (prices.length === 1) return [{ label: 'Per order', price: prices[0] }];
    const tray = ['Medium Bilao (8-10 pax)', 'Large Bilao (15-20 pax)', 'XL Bilao (25-30 pax)'];
    if (prices.length === 3 && cat !== 'Desserts & Kakanin') return [{ label: 'Solo', price: prices[0] }, { label: tray[0], price: prices[1] }, { label: tray[1], price: prices[2] }];
    return prices.map((p, i) => ({ label: tray[i] || `Size ${i + 1}`, price: p }));
  }

  function parseMenuText(text) {
    const out = []; let heading = null;
    const lines = String(text || '').split(/\r?\n/).map((l) => l.replace(/\s+/g, ' ').trim()).filter(Boolean);
    for (const raw of lines) {
      // drop "8-10 pax" / "(good for 10)" hints so they are not read as prices
      const line = raw.replace(/\([^)]*\b(?:pax|persons?|people|good for)\b[^)]*\)/gi, ' ').replace(/\b\d+\s*[-–]\s*\d+\s*(?:pax|persons?|people)\b/gi, ' ').replace(/\bgood for\s*\d+(?:\s*[-–]\s*\d+)?\b/gi, ' ').replace(/\s+/g, ' ').trim();
      if (!line) continue;
      const hasPrice = /\d{2,}/.test(line);
      if (!hasPrice) {
        const bare = line.replace(/[:\-–]+$/, '').trim();
        const h = HEADINGS.find(([, re]) => re.test(bare));
        const wordCount = bare.split(' ').length;
        if (h && (wordCount === 1 || /:$/.test(line) || /^(party trays?|main dishes|rice meals?)$/i.test(bare))) { heading = h[0]; continue; }
        if (/^(menu|price|prices|order|contact|call|text|viber|fb|facebook)\b/i.test(line)) continue;
        // dish without price
        if (line.length >= 3 && line.length < 80 && /[a-z]/i.test(line)) {
          const name = line.replace(/^[-•*\d.)\s]+/, '').trim();
          if (name.length >= 3) { const cat = guessCategory(name, heading); out.push({ name: titleCase(name), description: describe(titleCase(name), cat), category: cat, sizes: defaultSizes(cat, []), confidence: 0.4, notes: 'No price found - please add the price.' }); }
        }
        continue;
      }
      // labelled sizes? e.g. "Small 300 / Medium 500 / Large 900", "Solo 150"
      const labelled = [];
      const lre = /(solo|small|medium|med|large|lg|xl|bilao|regular|half|whole|\d+\s*(?:pcs|pieces|pax|l|liter|litre|gallon|gal))\s*[-:]?\s*(?:₱|php|p)?\s*(\d{1,3}(?:,\d{3})+|\d{2,6})/gi;
      let m; while ((m = lre.exec(line))) labelled.push({ label: m[1].trim(), price: num(m[2]) });
      let nameEnd = line.search(/(?:[-–—:]|\s)(?:₱|php)?\s*\d|(solo|small|medium|med|large|lg|xl|bilao|regular)\s*[-:]?\s*(?:₱|php)?\s*\d/i);
      let name = (nameEnd > 0 ? line.slice(0, nameEnd) : line.replace(PRICE, '')).replace(/[-–—:.•]+$/, '').replace(/^[-•*\d.)\s]+/, '').trim();
      name = name.replace(/\((?:₱|php)?\s*[\d,.\s/₱php]+\)/gi, '').trim();
      if (!name) continue;
      let sizes;
      if (labelled.length) {
        sizes = labelled.map((x) => ({ label: prettyLabel(x.label), price: x.price }));
      } else {
        const prices = []; let pm; const rest = nameEnd > 0 ? line.slice(nameEnd) : line;
        PRICE.lastIndex = 0; while ((pm = PRICE.exec(rest))) prices.push(num(pm[1]));
        // pax hints in name area e.g. "8-10 pax" are not prices: already excluded by slice
        const cat0 = guessCategory(name, heading);
        sizes = defaultSizes(cat0, prices);
      }
      const cat = guessCategory(name, heading);
      out.push({ name: titleCase(name), description: describe(titleCase(name), cat), category: cat, sizes, confidence: 0.6, notes: '' });
    }
    return out;
  }
  function prettyLabel(l) {
    const s = l.toLowerCase();
    if (s === 'solo') return 'Solo';
    if (s === 'small') return 'Small';
    if (s === 'medium' || s === 'med') return 'Medium Bilao (8-10 pax)';
    if (s === 'large' || s === 'lg') return 'Large Bilao (15-20 pax)';
    if (s === 'xl') return 'XL Bilao (25-30 pax)';
    return l.charAt(0).toUpperCase() + l.slice(1);
  }
  function titleCase(s) { return s.length > 3 && s === s.toUpperCase() ? s.toLowerCase().replace(/\b\w/g, (c) => c.toUpperCase()) : s; }

  const DESC = {
    'Pancit & Noodles': (n) => `${n}, cooked fresh to order with vegetables and savoury toppings. A party favourite, packed in a bilao ready to share.`,
    'Viands / Ulam': (n) => `Home-cooked ${n}, made the traditional Filipino way with love. Perfect for family gatherings and celebrations.`,
    'Bilao & Party Trays': (n) => `${n}, a generous party tray made fresh for your special occasion.`,
    'Lumpia & Merienda': (n) => `Crispy, freshly made ${n}. A crowd-pleasing merienda for any get-together.`,
    'Desserts & Kakanin': (n) => `Sweet, homemade ${n}, a delightful way to finish any celebration.`,
    'Drinks': (n) => `Refreshing ${n}, made fresh for your guests.`,
    'Others': (n) => `${n}, freshly prepared by Lola Jing's for your special occasion.`,
  };
  function describe(name, cat) { return (DESC[cat] || DESC.Others)(name); }

  window.LolaParser = { parseMenuText, guessCategory };
})();
