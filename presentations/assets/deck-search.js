/* Keyword search for the presentation portal. No DOM access, so the Python tests can run it in Node. */
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory();
  else root.DeckSearch = factory();
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";
  // Must match STOPWORDS, TOKEN_CHUNK, TOKEN_PART, fold(), and analyze() in scripts/presentations/build.py.
  const STOPWORDS = new Set(`a about after all also am an and any are as at be been but by can could did do does
    for from had has have how i if in into is it its just me more my no not of on or our out so than that the their
    them then there these they this those to too us was we were what when where which while who why will with would
    you your http https www com`.split(/\s+/));
  const CHUNK = /[a-z0-9]+(?:[._'\u2019-][a-z0-9]+)*/g;
  const PART = /[a-z]+|[0-9]+/g;
  const ORIGINAL_CHUNK = /[\p{L}\p{N}]+(?:[._'\u2019-][\p{L}\p{N}]+)*/gu;
  const FIELDS = [[1, "title"], [2, "event"], [4, "category"], [8, "file name"], [16, "description"],
    [32, "slide headings"], [64, "slide text"]];
  const WEIGHT = { exact: 1, stem: 0.95, synonym: 0.9, prefix: 0.75, fuzzy: 0.6 };
  const PREFIX_LIMIT = 50;
  const FUZZY_LIMIT = 10;
  const SYNONYMS = [
    ["ag", "ags", "availability group", "availability groups"],
    ["adr", "accelerated database recovery"],
    ["iqp", "intelligent query processing"],
    ["pvs", "persistent version store"],
    ["rcsi", "read committed snapshot isolation", "read committed snapshot"],
    ["tde", "transparent data encryption"],
    ["mi", "managed instance"],
    ["aks", "azure kubernetes service"],
    ["k8s", "kubernetes"],
    ["dmv", "dmvs", "dynamic management view", "dynamic management views"],
    ["xe", "xevent", "xevents", "extended events"],
    ["tlog", "transaction log"],
    ["vlf", "vlfs", "virtual log file", "virtual log files"],
    ["psp", "parameter sensitive plan"],
    ["cdc", "change data capture"],
    ["ssms", "management studio"],
    ["llm", "llms", "large language model", "large language models"],
    ["rag", "retrieval augmented generation"],
    ["ai", "artificial intelligence"],
    ["ha", "high availability"],
    ["dr", "disaster recovery"],
    ["fci", "failover cluster instance", "failover cluster"],
    ["pitr", "point time restore"],
    ["rls", "row level security"],
    ["ddm", "dynamic data masking"],
    ["hekaton", "memory oltp", "inmemory"],
    ["bpe", "buffer pool extension"],
    ["postgres", "postgresql"],
    ["perf", "performance"],
    ["db", "database"],
    ["vnet", "virtual network"],
    ["tsql", "transactsql", "transact sql"]
  ];

  const fold = text => String(text).normalize("NFKC").toLowerCase().normalize("NFKD").replace(/[\u0300-\u036f]/g, "");
  const keepPart = part => !STOPWORDS.has(part) && !(part.length === 1 && /[a-z]/.test(part)) &&
    !(/^[0-9]+$/.test(part) && part.length > 6);
  const splitChunk = chunk => {
    const pieces = chunk.match(PART) || [];
    const joined = pieces.join("");
    return {
      kept: pieces.filter(keepPart),
      compound: pieces.length > 1 && /[a-z]/.test(joined) && joined.length <= 40 ? joined : ""
    };
  };
  const analyze = text => {
    const terms = [], parts = [];
    for (const chunk of fold(text).match(CHUNK) || []) {
      const { kept, compound } = splitChunk(chunk);
      terms.push(...kept);
      parts.push(...kept);
      if (compound) terms.push(compound);
    }
    return { terms, parts };
  };

  // Light English stemmer, applied to both the query and the index vocabulary in the browser.
  const undouble = word => /([b-df-hj-km-np-rtv-y])\1$/.test(word) ? word.slice(0, -1) : word;
  const stem = word => {
    if (word.length < 4 || /[0-9]/.test(word)) return word;
    let w = word;
    if (w.endsWith("sses")) w = w.slice(0, -2);
    else if (w.endsWith("ies") && w.length > 4) w = w.slice(0, -3) + "y";
    else if (/(?:x|ch|sh)es$/.test(w)) w = w.slice(0, -2);
    else if (w.endsWith("s") && !/(?:ss|us|is)$/.test(w)) w = w.slice(0, -1);
    if (w.length > 5 && w.endsWith("ing")) w = undouble(w.slice(0, -3));
    else if (w.length > 4 && w.endsWith("ed")) w = undouble(w.slice(0, -2));
    if (w.length > 3 && w.endsWith("e")) w = w.slice(0, -1);
    return w;
  };

  // Optimal string alignment distance, abandoned once it exceeds limit.
  const editDistance = (a, b, limit) => {
    if (Math.abs(a.length - b.length) > limit) return limit + 1;
    let before = null, previous = Array.from({ length: b.length + 1 }, (_, i) => i);
    for (let i = 1; i <= a.length; i++) {
      const current = [i];
      let best = i;
      for (let j = 1; j <= b.length; j++) {
        const cost = a[i - 1] === b[j - 1] ? 0 : 1;
        let value = Math.min(previous[j] + 1, current[j - 1] + 1, previous[j - 1] + cost);
        if (before && i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) {
          value = Math.min(value, before[j - 2] + 1);
        }
        current.push(value);
        best = Math.min(best, value);
      }
      if (best > limit) return limit + 1;
      before = previous;
      previous = current;
    }
    return previous[b.length];
  };

  // Split text into marked and unmarked runs without changing it; isMatch receives indexed terms.
  const segments = (value, isMatch) => {
    const text = String(value);
    const output = [];
    let last = 0;
    for (const match of text.matchAll(ORIGINAL_CHUNK)) {
      if (!analyze(match[0]).terms.some(isMatch)) continue;
      if (match.index > last) output.push({ text: text.slice(last, match.index), mark: false });
      output.push({ text: match[0], mark: true });
      last = match.index + match[0].length;
    }
    if (last < text.length) output.push({ text: text.slice(last), mark: false });
    return output;
  };

  const fieldNames = mask => FIELDS.filter(([bit]) => mask & bit).map(([, name]) => name);

  // Query words for one token: a lone joined word such as T-SQL or k8s stays whole, because word
  // pairs are indexed only between separate parts.
  const queryWords = text => {
    const units = (fold(text).match(CHUNK) || []).map(chunk => ({ text: chunk, ...splitChunk(chunk) }));
    const words = units.length === 1 && units[0].compound && units[0].kept.length <= 1
      ? [units[0].compound] : units.flatMap(unit => unit.kept);
    return { units, words };
  };

  // Split a query into plain words, "quoted phrases", and -excluded words or phrases.
  const tokenize = text => {
    const tokens = [];
    for (const match of String(text).matchAll(/(-?)"([^"]*)"?|(\S+)/g)) {
      if (match[3] !== undefined) {
        const negated = match[3].length > 1 && match[3].startsWith("-");
        tokens.push({ text: negated ? match[3].slice(1) : match[3], negated, quoted: false, end: match.index + match[0].length });
      } else {
        tokens.push({ text: match[2], negated: match[1] === "-", quoted: true, end: match.index + match[0].length });
      }
    }
    return tokens;
  };

  const createEngine = index => {
    if (!index || index.version !== 1 || !Array.isArray(index.ids) || !index.terms || !index.pairs) {
      throw new Error("Unsupported search index");
    }
    const { ids, terms, pairs } = index;
    const total = ids.length;
    const vocabulary = Object.keys(terms).sort();
    const byStem = new Map();
    for (const term of vocabulary) {
      const key = stem(term);
      if (!byStem.has(key)) byStem.set(key, []);
      byStem.get(key).push(term);
    }
    const synonymGroups = SYNONYMS.map(group => group.map(member => queryWords(member).words));
    const synonymIndex = new Map();
    synonymGroups.forEach((group, number) => group.forEach(parts => synonymIndex.set(parts.map(stem).join(" "), number)));
    const termCount = term => terms[term] ? terms[term].length / 3 : 0;
    const idf = count => Math.log(1 + (total - count + 0.5) / (count + 0.5));
    const cache = new Map();
    const postings = term => {
      if (!cache.has(term)) {
        const list = terms[term] || [], decoded = [];
        for (let i = 0, doc = 0; i < list.length; i += 3) decoded.push([doc += list[i], list[i + 1] / 100, list[i + 2]]);
        cache.set(term, decoded);
      }
      return cache.get(term);
    };
    const pairPostings = key => {
      const list = pairs[key] || [], decoded = [];
      for (let i = 0, doc = 0; i < list.length; i += 2) decoded.push([doc += list[i], list[i + 1]]);
      return decoded;
    };
    const prefixed = word => {
      let low = 0, high = vocabulary.length;
      while (low < high) {
        const middle = (low + high) >> 1;
        if (vocabulary[middle] < word) low = middle + 1; else high = middle;
      }
      const found = [];
      for (let i = low; i < vocabulary.length && vocabulary[i].startsWith(word); i++) {
        if (vocabulary[i] !== word) found.push(vocabulary[i]);
      }
      return found.sort((a, b) => termCount(b) - termCount(a)).slice(0, PREFIX_LIMIT);
    };
    const similar = word => {
      if (word.length < 4 || /[0-9]/.test(word)) return [];
      const limit = word.length >= 8 ? 2 : 1;
      let best = limit + 1, found = [];
      for (const term of vocabulary) {
        if (/[0-9]/.test(term)) continue;
        const distance = editDistance(word, term, Math.min(limit, best));
        if (distance < best) { best = distance; found = [term]; } else if (distance === best && distance <= limit) found.push(term);
      }
      return found.sort((a, b) => termCount(b) - termCount(a)).slice(0, FUZZY_LIMIT);
    };

    // A group is the set of indexed terms that can stand in for one query word.
    const expand = (word, { prefix = false, loose = true, notes = null } = {}) => {
      const group = new Map();
      const add = (term, weight) => {
        if (terms[term] && (group.get(term) || 0) < weight) group.set(term, weight);
      };
      add(word, WEIGHT.exact);
      if (loose === "exact") return group;
      for (const term of byStem.get(stem(word)) || []) add(term, WEIGHT.stem);
      if (!loose) return group;
      const synonyms = synonymIndex.get(stem(word));
      if (synonyms !== undefined) {
        for (const parts of synonymGroups[synonyms]) {
          if (parts.length !== 1) continue;
          add(parts[0], WEIGHT.synonym);
          for (const term of byStem.get(stem(parts[0])) || []) add(term, WEIGHT.synonym * WEIGHT.stem);
        }
      }
      if ((prefix || !group.size) && word.length >= 3) for (const term of prefixed(word)) add(term, WEIGHT.prefix);
      if (!group.size) {
        const close = similar(word);
        for (const term of close) {
          add(term, WEIGHT.fuzzy);
          for (const variant of byStem.get(stem(term)) || []) add(variant, WEIGHT.fuzzy * WEIGHT.stem);
        }
        if (close.length && notes) notes.fuzzy.push([word, close.slice(0, 3)]);
      }
      return group;
    };

    // Variants of one word share the rarity of the whole group, so a rare plural or prefix match
    // cannot outrank the word itself.
    const groupHits = group => {
      const hits = new Map();
      for (const [term, weight] of group) {
        for (const [doc, score, mask] of postings(term)) {
          const hit = hits.get(doc);
          if (!hit) hits.set(doc, { score: weight * score, mask, terms: new Set([term]) });
          else {
            hit.score = Math.max(hit.score, weight * score);
            hit.mask |= mask;
            hit.terms.add(term);
          }
        }
      }
      const rarity = idf(hits.size);
      for (const hit of hits.values()) hit.score *= rarity;
      return hits;
    };
    const pairHits = (first, second) => {
      const hits = new Map();
      for (const [a, weightA] of first) {
        for (const [b, weightB] of second) {
          const key = `${a} ${b}`;
          if (!pairs[key]) continue;
          for (const [doc, mask] of pairPostings(key)) {
            const value = Math.min(weightA, weightB) * (mask & 1 ? 2 : mask & 38 ? 1 : 0.6);
            const hit = hits.get(doc);
            if (!hit) hits.set(doc, { score: value, mask });
            else {
              hit.score = Math.max(hit.score, value);
              hit.mask |= mask;
            }
          }
        }
      }
      const rarity = idf(hits.size);
      for (const hit of hits.values()) hit.score *= rarity;
      return hits;
    };

    // Options are alternatives; every group and required word pair in an option must match.
    const option = (groups, requiredPairs, weight) => ({ groups, requiredPairs, weight });
    const phrase = (words, weight, loose = false) => {
      const groups = words.map(word => expand(word, { loose }));
      return option(groups, groups.slice(1).map((group, i) => [groups[i], group]), weight);
    };
    const synonymOptions = (key, skip) => {
      const number = synonymIndex.get(key);
      if (number === undefined) return [];
      return synonymGroups[number].filter(parts => parts.length > 1 && parts.map(stem).join(" ") !== skip)
        .map(parts => phrase(parts, WEIGHT.synonym));
    };
    // Multi-word options are averaged per word so they compete fairly with one-word alternatives.
    // A phrase reports only where the phrase itself occurs.
    const evaluate = clause => {
      const best = new Map();
      for (const { groups, requiredPairs, weight } of clause.options) {
        if (!groups.length || groups.some(group => !group.size)) continue;
        const words = groups.map(groupHits);
        const phrases = requiredPairs.map(([a, b]) => pairHits(a, b));
        const parts = [...words, ...phrases];
        const smallest = parts.reduce((a, b) => (a.size <= b.size ? a : b));
        for (const doc of smallest.keys()) {
          if (!parts.every(part => part.has(doc))) continue;
          const score = weight * parts.reduce((sum, part) => sum + part.get(doc).score, 0) / groups.length;
          let mask = 0;
          const found = new Set();
          if (phrases.length) {
            for (const part of phrases) mask |= part.get(doc).mask;
            if (mask & 1) words.forEach(part => part.get(doc).terms.forEach(term => found.add(term)));
          } else {
            for (const part of words) {
              mask |= part.get(doc).mask;
              part.get(doc).terms.forEach(term => found.add(term));
            }
          }
          const previous = best.get(doc);
          if (!previous) best.set(doc, { score, mask, terms: found });
          else {
            previous.score = Math.max(previous.score, score);
            previous.mask |= mask;
            found.forEach(term => previous.terms.add(term));
          }
        }
      }
      return best;
    };

    const search = (text, { prefixLast = true } = {}) => {
      const notes = { fuzzy: [], missing: [], ignored: [] };
      const tokens = tokenize(text);
      const typing = prefixLast && !/\s$/.test(text);
      const clauses = [], nearby = [], excluded = new Set();
      let run = [];
      const flush = () => {
        for (let i = 0; i < run.length;) {
          const unit = run[i];
          const simple = item => item && item.kept.length === 1 && !item.compound;
          let used = 0;
          for (const size of [4, 3, 2]) {
            const words = run.slice(i, i + size);
            if (words.length !== size || !words.every(simple)) continue;
            const key = words.map(item => stem(item.kept[0])).join(" ");
            if (!synonymIndex.has(key)) continue;
            const groups = words.map(item => expand(item.kept[0], { prefix: item.prefix, notes }));
            const options = [option(groups, [], 1), ...synonymOptions(key, key)];
            for (const parts of synonymGroups[synonymIndex.get(key)]) {
              if (parts.length === 1) options.push(option([expand(parts[0], { loose: false })], [], WEIGHT.synonym));
            }
            clauses.push({ label: words.map(item => item.text).join(" "), options });
            used = size;
            break;
          }
          if (!used && simple(unit) && simple(run[i + 1]) && terms[unit.kept[0] + run[i + 1].kept[0]]) {
            const next = run[i + 1];
            const joined = unit.kept[0] + next.kept[0];
            clauses.push({
              label: `${unit.text} ${next.text}`,
              options: [option([expand(unit.kept[0], { notes }), expand(next.kept[0], { prefix: next.prefix, notes })], [], 1),
                option([expand(joined, { prefix: next.prefix })], [], 1)]
            });
            used = 2;
          }
          if (!used) {
            const word = unit.compound || unit.kept[0];
            const options = [option([expand(word, { prefix: unit.prefix, notes })], [], 1)];
            if (unit.compound && unit.kept.length > 1) options.push(phrase(unit.kept, 1));
            else if (unit.compound && unit.kept.length === 1 && !terms[unit.compound]) {
              options.push(option([expand(unit.kept[0], { prefix: unit.prefix, notes })], [], 1));
            }
            options.push(...synonymOptions(stem(word), ""));
            clauses.push({ label: unit.text, options });
            used = 1;
          }
          i += used;
        }
        for (let i = 0; i + 1 < run.length; i++) {
          if (run[i].kept.length && run[i + 1].kept.length) {
            nearby.push([expand(run[i].kept.at(-1), { loose: false }), expand(run[i + 1].kept[0], { loose: false })]);
          }
        }
        run = [];
      };
      tokens.forEach((token, position) => {
        const { units, words } = queryWords(token.text);
        if (token.negated) {
          flush();
          if (!words.length) return;
          const clause = { options: [words.length === 1 ? option([expand(words[0], { loose: false })], [], 1) : phrase(words, 1)] };
          for (const doc of evaluate(clause).keys()) excluded.add(doc);
          return;
        }
        if (token.quoted) {
          flush();
          if (!words.length) return;
          const options = words.length === 1 ? [option([expand(words[0], { loose: "exact" })], [], 1)] : [phrase(words, 1)];
          clauses.push({ label: `"${token.text.trim()}"`, options });
          return;
        }
        for (const unit of units) {
          if (!unit.kept.length && !unit.compound) {
            notes.ignored.push(unit.text);
            continue;
          }
          unit.prefix = typing && position === tokens.length - 1 && unit === units.at(-1);
          run.push(unit);
        }
      });
      flush();

      const evaluated = clauses.map(evaluate);
      clauses.forEach((clause, i) => { if (!evaluated[i].size) notes.missing.push(clause.label); });
      const bonuses = nearby.map(([a, b]) => pairHits(a, b));
      const hits = [];
      if (!clauses.length) {
        for (let doc = 0; doc < total; doc++) {
          if (!excluded.has(doc)) hits.push({ doc, id: ids[doc], score: 0, matched: 0, mask: 0, terms: new Set() });
        }
        return { hits, clauses: 0, notes };
      }
      const candidates = new Set();
      evaluated.forEach(map => map.forEach((_, doc) => candidates.add(doc)));
      for (const doc of candidates) {
        if (excluded.has(doc)) continue;
        const hit = { doc, id: ids[doc], score: 0, matched: 0, mask: 0, terms: new Set() };
        for (const map of evaluated) {
          const found = map.get(doc);
          if (!found) continue;
          hit.matched++;
          hit.score += found.score;
          hit.mask |= found.mask;
          found.terms.forEach(term => hit.terms.add(term));
        }
        for (const map of bonuses) if (map.has(doc)) hit.score += map.get(doc).score;
        hits.push(hit);
      }
      hits.sort((a, b) => b.matched - a.matched || b.score - a.score || a.doc - b.doc);
      return { hits, clauses: clauses.length, notes };
    };

    return { search, size: total, ids };
  };

  return { analyze, createEngine, fieldNames, fold, segments, stem, tokenize };
});
