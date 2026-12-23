import { A as RELICS, C as traitPoints, D as HAND_IDS, E as TRAIT_IDS, F as floor, I as format, L as gte, M as LAYOUTS, N as add, O as RUN, P as big, R as mul, S as ruled, T as TRAITS, _ as preview, a as serialize, b as feverMult, c as createRun, d as quotaAt, f as rerollCost, g as step, h as slotMult, i as deserialize, j as PEGS, k as handPts, l as launch, m as sharedNudges, n as apply, o as bonus, p as sellPrice, s as canPlace, t as Clock, u as nudge, v as bosses, w as BALL_TAG, x as gain, y as feverAt, z as ratio } from "./core.js";
// src/data/unlocks.ts
var EMPTY_STATS = {
	runs: 0,
	far: 0,
	wins: 0,
	fevers: 0,
	orders: 0,
	fives: 0,
	blasts: 0,
	jacks: 0,
	splits: 0
};
/** 圖鑑解鎖：[內容, 看哪個紀錄, 要多少]。前幾個在頭兩三局就會開，讓新手一直有新東西。 */
var UNLOCKS = [
	[
		"peg.steam",
		"runs",
		1
	],
	[
		"ball.twin",
		"far",
		4
	],
	[
		"peg.echo",
		"orders",
		5
	],
	[
		"relic.goldTooth",
		"jacks",
		8
	],
	[
		"peg.chili",
		"fevers",
		10
	],
	[
		"relic.luckySign",
		"fives",
		1
	],
	[
		"ball.golden",
		"orders",
		12
	],
	[
		"relic.twinSkewer",
		"splits",
		40
	],
	[
		"relic.chiliOil",
		"blasts",
		60
	],
	[
		"relic.megaphone",
		"fevers",
		25
	],
	[
		"relic.vip",
		"far",
		8
	],
	[
		"ball.finale",
		"runs",
		2
	],
	[
		"ball.magnet",
		"jacks",
		15
	],
	[
		"ball.replay",
		"orders",
		20
	],
	[
		"peg.crowd",
		"splits",
		15
	],
	[
		"peg.grill",
		"blasts",
		25
	],
	[
		"peg.heat",
		"fevers",
		15
	],
	[
		"peg.safe",
		"far",
		6
	],
	[
		"relic.fireworks",
		"fevers",
		35
	],
	[
		"relic.springbed",
		"jacks",
		25
	],
	[
		"relic.stampCard",
		"orders",
		30
	],
	[
		"relic.closeBell",
		"wins",
		1
	]
];
var lockedFor = (s) => UNLOCKS.filter(([, k, n]) => s[k] < n).map((u) => u[0]);
// src/audio/synth.ts
/** 全部即時合成。音高：顏色＝五聲音階的音，這一球每結算一手牌就升一個八度（最多兩個），之後疊五度和聲。 */
var PENTA = [
	0,
	2,
	4,
	7,
	9
];
var MAX_VOICES = 24;
var freq = (i, oct = 0) => 392 * Math.pow(2, (PENTA[(i % 5 + 5) % 5] + 12 * (Math.floor(i / 5) + oct)) / 12);
var Synth = class {
	on = true;
	ac;
	out;
	voices = 0;
	lastPluck = 0;
	hands = 0;
	/** 手機要在第一次觸控裡呼叫才會出聲。 */
	wake() {
		if (!this.ac) {
			const A = window.AudioContext ?? window.webkitAudioContext;
			if (!A) return;
			this.ac = new A();
			const c = this.ac.createDynamicsCompressor();
			c.threshold.value = -18;
			c.ratio.value = 8;
			c.attack.value = .002;
			this.out = this.ac.createGain();
			this.out.gain.value = .5;
			this.out.connect(c);
			c.connect(this.ac.destination);
			const d = this.ac.createDelay(.5), fb = this.ac.createGain(), wet = this.ac.createGain();
			d.delayTime.value = .11;
			fb.gain.value = .28;
			wet.gain.value = .22;
			this.out.connect(d);
			d.connect(fb);
			fb.connect(d);
			d.connect(wet);
			wet.connect(c);
		}
		if (this.ac.state !== "running") this.ac.resume().catch(() => {});
	}
	/** 曾經出過聲才需要喚醒；切回前景、來電結束後都會用到。 */
	revive() {
		if (this.ac) this.wake();
	}
	suspend() {
		this.ac?.suspend().catch(() => {});
	}
	tone(f, dur, vol, type = "triangle", at = 0, to = 0) {
		const ac = this.ac;
		if (!ac || !this.on || ac.state !== "running" || this.voices >= MAX_VOICES) return;
		const t = ac.currentTime + at, o = ac.createOscillator(), g = ac.createGain();
		o.type = type;
		o.frequency.setValueAtTime(f, t);
		if (to) o.frequency.exponentialRampToValueAtTime(to, t + dur);
		g.gain.setValueAtTime(0, t);
		g.gain.linearRampToValueAtTime(vol, t + .004);
		g.gain.exponentialRampToValueAtTime(8e-4, t + dur);
		o.connect(g);
		g.connect(this.out);
		this.voices++;
		o.onended = () => {
			this.voices--;
			g.disconnect();
		};
		o.start(t);
		o.stop(t + dur + .02);
	}
	noise(dur, vol, cut) {
		const ac = this.ac;
		if (!ac || !this.on || ac.state !== "running") return;
		const n = Math.floor(ac.sampleRate * dur), b = ac.createBuffer(1, n, ac.sampleRate), d = b.getChannelData(0);
		for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / n) ** 2;
		const s = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain();
		s.buffer = b;
		f.type = "lowpass";
		f.frequency.value = cut;
		g.gain.value = vol;
		s.connect(f);
		f.connect(g);
		g.connect(this.out);
		s.start();
	}
	pluck(i, vol = .18, at = 0, oct = 0) {
		this.tone(freq(i, oct), .24, vol, "triangle", at);
		this.tone(freq(i, oct + 1), .09, vol * .4, "sine", at);
	}
	beatAt = 0;
	beatN = 0;
	/** 人潮時的鼓點，每幀呼叫；提前 0.1 秒排程，節拍不受幀數影響。 */
	beat(on) {
		const ac = this.ac;
		if (!ac || !on || !this.on || ac.state !== "running") {
			this.beatAt = 0;
			return;
		}
		if (!this.beatAt) {
			this.beatAt = ac.currentTime + .05;
			this.beatN = 0;
		}
		while (this.beatAt < ac.currentTime + .1) {
			const at = this.beatAt - ac.currentTime, n = this.beatN++ % 8;
			if (n % 2 === 0) this.tone(120, .14, .5, "sine", at, 45);
			if (n % 2 === 1 || n === 6) this.tone(2400, .03, .05, "square", at);
			this.tone(freq([
				0,
				0,
				2,
				0,
				3,
				2,
				0,
				4
			][n], -2), .13, .16, "square", at);
			this.beatAt += .15;
		}
	}
	buy() {
		this.pluck(4, .18);
		this.tone(1900, .1, .1, "square", .05);
		this.tone(2500, .22, .1, "square", .1);
	}
	deny() {
		this.tone(160, .12, .2, "square");
	}
	consume(ev, s) {
		const crowd = Math.min(1, 6 / Math.max(6, s.balls.length));
		for (const e of ev) switch (e.t) {
			case "launch":
				this.hands = 0;
				this.tone(200, .16, .28, "triangle", 0, 560);
				this.noise(.08, .2, 2400);
				break;
			case "hit": {
				const now = this.ac?.currentTime ?? 0;
				if (now - this.lastPluck < .016) break;
				this.lastPluck = now;
				const c = s.pegs[e.peg].c, o = Math.min(2, this.hands);
				this.pluck(c, .17 * crowd, 0, o);
				if (this.hands > 2) this.pluck(c + 3, .08 * crowd, 0, o - 1);
				if (s.pegs[e.peg].k === "bumper") this.tone(150, .15, .3 * crowd, "square", 0, 430);
				break;
			}
			case "hand": {
				this.hands++;
				const big = e.pts >= 180;
				if (!big && crowd < .5) break;
				e.seq.forEach((c, i) => this.pluck(c, big ? .15 : .06, .05 + i * .062, 1));
				if (big) {
					[
						0,
						2,
						3
					].forEach((i) => this.tone(freq(i, -1), .9, .12, "triangle", .38));
					this.tone(98, .5, .3, "sine", .38, 60);
				}
				if (e.pts >= 800) for (let i = 0; i < 10; i++) this.pluck(i, .12, .55 + i * .05, 1);
				break;
			}
			case "fever":
				[
					0,
					2,
					4,
					5,
					7
				].forEach((n, i) => this.pluck(n, .2, i * .05));
				this.noise(.5, .3, 5e3);
				break;
			case "gold":
				this.tone(1900, .1, .08 * crowd, "square");
				this.tone(2500, .18, .08 * crowd, "square", .05);
				break;
			case "order":
				[
					2,
					4,
					5,
					7
				].forEach((n, i) => this.pluck(n, .2, i * .07, 1));
				break;
			case "sealed":
				this.tone(110, .06, .12, "square");
				break;
			case "mult":
				this.tone(freq(4, 1), .3, .1 * crowd, "sine", 0, freq(5, 1));
				break;
			case "split":
				this.tone(freq(2, 1), .18, .12 * crowd, "sine", 0, freq(4, 1));
				break;
			case "blast":
				this.noise(.4, .7, 900);
				this.tone(130, .45, .5, "sawtooth", 0, 34);
				break;
			case "nudge":
				this.noise(.12, .6, 500);
				this.tone(85, .14, .5, "square", 0, 46);
				break;
			case "land":
				if (s.balls.length < 3) {
					[
						0,
						1,
						2
					].forEach((i) => this.pluck(i + 1, .13, i * .13));
					const top = e.slotMult >= 4 ? 5 : 3;
					this.pluck(top, .2, .42);
					this.pluck(top + 2, .15, .47);
					if (e.slotMult >= 4) [
						5,
						7,
						8,
						10
					].forEach((n, i) => this.pluck(n, .14, .52 + i * .06));
				} else this.pluck(e.slotMult, .1);
				break;
			case "met":
			case "clear":
				[
					0,
					2,
					3,
					5,
					7
				].forEach((n, i) => this.pluck(n, .2, .75 + i * .09));
				break;
			case "won":
				[
					0,
					2,
					3,
					5,
					7,
					8,
					10
				].forEach((n, i) => this.pluck(n, .22, .75 + i * .1));
				break;
			case "lost": [
				4,
				2,
				1,
				0
			].forEach((n, i) => this.tone(freq(n, -1), .34, .2, "triangle", .75 + i * .17));
		}
	}
};
// src/platform/storage.ts
/** 有些內嵌環境會擋 localStorage：改放記憶體，至少這次開著的期間不會丟。 */
var memory = /* @__PURE__ */ new Map();
var lasting = true;
var webStorage = {
	get lasting() {
		return lasting;
	},
	load(k) {
		if (memory.has(k)) return memory.get(k);
		try {
			return localStorage.getItem(k);
		} catch {
			lasting = false;
			return null;
		}
	},
	save(k, t) {
		try {
			localStorage.setItem(k, t);
			memory.delete(k);
			return true;
		} catch {
			lasting = false;
			memory.set(k, t);
			return false;
		}
	}
};
// src/render/theme.ts
var COLORS = [
	"#ff5a5f",
	"#ffc22e",
	"#3fe08a",
	"#45c8ff",
	"#c08bff"
];
var SHAPES = [
	"●",
	"▲",
	"■",
	"◆",
	"★"
];
var PEG_COLOR = {
	bumper: "#ff6fb1",
	bomb: "#ff8a3c",
	mult: "#c08bff",
	split: "#45c8ff",
	grow: "#3fe08a",
	coin: "#ffc857",
	echo: "#7fe3d4",
	wild: "#f4f0ff",
	lucky: "#ffd34d",
	chili: "#ff5a5f",
	steam: "#b9d8ff",
	drum: "#ff9f7a",
	late: "#8fa2ff",
	crowd: "#6fe0ff",
	grill: "#ff6b3d",
	heat: "#e59bff",
	safe: "#ffe08a"
};
var BALL_STYLE = {
	normal: {
		fill: "#fff8e8",
		dot: "#e8383d",
		glow: "#ffc857"
	},
	iron: {
		fill: "#8d9ab3",
		dot: "#e9eef8",
		glow: "#9fb4d8"
	},
	twin: {
		fill: "#fff1c4",
		dot: "#ff9d1f",
		glow: "#ffb84d"
	},
	spicy: {
		fill: "#e2362f",
		dot: "#ffd34d",
		glow: "#ff6a3c"
	},
	golden: {
		fill: "#ffc83d",
		dot: "#8a5200",
		glow: "#ffd34d"
	},
	lead: {
		fill: "#7ff0b0",
		dot: "#0d5a34",
		glow: "#3fe08a"
	},
	finale: {
		fill: "#c9a0ff",
		dot: "#3d1678",
		glow: "#c08bff"
	},
	replay: {
		fill: "#ffb3d1",
		dot: "#8a1f52",
		glow: "#ff6fb1"
	},
	magnet: {
		fill: "#5fb8ff",
		dot: "#ff4d4d",
		glow: "#45c8ff"
	}
};
var FONT = "\"Noto Sans TC\",\"PingFang TC\",\"Microsoft JhengHei\",sans-serif";
var QUALITY = [
	{
		dpr: 1.5,
		particles: 350,
		trails: false,
		flash: false
	},
	{
		dpr: 2,
		particles: 800,
		trails: true,
		flash: true
	},
	{
		dpr: 2.5,
		particles: 1500,
		trails: true,
		flash: true
	}
];
// src/render/icons.ts
var c = (x, y, r) => `M${x - r} ${y}a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0 ${-2 * r} 0z`;
var CHILI = {
	f: "M16 6c4 0 6 3 5 7-2 6-9 9-19 8 7-2 8-5 9-9 .7-4 2-6 5-6z",
	s: "M16 6c0-2 1-4 4-4",
	w: 2.6
};
var COIN = { f: c(12, 12, 10.5) + "M8.2 8.2h7.6v7.6H8.2z" };
var ICONS = {
	"peg.bumper": {
		s: "M4 3h16M6 7.5l12 3.5-12 3.5 12 3M4 21h16",
		w: 3
	},
	"peg.bomb": {
		f: c(10, 14.5, 8),
		s: "M15 8l3-4 4 1",
		w: 2.8
	},
	"peg.mult": {
		s: "M5 5l14 14M19 5L5 19",
		w: 5
	},
	"peg.split": {
		f: `${c(12, 4.5, 3.7)}|${c(5, 19, 3.7)}|${c(19, 19, 3.7)}`,
		s: "M12 5v6L5 19M12 11l7 8",
		w: 2.6
	},
	"peg.grow": {
		f: "M12 14C12 7 8 4 1 4c0 7 4 10 11 10z|M12 16c0-6 4-9 11-9 0 6-4 9-11 9z",
		s: "M12 22V12",
		w: 3
	},
	"peg.coin": COIN,
	"peg.echo": {
		f: c(5, 12, 3.6),
		s: "M11 6.5a8 8 0 0 1 0 11M16 3a13 13 0 0 1 0 18",
		w: 3
	},
	"peg.wild": { f: "M12 0c1.6 7.4 4.6 10.4 12 12-7.4 1.6-10.4 4.6-12 12-1.6-7.4-4.6-10.4-12-12 7.4-1.6 10.4-4.6 12-12z" },
	"peg.lucky": {
		f: `${c(7.5, 6.5, 4.6)}|${c(16.5, 6.5, 4.6)}|${c(7.5, 14.5, 4.6)}|${c(16.5, 14.5, 4.6)}`,
		s: "M12 11c0 5 1 8 4 11",
		w: 2.6
	},
	"peg.chili": CHILI,
	"peg.steam": {
		s: "M5 21c-4-6 4-11 0-18M12 21c-4-6 4-11 0-18M19 21c-4-6 4-11 0-18",
		w: 3
	},
	"peg.drum": {
		f: "M2 9.5h20V17c0 3-5 5-10 5S2 20 2 17z",
		s: "M5 2l5 5M19 2l-5 5",
		w: 3
	},
	"peg.late": { f: "M15 1a11.5 11.5 0 1 0 8 16A10 10 0 0 1 15 1z" },
	"peg.crowd": { f: `${c(12, 6, 4.4)}|M5 22c0-7 2-10 7-10s7 3 7 10z|${c(3.6, 10, 2.7)}|${c(20.4, 10, 2.7)}|M0 21c0-4 1-7 4-7l-1 7z|M24 21c0-4-1-7-4-7l1 7z` },
	"peg.grill": { f: "M12 0c1 6 8 8 8 15a8 8 0 0 1-16 0c0-4 2-5 2-9 3 1 3.6 3 3.6 5C12 8 13 5 12 0z" },
	"peg.heat": {
		f: "M8.5 4.5a3.5 3.5 0 0 1 7 0v8.3a6 6 0 1 1-7 0z",
		s: "M19 4h4M19 9h4",
		w: 2.4
	},
	"peg.safe": { f: "M8 5.5h8c5 3 6.5 7 6.5 10.5C22.5 20 19 22.5 12 22.5S1.5 20 1.5 16C1.5 12.5 3 8.5 8 5.5z|M7 .8h10l-2 3.5H9z" },
	"relic.twinSkewer": {
		f: `${c(6.5, 7, 4)}|${c(6.5, 15, 4)}|${c(17.5, 7, 4)}|${c(17.5, 15, 4)}`,
		s: "M6.5 1v22M17.5 1v22",
		w: 2
	},
	"relic.luckySign": {
		f: "M2 7h20v13H2zM12 9l4 4.5-4 4.5-4-4.5z",
		s: "M6 7V2M18 7V2",
		w: 2.2
	},
	"relic.gongDrum": {
		f: c(12, 13.5, 9) + c(12, 13.5, 6.4) + c(12, 13.5, 3.4),
		s: "M2 2h20",
		w: 2.6
	},
	"relic.goldTooth": { f: "M5 3c3-2 5 0 7 0s4-2 7 0c4 3 2 8 1 11-1 4-1 8-3.5 8S14 15 12 15s-2 7-4.5 7S5 18 4 14C3 11 1 6 5 3z" },
	"relic.redLantern": { f: `M8 1.5h8v2.6H8z|M12 5c7 0 10 3 10 7s-3 7-10 7S2 16 2 12s3-7 10-7zM7.5 8v8h1.6V8zM14.9 8v8h1.6V8z|M8 20h8v2.6H8z` },
	"relic.lovers": { f: "M12 22C4 16 1 12.5 1 8a5.8 5.8 0 0 1 11-2.5A5.8 5.8 0 0 1 23 8c0 4.5-3 8-11 14z" },
	"relic.piggy": { f: `M11 5c5 0 8 3 8 7s-3 7-8 7-9-3-9-7 4-7 9-7z${c(15, 10, 1.3)}|M18 10h5v5h-5z|M4 16h4v6H4z|M13 16h4v6h-4z|M12 6l6-4v7z` },
	"relic.shakeTip": {
		s: "M3 12h18M8 6l-6 6 6 6M16 6l6 6-6 6",
		w: 3.2
	},
	"relic.chiliOil": { f: "M9 5.5h6c4 3 5 5 5 8V22H4v-8.5c0-3 1-5 5-8zM12 10c4 5 4 9 0 9s-4-4 0-9z|M8.5 1h7v3h-7z" },
	"relic.nightOwl": { f: `M2 2l6 4.5h8L22 2v11c0 6-4 9-10 9S2 19 2 13z${c(8, 13, 1.9)}${c(16, 13, 1.9)}` },
	"relic.megaphone": {
		f: "M1 8h6L19 2v19L7 15H1z|M4 16h4l2 6H6z",
		s: "M22 9v5",
		w: 2.6
	},
	"relic.vip": { f: "M1 5l6 5 5-8 5 8 6-5-2.5 12h-17z|M3.5 18.5h17V22h-17z" },
	"relic.redPacket": { f: `M4 1h16v22H4z${c(12, 10, 3.6)}M6 4h12v1.6H6z` },
	"relic.closeBell": { f: `M12 1c5.5 0 8 4 8 9v4l3 4H1l3-4v-4c0-5 2.5-9 8-9z|${c(12, 20.8, 2.6)}` },
	"relic.abacus": {
		f: `${c(7.5, 6.2, 2.1)}|${c(16.5, 6.2, 2.1)}|${c(7.5, 13.2, 2.1)}|${c(7.5, 17.7, 2.1)}|${c(16.5, 17.7, 2.1)}`,
		s: "M2.2 2.2h19.6v19.6H2.2zM2.2 9.8h19.6",
		w: 2
	},
	"relic.fireworks": {
		s: "M12 1v6M12 17v6M1 12h6M17 12h6M4.5 4.5l4 4M15.5 15.5l4 4M19.5 4.5l-4 4M8.5 15.5l-4 4",
		w: 2.8
	},
	"relic.vault": {
		f: `M4 2h16a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2z${c(12, 11, 6)}|${c(12, 11, 2.7)}|M4 20h4v3H4z|M16 20h4v3h-4z`,
		s: "M12 6.5v9M7.5 11h9",
		w: 1.6
	},
	"relic.cupcake": { f: "M2 12C2 5 6 1 12 1s10 4 10 11z|M4 14h16l-2.5 9h-11z" },
	"relic.springbed": {
		f: c(12, 5, 4),
		s: "M1.5 14c6 4 15 4 21 0M4 16l-1.5 7M20 16l1.5 7",
		w: 2.8
	},
	"relic.stampCard": { f: "M4 1.5h16A2.5 2.5 0 0 1 22.5 4v16a2.5 2.5 0 0 1-2.5 2.5H4A2.5 2.5 0 0 1 1.5 20V4A2.5 2.5 0 0 1 4 1.5zM5 12.5L10.5 18 19.5 9 17 6.5l-6.5 6.5-3-3z" },
	"ball.iron": { f: `M12 1l10 5.5v11L12 23 2 17.5v-11z${c(12, 12, 4.4)}` },
	"ball.twin": { f: `${c(6.5, 12, 5.4)}|${c(18, 12, 5.4)}` },
	"ball.spicy": CHILI,
	"ball.golden": COIN,
	"ball.lead": {
		f: "M6 2l16 6-16 6z",
		s: "M5 2v20",
		w: 3
	},
	"ball.finale": { f: "M2 15h5v7H2z|M9.5 9h5v13h-5z|M17 2h5v20h-5z" },
	"ball.replay": {
		f: "M13 0l8 5-8 5z",
		s: "M20 13a8 8 0 1 1-8-8h2",
		w: 3.2
	},
	"ball.magnet": {
		s: "M5.5 3v9a6.5 6.5 0 0 0 13 0V3",
		w: 5
	},
	up: { f: "M12 1l10 11h-6v11H8V12H2z" }
};
var layers = (i) => i.f ? i.f.split("|") : [];
/** 選單用的 SVG；顏色跟著文字色走。 */
function icon(id) {
	const i = ICONS[id];
	if (!i) return "";
	return `<svg class="ico" viewBox="-1 -1 26 26" aria-hidden="true">${layers(i).map((d) => `<path d="${d}" fill="currentColor" fill-rule="evenodd"/>`).join("")}${i.s ? `<path d="${i.s}" fill="none" stroke="currentColor" stroke-width="${i.w ?? 2.6}" stroke-linecap="round" stroke-linejoin="round"/>` : ""}</svg>`;
}
/** 畫在畫布上：中心 (x, y)，邊長 size，顏色用目前的 fillStyle。 */
function drawIcon(g, id, x, y, size) {
	const i = ICONS[id];
	if (!i) return;
	g.save();
	g.translate(x - size / 2, y - size / 2);
	g.scale(size / 24, size / 24);
	g.strokeStyle = g.fillStyle;
	g.lineWidth = i.w ?? 2.6;
	g.lineCap = g.lineJoin = "round";
	for (const d of layers(i)) g.fill(new Path2D(d), "evenodd");
	if (i.s) g.stroke(new Path2D(i.s));
	g.restore();
}
// src/render/art.ts
function sheet(w, h) {
	const c = document.createElement("canvas");
	c.width = Math.ceil(w);
	c.height = Math.ceil(h);
	return [c, c.getContext("2d")];
}
var glows = /* @__PURE__ */ new Map();
/** 光暈預先畫好再用加亮混合貼上，不在每幀用 shadowBlur。 */
function glow(c) {
	let k = glows.get(c);
	if (k) return k;
	const [cv, x] = sheet(64, 64), r = x.createRadialGradient(32, 32, 2, 32, 32, 32);
	r.addColorStop(0, c);
	r.addColorStop(.35, c + "66");
	r.addColorStop(1, c + "00");
	x.fillStyle = r;
	x.fillRect(0, 0, 64, 64);
	glows.set(c, k = cv);
	return k;
}
function round(x, a, b, w, h, r) {
	x.beginPath();
	x.moveTo(a + r, b);
	x.arcTo(a + w, b, a + w, b + h, r);
	x.arcTo(a + w, b + h, a, b + h, r);
	x.arcTo(a, b + h, a, b, r);
	x.arcTo(a, b, a + w, b, r);
	x.closePath();
}
/** 燈泡串：12 顆，連擊時一顆一顆亮起來。 */
var BULBS = Array.from({ length: 12 }, (_, i) => {
	const t = (i + .5) / 12;
	return [t * 360, (1 - t) * (1 - t) * 48 + 2 * t * (1 - t) * 96 + t * t * 48 + 5];
});
function backdrop(z) {
	const [cv, x] = sheet(360 * z, 520 * z);
	x.scale(z, z);
	round(x, 0, 0, 360, 520, 12);
	x.clip();
	const l = x.createLinearGradient(0, 0, 0, 520);
	l.addColorStop(0, "#201b30");
	l.addColorStop(.45, "#141827");
	l.addColorStop(1, "#0b0e14");
	x.fillStyle = l;
	x.fillRect(0, 0, 360, 520);
	x.fillStyle = "#171b2b";
	[
		[
			0,
			210,
			58
		],
		[
			52,
			186,
			44
		],
		[
			96,
			226,
			66
		],
		[
			160,
			196,
			50
		],
		[
			212,
			216,
			70
		],
		[
			284,
			180,
			76
		]
	].forEach(([a, b, w]) => {
		x.fillRect(a, b, w, 330);
	});
	x.fillStyle = "#ffc85722";
	for (let i = 0; i < 46; i++) x.fillRect(8 + i * 61 % 344, 236 + i * 47 % 150, 5, 7);
	[
		[
			-10,
			318,
			104,
			"#3f2232",
			"#5a2c3f"
		],
		[
			104,
			332,
			92,
			"#1f3444",
			"#2c485c"
		],
		[
			206,
			312,
			96,
			"#43341d",
			"#5c4828"
		],
		[
			300,
			330,
			84,
			"#312449",
			"#433163"
		]
	].forEach(([a, b, w, c, d]) => {
		const A = a, B = b, V = w;
		x.fillStyle = "#121622";
		x.fillRect(A + 6, B, V - 12, 200);
		x.globalAlpha = .28;
		x.drawImage(glow("#ffc857"), A, B + 6, V, 90);
		x.globalAlpha = 1;
		for (let i = 0; i < 6; i++) {
			x.fillStyle = i % 2 ? d : c;
			const u = V / 6;
			x.fillRect(A + i * u, B, u + .5, 18);
			x.beginPath();
			x.arc(A + i * u + u / 2, B + 18, u / 2, 0, Math.PI);
			x.fill();
		}
	});
	x.strokeStyle = "#3b3f52";
	x.lineWidth = 1.2;
	x.beginPath();
	x.moveTo(0, 46);
	x.quadraticCurveTo(180, 94, 360, 46);
	x.stroke();
	for (const [a, b] of BULBS) {
		x.fillStyle = "#4a4433";
		x.beginPath();
		x.arc(a, b, 3.2, 0, 7);
		x.fill();
		x.fillStyle = "#2b2f3f";
		x.fillRect(a - 1.8, b - 6, 3.6, 4);
	}
	x.fillStyle = "#090b11";
	x.fillRect(0, 472, 360, 60);
	return cv;
}
/** 人群單獨一層：人潮來的時候會跳。 */
function crowd(z) {
	const [cv, x] = sheet(360 * z, 110 * z);
	x.scale(z, z);
	x.fillStyle = "#0d111b";
	for (let i = 0; i < 14; i++) {
		const a = i * 28 + i % 3 * 5, y = 44 - i * 37 % 28 + 10;
		x.beginPath();
		x.arc(a, y, 9, 0, 7);
		x.fill();
		round(x, a - 14, y + 10, 28, 120, 12);
		x.fill();
		if (i % 3 === 0) {
			round(x, a + 9, y - 16, 5, 34, 2.5);
			x.fill();
		}
	}
	return cv;
}
/** 紅白棚布單獨一張：拍機台時會甩。 */
function awning(z) {
	const [cv, x] = sheet(360 * z, 40 * z), n = 10, w = 360 / n;
	x.scale(z, z);
	for (let i = 0; i < n; i++) {
		x.fillStyle = i % 2 ? "#f6ead2" : "#d92f35";
		x.fillRect(i * w, 0, 36.5, 15);
		x.beginPath();
		x.arc(i * w + w / 2, 15, w / 2, 0, Math.PI);
		x.fill();
		x.fillStyle = "#0000001f";
		x.fillRect(i * w + w * .7, 0, w * .3, 15);
	}
	x.fillStyle = "#00000038";
	x.fillRect(0, 0, 360, 5);
	return cv;
}
function pegSprite(kind, color, lv, look, z) {
	const [cv, x] = sheet(32 * z, 32 * z), c = look === "open" ? COLORS[color] : "#4a5268", sp = kind !== "plain";
	x.scale(z, z);
	x.translate(16, 16);
	x.globalAlpha = look === "open" ? .55 : .15;
	x.drawImage(glow(c), -16, -16, 32, 32);
	x.globalAlpha = 1;
	const r = x.createRadialGradient(-3, -3, 1, 0, 0, 9.5);
	r.addColorStop(0, "#ffffffcc");
	r.addColorStop(.35, c);
	r.addColorStop(1, c);
	x.fillStyle = r;
	x.beginPath();
	x.arc(0, 0, 9, 0, 7);
	x.fill();
	x.fillStyle = "#0000002e";
	x.beginPath();
	x.arc(0, 0, 9, .3, 2.6);
	x.fill();
	x.fillStyle = "#0b0e14";
	x.textAlign = "center";
	x.textBaseline = "middle";
	if (sp) {
		x.lineWidth = 1.4 + lv * .5;
		x.strokeStyle = [
			"#fff",
			"#ffc857",
			"#ff5a5f"
		][lv - 1];
		x.beginPath();
		x.arc(0, 0, 9.6, 0, 7);
		x.stroke();
		drawIcon(x, "peg." + kind, 0, 0, 12.4);
	} else if (look === "open") {
		x.font = "9px sans-serif";
		x.fillText(SHAPES[color], 0, .6);
	}
	if (look === "sealed") {
		x.rotate(-.6);
		x.fillStyle = "#f6ead2";
		x.fillRect(-13, -4, 26, 8);
		x.strokeStyle = "#d92f35";
		x.lineWidth = 2;
		x.beginPath();
		for (let i = -10; i < 12; i += 5) {
			x.moveTo(i, 3);
			x.lineTo(i + 3, -3);
		}
		x.stroke();
	}
	return cv;
}
// src/render/particles.ts
/** 粒子池：固定大小的陣列，不在遊戲中配置記憶體。滿了就蓋掉最舊的。 */
var N = 1500;
var F = 7;
var Particles = class {
	d = new Float32Array(N * F);
	c = new Uint8Array(N);
	at = 0;
	colors = [];
	limit = N;
	get alive() {
		let n = 0;
		for (let i = 0; i < N; i++) if (this.d[i * F + 4] > 0) n++;
		return n;
	}
	color(c) {
		let i = this.colors.indexOf(c);
		if (i < 0) i = this.colors.push(c) - 1;
		return i;
	}
	burst(x, y, color, n, speed, up = 40) {
		const ci = this.color(color);
		for (let k = 0; k < n; k++) {
			const i = this.at, o = i * F, a = Math.random() * 6.2832, v = speed * (.25 + Math.random());
			this.at = (this.at + 1) % this.limit;
			this.c[i] = ci;
			this.d[o] = x;
			this.d[o + 1] = y;
			this.d[o + 2] = Math.cos(a) * v;
			this.d[o + 3] = Math.sin(a) * v - up;
			this.d[o + 4] = 1;
			this.d[o + 5] = 1.5 + Math.random() * 1.5;
			this.d[o + 6] = 1.1 + Math.random() * 1.7;
		}
	}
	clear() {
		this.d.fill(0);
	}
	draw(g, dt) {
		const d = this.d;
		for (let ci = 0; ci < this.colors.length; ci++) {
			g.fillStyle = this.colors[ci];
			for (let i = 0, o = 0; i < N; i++, o += F) {
				if (d[o + 4] <= 0 || this.c[i] !== ci) continue;
				d[o + 4] -= dt * d[o + 5];
				if (d[o + 4] <= 0) continue;
				d[o + 3] += 380 * dt;
				d[o] += d[o + 2] * dt;
				d[o + 1] += d[o + 3] * dt;
				const r = d[o + 6] * (.4 + .6 * d[o + 4]);
				g.globalAlpha = Math.min(1, d[o + 4] * 1.4);
				g.fillRect(d[o] - r, d[o + 1] - r, r * 2, r * 2);
			}
		}
		g.globalAlpha = 1;
	}
};
// src/render/renderer.ts
/** 只讀 State 和事件；自己的動畫狀態都在這裡，從不改核心。 */
var Renderer = class {
	cv;
	parts = new Particles();
	quality = 2;
	calm = false;
	stop = 0;
	words = {
		hand: (k) => k,
		mult: "",
		fever: "",
		order: "",
		next: "",
		split: ""
	};
	g;
	z = 1;
	scale = 1;
	bg;
	top;
	folk;
	sizeKey = "";
	heat = 0;
	seen = [];
	sprites = /* @__PURE__ */ new Map();
	spring = [];
	flash = [];
	dir = [];
	floats = [];
	rings = [];
	tallies = [];
	trail = /* @__PURE__ */ new Map();
	shake = 0;
	sway = 0;
	swayV = 0;
	recoil = 0;
	lit = 0;
	slotPop = [
		0,
		0,
		0,
		0,
		0
	];
	relicPop = {};
	lastAim = [0, 1];
	jack = -1;
	constructor(cv) {
		this.cv = cv;
		this.g = cv.getContext("2d");
	}
	/** 尺寸沒變就不動：重設畫布會清空畫面，當格會黑一下。回傳是否真的重建。 */
	resize(w, h) {
		const key = [
			Math.round(w),
			Math.round(h),
			this.quality,
			devicePixelRatio
		].join();
		if (key === this.sizeKey) return false;
		this.sizeKey = key;
		const q = QUALITY[this.quality];
		this.scale = Math.max(.35, Math.min(w / 360, h / 520));
		this.z = this.scale * Math.min(q.dpr, devicePixelRatio || 1);
		this.cv.style.width = 360 * this.scale + "px";
		this.cv.style.height = 520 * this.scale + "px";
		this.cv.width = Math.round(360 * this.z);
		this.cv.height = Math.round(520 * this.z);
		this.parts.limit = q.particles;
		this.bg = backdrop(this.z);
		this.top = awning(this.z);
		this.folk = crowd(this.z);
		this.sprites.clear();
		return true;
	}
	redraw() {
		this.sprites.clear();
	}
	reset() {
		this.floats = [];
		this.rings = [];
		this.tallies = [];
		this.trail.clear();
		this.spring = [];
		this.flash = [];
		this.lit = 0;
		this.jack = -1;
		this.seen = [];
		this.parts.clear();
	}
	say(x, y, text, color = "#fff", size = 14, decay = 1.1) {
		if (this.floats.length > 36) this.floats.shift();
		this.floats.push({
			x,
			y,
			text,
			color,
			size,
			life: 1,
			decay
		});
	}
	jolt(v) {
		if (!this.calm) this.shake = Math.max(this.shake, v);
	}
	freeze(v) {
		if (!this.calm) this.stop = Math.max(this.stop, v);
	}
	burst(x, y, c, n, v) {
		this.parts.burst(x, y, c, this.calm ? n >> 1 : n, v);
	}
	poke(i) {
		this.spring[i] = 1;
	}
	consume(ev, s) {
		const l = LAYOUTS[s.layout], crowd = s.balls.length > 20;
		for (const e of ev) switch (e.t) {
			case "launch":
				this.recoil = 1;
				this.lit = 0;
				this.tallies = [];
				this.burst(180, 44, "#ffe7ad", 10, 110);
				break;
			case "hit": {
				const x = l.x[e.peg], y = l.y[e.peg], b = s.balls.find((o) => o.id === e.ball), k = s.pegs[e.peg].k, dx = b ? x - b.x : 0, dy = b ? y - b.y : 0, d = Math.sqrt(dx * dx + dy * dy) || 1;
				this.spring[e.peg] = 1;
				this.flash[e.peg] = 1;
				this.seen[e.peg] = 1;
				this.dir[e.peg] = d < 20 ? [dx / d, dy / d] : [0, 0];
				this.lit++;
				this.burst(x, y, COLORS[s.pegs[e.peg].c], crowd ? 3 : k === "plain" ? 7 : 10, 120);
				if (k === "bumper") {
					this.jolt(2);
					this.rings.push({
						x,
						y,
						r: 26,
						life: 1,
						color: PEG_COLOR.bumper
					});
				}
				break;
			}
			case "hand": {
				const x = l.x[e.peg], y = l.y[e.peg], tier = e.pts >= 800 ? 3 : e.pts >= 300 ? 2 : e.pts >= 180 ? 1 : 0;
				if ((crowd || s.fever) && !tier) break;
				this.say(x, y - 20, `${this.words.hand(e.k)} +${e.pts}`, tier ? "#ffe08a" : "#fff", [
					15,
					23,
					29,
					40
				][tier], [
					1.2,
					.8,
					.65,
					.45
				][tier]);
				if (tier) {
					for (const c of e.seq) this.burst(x, y, COLORS[c], 6 + tier * 6, 150 + tier * 50);
					this.rings.push({
						x,
						y,
						r: 50 + tier * 40,
						life: 1,
						color: "#ffe08a"
					});
					this.jolt(2 + tier * 2);
					this.freeze([
						0,
						.05,
						.08,
						.16
					][tier]);
				}
				break;
			}
			case "fever":
				this.lit = 12;
				for (const [bx, by] of BULBS) this.burst(bx, by, "#ffc857", 10, 150);
				this.jolt(6);
				this.freeze(.1);
				this.say(180, 92, `${this.words.fever} ×${feverMult(s)}`, "#ffe08a", 32, .6);
				break;
			case "gold":
				if (!crowd) this.say(e.x, e.y - 16, `${e.v > 0 ? "+" : ""}${e.v} $`, e.v > 0 ? "#ffc857" : "#ff8a8d", 15);
				this.burst(e.x, e.y, "#ffc857", 6, 120);
				break;
			case "order":
				this.say(180, 128, `${this.words.order} +${e.gold} $`, "#ffc857", 20, .7);
				for (let i = 0; i < 4; i++) this.burst(70 + i * 75, 130, "#ffc857", 12, 200);
				break;
			case "sealed":
				this.spring[e.peg] = .5;
				break;
			case "lure":
				this.jack = e.slot;
				this.slotPop[e.slot] = 1;
				break;
			case "mult": {
				const b = s.balls.find((o) => o.id === e.ball);
				if (b && !crowd) this.say(b.x, b.y - 18, this.words.mult + " ×" + format(e.v), PEG_COLOR.mult, 15);
				break;
			}
			case "grow":
				if (!crowd) this.say(l.x[e.peg], l.y[e.peg] - 12, String(e.pts), PEG_COLOR.grow, 13, 1.7);
				break;
			case "split":
				this.burst(l.x[e.peg], l.y[e.peg], PEG_COLOR.split, crowd ? 3 : 12, 160);
				this.rings.push({
					x: l.x[e.peg],
					y: l.y[e.peg],
					r: 24,
					life: 1,
					color: PEG_COLOR.split
				});
				break;
			case "blast":
				this.rings.push({
					x: l.x[e.peg],
					y: l.y[e.peg],
					r: e.r,
					life: 1,
					color: PEG_COLOR.bomb
				});
				this.burst(l.x[e.peg], l.y[e.peg], PEG_COLOR.bomb, 26, 230);
				this.jolt(6);
				this.freeze(.045);
				break;
			case "nudge":
				this.swayV += e.dir * (this.calm ? 60 : 210);
				break;
			case "relic":
				this.relicPop[e.k] = 1;
				break;
			case "land": {
				const hot = e.slotMult >= RUN.jackpot, big = !crowd;
				this.slotPop[e.slot] = 1;
				this.burst(e.x, 484, hot ? "#ffc857" : "#fff4e0", hot ? 46 : crowd ? 5 : 16, hot ? 280 : 140);
				if (hot && e.gain.n > 0) this.jolt(5);
				if (big && s.balls.length < 3) this.tallies = [{
					x: e.slot * 72 + 36,
					parts: [
						format(e.pot),
						"×" + format(e.mult),
						"×" + e.slotMult
					],
					gain: "+" + format(e.gain),
					t: 0,
					hot
				}];
				else this.say(e.x, 460, "+" + format(e.gain), hot ? "#ffe08a" : "#fff", hot ? 20 : 14);
				break;
			}
			case "met":
			case "clear":
			case "won":
				for (let i = 0; i < 5; i++) this.burst(40 + i * 70, 190, COLORS[i], e.t === "won" ? 60 : 26, 280);
				this.lit = 12;
		}
	}
	draw(s, v, dt) {
		const { g, z } = this, q = QUALITY[this.quality], l = LAYOUTS[s.layout], decay = (x, k) => Math.max(0, x - dt * k);
		this.shake *= Math.pow(.004, dt);
		this.swayV += (-this.sway * 420 - this.swayV * 13) * dt;
		this.sway += this.swayV * dt;
		this.recoil = decay(this.recoil, 5);
		const ox = this.sway + (Math.random() - .5) * this.shake, oy = (Math.random() - .5) * this.shake;
		g.setTransform(1, 0, 0, 1, 0, 0);
		g.clearRect(0, 0, this.cv.width, this.cv.height);
		g.setTransform(z, 0, 0, z, ox * z, oy * z);
		g.drawImage(this.bg, 0, 0, 360, 520);
		g.textAlign = "center";
		g.textBaseline = "middle";
		this.heat += ((s.fever ? 1 : 0) - this.heat) * Math.min(1, dt * 7);
		if (this.heat > .02) {
			g.globalCompositeOperation = "lighter";
			g.globalAlpha = this.heat * (.34 + (this.calm ? 0 : .08 * Math.sin(v.now / 90)));
			g.drawImage(glow("#ff8a3c"), -120, 120, 600, 560);
			g.globalCompositeOperation = "source-over";
			g.globalAlpha = 1;
		}
		g.drawImage(this.folk, 0, 410 - (this.calm ? 0 : Math.abs(Math.sin(v.now / 125)) * 13 * this.heat), 360, 124);
		g.fillStyle = "#090b11";
		g.fillRect(0, 472, 360, 60);
		const dark = ruled(s, "blackout"), need = feverAt(s);
		g.globalCompositeOperation = "lighter";
		BULBS.forEach(([x, y], i) => {
			const on = s.fever || i < Math.floor(this.lit * 12 / need);
			g.globalAlpha = on ? .95 : .25;
			const r = on ? 17 : 11;
			g.drawImage(glow("#ffc857"), x - r, y - r, r * 2, r * 2);
			if (on) {
				g.globalAlpha = 1;
				g.fillStyle = "#fff3cf";
				g.beginPath();
				g.arc(x, y, 3, 0, 7);
				g.fill();
			}
		});
		g.globalCompositeOperation = "source-over";
		g.globalAlpha = 1;
		this.slots(s, v.now, decay);
		if (v.aim) {
			this.lastAim = v.aim;
			const p = ruled(s, "fog") ? [] : preview(s, 180, 34, v.aim[0], v.aim[1]);
			g.fillStyle = "#ffe7ad";
			p.forEach((c, i) => {
				g.globalAlpha = v.cancel ? .12 : v.aiming ? .95 : .45;
				g.beginPath();
				g.arc(c[0], c[1], i === p.length - 1 ? 5 : 2.2, 0, 7);
				g.fill();
			});
			g.globalAlpha = 1;
			const z0 = p[p.length - 1];
			let near = -1;
			if (z0) s.pegs.forEach((_, i) => {
				if (Math.hypot(l.x[i] - z0[0], l.y[i] - z0[1]) < 18) near = i;
			});
			if (near >= 0 && !v.cancel) {
				g.strokeStyle = "#ffe08a";
				g.lineWidth = 2.5;
				g.beginPath();
				g.arc(l.x[near], l.y[near], 14 + Math.sin(v.now / 160), 0, 7);
				g.stroke();
			}
			if (v.cancel) this.note(v.words);
		}
		if (v.select) {
			g.fillStyle = "#ffc85712";
			g.fillRect(0, 310, 360, 146);
		}
		this.launcher();
		this.weather(s, v.now);
		s.pegs.forEach((p, i) => {
			const k = this.spring[i] ?? 0, f = this.flash[i] ?? 0, d = this.dir[i] ?? [0, 0], m = 32 * (1 + .36 * k * Math.cos((1 - k) * 9)), x = l.x[i] + d[0] * k * 4, y = l.y[i] + d[1] * k * 4, look = p.c === s.seal ? "sealed" : dark && !((this.seen[i] ?? 0) > 0) ? "dark" : "open", key = p.k + p.c + p.lv + look;
			let im = this.sprites.get(key);
			if (!im) this.sprites.set(key, im = pegSprite(p.k, p.c, p.lv, look, z * 1.35));
			g.globalAlpha = v.select && !v.select.ok(i) ? .3 : 1;
			g.drawImage(im, x - m / 2, y - m / 2, m, m);
			if (f > 0 && q.flash && !this.calm) {
				g.globalAlpha = f;
				g.globalCompositeOperation = "lighter";
				g.drawImage(glow("#ffffff"), x - 25, y - 25, 50, 50);
				g.globalCompositeOperation = "source-over";
			}
			this.spring[i] = decay(k, 3.2);
			this.seen[i] = decay(this.seen[i] ?? 0, .7);
			this.flash[i] = decay(f, 1 / .03 / 2);
		});
		g.globalAlpha = 1;
		if (v.select) for (const i of v.select.at) {
			g.strokeStyle = "#fff";
			g.lineWidth = 2.5;
			g.beginPath();
			g.arc(l.x[i], l.y[i], 14, 0, 7);
			g.stroke();
			if (v.select.blast) {
				g.setLineDash([5, 5]);
				g.strokeStyle = PEG_COLOR.bomb;
				g.lineWidth = 1.5;
				g.beginPath();
				g.arc(l.x[i], l.y[i], 62, 0, 7);
				g.stroke();
				g.setLineDash([]);
			}
		}
		g.globalCompositeOperation = "lighter";
		this.parts.draw(g, dt);
		this.rings = this.rings.filter((r) => (r.life -= dt * 2.7) > 0).slice(-24);
		for (const r of this.rings) {
			g.globalAlpha = r.life;
			g.strokeStyle = r.color;
			g.lineWidth = 5 * r.life;
			g.beginPath();
			g.arc(r.x, r.y, r.r * (1 - r.life * r.life * .8), 0, 7);
			g.stroke();
		}
		this.balls(s, v.alpha, q.trails && s.balls.length <= 40);
		g.globalCompositeOperation = "source-over";
		g.globalAlpha = 1;
		g.drawImage(this.top, -this.sway * .9 - 4, -1, 368, 40);
		this.relics(s, decay);
		this.texts(dt);
	}
	/** 颱風的風痕、起霧的霧：讓人一眼看出規則變了。 */
	weather(s, now) {
		const g = this.g;
		if (s.wind) {
			const d = Math.sign(s.wind), t = this.calm ? 0 : now / 900;
			g.strokeStyle = "#9fc4e8";
			g.lineWidth = 1.5;
			for (let i = 0; i < 14; i++) {
				const p = (i * .37 + t * (1 + i % 3 * .3)) % 1, x = d > 0 ? p * 440 - 60 : 400 - p * 440, y = 100 + i * 83 % 350;
				g.globalAlpha = .35 * Math.sin(p * Math.PI);
				g.beginPath();
				g.moveTo(x, y);
				g.lineTo(x + d * 46, y + 3);
				g.stroke();
			}
			g.globalAlpha = 1;
		}
		if (ruled(s, "fog")) {
			for (let i = 0; i < 5; i++) {
				const x = (i * 97 + (this.calm ? 0 : now / 60)) % 460 - 160;
				g.globalAlpha = .16;
				g.drawImage(glow("#cfd8ea"), x, 60 + i * 52, 260, 110);
			}
			g.globalAlpha = 1;
		}
	}
	note(t) {
		const g = this.g;
		g.font = `900 20px ${FONT}`;
		g.lineWidth = 5;
		g.strokeStyle = "#0b0e14";
		g.strokeText(t, 180, 92);
		g.fillStyle = "#ffe08a";
		g.fillText(t, 180, 92);
	}
	slots(s, now, decay) {
		const g = this.g;
		if (this.jack < 0 || !this.tallies.some((t) => t.t < 1.1)) this.jack = s.jack;
		for (let i = 0; i < 5; i++) {
			const m = slotMult({
				...s,
				jack: this.jack
			}, i), hot = m >= RUN.jackpot, trap = m === 0, x = i * 72, p = this.slotPop[i], dy = p * 5;
			this.slotPop[i] = decay(p, 4);
			if (hot) {
				g.globalCompositeOperation = "lighter";
				g.globalAlpha = .35 + .18 * Math.sin(now / 190);
				g.drawImage(glow("#ffc857"), x - 16, 444, 104, 104);
				g.globalAlpha = 1;
				g.globalCompositeOperation = "source-over";
			}
			g.fillStyle = trap ? "#4a1016" : hot ? "#b8791a" : m === 2 ? "#26304d" : "#171d2e";
			round(g, x + 5, 483 + dy, 62, 35, 8);
			g.fill();
			g.fillStyle = trap ? "#8f1f28" : hot ? "#ffc857" : m === 2 ? "#43507c" : "#28314a";
			round(g, x + 5, 480 + dy, 62, 34, 8);
			g.fill();
			g.fillStyle = hot ? "#3a1408" : "#fff4e0";
			g.font = `900 ${(hot ? 24 : 18) * (1 + p * .4)}px ${FONT}`;
			g.fillText("×" + m, x + 36, 498 + dy);
		}
		const extra = s.phase === "drop" ? Math.round((gain(s) / feverMult(s) - 1) * 100) : 0;
		if (extra) {
			const txt = `${this.words.split} +${extra}%`;
			g.font = `900 14px ${FONT}`;
			const w = g.measureText(txt).width + 20;
			g.fillStyle = PEG_COLOR.split;
			round(g, 180 - w / 2, 453, w, 21, 6);
			g.fill();
			g.fillStyle = "#08222c";
			g.fillText(txt, 180, 464);
		}
		if (s.phase === "aim" && s.tray.length > 1 && !ruled(s, "bully")) {
			const x = s.next * 72;
			g.strokeStyle = "#ffc857";
			g.lineWidth = 2;
			g.setLineDash([5, 4]);
			round(g, x + 5, 480, 62, 34, 8);
			g.stroke();
			g.setLineDash([]);
			g.fillStyle = "#ffc857";
			round(g, x + 17, 464, 38, 15, 4);
			g.fill();
			g.fillStyle = "#3a1408";
			g.font = `900 11px ${FONT}`;
			g.fillText(this.words.next, x + 36, 472);
		}
		g.fillStyle = "#f6ead2";
		for (let k = 1; k < 5; k++) {
			round(g, k * 72 - 2, 470, 4, 50, 2);
			g.fill();
		}
	}
	launcher() {
		const g = this.g;
		g.save();
		g.translate(180, 30);
		g.rotate(Math.atan2(this.lastAim[1], this.lastAim[0]) - Math.PI / 2);
		g.translate(0, -this.recoil * 7);
		g.fillStyle = "#9c6418";
		round(g, -12, -9, 24, 30, 6);
		g.fill();
		g.fillStyle = "#d99a35";
		round(g, -12, -9, 18, 30, 6);
		g.fill();
		g.fillStyle = "#ffdf9a";
		g.fillRect(-8, -7, 3.5, 24);
		g.fillStyle = "#5a3a10";
		round(g, -13.5, 14, 27, 6, 2);
		g.fill();
		g.fillStyle = "#d92f35";
		g.fillRect(-12, 1, 24, 5);
		g.restore();
	}
	balls(s, alpha, trails) {
		const g = this.g, a = s.phase === "drop" ? alpha : 1;
		if (!s.balls.length) this.trail.clear();
		for (const b of s.balls) {
			const st = BALL_STYLE[b.k], gold = glow(st.glow), x = b.px + (b.x - b.px) * a, y = b.py + (b.y - b.py) * a;
			g.globalCompositeOperation = "lighter";
			if (trails) {
				let t = this.trail.get(b.id);
				if (!t) this.trail.set(b.id, t = []);
				t.push(x, y);
				if (t.length > 24) t.splice(0, 2);
				for (let i = 0; i < t.length; i += 2) {
					const k = i / t.length, r = 9 * k + 3;
					g.globalAlpha = .3 * k;
					g.drawImage(gold, t[i] - r, t[i + 1] - r, r * 2, r * 2);
				}
			}
			g.globalAlpha = .75;
			g.drawImage(gold, x - 16, y - 16, 32, 32);
			g.globalAlpha = 1;
			g.globalCompositeOperation = "source-over";
			const sp = Math.min(.16, Math.sqrt(b.vx * b.vx + b.vy * b.vy) / 5e3);
			g.save();
			g.translate(x, y);
			g.rotate(Math.atan2(b.vy, b.vx));
			g.scale(1 + sp, 1 - sp);
			g.fillStyle = st.fill;
			g.beginPath();
			g.arc(0, 0, 7, 0, 7);
			g.fill();
			g.restore();
			g.fillStyle = st.dot;
			g.beginPath();
			g.arc(x + 1.4, y + 1.6, 2.7, 0, 7);
			g.fill();
			g.fillStyle = "#ffffff";
			g.beginPath();
			g.arc(x - 2.4, y - 2.6, 1.5, 0, 7);
			g.fill();
		}
	}
	relics(s, decay) {
		const g = this.g;
		s.relics.forEach((r, i) => {
			const p = this.relicPop[r.k] ?? 0, x = i < 3 ? 20 + i * 30 : 340 - (i - 3) * 30, w = 24 * (1 + p * .4);
			this.relicPop[r.k] = decay(p, 3);
			g.strokeStyle = "#6b5330";
			g.lineWidth = 1.5;
			g.beginPath();
			g.moveTo(x, 26);
			g.lineTo(x, 40);
			g.stroke();
			g.fillStyle = p > .1 ? "#ffe08a" : "#c98a2b";
			round(g, x - w / 2, 52 - w / 2, w, w, 5);
			g.fill();
			g.fillStyle = "#2a1608";
			drawIcon(g, "relic." + r.k, x, 52, 15 * (1 + p * .4));
		});
	}
	texts(dt) {
		const g = this.g;
		g.lineJoin = "round";
		const put = (t, x, y, size, color) => {
			g.font = `900 ${size}px ${FONT}`;
			const w = g.measureText(t).width / 2, X = Math.max(w + 6, Math.min(360 - w - 6, x));
			g.lineWidth = 4 + size * .06;
			g.strokeStyle = "#0b0e14";
			g.strokeText(t, X, y);
			g.fillStyle = color;
			g.fillText(t, X, y);
		};
		this.floats = this.floats.filter((f) => (f.life -= dt * f.decay) > 0);
		for (const f of this.floats) {
			f.y -= 26 * dt;
			g.globalAlpha = Math.min(1, f.life * 2.2);
			put(f.text, f.x, f.y, f.size * (1 + Math.max(0, f.life - .86) * 2.6), f.color);
		}
		this.tallies = this.tallies.filter((t) => (t.t += dt) < 1.9);
		for (const t of this.tallies) {
			const n = Math.min(3, 1 + Math.floor(t.t / .13)), done = t.t > .42;
			g.globalAlpha = Math.min(1, (1.9 - t.t) * 3);
			put(t.parts.slice(0, n).join(" "), t.x, 470 - (done ? 40 : 14), done ? 15 : 20, "#fff4e0");
			if (done) {
				const k = Math.max(0, 1 - (t.t - .42) * 6);
				put(t.gain, t.x, 458, (t.hot ? 32 : 25) * (1 + k * .5), t.hot ? "#ffe08a" : "#fff");
			}
		}
		g.globalAlpha = 1;
	}
};
// src/data/strings.ts
/** 內容字串。「名稱｜說明」。鍵與資料表的 id 對應，測試會檢查沒有漏。 */
var STRINGS = {
	"zh-TW": {
		"peg.plain": "普通釘",
		"peg.bumper": "彈射釘｜把球用力彈開，每撞 40 分",
		"peg.bomb": "炸彈釘｜引爆圈內所有釘子，每根都算撞到",
		"peg.mult": "倍增釘｜這顆球倍率 +1",
		"peg.split": "分裂釘｜多分出一顆球，倍率照抄",
		"peg.grow": "成長釘｜每被撞一次，分數永久 +20",
		"peg.coin": "金幣釘｜撞到給 1 金幣",
		"peg.echo": "回音釘｜顏色多算一下，更快湊滿一手",
		"peg.wild": "百搭釘｜顏色跟上一下相同",
		"peg.lucky": "招財釘｜+120 分，把金色槽拉到自己下方",
		"peg.chili": "辣椒釘｜這顆球倍率 ×1.25",
		"peg.steam": "蒸籠釘｜把球噴上去，再撞一輪",
		"relic.twinSkewer": "雙拼串燒｜每次分裂，倍率 ×1.3",
		"relic.luckySign": "開運招牌｜湊出四同以上，倍率 +1",
		"relic.gongDrum": "銅鑼｜每撞八下 +600 分",
		"relic.goldTooth": "老闆金牙｜落進金色槽，倍率 ×2",
		"relic.redLantern": "紅燈籠｜撞到紅色釘 +140 分",
		"relic.lovers": "情侶攤｜一對、兩對多給 450 分",
		"relic.piggy": "撲滿｜落進金色槽，+2 金幣",
		"relic.shakeTip": "搖搖杯｜每次拍機台，倍率 +2",
		"relic.chiliOil": "辣油｜每次爆炸，倍率 +1",
		"relic.nightOwl": "夜貓子｜撞 6 下人潮就來",
		"relic.megaphone": "大聲公｜人潮時分數 ×4",
		"relic.vip": "熟客卡｜每份點餐多給 2 金幣",
		"ball.normal": "普通球｜球盤多一顆",
		"ball.iron": "鐵球｜撞釘 6 倍分，但彈得低",
		"ball.twin": "雙黃球｜一次出兩顆",
		"ball.spicy": "辣丸｜每撞七下炸一次",
		"ball.golden": "金球｜每湊一手牌給 1 金幣",
		"peg.drum": "大鼓釘｜算撞三下，人潮更快來",
		"peg.late": "夜深釘｜這次發射每撞過一下 +18 分",
		"peg.crowd": "熱鬧釘｜場上每有一顆球 +110 分",
		"peg.grill": "炭火釘｜被爆炸波及時，倍率 +1",
		"peg.heat": "加溫釘｜人潮時撞到，倍率 +2",
		"peg.safe": "存錢釘｜每有 1 金幣 +14 分，最多算 40",
		"relic.redPacket": "開市紅包｜每攤第一球倍率 ×3",
		"relic.closeBell": "收攤鈴｜球盤最後一顆，倍率 ×3",
		"relic.abacus": "算盤｜每湊三手牌，倍率 +2",
		"relic.fireworks": "煙火｜人潮來時炸一大圈",
		"relic.vault": "保險箱｜每次收攤多 3 金幣",
		"relic.cupcake": "雞蛋糕｜每攤前兩球各多送一顆",
		"relic.springbed": "彈簧床｜每攤一次，沒進金色槽就彈回去，倍率 ×2",
		"relic.stampCard": "集點卡｜每完成兩份點餐，所有球倍率 +1",
		"ball.lead": "領頭球｜出過之後，這攤後面的球倍率 +2",
		"ball.finale": "壓軸球｜這攤前面每出過一球，倍率 +2",
		"ball.replay": "回甘球｜帶著上一球得分的 15% 出發",
		"ball.magnet": "磁球｜會被金色槽吸過去",
		"boss.landlord": "房東｜每出一球收 2 金幣",
		"boss.fog": "起霧｜看不見預測線",
		"boss.typhoon": "颱風｜球一直被風吹向一邊",
		"boss.inspector": "稽查員｜一種顏色被封，撞了不算",
		"boss.rain": "午後雷陣雨｜人潮要撞兩倍的下數才來",
		"boss.blackout": "停電｜看不見釘子顏色，撞到才亮",
		"boss.bully": "地頭蛇｜金色槽變成 ×0，其他槽 ×3",
		"boss.rival": "對面攤老闆｜一對、兩對不給分",
		"hand.scale": "順音階",
		"hand.five": "五同",
		"hand.all": "五色齊",
		"hand.four": "四同",
		"hand.full": "葫蘆",
		"hand.three": "三同",
		"hand.two": "兩對",
		"hand.pair": "一對"
	},
	en: {
		"peg.plain": "Peg",
		"peg.bumper": "Bumper | Kicks the ball away, 40 per hit",
		"peg.bomb": "Bomb | Sets off every peg in range",
		"peg.mult": "Multiplier | This ball: mult +1",
		"peg.split": "Splitter | Adds a ball with the same mult",
		"peg.grow": "Grower | +20 points for good on every hit",
		"peg.coin": "Coin | Gives 1 gold",
		"peg.echo": "Echo | Counts its color once more",
		"peg.wild": "Wild | Copies the previous color",
		"peg.lucky": "Lucky Cat | +120, pulls the golden slot below it",
		"peg.chili": "Chili | This ball: mult ×1.25",
		"peg.steam": "Steamer | Blows the ball back up",
		"relic.twinSkewer": "Twin Skewer | Each split: mult ×1.3",
		"relic.luckySign": "Lucky Sign | Four of a kind or better: mult +1",
		"relic.gongDrum": "Gong | Every 8 hits: +600",
		"relic.goldTooth": "Gold Tooth | Golden slot: mult ×2",
		"relic.redLantern": "Red Lantern | Red pegs give +140",
		"relic.lovers": "Lovers | Pair and two pair give +450",
		"relic.piggy": "Piggy Bank | Golden slot: +2 gold",
		"relic.shakeTip": "Shaker Cup | Each nudge: mult +2",
		"relic.chiliOil": "Chili Oil | Each blast: mult +1",
		"relic.nightOwl": "Night Owl | Rush starts at 6 hits",
		"relic.megaphone": "Megaphone | Rush gives ×4",
		"relic.vip": "Regulars | Every order pays 2 more gold",
		"ball.normal": "Plain ball | One more ball per stall",
		"ball.iron": "Iron ball | 6× peg points, low bounce",
		"ball.twin": "Twin ball | Two at once",
		"ball.spicy": "Spicy ball | Blasts every 7 hits",
		"ball.golden": "Golden ball | 1 gold per hand",
		"peg.drum": "Drum | Counts as three hits, faster rush",
		"peg.late": "Late Night | +18 per hit so far this launch",
		"peg.crowd": "Crowd | +110 per ball in play",
		"peg.grill": "Charcoal | Mult +1 when caught in a blast",
		"peg.heat": "Heater | Mult +2 during a rush",
		"peg.safe": "Savings | +14 per gold held, up to 40",
		"relic.redPacket": "Red Packet | First ball of a stall: mult ×3",
		"relic.closeBell": "Closing Bell | Last ball in the tray: mult ×3",
		"relic.abacus": "Abacus | Every third hand: mult +2",
		"relic.fireworks": "Fireworks | A rush starts with a big blast",
		"relic.vault": "Vault | +3 gold after every stall",
		"relic.cupcake": "Egg Cake | The first two balls of a stall come in pairs",
		"relic.springbed": "Trampoline | Once a stall, a miss bounces back up with mult ×2",
		"relic.stampCard": "Stamp Card | Every two orders: all balls mult +1",
		"ball.lead": "Leader ball | Later balls: mult +2",
		"ball.finale": "Finale ball | Mult +2 per ball shot before",
		"ball.replay": "Replay ball | Starts with 15% of last ball",
		"ball.magnet": "Magnet ball | Pulled to the golden slot",
		"boss.landlord": "Landlord | Each ball costs 2 gold",
		"boss.fog": "Fog | No aim line",
		"boss.typhoon": "Typhoon | Wind pushes every ball sideways",
		"boss.inspector": "Inspector | One color is sealed off",
		"boss.rain": "Downpour | A rush takes twice the hits",
		"boss.blackout": "Blackout | Colors are hidden until hit",
		"boss.bully": "Bully | Golden slot ×0, the others ×3",
		"boss.rival": "Rival Stall | Pair and two pair score nothing",
		"hand.scale": "Scale",
		"hand.five": "Five of a kind",
		"hand.all": "Rainbow",
		"hand.four": "Four of a kind",
		"hand.full": "Full house",
		"hand.three": "Three of a kind",
		"hand.two": "Two pair",
		"hand.pair": "Pair"
	}
};
// src/data/ui-strings.ts
/** 介面字串。{x} 會被代換；測試會檢查兩種語言的鍵一致。 */
var UI = {
	"zh-TW": {
		title: "夜市彈珠台",
		intro: "拖曳瞄準，放開發射。每撞五下結算一手牌，湊出好牌型，十二攤都達標就贏。",
		start: "開始",
		resume: "繼續上一局",
		settings: "設定",
		sound: "聲音",
		calm: "閃動",
		lang: "English",
		on: "開",
		off: "關",
		less: "少",
		normal: "正常",
		colon: "：",
		round: "第 {n}/{m} 攤",
		target: "目標 {x}",
		hands: "牌型",
		menu: "選單",
		left: "拍左",
		right: "拍右",
		hint: "拖曳瞄準，放開發射。拖回上方可取消。",
		last: "上一球 +{x}",
		back: "返回",
		ok: "確定",
		keep: "繼續玩",
		again: "再來一局",
		home: "回首頁",
		quit: "放棄這局",
		cleared: "第 {n} 攤過關",
		choose: "花金幣改造機台。",
		place: "點盤面選 {n} 根釘子（{k}/{n}）",
		won: "十二攤全過！",
		lost: "停在第 {n} 攤",
		short: "差 {x} 分。",
		sum: "整局 {x} 分，最好的一球 {y} 分。",
		handbook: "每撞五下結算一手。分數加進這顆球，落槽時再乘倍率和槽位。沒湊滿的留給下一球。",
		relics: "寶物",
		none: "還沒有寶物",
		pegs: "特殊釘",
		shop: "夜市雜貨",
		gold: "金幣 {n}",
		reroll: "重抽 {n}",
		next: "開下一攤",
		nextIs: "第 {n} 攤，目標 {x}",
		sold: "已買",
		sell: "賣 {n}",
		full: "寶物最多六件",
		income: "收攤 +{a}　剩球 +{b}　利息 +{c}",
		upgrade: "疊在同種釘子上會升級。放下面三排，效果多一級。",
		bagNow: "球盤",
		orders: "客人",
		fever: "人潮來了",
		orderDone: "客人滿意",
		pick: "選一顆球，拖曳盤面瞄準，放開發射",
		daily: "今日挑戰",
		best: "最遠第 {n} 攤，通關 {w} 次，最好的一球 {x}",
		dailyBest: "今日最佳：第 {n} 攤",
		swap: "換掉一顆普通球",
		bossT: "頭目",
		"o.hits": "一球撞 {n} 下",
		"o.jack": "進金色槽",
		"o.fever": "叫來人潮",
		signs: "招牌",
		signsD: "同類的釘子每級 1 點、寶物 3 點、球 1 點，湊到門檻就有加成。",
		signUp: "招牌「{h}」第 {n} 段",
		noSign: "還沒開張",
		"tr.hands": "牌型｜牌型分數 ×{v}",
		"tr.mult": "倍率｜每顆球起始倍率 +{v}",
		"tr.split": "分裂｜每多出一顆球，這次發射之後得分 +{p}%（最多算 10 顆）",
		"tr.fire": "火｜爆炸波及的釘子分數 ×{v}",
		"tr.bounce": "彈射｜彈射類釘子分數 ×{v}",
		"tr.gold": "金幣｜每撞一下，每 1 金幣 +{v} 分（最多算 40）",
		codex: "圖鑑 {a}/{b}",
		codexD: "達成條件就會進貨，下一局生效。",
		unlocked: "新解鎖",
		done: "已解鎖",
		"u.runs": "玩完 {n} 局",
		"u.far": "走到第 {n} 攤",
		"u.wins": "通關 {n} 次",
		"u.fevers": "叫來 {n} 次人潮",
		"u.orders": "完成 {n} 份點餐",
		"u.fives": "湊出 {n} 次五同",
		"u.blasts": "引爆 {n} 次",
		"u.jacks": "進金色槽 {n} 次",
		"u.splits": "分裂 {n} 次",
		level: "難度 {n}",
		levelUp: "難度 {n} 開放了",
		endless: "繼續擺攤",
		roundE: "第 {n} 攤",
		tipOk: "知道了",
		tipSkip: "跳過教學",
		tipAgain: "重看教學",
		"tip.aim": "按住盤面拖曳瞄準，放開就發射。",
		"tip.nudge": "球要歪了？拍左、拍右可以推它一把。每顆球送一次，另外每攤有兩次備用。",
		"tip.hand": "撞到的顏色會排在這裡，每五下算一手牌。剛才是「{h}」，+{p} 分。同色越多越高，五色湊齊也很高。",
		"tip.slot": "落槽時，這顆球的分數 × 倍率 × 槽位。金色槽 ×4，每球都會換位置。往那一側打，再用拍機台修正。",
		"tip.orders": "客人想看這些。做到了，當場給金幣。",
		"tip.tray": "每一球自己挑，順序很重要。虛線框是下一球的金色槽：這顆現在出，還是留著？有些球早出好，有些越晚越強。",
		"tip.fever": "一球撞滿十二下，人潮就來了！這一球接下來的分數全部加倍。",
		"tip.shop": "用金幣改造機台。買了釘子，點盤面換上去；疊在同種釘子上會升級。",
		"tip.signs": "同一類的東西湊到門檻，會有大加成。挑一兩類專心湊，比什麼都買強。",
		"tip.boss": "每四攤有頭目來鬧場，會改一條規則。先看清楚再發射。",
		restart: "重新開始",
		restartSure: "確定放棄第 {n} 攤？",
		noSave: "這個環境無法保存進度，關掉頁面就會清空。",
		closeStall: "收攤",
		closeGold: "收攤 +{n}",
		cancelAim: "放開取消",
		shortGold: "還差 {n} 金幣",
		noBall: "沒有普通球可以換，或球盤已滿",
		replace: "寶物滿了，換掉哪一件？",
		replaceD: "換上「{h}」，被換掉的會折價賣出。",
		made: "這局出現 {n} 次",
		nextSign: "再 {n} 點：{d}",
		perf: "效能測試",
		extra: "　超額 +{d}",
		"why.nudge": "還有 {n} 次拍機台沒用到，球快落下時推一把很有用。",
		"why.gold": "手上還有 {n} 金幣沒花。",
		"why.avg": "平均每球 {a}，這一攤需要 {b}。",
		"why.sign": "最高的招牌才 {n} 點，專心湊一類到 11 點會強很多。",
		"tip.first": "第一下撞到的釘子最強，效果多兩級。預測線末端圈起來的就是它，瞄準好釘子。",
		"tip.met": "達標了！可以收攤領錢，也可以繼續打：分數每多一倍，多領 2 金幣，最多 4 金幣。剩下的球每顆也值 1 金幣。",
		next1: "下一球",
		splitOn: "分裂",
		paint: "{c}漆 ×{n}",
		paintD: "把 {n} 根釘子改成{c}色",
		handUp: "{h}升到 Lv{n}",
		levelD: "分數 {a} → {b}",
		c0: "紅",
		c1: "黃",
		c2: "綠",
		c3: "藍",
		c4: "紫",
		roundStart: "第 {n} 攤",
		"h.scale": "五色照順序，正著倒著都算",
		"h.five": "五下同色",
		"h.all": "五色各一，順序不拘",
		"h.four": "四下同色",
		"h.full": "三同加一對",
		"h.three": "三下同色",
		"h.two": "兩組同色",
		"h.pair": "兩下同色"
	},
	en: {
		title: "Night Market Pachinko",
		intro: "Drag to aim, release to shoot. Every five hits score a hand. Beat the target at all twelve stalls to win.",
		start: "Start",
		resume: "Continue",
		settings: "Settings",
		sound: "Sound",
		calm: "Flashes",
		lang: "中文",
		on: "on",
		off: "off",
		less: "low",
		normal: "full",
		colon: ": ",
		round: "Stall {n}/{m}",
		target: "Target {x}",
		hands: "Hands",
		menu: "Menu",
		left: "Nudge",
		right: "Nudge",
		hint: "Drag to aim, release to shoot. Drag back up to cancel.",
		last: "Last ball +{x}",
		back: "Back",
		ok: "Confirm",
		keep: "Keep playing",
		again: "Play again",
		home: "Home",
		quit: "Give up run",
		cleared: "Stall {n} cleared",
		choose: "Spend gold on your machine.",
		place: "Tap {n} pegs ({k}/{n})",
		won: "All twelve cleared!",
		lost: "Stopped at stall {n}",
		short: "{x} short. ",
		sum: "Run total {x}. Best ball {y}.",
		handbook: "Every five hits score a hand. Points go into the ball, then multiply when it lands. Leftover hits carry to the next ball.",
		relics: "Relics",
		none: "No relics yet",
		pegs: "Special pegs",
		shop: "Night shop",
		gold: "Gold {n}",
		reroll: "Reroll {n}",
		next: "Next stall",
		nextIs: "Stall {n}, target {x}",
		sold: "Sold",
		sell: "Sell {n}",
		full: "Six relics at most",
		income: "Clear +{a}  Balls +{b}  Interest +{c}",
		upgrade: "Stack the same kind to level up. The bottom three rows give one extra level.",
		bagNow: "Balls",
		orders: "Customers",
		fever: "Rush hour",
		orderDone: "Happy customer",
		pick: "Pick a ball, drag to aim, release",
		daily: "Daily run",
		best: "Furthest stall {n}, wins {w}, best ball {x}",
		dailyBest: "Today: stall {n}",
		swap: "Replaces a plain ball",
		bossT: "Boss",
		"o.hits": "{n} hits, one ball",
		"o.jack": "Golden slot",
		"o.fever": "Start a rush",
		signs: "Signatures",
		signsD: "Same-type pegs count 1 per level, relics 3, balls 1. Reach a step for a bonus.",
		signUp: "{h} signature, step {n}",
		noSign: "Not active yet",
		"tr.hands": "Hands | Hand points ×{v}",
		"tr.mult": "Mult | Every ball starts with mult +{v}",
		"tr.split": "Split | Each extra ball: all points +{p}% for this launch (up to 10)",
		"tr.fire": "Fire | Pegs caught in a blast ×{v}",
		"tr.bounce": "Bounce | Bouncy pegs ×{v}",
		"tr.gold": "Gold | Each hit gives +{v} per gold held (up to 40)",
		codex: "Codex {a}/{b}",
		codexD: "Meet the goal to stock it from the next run on.",
		unlocked: "Unlocked",
		done: "Unlocked",
		"u.runs": "Finish {n} runs",
		"u.far": "Reach stall {n}",
		"u.wins": "Win {n} times",
		"u.fevers": "Start {n} rushes",
		"u.orders": "Fill {n} orders",
		"u.fives": "Make {n} five of a kind",
		"u.blasts": "Set off {n} blasts",
		"u.jacks": "Hit the golden slot {n} times",
		"u.splits": "Split {n} times",
		level: "Level {n}",
		levelUp: "Level {n} is open",
		endless: "Keep going",
		roundE: "Stall {n}",
		tipOk: "Got it",
		tipSkip: "Skip tips",
		tipAgain: "Show tips again",
		"tip.aim": "Hold and drag the board to aim. Let go to shoot.",
		"tip.nudge": "Ball going wide? Nudge it left or right. One free per ball, plus two per stall.",
		"tip.hand": "Colors you hit line up here. Every five make a hand. That was {h}, +{p}. Many of one color scores high. So does one of each.",
		"tip.slot": "On landing: points × mult × slot. The golden slot is ×4 and moves every ball. Shoot toward it, then nudge.",
		"tip.orders": "Customers ask for these. Deliver and they pay gold on the spot.",
		"tip.tray": "Pick which ball to shoot. Order matters. The dashed slot is the next golden one. Some balls are best early, some late.",
		"tip.fever": "Twelve hits with one ball starts a rush! Everything it scores from now on is doubled.",
		"tip.shop": "Spend gold on your machine. Place pegs on the board; stack the same kind to level it up.",
		"tip.signs": "Collect one type to reach big bonuses. Focusing on one or two beats buying everything.",
		"tip.boss": "Every fourth stall a boss changes one rule. Read it before you shoot.",
		restart: "New run",
		restartSure: "Drop your run at stall {n}?",
		noSave: "Progress cannot be saved here. Closing the page clears it.",
		closeStall: "Close up",
		closeGold: "Close up +{n}",
		cancelAim: "Release to cancel",
		shortGold: "{n} more gold needed",
		noBall: "No plain ball to swap, or the tray is full",
		replace: "Relics are full. Swap which one?",
		replaceD: "You get {h}. The old one is sold.",
		made: "{n} made this run",
		nextSign: "{n} more: {d}",
		perf: "Speed test",
		extra: "  Overtime +{d}",
		"why.nudge": "{n} nudges left unused. They help most just before a ball lands.",
		"why.gold": "{n} gold left unspent.",
		"why.avg": "{a} per ball on average. This stall needs {b}.",
		"why.sign": "Your best signature has {n} points. Taking one type to 11 is much stronger.",
		"tip.first": "The first peg you hit is the strongest: two levels up. It is circled at the end of the aim line.",
		"tip.met": "Target met! Close up for your pay, or keep shooting: every extra target reached pays 2 gold, up to 4. Unused balls pay 1 each.",
		next1: "NEXT",
		splitOn: "SPLIT",
		paint: "{c} paint ×{n}",
		paintD: "Recolor {n} pegs {c}",
		handUp: "{h} to Lv{n}",
		levelD: "Points {a} → {b}",
		c0: "red",
		c1: "yellow",
		c2: "green",
		c3: "blue",
		c4: "purple",
		roundStart: "Stall {n}",
		"h.scale": "All colors in order, either way",
		"h.five": "Five of one color",
		"h.all": "One of each color",
		"h.four": "Four of one color",
		"h.full": "Three plus a pair",
		"h.three": "Three of one color",
		"h.two": "Two pairs",
		"h.pair": "Two of one color"
	}
};
// src/ui/i18n.ts
var lang = "zh-TW";
var setLang = (l) => {
	lang = l;
	document.documentElement.lang = l === "en" ? "en" : "zh-Hant";
};
var getLang = () => lang;
var t = (k, v = {}) => UI[lang][k].replace(/\{(\w+)\}/g, (_, x) => String(v[x] ?? ""));
/** 內容名稱；「名稱｜說明」拆成兩段。 */
var content = (k) => {
	const [a, b = ""] = STRINGS[lang][k].split(/\s*[｜|]\s*/);
	return [a, b];
};
// src/ui/sheets.ts
var $ = (id) => document.getElementById(id);
var num = (b) => format(b, getLang());
var chip = (c, cls = "") => c < 0 ? "<i class=\"chip\"></i>" : `<i class="chip on ${cls}" style="background:${COLORS[c]}">${SHAPES[c]}</i>`;
var EXAMPLE = {
	scale: [
		0,
		1,
		2,
		3,
		4
	],
	five: [
		0,
		0,
		0,
		0,
		0
	],
	all: [
		2,
		0,
		4,
		1,
		3
	],
	four: [
		3,
		3,
		3,
		3,
		1
	],
	full: [
		0,
		0,
		0,
		2,
		2
	],
	three: [
		4,
		4,
		4,
		0,
		1
	],
	two: [
		1,
		1,
		3,
		3,
		0
	],
	pair: [
		2,
		2,
		0,
		3,
		4
	]
};
var line = (mark, bg, name, desc) => `<div class="hand"><i class="chip on big" style="background:${bg}">${mark}</i><span>${name}<small>${desc}</small></span></div>`;
var handList = (s) => HAND_IDS.map((k) => `<div class="hand"><div>${EXAMPLE[k].map((c) => chip(c)).join("")}</div><span>${content("hand." + k)[0]}${s.levels[k] > 1 ? " Lv" + s.levels[k] : ""}<small>${t(`h.${k}`)}</small></span><b>${handPts(k, s.levels[k])}</b></div>`).join("");
var pegList = () => Object.keys(PEG_COLOR).map((k) => line(icon("peg." + k), PEG_COLOR[k], ...content("peg." + k))).join("");
var relicList = (s) => s.relics.length ? s.relics.map((r) => line(icon("relic." + r.k), "#ffc857", ...content("relic." + r.k))).join("") : `<p>${t("none")}</p>`;
var TRAIT_COLOR = {
	hands: "#ffc22e",
	mult: "#c08bff",
	split: "#45c8ff",
	fire: "#ff8a3c",
	bounce: "#ff6fb1",
	gold: "#ffd34d"
};
var traitName = (id) => t(`tr.${id}`).split(/\s*[｜|]\s*/)[0];
var traitDesc = (id, v) => t(`tr.${id}`, {
	v,
	p: Math.round(v * 100)
}).split(/\s*[｜|]\s*/)[1];
/** 商品屬於哪幾個招牌，用小色標顯示。 */
var badges = (o) => {
	const tags = o.t === "peg" ? PEGS[o.k].tags : o.t === "relic" ? RELICS[o.k].tags : o.t === "ball" ? [BALL_TAG[o.k]] : [];
	return TRAIT_IDS.filter((id) => tags.includes(TRAITS[id].tag)).map((id) => `<s style="color:${TRAIT_COLOR[id]}">${traitName(id)}</s>`).join("");
};
/** 商店裡的招牌進度：只列有點數的，最高的在前。 */
var traitRow = (s) => {
	const a = TRAIT_IDS.map((id) => ({
		id,
		n: traitPoints(s, id)
	})).filter((x) => x.n).sort((x, y) => y.n - x.n);
	return a.length ? `<button class="signs" id="tr">${a.slice(0, 5).map(({ id, n }) => {
		const k = s.traits[id], at = TRAITS[id].at;
		return `<span class="${k ? "on" : ""}" style="--c:${TRAIT_COLOR[id]}">${traitName(id)} ${n}/${at[Math.min(k, 2)]}${"★".repeat(k)}</span>`;
	}).join("")}${nextSign(s, a[0].id, a[0].n)}</button>` : "";
};
var nextSign = (s, id, n) => {
	const k = s.traits[id];
	return k > 2 ? "" : `<em>${traitName(id)} ${t("nextSign", {
		n: TRAITS[id].at[k] - n,
		d: traitDesc(id, TRAITS[id].v[k])
	})}</em>`;
};
var traitList = (s) => TRAIT_IDS.map((id) => {
	const n = traitPoints(s, id), k = s.traits[id];
	return `<div class="hand"><i class="chip on big" style="background:${TRAIT_COLOR[id]}">${n}</i><span>${traitName(id)}${TRAITS[id].at.map((x, i) => `<small style="${k === i + 1 ? "color:var(--bulb);font-weight:700" : ""}">${x}${t("colon")}${traitDesc(id, TRAITS[id].v[i])}</small>`).join("")}</span></div>`;
}).join("");
var codexList = (st) => UNLOCKS.map(([k, by, n]) => {
	const [kind, id] = k.split("."), ok = st[by] >= n, [name, desc] = content(k), mark = icon(k);
	return `<div class="hand"><i class="chip on big" style="background:${!ok ? "#3a4256" : kind === "peg" ? PEG_COLOR[id] : "#ffc857"}">${ok ? mark : "?"}</i><span>${name}<small>${ok ? desc : t(`u.${by}`, { n })}</small></span><b>${ok ? "✓" : `${Math.min(st[by], n)}/${n}`}</b></div>`;
}).join("");
function describe(o, s) {
	return {
		...plain(o, s),
		badge: badges(o)
	};
}
function plain(o, s) {
	switch (o.t) {
		case "peg": return {
			mark: icon("peg." + o.k),
			bg: PEG_COLOR[o.k],
			name: `${content("peg." + o.k)[0]} ×${o.n}`,
			desc: content("peg." + o.k)[1]
		};
		case "paint": {
			const c = t(`c${o.c}`);
			return {
				mark: SHAPES[o.c],
				bg: COLORS[o.c],
				name: t("paint", {
					c,
					n: o.n
				}),
				desc: t("paintD", {
					c,
					n: o.n
				})
			};
		}
		case "level": return {
			mark: icon("up"),
			bg: "#ffe08a",
			name: t("handUp", {
				h: content("hand." + o.k)[0],
				n: s.levels[o.k] + 1
			}),
			desc: t("levelD", {
				a: handPts(o.k, s.levels[o.k]),
				b: handPts(o.k, s.levels[o.k] + 1)
			}) + (getLang() === "en" ? ", " : "，") + t("made", { n: s.made[o.k] })
		};
		case "relic": {
			const [name, desc] = content("relic." + o.k);
			return {
				mark: icon("relic." + o.k),
				bg: "#ffc857",
				name,
				desc
			};
		}
		case "ball": {
			const [name, desc] = content("ball." + o.k);
			return {
				mark: `<i class="dot" style="background:${BALL_STYLE[o.k].fill};--d:${BALL_STYLE[o.k].dot}">${icon("ball." + o.k)}</i>`,
				bg: "#2b3348",
				name,
				desc: o.k === "normal" ? desc : `${desc}${getLang() === "en" ? ". " : "。"}${t("swap")}`
			};
		}
	}
}
function show(html, on) {
	if (!html && isOpen()) {
		$("ctl").classList.add("calm");
		setTimeout(() => $("ctl").classList.remove("calm"), 300);
	}
	const e = $("sheet");
	e.className = html ? "on" : "";
	e.innerHTML = html;
	e.scrollTop = 0;
	for (const k in on) {
		const b = document.getElementById(k);
		if (b) b.onclick = on[k];
	}
}
var isOpen = () => $("sheet").className === "on";
/** 客人的臉：三種髮型，做到餐點就笑。 */
var face = (i, happy) => `<svg width="28" height="28" viewBox="0 0 28 28" aria-hidden="true"><circle cx="14" cy="15" r="11" fill="${[
	"#f2c79c",
	"#e0a878",
	"#ffd9b5"
][i % 3]}"/><path d="${[
	"M3 13a11 11 0 0 1 22 0q-11-5-22 0",
	"M3 16V12a11 10 0 0 1 22 0v4q-2-7-8-7t-6 1-8 6",
	"M4 10a11 9 0 0 1 20 0h3v3H3z"
][i % 3]}" fill="${[
	"#2b1d16",
	"#5a3020",
	"#d92f35"
][i % 3]}"/><circle cx="10" cy="16" r="1.4"/><circle cx="18" cy="16" r="1.4"/><path d="${happy ? "M9 19q5 6 10 0z" : "M11 21h6"}" fill="${happy ? "#a3242a" : "none"}" stroke="#2b1d16" stroke-width="1.3"/></svg>`;
function orderRow(s) {
	const b = bosses(s), out = s.orders.map((o, i) => {
		const done = o.got >= o.n, name = o.k === "hits" ? t("o.hits", { n: o.n }) : o.k === "jack" ? t("o.jack") : o.k === "fever" ? t("o.fever") : content("hand." + o.k)[0];
		return `<div class="${done ? "done" : ""}">${face(s.round + i, done)}<span>${name}${o.k === "hits" ? "" : ` ${Math.min(o.got, o.n)}/${o.n}`}</span><em class="coin" style="font-style:normal">${o.gold}</em></div>`;
	});
	if (b.length) out.unshift(`<div class="boss" style="padding-left:8px"><span>${b.length === 1 ? content("boss." + b[0]).join("<br>") : b.map((x) => content("boss." + x)[0]).join("、")}</span></div>`);
	return out.slice(0, b.length ? 2 : 3).join("");
}
// src/ui/coach.ts
var KEY = "pachinko-tips";
var ALL = [
	"aim",
	"nudge",
	"hand",
	"slot",
	"orders",
	"tray",
	"fever",
	"shop",
	"signs",
	"boss",
	"first",
	"met"
];
/** 邊玩邊教：玩到那一刻才暫停、圈出位置、講一句話；每則只出現一次。 */
var Coach = class {
	seen;
	queue = [];
	open = false;
	constructor() {
		let a = [];
		try {
			a = JSON.parse(webStorage.load(KEY) || "[]");
		} catch {}
		this.seen = new Set(a);
		$("cok").onclick = () => this.next();
		$("csk").onclick = () => {
			this.queue = [];
			ALL.forEach((x) => this.seen.add(x));
			this.next();
		};
		addEventListener("resize", () => {
			if (this.open) this.draw();
		});
	}
	/** 正在講解：遊戲要停住。 */
	get busy() {
		return this.open;
	}
	isNew(id) {
		return !this.seen.has(id);
	}
	mark(id) {
		this.seen.add(id);
		this.store();
	}
	store() {
		webStorage.save(KEY, JSON.stringify([...this.seen]));
	}
	reset() {
		this.seen.clear();
		this.store();
	}
	tip(id, at, v = {}) {
		if (!this.isNew(id) || this.queue.some((q) => q.id === id)) return;
		this.queue.push({
			id,
			at,
			v
		});
		if (!this.open) {
			this.open = true;
			this.draw();
		}
	}
	next() {
		const q = this.queue.shift();
		if (q) this.mark(q.id);
		this.store();
		if (this.queue.length) this.draw();
		else {
			this.open = false;
			$("coach").hidden = true;
		}
	}
	box(at) {
		const p = $("app").getBoundingClientRect();
		if (typeof at === "string") {
			const e = document.querySelector(at);
			e?.scrollIntoView({ block: "nearest" });
			const r = (e ?? $("stage")).getBoundingClientRect();
			return {
				x: r.left - p.left - 5,
				y: r.top - p.top - 5,
				w: r.width + 10,
				h: r.height + 10
			};
		}
		const c = $("cv").getBoundingClientRect(), k = c.width / 360, m = c.height / 520;
		return {
			x: c.left - p.left + at[0] * k,
			y: c.top - p.top + at[1] * m,
			w: at[2] * k,
			h: at[3] * m
		};
	}
	draw() {
		const q = this.queue[0], b = this.box(q.at), s = $("spot").style, u = $("bub"), full = $("app").clientHeight;
		$("coach").hidden = false;
		s.left = b.x + "px";
		s.top = b.y + "px";
		s.width = b.w + "px";
		s.height = b.h + "px";
		$("ctx").textContent = t(`tip.${q.id}`, q.v);
		$("cok").textContent = t("tipOk");
		$("csk").textContent = t("tipSkip");
		const below = b.y + b.h + 14;
		u.style.top = (below + u.offsetHeight < full - 8 ? below : Math.max(8, b.y - u.offsetHeight - 14)) + "px";
		$("cok").focus({ preventScroll: true });
	}
	/** 第一次瞄準：不暫停，用手指動畫示範；發射了就收掉。 */
	aim(on) {
		const show = on && this.isNew("aim"), e = $("hand");
		if (!on && !e.hidden) this.mark("aim");
		if (e.hidden !== show) return;
		e.hidden = !show;
		if (!show) return;
		const b = this.box([
			0,
			200,
			360,
			60
		]);
		const i = e.firstElementChild;
		i.style.left = b.x + b.w / 2 + "px";
		i.style.top = b.y + b.h + "px";
		$("hint").textContent = t("tip.aim");
		$("hint").style.top = b.y + b.h + 50 + "px";
	}
};
// src/ui/perf.ts
/** 幀數統計與自動降畫質。 */
var Perf = class {
	fps = 60;
	cost = 0;
	times = [];
	slow = 0;
	acc = 0;
	n = 0;
	costSum = 0;
	/** 回傳 true 表示該降一級畫質。省電模式會把瀏覽器鎖在 30fps，那時運算很輕，不算掉幀。 */
	frame(dt, cost) {
		this.acc += dt;
		this.n++;
		this.costSum += cost;
		if (this.acc < 1) return false;
		this.fps = this.n / this.acc;
		this.cost = this.costSum / this.n;
		this.acc = this.n = this.costSum = 0;
		const capped = this.fps > 27 && this.fps < 33 && this.cost < 5;
		this.slow = this.fps < 50 && !capped ? this.slow + 1 : 0;
		if (this.slow < 3) return false;
		this.slow = 0;
		return true;
	}
	stressStart() {
		this.times = [];
	}
	stressFrame(dt) {
		this.times.push(dt * 1e3);
	}
	stressResult() {
		const a = this.times.slice(20).sort((x, y) => x - y);
		return `200 球＋1500 粒子\n平均 ${(1e3 / (a.reduce((x, y) => x + y, 0) / a.length)).toFixed(0)} fps\n最慢 5%：${(1e3 / a[Math.floor(a.length * .95)]).toFixed(0)} fps`;
	}
};
/** 壓力測試用的假局面：一直維持 200 顆球。 */
function stressState() {
	const s = createRun(77);
	launch(s, .2, 1, 0, []);
	s.quota = {
		n: 1e14,
		e: 50
	};
	return s;
}
function stressStep(s) {
	while (s.balls.length < RUN.maxBalls) s.balls.push({
		...structuredClone(s.balls[0]),
		id: s.nextId++,
		x: 20 + s.nextId * 37 % 320,
		y: 60 + s.nextId * 53 % 300,
		vx: s.nextId * 71 % 200 - 100,
		vy: 0,
		life: 0
	});
	step(s, []);
}
// src/ui/app.ts
var RUN_KEY = "pachinko-run";
var DAY_KEY = "pachinko-daily";
var SET_KEY = "pachinko-settings";
var REC_KEY = "pachinko-record";
var SPEEDS = [
	1,
	2,
	4
];
var today = () => {
	const d = /* @__PURE__ */ new Date();
	return [
		d.getFullYear(),
		d.getMonth() + 1,
		d.getDate()
	].map((x) => String(x).padStart(2, "0")).join("");
};
var App = class {
	s;
	ev = [];
	clock = new Clock();
	r;
	snd = new Synth();
	perf = new Perf();
	demo = true;
	coach;
	shotSlot = false;
	msg = "";
	start = [0, 0];
	moved = false;
	finger = -1;
	rec;
	news = [];
	sel = 0;
	income = "";
	aim = [.3, 1];
	aiming = false;
	cancel = false;
	speed = 1;
	pending = 0;
	last = 0;
	shown = 0;
	endAt = 0;
	lastHand = null;
	autoQ = true;
	place = null;
	stress = null;
	note = "";
	keys = {
		hud: "-",
		read: "-",
		side: "-",
		orders: "-"
	};
	constructor() {
		this.r = new Renderer($("cv"));
		this.r.words = {
			hand: (k) => content("hand." + k)[0],
			get mult() {
				return getLang() === "en" ? "mult" : "倍率";
			},
			get fever() {
				return t("fever");
			},
			get order() {
				return t("orderDone");
			},
			get next() {
				return t("next1");
			},
			get split() {
				return t("splitOn");
			}
		};
		this.coach = new Coach();
		this.rec = this.record();
		const c = this.settings();
		setLang(c.lang ?? "zh-TW");
		this.snd.on = c.sound ?? true;
		this.r.calm = c.calm ?? matchMedia("(prefers-reduced-motion:reduce)").matches;
		this.s = this.demoRun();
		new ResizeObserver(() => this.size()).observe($("stage"));
		this.size();
		document.fonts?.load(`900 20px "Noto Sans TC"`, "×第攤人潮下一球分裂0123456789").then(() => this.r.redraw());
		$("read").onclick = () => {
			if (!this.demo && !this.place && this.s.phase !== "drop" && !isOpen()) this.book();
		};
		this.input();
		this.debug();
		this.home();
		requestAnimationFrame((n) => this.frame(n));
		const hot = window.claude?.hot;
		hot?.snapshot(() => ({ run: webStorage.load(RUN_KEY) }));
		if (hot?.data?.run && !webStorage.load(RUN_KEY)) {
			webStorage.save(RUN_KEY, hot.data.run);
			this.home();
		}
		document.addEventListener("visibilitychange", () => {
			if (document.hidden) {
				this.save();
				this.snd.suspend();
			} else this.snd.revive();
		});
		addEventListener("pagehide", () => this.save());
		for (const k of [
			"pointerup",
			"touchend",
			"click"
		]) document.addEventListener(k, () => this.snd.revive(), true);
		$("dbg").hidden = !/debug|test/.test(location.hash);
	}
	settings() {
		try {
			return JSON.parse(webStorage.load(SET_KEY) ?? "{}");
		} catch {
			return {};
		}
	}
	keepSettings() {
		webStorage.save(SET_KEY, JSON.stringify({
			lang: getLang(),
			sound: this.snd.on,
			calm: this.r.calm
		}));
	}
	demoRun() {
		const s = createRun(7);
		s.quota = {
			n: 1e14,
			e: 50
		};
		return s;
	}
	size() {
		const b = $("stage").getBoundingClientRect();
		if (this.r.resize(b.width, b.height) && this.last) this.paint(this.last, 0);
	}
	begin(s) {
		this.snd.wake();
		this.demo = false;
		this.s = s;
		this.r.reset();
		this.place = null;
		this.pending = this.shown = this.endAt = 0;
		this.shown = s.score.e ? 0 : s.score.n;
		this.lastHand = null;
		this.keys = {
			hud: "-",
			read: "-",
			side: "-",
			orders: "-"
		};
		show("", {});
		this.controls();
		this.save();
		this.sel = 0;
		this.endAt = s.phase === "shop" ? 1 : 0;
		if (s.phase === "aim" && !s.shots) this.r.say(180, 240, t("roundStart", { n: 1 }), "#ffe08a", 34, .7);
	}
	save() {
		if (this.demo) return;
		webStorage.save(this.s.daily ? DAY_KEY : RUN_KEY, this.s.phase === "lost" ? "" : serialize(this.s));
		webStorage.save(REC_KEY, JSON.stringify(this.rec));
	}
	/** 更新跨局紀錄，把剛達成的解鎖記下來，結算時一起告訴玩家。 */
	track(f) {
		const a = lockedFor(this.rec);
		f(this.rec);
		const b = lockedFor(this.rec);
		for (const k of a) if (!b.includes(k)) {
			this.news.push(k);
			this.r.say(180, 300, `${t("unlocked")}${t("colon")}${content(k)[0]}`, "#3fe08a", 22, .5);
		}
	}
	/** 這一刻該教什麼。順序：瞄準 → 拍機台 → 牌型 → 槽位 → 客人 → 首撞 → 選球 → 商店 → 招牌 → 頭目。 */
	teach() {
		const s = this.s, c = this.coach, live = !this.demo && !this.place && !isOpen(), b = s.balls[0];
		c.aim(live && s.phase === "aim" && !c.busy);
		if (!live || c.busy) return;
		if (s.phase === "drop" && b && b.y > 230 && b.y < 400 && s.shots > 1 && s.free) c.tip("nudge", "#ctl");
		if (s.phase !== "aim" || c.isNew("aim")) return;
		if (bosses(s).length) c.tip("boss", "#orders .boss");
		else if (s.met) c.tip("met", "#ctl");
		else if (!c.isNew("slot") && s.shots > 0) c.tip("orders", "#orders");
		if (!c.isNew("orders") && s.shots > 1 && !c.busy) c.tip("first", [
			0,
			88,
			360,
			200
		]);
		if (!c.isNew("first") && s.shots > 2 && !c.busy) c.tip("tray", "#tray");
	}
	fresh = () => {
		this.news = [];
		this.begin(createRun(Date.now() ^ Math.random() * 1e9 | 0, lockedFor(this.rec), this.rec.level));
	};
	record() {
		const d = {
			...EMPTY_STATS,
			level: 0,
			open: 0,
			ball: big(0),
			day: "",
			dayFar: 0
		};
		try {
			return {
				...d,
				...JSON.parse(webStorage.load(REC_KEY) || "{}")
			};
		} catch {
			return d;
		}
	}
	act(c) {
		return apply(this.s, {
			...c,
			t: this.s.tick
		}, this.ev);
	}
	home = () => {
		if (!this.demo) this.save();
		this.demo = true;
		this.place = null;
		this.s = this.demoRun();
		this.r.reset();
		this.lastHand = null;
		this.controls();
		const old = deserialize(webStorage.load(RUN_KEY) || "{}"), rec = this.rec, day = deserialize(webStorage.load(DAY_KEY) || "{}"), line = [rec.far ? t("best", {
			n: rec.far,
			w: rec.wins,
			x: num(rec.ball)
		}) : "", rec.day === today() ? t("dailyBest", { n: rec.dayFar }) : ""].filter(Boolean).join("<br>");
		show(`<h1>${t("title")}</h1><p>${t("intro")}</p><div class="row">${old ? `<button id="re" class="go" style="flex-basis:100%">${t("resume")}（${t("roundE", { n: old.round + 1 })}）</button><button id="go">${t("restart")}</button>` : `<button id="go" class="go">${t("start")}</button>`}<button id="dy">${t("daily")}</button></div>${webStorage.lasting ? "" : `<p class="msg">${t("noSave")}</p>`}<div class="row"><button id="cx">${t("codex", {
			a: UNLOCKS.length - lockedFor(rec).length,
			b: UNLOCKS.length
		})}</button>${rec.open ? `<button id="lv">${t("level", { n: rec.level })}</button>` : ""}</div>${line ? `<p style="margin:12px 0 0">${line}</p>` : ""}${this.toggles()}`, {
			go: () => {
				const b = $("go");
				if (old && !b.dataset.sure) {
					b.dataset.sure = "1";
					b.textContent = t("restartSure", { n: old.round + 1 });
					return;
				}
				this.fresh();
			},
			dy: () => {
				const d = Number(today());
				if (day && day.daily === d) {
					this.begin(day);
					return;
				}
				const s = createRun(d);
				s.daily = d;
				this.begin(s);
			},
			re: () => {
				if (old) this.begin(old);
			},
			cx: this.codex,
			lv: () => {
				rec.level = (rec.level + 1) % (rec.open + 1);
				webStorage.save(REC_KEY, JSON.stringify(rec));
				this.home();
			}
		});
		this.bindToggles(this.home);
	};
	codex = () => show(`<h2>${t("codex", {
		a: UNLOCKS.length - lockedFor(this.rec).length,
		b: UNLOCKS.length
	})}</h2><p>${t("codexD")}</p>${codexList(this.rec)}<div class="row"><button id="bk" class="go">${t("back")}</button></div>`, { bk: this.home });
	signs = (back) => show(`<h2>${t("signs")}</h2><p>${t("signsD")}</p>${traitList(this.s)}<div class="row"><button id="bk" class="go">${t("back")}</button></div>`, { bk: back });
	toggles() {
		return `<div class="row"><button id="sn">${t("sound")}${t("colon")}${t(this.snd.on ? "on" : "off")}</button><button id="cm">${t("calm")}${t("colon")}${t(this.r.calm ? "less" : "normal")}</button><button id="lg">${t("lang")}</button></div>`;
	}
	bindToggles(again) {
		const f = (id, act) => {
			$(id).onclick = () => {
				act();
				this.keepSettings();
				this.keys = {
					hud: "-",
					read: "-",
					side: "-",
					orders: "-"
				};
				this.controls();
				again();
			};
		};
		f("sn", () => {
			this.snd.on = !this.snd.on;
			this.snd.wake();
		});
		f("cm", () => {
			this.r.calm = !this.r.calm;
		});
		f("lg", () => setLang(getLang() === "en" ? "zh-TW" : "en"));
	}
	menu = () => {
		if (this.demo) return;
		show(`<h2>${t("settings")}</h2>${this.toggles()}<div class="row"><button id="hb">${t("hands")}</button><button id="tr">${t("signs")}</button></div><h3>${t("relics")}</h3>${relicList(this.s)}<h3>${t("pegs")}</h3>${pegList()}<div class="row"><button id="ta">${t("tipAgain")}</button><button id="pf">${t("perf")}</button></div><div class="row"><button id="hm">${t("home")}</button><button id="bk" class="go">${t("keep")}</button></div>`, {
			bk: () => show("", {}),
			hm: this.home,
			hb: this.book,
			pf: () => {
				$("dbg").hidden = false;
				show("", {});
				if ($("dbox").className !== "on") $("dt").click();
			},
			ta: () => {
				this.coach.reset();
				show("", {});
			},
			tr: () => this.signs(this.menu)
		});
		this.bindToggles(this.menu);
	};
	book = () => show(`<h2>${t("hands")}</h2><p>${t("handbook")}</p>${handList(this.s)}<div class="row"><button id="bk" class="go">${t("keep")}</button></div>`, { bk: () => show("", {}) });
	shop = () => {
		this.endAt = 0;
		const s = this.s, on = {}, nb = bosses({
			...s,
			round: s.round + 1
		}), note = this.msg || this.income;
		this.msg = "";
		s.shop.forEach((o, i) => {
			on["o" + i] = () => {
				if (o.sold) return;
				if (o.price > s.gold) {
					this.snd.deny();
					this.msg = `<b class="msg">${t("shortGold", { n: o.price - s.gold })}</b>`;
					this.shop();
					return;
				}
				if (o.t === "relic" && s.relics.length >= RUN.relicSlots) {
					this.swap(i);
					return;
				}
				if (o.t === "peg" || o.t === "paint") {
					this.place = {
						i,
						o,
						at: []
					};
					show("", {});
					this.controls();
				} else this.purchase(i, []);
			};
		});
		s.relics.forEach((_, i) => {
			on["s" + i] = () => this.relicInfo(i);
		});
		on.tr = () => this.signs(this.shop);
		on.rr = () => {
			if (this.act({ c: "reroll" })) {
				this.snd.pluck(2);
				this.save();
				this.shop();
			} else this.snd.deny();
		};
		on.nx = () => {
			if (!this.act({ c: "next" })) return;
			this.endAt = 0;
			this.shown = 0;
			this.lastHand = null;
			this.sel = 0;
			show("", {});
			this.controls();
			this.save();
			this.snd.pluck(5, .2);
			this.r.say(180, 240, t("roundStart", { n: s.round + 1 }), "#ffe08a", 34, .7);
		};
		const goods = s.shop.map((o, i) => {
			const d = describe(o, s);
			return `<button class="opt buy ${o.sold || o.price > s.gold ? "poor" : ""}" id="o${i}"><span style="background:${d.bg}">${d.mark}</span><strong>${d.name}${d.badge}</strong><em>${d.desc}</em><u class="${o.sold ? "" : "coin"}">${o.sold ? t("sold") : o.price}</u></button>`;
		}).join("");
		const own = s.relics.length ? `<div class="owned">${s.relics.map((r, i) => `<button id="s${i}" title="${content("relic." + r.k)[1]}">${icon("relic." + r.k)} ${content("relic." + r.k)[0]}</button>`).join("")}</div>` : "";
		show(`<div style="display:flex;justify-content:space-between;align-items:baseline"><h2>${t("shop")}</h2><b class="coin" style="color:var(--bulb);font-size:22px">${s.gold}</b></div><p style="margin:0 0 2px;font-size:14px">${note}</p>${goods}${traitRow(s)}${own}${nb.map((x) => `<p class="warn">${t("bossT")}${t("colon")}${content("boss." + x).join(getLang() === "en" ? ". " : "。")}</p>`).join("")}<div class="foot"><p style="margin:0;font-size:14px">${t("nextIs", {
			n: s.round + 2,
			x: num(quotaAt(s.round + 1, s.level))
		})}</p><div class="row" style="margin-top:6px"><button id="rr" class="coin">${t("reroll", { n: rerollCost(s) })}</button><button id="nx" class="go">${t("next")}</button></div></div>`, on);
		this.coach.tip("shop", "#o0");
		if (s.round > 0) this.coach.tip("signs", "#tr");
	};
	relicInfo(i) {
		const k = this.s.relics[i].k, [name, desc] = content("relic." + k);
		show(`<h2>${name}</h2><p>${desc}</p><div class="row"><button id="bk" class="go">${t("back")}</button><button id="sl" class="coin">${t("sell", { n: sellPrice(k) })}</button></div>`, {
			bk: this.shop,
			sl: () => {
				if (this.act({
					c: "sell",
					i
				})) {
					this.snd.buy();
					this.save();
					this.shop();
				}
			}
		});
	}
	/** 寶物滿了：直接選一件換掉。 */
	swap(i) {
		const s = this.s, o = s.shop[i], on = { bk: this.shop };
		s.relics.forEach((_, j) => {
			on["w" + j] = () => {
				if (this.act({
					c: "sell",
					i: j
				})) this.purchase(i, []);
			};
		});
		show(`<h2>${t("replace")}</h2><p>${t("replaceD", { h: describe(o, s).name })}</p>${s.relics.map((r, j) => {
			const [n, d] = content("relic." + r.k);
			return `<button class="opt buy" id="w${j}"><span style="background:#ffc857">${icon("relic." + r.k)}</span><strong>${n}</strong><em>${d}</em><u class="coin">+${sellPrice(r.k)}</u></button>`;
		}).join("")}<div class="row"><button id="bk">${t("back")}</button></div>`, on);
	}
	purchase(i, at) {
		const was = { ...this.s.traits };
		if (!this.act({
			c: "buy",
			i,
			at
		})) {
			this.snd.deny();
			this.msg = `<b class="msg">${t("noBall")}</b>`;
			this.shop();
			return;
		}
		const up = TRAIT_IDS.find((id) => this.s.traits[id] > was[id]);
		if (up) {
			this.income = `<b class="toast">${t("signUp", {
				h: traitName(up),
				n: this.s.traits[up]
			})}</b>`;
			[
				0,
				2,
				4,
				7
			].forEach((n, k) => this.snd.pluck(n, .2, .15 + k * .07));
		}
		for (const j of at) this.r.poke(j);
		this.place = null;
		this.snd.buy();
		this.save();
		this.controls();
		if (at.length) setTimeout(() => {
			if (this.s.phase === "shop" && !this.place && !this.demo) this.shop();
		}, 450);
		else this.shop();
	}
	/** 結算紀錄：一收到輸贏就記，每局只記一次；結算畫面晚點才出現，中途離開也不會漏。 */
	settle() {
		const s = this.s, won = s.phase === "won";
		if (s.settled && won) return;
		const again = s.settled;
		s.settled = true;
		this.track((x) => {
			if (!again) x.runs++;
			x.far = Math.max(x.far, s.round + 1);
			if (won) x.wins++;
			if (gte(s.best, x.ball)) x.ball = s.best;
			if (s.daily) {
				const d = String(s.daily);
				if (d >= x.day) {
					x.dayFar = Math.max(x.day === d ? x.dayFar : 0, s.round + 1);
					x.day = d;
				}
			}
			if (won && s.level === x.open && x.open < 5) {
				x.open++;
				this.opened = x.open;
			}
		});
		this.save();
	}
	opened = 0;
	fpsText = "";
	/** 輸了給一句最有用的原因，而不是只丟分數。 */
	why() {
		const s = this.s, n = RUN.quotas.length && s.bag.length, top = Math.max(...TRAIT_IDS.map((id) => traitPoints(s, id)));
		return `${t("why.avg", {
			a: num(floor(mul(s.score, big(1 / n)))),
			b: num(floor(mul(s.quota, big(1 / n))))
		})}<br>${s.nudges ? t("why.nudge", { n: s.nudges }) : s.gold >= 6 && s.round ? t("why.gold", { n: s.gold }) : s.round > 2 && top < 11 ? t("why.sign", { n: top }) : ""}`;
	}
	finish() {
		const s = this.s, won = s.phase === "won", gap = add(s.quota, {
			n: -s.score.n,
			e: s.score.e
		}), r = this.rec;
		this.endAt = 0;
		const news = [...this.news.map((k) => `${t("unlocked")}${t("colon")}${content(k).join("　")}`), ...this.opened ? [t("levelUp", { n: this.opened })] : []];
		this.news = [];
		this.opened = 0;
		show(`<h2>${won ? t("won") : t("lost", { n: s.round + 1 })}</h2><p>${won ? "" : t("short", { x: num(gap) })}${t("sum", {
			x: num(s.total),
			y: num(s.best)
		})}</p>${won ? "" : `<p style="color:var(--ink)">${this.why()}</p>`}${news.map((x) => `<p class="toast">${x}</p>`).join("")}<p>${t("best", {
			n: r.far,
			w: r.wins,
			x: num(r.ball)
		})}</p><div class="row"><button id="hm">${t("home")}</button>${won ? `<button id="en">${t("endless")}</button>` : ""}<button id="ag" class="go">${t("again")}</button></div>`, {
			ag: this.fresh,
			hm: this.home,
			en: () => {
				if (this.act({ c: "endless" })) {
					this.flush();
					this.shop();
				}
			}
		});
	}
	controls() {
		const c = $("ctl"), p = this.place;
		if (p) {
			const n = p.o.n, k = p.at.length;
			c.innerHTML = `<p><b style="color:var(--ink)">${describe(p.o, this.s).name}</b><br>${t("place", {
				n,
				k
			})}${p.o.t === "peg" ? "<br>" + t("upgrade") : ""}</p><button id="pb">${t("back")}</button><button id="po" class="go" ${k === n ? "" : "disabled"}>${t("ok")}</button>`;
			$("pb").onclick = () => {
				this.place = null;
				this.controls();
				this.shop();
			};
			$("po").onclick = () => this.purchase(p.i, p.at);
			return;
		}
		this.sel = Math.max(0, Math.min(this.sel, this.s.tray.length - 1));
		const dots = "●".repeat(this.s.nudges + this.s.free) + "○".repeat(Math.max(0, sharedNudges(this.s) + 1 - this.s.nudges - this.s.free)), off = this.s.nudges + this.s.free ? "" : "disabled";
		c.innerHTML = (this.s.phase === "drop" && !this.demo ? `<button class="n" id="nl" ${off}>◀ ${t("left")}<small>${dots}</small></button><button class="n" id="nr" ${off}>${t("right")} ▶<small>${dots}</small></button>` : `<div id="tray">${this.s.tray.map((k, i) => `<button data-b="${i}" class="${i === this.sel ? "on" : ""}" aria-label="${content("ball." + k)[0]}"><i style="background:${BALL_STYLE[k].fill};--d:${BALL_STYLE[k].dot}" class="${k === "normal" ? "" : "sp"}">${icon("ball." + k)}</i></button>`).join("")}</div>${this.s.met && !this.demo ? `<button class="close" id="cl">${t("closeGold", { n: this.s.tray.length + bonus(this.s) })}</button>` : ""}`) + `<button id="sp" aria-label="speed">${this.speed}×</button><button id="mn">${t("menu")}</button>`;
		$("sp").onclick = this.nextSpeed;
		$("mn").onclick = this.menu;
		document.querySelectorAll("#tray button").forEach((b) => {
			b.onclick = () => {
				this.sel = Number(b.dataset.b);
				this.snd.pluck(this.sel, .12);
				this.controls();
			};
		});
		if ($("cl")) $("cl").onclick = () => {
			if (this.act({ c: "close" })) {
				this.flush();
				this.controls();
			}
		};
		if ($("nl")) {
			$("nl").onpointerdown = () => this.push(-1);
			$("nr").onpointerdown = () => this.push(1);
		}
	}
	nextSpeed = () => {
		this.speed = SPEEDS[(SPEEDS.indexOf(this.speed) + 1) % SPEEDS.length];
		$("sp").textContent = this.speed + "×";
		this.debugText();
	};
	push(d) {
		if (nudge(this.s, d, this.ev)) {
			this.flush();
			this.controls();
			this.save();
		}
	}
	hud(dt) {
		const s = this.s, big$1 = s.score.e > 0, target = big$1 ? 0 : s.score.n;
		this.shown += (target - this.shown) * Math.min(1, dt * 9);
		if (Math.abs(target - this.shown) < 1) this.shown = target;
		const score = big$1 ? num(s.score) : num(big(this.shown)), hk = [
			score,
			s.round,
			s.gold,
			s.quota.n,
			getLang()
		].join();
		if (hk !== this.keys.hud) {
			this.keys.hud = hk;
			$("hr").textContent = s.round < RUN.quotas.length ? t("round", {
				n: s.round + 1,
				m: RUN.quotas.length
			}) : t("roundE", { n: s.round + 1 });
			$("hs").textContent = score;
			$("hq").textContent = this.demo ? "" : t("target", { x: num(s.quota) });
			$("bar").firstElementChild.style.transform = `scaleX(${this.demo ? 0 : Math.min(1, big$1 ? ratio(s.score, s.quota) : this.shown / s.quota.n || 0)})`;
			$("gold").textContent = String(s.gold);
		}
		const fresh = this.lastHand && performance.now() - this.lastHand.at < 850 && s.seq.length < 2, q = fresh ? this.lastHand.seq : s.seq, b = s.balls[0];
		const right = fresh ? `<span class="r">${content("hand." + this.lastHand.k)[0]}</span>` : b ? `<span class="r">${num(s.balls.reduce((a, o) => add(a, o.pot), big(0)))} × ${num(b.mult)}</span>` : !this.demo && s.phase === "aim" && s.tray[this.sel] && s.tray[this.sel] !== "normal" ? `<small class="bd"><b>${content("ball." + s.tray[this.sel])[0]}</b> ${content("ball." + s.tray[this.sel])[1]}</small>` : !s.shots && !this.demo ? `<small style="margin-left:auto;font-weight:500;color:var(--dim);white-space:normal;font-size:13px;line-height:1.3">${t("pick")}</small>` : s.shots && s.launch.n ? `<span class="r">${t("last", { x: num(s.launch) })}</span>` : "";
		const rk = q.join("") + right;
		if (rk !== this.keys.read) {
			this.keys.read = rk;
			$("read").innerHTML = [
				0,
				1,
				2,
				3,
				4
			].map((i) => chip(q[i] ?? -1, i === q.length - 1 && !fresh ? "pop" : "")).join("") + (b || this.demo ? "" : `<button class="q" aria-label="${t("hands")}">?</button>`) + right;
		}
		const ok = JSON.stringify([
			s.orders,
			s.round,
			getLang(),
			this.demo
		]);
		if (ok !== this.keys.orders) {
			this.keys.orders = ok;
			$("orders").innerHTML = orderRow(s);
		}
		const sk = JSON.stringify([
			s.levels,
			s.relics.map((r) => r.k),
			s.pegs.map((p) => p.k + p.lv),
			s.bag,
			getLang()
		]);
		if (sk !== this.keys.side) {
			this.keys.side = sk;
			$("side").innerHTML = `<h2>${t("signs")}</h2>${traitList(s)}<h2 style="margin-top:20px">${t("hands")}</h2>${handList(s)}<h3>${t("relics")}</h3>${relicList(s)}<h3>${t("pegs")}</h3>${pegList()}`;
		}
	}
	input() {
		const st = $("stage"), cv = this.r.cv, pos = (e) => {
			const b = cv.getBoundingClientRect();
			return [(e.clientX - b.left) / b.width * 360, (e.clientY - b.top) / b.height * 520];
		};
		const set = (p) => {
			this.cancel = p[1] < 42;
			if (!this.cancel) this.aim = [p[0] - 180, Math.max(8, p[1] - 34)];
		};
		st.addEventListener("pointerdown", (e) => {
			if (this.demo || isOpen() || this.stress) return;
			this.snd.wake();
			const p = pos(e);
			if (this.place) return this.choose(p);
			if (this.s.phase !== "aim" || this.aiming) return;
			this.aiming = true;
			this.moved = false;
			this.finger = e.pointerId;
			this.start = [e.clientX, e.clientY];
			try {
				st.setPointerCapture(e.pointerId);
			} catch {}
		});
		st.addEventListener("pointermove", (e) => {
			if (!this.aiming || e.pointerId !== this.finger) return;
			if (!this.moved && Math.hypot(e.clientX - this.start[0], e.clientY - this.start[1]) < 10) return;
			this.moved = true;
			set(pos(e));
		});
		st.addEventListener("pointerup", (e) => {
			if (!this.aiming || e.pointerId !== this.finger) return;
			this.aiming = false;
			if (!this.moved) this.inspect(pos(e));
			else if (!this.cancel) this.fire();
			this.cancel = false;
		});
		st.addEventListener("pointercancel", (e) => {
			if (e.pointerId === this.finger) this.aiming = this.cancel = false;
		});
		addEventListener("keydown", (e) => {
			if (this.demo || isOpen() || this.place || this.stress || this.coach.busy) return;
			const d = {
				ArrowLeft: -1,
				a: -1,
				ArrowRight: 1,
				d: 1
			}[e.key];
			if (d && this.s.phase === "aim") {
				const l = Math.hypot(...this.aim), a = Math.atan2(this.aim[1], this.aim[0]) - d * .035;
				this.aim = [Math.cos(a) * l, Math.max(.05 * l, Math.sin(a) * l)];
			} else if (d && !e.repeat) this.push(d);
			if (e.key === " " && e.target.tagName !== "BUTTON") {
				e.preventDefault();
				this.snd.wake();
				this.fire();
			}
		});
	}
	/** 輕點釘子：看說明，不發射。 */
	inspect([x, y]) {
		const l = LAYOUTS[this.s.layout], i = this.s.pegs.findIndex((_, j) => (l.x[j] - x) ** 2 + (l.y[j] - y) ** 2 < 500);
		if (i < 0) return;
		const p = this.s.pegs[i], [n, d] = content("peg." + p.k);
		this.r.poke(i);
		this.snd.pluck(p.c, .12);
		if (p.k !== "plain") this.r.say(180, Math.max(120, l.y[i] - 28), `${n} Lv${p.lv}　${d}`, "#ffe08a", 15, .4);
	}
	choose([x, y]) {
		const p = this.place, l = LAYOUTS[this.s.layout];
		let best = -1, bd = 676;
		this.s.pegs.forEach((_, i) => {
			const d = (l.x[i] - x) ** 2 + (l.y[i] - y) ** 2;
			if (d < bd && this.allowed(i)) {
				bd = d;
				best = i;
			}
		});
		if (best < 0) return;
		const k = p.at.indexOf(best);
		if (k >= 0) p.at.splice(k, 1);
		else {
			if (p.at.length >= p.o.n) p.at.shift();
			p.at.push(best);
		}
		this.r.poke(best);
		this.snd.pluck(p.at.length, .15);
		this.controls();
	}
	allowed = (i) => canPlace(this.s, this.place.o, i);
	fire() {
		if (launch(this.s, this.aim[0], this.aim[1], this.sel, this.ev)) {
			this.flush();
			this.controls();
			this.save();
		}
	}
	flush() {
		if (!this.ev.length) return;
		for (const e of this.ev) if (e.t === "clear") this.income = t("income", {
			a: e.gold[0],
			b: e.gold[1],
			c: e.gold[2]
		}) + (e.gold[3] ? t("extra", { d: e.gold[3] }) : "");
		else if (e.t === "hand") this.lastHand = {
			k: e.k,
			seq: e.seq,
			at: performance.now()
		};
		if (!this.demo) {
			for (const e of this.ev) if (e.t === "hand") this.coach.tip("hand", "#read", {
				h: content("hand." + e.k)[0],
				p: e.pts
			});
			else if (e.t === "fever" && this.s.shots > 2) this.coach.tip("fever", [
				0,
				40,
				360,
				62
			]);
			else if (e.t === "land") this.shotSlot = true;
		}
		if (!this.demo) {
			const n = (k) => this.ev.filter((e) => e.t === k).length, f = n("fever"), o = n("order"), b = n("blast"), sp = n("split"), j = this.ev.filter((e) => e.t === "land" && e.slotMult === RUN.jackpot).length, v = this.ev.filter((e) => e.t === "hand" && e.k === "five").length;
			if (f + o + b + sp + j + v) this.track((x) => {
				x.fevers += f;
				x.orders += o;
				x.blasts += b;
				x.splits += sp;
				x.jacks += j;
				x.fives += v;
			});
		}
		this.r.consume(this.ev, this.s);
		if (!this.demo) this.snd.consume(this.ev, this.s);
		if (!this.demo && this.ev.some((e) => e.t === "won" || e.t === "lost")) this.settle();
		if (!this.demo && this.ev.some((e) => e.t === "ready" || e.t === "met" || e.t === "clear" || e.t === "won" || e.t === "lost")) {
			this.save();
			this.controls();
		}
		this.ev.length = 0;
	}
	frame(now) {
		requestAnimationFrame((n) => this.frame(n));
		const raw = (now - this.last) / 1e3, dt = Math.min(.05, Math.max(0, raw));
		this.last = now;
		const t0 = performance.now();
		if (this.stress) this.stressFrame(raw, now);
		else {
			const s = this.s;
			if (this.demo && s.phase === "aim") {
				if (s.tray.length < 2) s.tray = [
					"normal",
					"spicy",
					"golden",
					"iron",
					"normal"
				];
				this.aim = [Math.sin(now / 900) * .9, 1];
				launch(s, this.aim[0], this.aim[1], 1, this.ev);
			}
			if (this.r.stop > 0) this.r.stop -= dt;
			else if (s.phase === "drop" && !this.coach.busy && (this.demo || !isOpen())) {
				this.pending += this.clock.advance(dt, this.demo ? 1 : this.speed * this.slow());
				while (this.pending > 0 && this.r.stop <= 0 && !this.coach.busy && s.phase === "drop") {
					this.pending--;
					step(s, this.ev);
					this.flush();
				}
				if (s.phase !== "drop" || this.pending > 60) this.pending = 0;
			}
			this.flush();
			this.snd.beat(!this.demo && s.fever && s.phase === "drop" && !isOpen() && !this.coach.busy);
			this.paint(now, dt);
			const p = this.place;
			this.hud(dt);
			this.teach();
			if (this.shotSlot && !this.demo && s.phase !== "drop" && !isOpen()) {
				this.shotSlot = false;
				setTimeout(() => {
					if (!this.demo && !isOpen()) this.coach.tip("slot", [
						0,
						462,
						360,
						56
					]);
				}, 650);
			}
			if (!this.demo && !p && !isOpen() && !this.coach.busy && /shop|won|lost/.test(s.phase)) {
				if (!this.endAt) this.endAt = now + 1500;
				else if (now > this.endAt) {
					this.endAt = 0;
					if (s.phase === "shop") this.shop();
					else this.finish();
				}
			}
		}
		if (this.perf.frame(raw, performance.now() - t0) && this.autoQ && !this.stress && this.r.quality > 0) {
			this.r.quality--;
			this.size();
			this.debugText();
		}
		if ($("dbox").className === "on" && Math.floor(now / 250) !== Math.floor((now - raw * 1e3) / 250)) this.debugText();
		const f = Math.round(this.perf.fps) + " FPS";
		if (f !== this.fpsText) $("dt").textContent = this.fpsText = f;
	}
	paint(now, dt) {
		const s = this.s, p = this.place;
		this.r.draw(s, {
			alpha: this.clock.alpha,
			aim: s.phase === "aim" && !this.demo && !p ? this.aim : null,
			aiming: this.aiming && this.moved,
			cancel: this.cancel,
			now,
			words: t("cancelAim"),
			select: p ? {
				at: p.at,
				ok: this.allowed,
				blast: p.o.t === "peg" && p.o.k === "bomb"
			} : null
		}, dt);
	}
	/** 最後一顆球快落槽、而且這一球有機會過關時放慢。 */
	slow() {
		const s = this.s, b = s.balls[0];
		if (this.r.calm || s.tray.length || s.balls.length !== 1 || b.y < 400 || gte(s.score, s.quota)) return 1;
		return gte(add(s.score, mul(mul(b.pot, b.mult), big(RUN.jackpot))), s.quota) ? .35 / this.speed : 1;
	}
	debug() {
		$("dt").onclick = () => {
			const on = $("dbox").classList.toggle("on");
			$("dt").setAttribute("aria-expanded", String(on));
			this.debugText();
		};
		$("dspeed").onclick = this.nextSpeed;
		$("dqual").onclick = () => {
			this.autoQ = false;
			this.r.quality = (this.r.quality + 1) % QUALITY.length;
			this.size();
			this.debugText();
		};
		$("dreset").textContent = "重置這局（同種子）";
		$("dreset").onclick = () => {
			if (!this.demo) {
				const n = createRun(this.s.seed, this.s.locked, this.s.level);
				n.daily = this.s.daily;
				this.begin(n);
			}
		};
		$("dstress").textContent = "壓力測試 6 秒";
		$("dstress").onclick = () => {
			this.stress = {
				s: stressState(),
				left: 6
			};
			this.perf.stressStart();
			this.r.quality = 2;
			this.size();
			this.r.reset();
		};
		$("dcopy").textContent = "複製數據";
		$("dcopy").onclick = () => navigator.clipboard.writeText([
			navigator.userAgent,
			`${screen.width}×${screen.height} @${devicePixelRatio}`,
			$("dinfo").textContent
		].join("\n")).then(() => {
			$("dcopy").textContent = "已複製";
		}, () => {
			$("dcopy").textContent = "無法複製，請截圖";
		});
	}
	debugText() {
		$("dspeed").textContent = `速度 ${this.speed}×`;
		$("dqual").textContent = `畫質 ${[
			"低",
			"中",
			"高"
		][this.r.quality]}${this.autoQ ? "（自動）" : ""}`;
		$("dinfo").textContent = `${this.perf.fps.toFixed(0)} fps，每幀 ${this.perf.cost.toFixed(1)} ms\n球 ${(this.stress?.s ?? this.s).balls.length}　粒子 ${this.r.parts.alive}\n種子 ${this.s.seed}` + (this.note ? "\n\n" + this.note : "");
	}
	stressFrame(raw, now) {
		const x = this.stress;
		x.left -= raw;
		for (let n = this.clock.advance(Math.min(raw, .05)); n > 0; n--) stressStep(x.s);
		for (let i = 0; i < 12; i++) this.r.parts.burst(30 + (i * 97 + now) % 300, 120 + i * 53 % 300, COLORS[i % 5], 5, 150);
		this.r.draw(x.s, {
			alpha: this.clock.alpha,
			aim: null,
			aiming: false,
			cancel: false,
			select: null,
			now,
			words: ""
		}, Math.min(.05, raw));
		this.perf.stressFrame(raw);
		if (x.left <= 0) {
			this.stress = null;
			this.r.reset();
			this.note = this.perf.stressResult();
			$("dcopy").textContent = "複製數據";
			this.debugText();
		}
	}
};
// src/main.ts
var app = new App();
if (location.hash === "#test") window.app = app;
