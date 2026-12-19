{ const call = connector.call, json = t => { try { const x = typeof t === "string" ? JSON.parse(t) : t; return typeof x === "object" ? x : null; } catch {} }, inner = d => (d && Object.keys(d).join() === "result" ? json(d.result) : null); connector.call = async (tool, input) => { const r = await call(tool, input), d = inner(r.data) ?? json(r.text) ?? (r.text[0] === "{" ? json("[" + r.text.replace(/\}\s*\n\{/g, "},{") + "]") : null) ?? r.data; return { text: r.text, data: d?.result === null && Object.keys(d).length === 1 ? null : inner(d) ?? d }; }; }

const FULL = { maxWidth: "infinity", maxHeight: "infinity" };
const system = ({ ground = { light: "#FFFFFF", dark: "#1F1F1F" }, well = { light: "#F4F4F4", dark: "#2C2C2C" }, ink = { light: "#1A1A1A", dark: "#EFEFEF" }, gray = { light: "#1A1A1AB3", dark: "#EFEFEFB3" }, accent = ink, muted = { light: "#1A1A1A9E", dark: "#EFEFEF8C" } } = {}) => {
  const t = (s, font, weight, o = {}) => Text(String(s), { font, weight, color: ink, lineLimit: 1, ...o }), pill = (label, color, { icon, font = 15, ...o }) => HStack({ spacing: 6, clip: "capsule", ...o }, icon ? Icon(icon, { font: 17, weight: "semibold", color }) : null, t(label, font, "semibold", { color, padding: { trailing: icon ? 4 : 0 } }));
  return { ground, well, ink, gray, accent, muted, t, second: (s, font = 15, o = {}) => t(s, font, "regular", { color: gray, ...o }),
    quiet: (label, action, args, o) => Button({ action, args, hidden: o?.hidden }, pill(label, ink, { height: 32, padding: { horizontal: 12 }, border: { color: { color: ink, opacity: 0.2 }, width: 1 }, ...o, hidden: undefined })),
    root: { containerBackground: { linear: [ground, ground] }, tint: accent, color: ink, lineGap: 3, padding: 4, ...FULL } }; };

const DAY = 86400000;
const dayAt = (year, month, day) => Date.UTC(year, month - 1, day) / DAY;
const FORMATS = new Map(), formatOf = (locale, options) => { const key = locale + JSON.stringify(options); if (!FORMATS.has(key)) FORMATS.set(key, new Intl.DateTimeFormat(locale, options)); return FORMATS.get(key); };
const dayOf = (when, zone) => {
  if (typeof when === "string" && /^\d{4}-\d{2}-\d{2}([T ][\d:.]+)?$/.test(when)) return dayAt(+when.slice(0, 4), +when.slice(5, 7), +when.slice(8, 10));
  if (typeof when === "number" && Math.abs(when) < 1e7) return when;
  const date = new Date(typeof when === "number" && when >= 1e9 && when < 4e9 ? when * 1000 : when ?? NaN), p = {};
  if (isNaN(date)) return NaN;
  for (const { type, value } of formatOf("en-US", { timeZone: zone, year: "numeric", month: "numeric", day: "numeric" }).formatToParts(date)) p[type] = +value;
  return dayAt(p.year, p.month, p.day);
};
const sayDay = (day, locale, options = { weekday: "short", month: "short", day: "numeric" }) => formatOf(locale, { ...options, timeZone: "UTC" }).format(new Date(day * DAY));
const daysUntil = (when, now, zone) => dayOf(when, zone) - dayOf(now, zone);
const midnights = (now, n = 3) => Array.from({ length: n }, (_, i) => { const d = new Date(now); return { at: new Date(d.getFullYear(), d.getMonth(), d.getDate() + i + 1).getTime() + 1000, state: {} }; });

const read = async (ctx, tool, input) => { const s = ctx.state; if (s.byTap && !ctx.isTap) return null; if (s.tapUntil > ctx.now) input = s.tapInput; try { const r = await connector.call(tool, input); if (s.tapInput && !s.tapUntil) s.byTap = s.tapInput = null; s.tapUntil = 0; return s.byTap && !r.text && !r.data ? null : r; } catch (e) { if (e.confirm) { s.tapUntil = ctx.now + 20000; s.tapInput = input; } else if (!e.message.endsWith("only in an action, after a tap")) throw e; s.byTap = true; return null; } };

const { gray, muted, t, second, root, quiet } = system({ ground: { light: "#03642B", dark: "#01421A" }, well: { light: "#015122", dark: "#003011" }, ink: "#FFFFFF", gray: { light: "#FFFFFFC7", dark: "#FFFFFFB8" }, accent: "#EFDD71", muted: { light: "#FFFFFFBF", dark: "#FFFFFF9E" } });
const SIGN = "#EFDD71", ON = "#2E2800", base = { ...root, fullBleed: true, padding: 0, align: "top" };
const ON_REPEAT = "spotify:playlist:37i9dQZF1EpwrzN0jW6kTi";   // de lijst "Op repeat" van Spotify
const NEW_DAYS = 7, EVERY = 60, LATE = (EVERY - 1) * 60000;
const str = v => (typeof v === "string" ? v : "");
const idOf = (uri, kind) => { const m = /^spotify:(episode|track):([A-Za-z0-9]+)$/.exec(str(uri)); return m && m[1] === kind ? m[2] : null; };
const listOf = r => { if (r.data === null && !r.text) return []; const d = r.data; if (!d || !Array.isArray(d.entities)) throw new Error("Spotify gaf een andere vorm"); return d.entities; };
// De 4 favoriete podcasts, als Spotify-id's.
const FAVS = ["spotify:show:3gcDpMbGdnRIJK3t0L0gFN", "spotify:show:0M7Mo3pN1Hcc5ImqHP20H4", "spotify:show:4vA9SJVttYbwhO64kmb89V", "spotify:show:0KDSiH2knmcnEFo2tQZX0M"];
// Per podcast (nieuwste eerst): alleen de afleveringen die nieuwer zijn dan de laatst beluisterde. Weet de widget niet wat je hebt geluisterd (played null), dan alleen de nieuwste.
const episodesOf = (results, played) => { const out = [];
  for (const r of results) { const list = listOf(r).filter(e => e && idOf(e.uri, "episode"));
    const cut = played ? list.findIndex(e => played.has(idOf(e.uri, "episode"))) : 1;
    for (const e of cut < 0 ? list : list.slice(0, cut)) out.push({ id: idOf(e.uri, "episode"), title: str(e.name), show: str(e?.parent?.name), date: str(e.release_date).slice(0, 10) }); }
  return out.sort((a, b) => (b.date > a.date ? 1 : b.date < a.date ? -1 : 0)).slice(0, 12); };
const playedOf = r => new Set(listOf(r).map(e => idOf(e?.uri, "episode")).filter(Boolean));
const songsOf = r => listOf(r).map(e => ({ id: idOf(e?.uri, "track"), name: str(e?.name), artist: str(e?.creators?.[0]?.name) })).filter(x => x.id).slice(0, 3);
const fresh = (ep, ctx) => { const n = daysUntil(ep.date, ctx.now, ctx.timeZone); return n <= 0 && n > -NEW_DAYS; };
const when = (ep, ctx) => { const n = daysUntil(ep.date, ctx.now, ctx.timeZone); return isNaN(n) ? "" : n === 0 ? "vandaag" : n === -1 ? "gisteren" : sayDay(dayOf(ep.date, ctx.timeZone), "nl-NL", { day: "numeric", month: "short" }).replace(".", ""); };
const LEFT = { maxWidth: "infinity", frameAlign: "leading" };
const newCount = ctx => ctx.state.eps.filter(e => fresh(e, ctx)).length;

widget = {
  layout: 2,
  initialState: { eps: [], songs: [], at: 0, byTap: null, tapUntil: 0, tapInput: null },
  refreshMinutes: EVERY,
  leftOut: { small: ["refresh"] },
  async load(ctx) {
    const r = await read(ctx, "get_collection_items", { uri: FAVS[0], page_size: 3 });
    if (!r) return;
    const results = [r];
    let played = null;
    if (!ctx.state.byTap) {
      const rest = await Promise.allSettled([...FAVS.slice(1), ON_REPEAT].map(uri => connector.call("get_collection_items", { uri, page_size: uri === ON_REPEAT ? 5 : 3 })));
      rest.slice(0, -1).forEach(x => { if (x.status === "fulfilled") results.push(x.value); });
      const songs = rest[rest.length - 1];
      if (songs.status === "fulfilled") { try { ctx.state.songs = songsOf(songs.value); } catch (e) {} }
      try { played = playedOf(await connector.call("search", { prompt: "mijn recent beluisterde podcastafleveringen", language: "nl-NL", limit: 20 })); } catch (e) {}
    }
    ctx.state.eps = episodesOf(results, played);
    ctx.state.at = ctx.now;
  },
  timeline(ctx) { const s = ctx.state; return [s.tapUntil > ctx.now ? { at: s.tapUntil, state: {} } : null, ...midnights(ctx.now)].filter(Boolean); },
  actions: { async refresh(ctx) { ctx.isTap = true; return widget.load(ctx); } },
  render(ctx) {
    const f = ctx.family, s = ctx.state, H = ctx.height, W = ctx.width, eps = s.eps;
    const small = f === "small", big = f === "extraWide";
    const failed = !!ctx.loadError && ctx.now - s.at > LATE, nNew = newCount(ctx), tapAgain = s.tapUntil > ctx.now;
    const refresh = tapAgain ? quiet("Tik nog eens", "refresh", {}, { font: 13, width: 112 })
      : s.byTap && !s.at ? quiet("Laden", "refresh", {}, { font: 13, width: 96 })
      : Button({ action: "refresh" }, Icon("arrow-clockwise", { label: "Vernieuwen", font: 17, color: gray, width: 32, height: 32, frameAlign: "trailing" }));
    const showAge = s.byTap && s.at;
    if (!eps.length) {
      const [title, note, icon] = failed ? ["Niet geladen", "Later opnieuw", "cloud-slash"] : !s.at ? ["Podcasts", s.byTap ? "Tik op laden" : "Even geduld", "headphones"] : ["Alles beluisterd", "Wacht op nieuwe", "check-circle"];
      const tall = f === "large" || big;
      return ZStack(base, VStack({ align: "leading", spacing: 4, padding: 20, ...FULL, frameAlign: "bottomLeading" },
        Icon(icon, { font: tall ? 48 : 28, style: "duotone", color: "#FFFFFF", fill: SIGN }), Spacer({ minLength: 0 }), t(title, small ? 17 : 20, "bold", { lineLimit: 2 }), small && s.byTap ? null : second(note, 13, { lineLimit: 2 }), s.byTap ? refresh : null),
        small || s.byTap ? null : HStack({ padding: { top: 16, trailing: 16 }, ...FULL, frameAlign: "topTrailing" }, refresh));
    }
    const sign = (w, h) => ZStack({ width: w, height: h, background: SIGN, cornerRadius: "concentric" },
      HStack({ spacing: 12, padding: { horizontal: 16 }, ...FULL },
        VStack({ align: "leading", spacing: 2, ...LEFT }, t("Nieuw deze week", 15, "regular", { color: ON }),
          t(nNew ? (nNew === 1 ? "1 aflevering" : nNew + " afleveringen") : "Niks nieuws", 28, "bold", { color: ON, contentTransition: "numericText", accentable: true })),
        Icon("microphone", { font: 34, style: "fill", color: ON })));
    const songRow = (x, i) => Link("https://open.spotify.com/track/" + x.id, HStack({ spacing: 12, height: 44, ...LEFT },
      t(String(i + 1), 17, "bold", { color: SIGN, width: 14 }),
      VStack({ align: "leading", spacing: 6, ...LEFT }, t(x.name, 13, "semibold", LEFT), second(x.artist, 13, LEFT))));
    const repeat = () => VStack({ align: "leading", spacing: 0, ...LEFT },
      HStack({ spacing: 6, height: 32 }, Icon("music-note", { font: 17, color: SIGN }), t("Op repeat", 15, "semibold")),
      s.songs.length ? s.songs.map(songRow) : second("Nog geen nummers", 13, { height: 40 }));
    // Kleine tot grote formaten: 1 lijst met eerst nieuwe afleveringen, dan de nummers op repeat, dan oudere afleveringen.
    const items = big ? eps.map(e => ({ k: "ep", ...e })) : [...eps.filter(e => fresh(e, ctx)).map(e => ({ k: "ep", ...e })), ...s.songs.map(x => ({ k: "song", ...x })), ...eps.filter(e => !fresh(e, ctx)).map(e => ({ k: "ep", ...e }))];
    const open = i => "https://open.spotify.com/" + (i.k === "ep" ? "episode/" : "track/") + i.id;
    const one = i => (i.k === "ep" ? i.show : i.name), two = i => (i.k === "ep" ? i.title : i.artist);
    const meta = i => i.k === "ep" ? HStack({ spacing: 6 }, t(when(i, ctx), 13, "regular", { color: muted, fixedSize: true }), Circle({ fill: SIGN, width: 8, height: 8, hidden: !fresh(i, ctx) }))
      : HStack({ spacing: 4 }, t("op repeat", 13, "regular", { color: muted, fixedSize: true }), Icon("music-note", { font: 17, color: SIGN }));
    const label = small ? (nNew ? nNew + " nieuw" : "Podcasts") : f === "medium" ? (nNew ? (nNew === 1 ? "1 nieuwe podcast" : nNew + " nieuwe podcasts") : "Je Spotify") : big ? "Afleveringen" : "Voor jou";
    const head = size => Header({ height: 32, padding: { trailing: small ? 0 : tapAgain ? 120 : 40 } }, showAge && !small ? Text({ date: s.at, style: "relative", font: size, weight: "semibold", ...LEFT }) : t(label, size, "semibold", { ...LEFT, minScale: 0.8 }));
    const withRefresh = (list, pad) => ZStack({ align: "topTrailing", ...FULL }, list, HStack({ padding: pad, frameAlign: "topTrailing" }, refresh));
    if (small) {
      const rh = H - 16 - 20 - 32;
      const row = i => VStack({ align: "leading", spacing: 0, height: rh, ...LEFT },
        Link(open(i), HStack({ height: 32, ...LEFT }, t(one(i), 13, "semibold", LEFT))),
        second(two(i), 13, { lineLimit: 2, textAlign: "leading", margin: { top: 2 }, ...LEFT }), Spacer({ minLength: 0 }),
        s.byTap ? HStack({ ...LEFT }, showAge && !tapAgain ? Text({ date: s.at, style: "relative", font: 13, color: muted }) : null, refresh) : meta(i));
      return ZStack(base, List({ id: "items", spacing: 0, padding: { top: 16, bottom: 20, leading: 20, trailing: 20 } }, head(15), items.map(row)));
    }
    const rowsList = (h, n, pad) => { const rh = Math.floor((h - 32) / n);
      // Regel 1: de podcast (of het nummer) over de hele breedte, met het stipje voor nieuw. Regel 2: datum en titel.
      const mark = i => i.k === "ep" ? Circle({ fill: SIGN, width: 8, height: 8, hidden: !fresh(i, ctx) }) : Icon("music-note", { font: 17, color: SIGN, label: "Op repeat" });
      const sub = i => i.k === "ep" ? (when(i, ctx) ? when(i, ctx) + " · " : "") + i.title : "Op repeat · " + i.artist;
      const row = i => Link(open(i), VStack({ align: "leading", spacing: 4, height: rh, ...LEFT },
        HStack({ spacing: 8, ...LEFT }, t(one(i), 13, "semibold"), mark(i), Spacer({ minLength: 0 })),
        second(sub(i), 13, { lineLimit: rh >= 66 ? 2 : 1, textAlign: "leading", ...LEFT })));
      return List({ id: "items", spacing: 0, ...pad }, head(big || f === "large" ? 17 : 15), items.map(row)); };
    if (f === "medium") return ZStack(base, withRefresh(rowsList(H - 36, 2, { padding: { top: 16, bottom: 20, leading: 20, trailing: 20 } }), { top: 16, trailing: 16 }));
    const inner = W - 40;
    if (f === "extraWide") { const col = (inner - 32) / 2;
      return ZStack(base, HStack({ spacing: 32, align: "top", padding: { top: 20, bottom: 20, leading: 20, trailing: 20 }, ...FULL },
        VStack({ align: "leading", spacing: 16, width: col, frameAlign: "topLeading" }, sign(col, 138), repeat()),
        VStack({ spacing: 0, width: col, maxHeight: "infinity" }, withRefresh(rowsList(H - 40, 5, {}), {})))); }
    const top = f === "large" ? 64 : 76, rest = H - 20 - top - 12 - 20;
    return ZStack(base, VStack({ align: "leading", spacing: 12, padding: 20, ...FULL },
      sign(inner, top), withRefresh(rowsList(rest, f === "large" ? 4 : 6, {}), {})));
  },
  extraWide: ctx => widget.render(ctx),
  lockScreen: {
    circular: ctx => VStack({ spacing: 0 }, Icon("microphone", { font: 17, style: "fill", label: "Podcasts" }), Text(String(newCount(ctx)), { font: 20, weight: "bold", lineLimit: 1, minScale: 0.6 })),
    rectangular: ctx => { const n = newCount(ctx), top = ctx.state.eps[0];
      return VStack({ align: "leading", spacing: 0, maxWidth: "infinity", frameAlign: "leading" },
        Text("Podcasts", { font: 15, weight: "semibold" }),
        Text(n ? (n === 1 ? "1 nieuwe aflevering" : n + " nieuwe afleveringen") : "Niks nieuws", { font: 15, lineLimit: 1, minScale: 0.6 }),
        Text(top ? top.show : "Nog niet geladen", { font: 15, color: "secondary", lineLimit: 1 })); },
    inline: ctx => { const n = newCount(ctx); return Text(n ? n + " nieuwe podcasts" : "Geen nieuwe podcasts", { lineLimit: 1 }); },
  },
};
