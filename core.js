// src/core/big.ts
var LIM = 1e15;
var LOW = 1e14;
var P10 = [
	1,
	10,
	100,
	1e3,
	1e4,
	1e5,
	1e6,
	1e7,
	1e8,
	1e9,
	1e10,
	1e11,
	1e12,
	1e13,
	1e14,
	1e15,
	1e16
];
function norm(n, e) {
	while (n >= LIM) {
		n /= 10;
		e++;
	}
	while (e > 0 && n < LOW && n > 0) {
		n *= 10;
		e--;
	}
	return n === 0 ? {
		n: 0,
		e: 0
	} : {
		n,
		e
	};
}
var big = (n) => norm(n, 0);
function add(a, b) {
	if (a.e < b.e) [a, b] = [b, a];
	const d = a.e - b.e;
	return d > 16 ? a : norm(a.n + b.n / P10[d], a.e);
}
/** 先拆出一部分位數再乘，避免中間值超過 1e308。 */
var mul = (a, b) => norm(a.n * b.n, a.e + b.e);
var cmp = (a, b) => a.e !== b.e ? a.e > b.e ? 1 : -1 : a.n > b.n ? 1 : a.n < b.n ? -1 : 0;
var gte = (a, b) => cmp(a, b) >= 0;
var floor = (a) => a.e ? a : {
	n: Math.floor(a.n + 1e-6),
	e: 0
};
/** a / b 的近似值，給進度條與報表用。 */
function ratio(a, b) {
	if (b.n === 0) return 1e400;
	let r = a.n / b.n, d = a.e - b.e;
	while (d > 0 && r < 1e290) {
		r *= 10;
		d--;
	}
	while (d < 0 && r > 1e-290) {
		r /= 10;
		d++;
	}
	return r;
}
var UNITS = [
	[16, "京"],
	[12, "兆"],
	[8, "億"],
	[4, "萬"]
];
function format(a, lang = "zh-TW") {
	if (a.e === 0 && a.n < 1e5) return String(Math.floor(a.n)).replace(/\B(?=(\d{3})+$)/g, ",");
	let m = a.n, x = a.e;
	while (m >= 10) {
		m /= 10;
		x++;
	}
	const cut = (v, d) => String(Math.floor(v * P10[d] + 1e-6) / P10[d]);
	if (lang === "zh-TW" && x < 20) {
		for (const [u, name] of UNITS) if (x >= u) {
			const v = m * P10[x - u];
			return cut(v, v >= 100 ? 0 : v >= 10 ? 1 : 2) + name;
		}
	}
	if (lang === "en" && x < 15) {
		for (const [u, name] of [
			[12, "T"],
			[9, "B"],
			[6, "M"],
			[3, "K"]
		]) if (x >= u) {
			const v = m * P10[x - u];
			return cut(v, v >= 100 ? 0 : v >= 10 ? 1 : 2) + name;
		}
	}
	return cut(m, 2) + "e" + x;
}
// src/core/hands.ts
function judge(q) {
	const c = [
		0,
		0,
		0,
		0,
		0
	];
	for (const v of q) c[v]++;
	const m = c.slice().sort((a, b) => b - a);
	if (m[0] === 5) return "five";
	if (m[0] === 1) return q.every((v, i) => v === i) || q.every((v, i) => v === 4 - i) ? "scale" : "all";
	if (m[0] === 4) return "four";
	if (m[0] === 3) return m[1] === 2 ? "full" : "three";
	return m[1] === 2 ? "two" : "pair";
}
var CELL = 24;
var COLS = 360 / CELL;
var make = (rows) => {
	const x = [], y = [];
	for (let r = 0; r < rows; r++) for (let i = 0; i < (r % 2 ? 6 : 7); i++) {
		x.push((r % 2 ? 60 : 36) + 48 * i);
		y.push(112 + 44 * r);
	}
	const near = [];
	for (let c = 0; c < 330; c++) {
		const x0 = c % COLS * CELL, y0 = Math.floor(c / COLS) * CELL, list = [];
		x.forEach((px, i) => {
			const dx = Math.max(x0 - px, 0, px - x0 - CELL), dy = Math.max(y0 - y[i], 0, y[i] - y0 - CELL);
			if (dx * dx + dy * dy <= 289) list.push(i);
		});
		near.push(list);
	}
	return {
		x,
		y,
		near
	};
};
var LAYOUTS = { stall8: make(8) };
function nearPegs(l, x, y) {
	const cx = Math.max(0, Math.min(14, Math.floor(x / CELL))), cy = Math.max(0, Math.min(21, Math.floor(y / CELL)));
	return l.near[cy * COLS + cx];
}
// src/core/rng.ts
function rand(s) {
	s.rng = s.rng + 0x6d2b79f5 | 0;
	let t = Math.imul(s.rng ^ s.rng >>> 15, 1 | s.rng);
	t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
	return ((t ^ t >>> 14) >>> 0) / 4294967296;
}
var randInt = (s, n) => Math.floor(rand(s) * n);
function shuffle(s, a) {
	for (let i = a.length - 1; i > 0; i--) {
		const j = randInt(s, i + 1);
		[a[i], a[j]] = [a[j], a[i]];
	}
	return a;
}
// src/data/pegs.ts
var P = (id, tags, price, o) => ({
	id,
	tags,
	price,
	pts: 10,
	bounce: .62,
	kick: 0,
	lift: 0,
	cooldown: 12,
	fx: [],
	give: 2,
	...o
});
var PEGS = Object.fromEntries([
	P("plain", [], 0, { give: 0 }),
	P("bumper", ["彈射"], 5, {
		pts: 40,
		bounce: 1,
		kick: 210,
		give: 3
	}),
	P("bomb", ["火"], 5, {
		cooldown: 90,
		fx: [{
			on: "hit",
			do: [{
				a: "blast",
				r: 62
			}]
		}]
	}),
	P("mult", ["倍率"], 6, { fx: [{
		on: "hit",
		do: [{
			a: "multAdd",
			v: 1
		}]
	}] }),
	P("split", ["分裂"], 5, {
		give: 1,
		cooldown: 90,
		fx: [{
			on: "hit",
			do: [{
				a: "spawn",
				n: 1
			}]
		}]
	}),
	P("grow", ["金幣"], 4, {
		give: 3,
		fx: [{
			on: "hit",
			do: [{
				a: "grow",
				v: 20
			}]
		}]
	}),
	P("coin", ["金幣"], 4, {
		pts: 25,
		cooldown: 90,
		fx: [{
			on: "hit",
			do: [{
				a: "gold",
				v: 1
			}]
		}]
	}),
	P("echo", ["牌型"], 5, {
		pts: 25,
		echo: 1
	}),
	P("wild", ["牌型"], 5, {
		pts: 50,
		give: 3,
		wild: true
	}),
	P("lucky", ["金幣"], 5, {
		cooldown: 30,
		fx: [{
			on: "hit",
			do: [{ a: "lure" }, {
				a: "score",
				v: 120
			}]
		}]
	}),
	P("chili", ["火", "倍率"], 6, {
		cooldown: 30,
		fx: [{
			on: "hit",
			do: [{
				a: "multMul",
				v: 1.25
			}]
		}]
	}),
	P("steam", ["彈射"], 5, {
		lift: 440,
		cooldown: 30,
		pts: 20
	}),
	P("drum", ["彈射"], 5, {
		pts: 20,
		beats: 2
	}),
	P("late", ["分裂"], 5, { fx: [{
		on: "hit",
		do: [{
			a: "per",
			of: "hits",
			v: 18
		}]
	}] }),
	P("crowd", ["分裂"], 5, { fx: [{
		on: "hit",
		do: [{
			a: "per",
			of: "balls",
			v: 110
		}]
	}] }),
	P("grill", ["火"], 5, { fx: [{
		on: "hit",
		if: [{ c: "blasted" }],
		do: [{
			a: "multAdd",
			v: 1
		}]
	}] }),
	P("heat", ["倍率"], 5, { fx: [{
		on: "hit",
		if: [{ c: "fever" }],
		do: [{
			a: "multAdd",
			v: 2
		}]
	}] }),
	P("safe", ["金幣"], 5, { fx: [{
		on: "hit",
		do: [{
			a: "per",
			of: "gold",
			v: 14
		}]
	}] })
].map((p) => [p.id, p]));
// src/data/relics.ts
/** fx 空的是被動寶物，效果寫在用到它的地方（搜尋 has(s, 'id')）。 */
var RELICS = Object.fromEntries([
	{
		id: "twinSkewer",
		price: 6,
		tags: ["分裂", "倍率"],
		fx: [{
			on: "split",
			do: [{
				a: "multMul",
				v: 1.3
			}]
		}]
	},
	{
		id: "luckySign",
		price: 6,
		tags: ["倍率", "牌型"],
		fx: [{
			on: "hand",
			if: [{
				c: "handMin",
				v: 300
			}],
			do: [{
				a: "multAdd",
				v: 1
			}]
		}]
	},
	{
		id: "gongDrum",
		price: 5,
		tags: ["彈射"],
		fx: [{
			on: "hit",
			if: [{
				c: "every",
				n: 8
			}],
			do: [{
				a: "score",
				v: 600
			}]
		}]
	},
	{
		id: "goldTooth",
		price: 6,
		tags: ["倍率"],
		fx: [{
			on: "land",
			if: [{ c: "jackpot" }],
			do: [{
				a: "multMul",
				v: 2
			}]
		}]
	},
	{
		id: "redLantern",
		price: 5,
		tags: ["牌型"],
		fx: [{
			on: "hit",
			if: [{
				c: "color",
				v: 0
			}],
			do: [{
				a: "score",
				v: 140
			}]
		}]
	},
	{
		id: "lovers",
		price: 5,
		tags: ["牌型"],
		fx: [{
			on: "hand",
			if: [{
				c: "handMax",
				v: 60
			}],
			do: [{
				a: "score",
				v: 450
			}]
		}]
	},
	{
		id: "piggy",
		price: 5,
		tags: ["金幣"],
		fx: [{
			on: "land",
			if: [{ c: "jackpot" }],
			do: [{
				a: "gold",
				v: 2
			}]
		}]
	},
	{
		id: "shakeTip",
		price: 5,
		tags: ["倍率"],
		fx: [{
			on: "nudge",
			do: [{
				a: "multAdd",
				v: 2
			}]
		}]
	},
	{
		id: "chiliOil",
		price: 6,
		tags: ["火", "倍率"],
		fx: [{
			on: "blast",
			do: [{
				a: "multAdd",
				v: 1
			}]
		}]
	},
	{
		id: "nightOwl",
		price: 4,
		tags: ["金幣"],
		fx: []
	},
	{
		id: "megaphone",
		price: 6,
		tags: ["牌型"],
		fx: []
	},
	{
		id: "vip",
		price: 5,
		tags: ["金幣"],
		fx: []
	},
	{
		id: "redPacket",
		price: 5,
		tags: ["彈射"],
		fx: []
	},
	{
		id: "closeBell",
		price: 6,
		tags: ["倍率"],
		fx: []
	},
	{
		id: "abacus",
		price: 5,
		tags: ["牌型"],
		fx: [{
			on: "hand",
			if: [{
				c: "every",
				n: 3
			}],
			do: [{
				a: "multAdd",
				v: 2
			}]
		}]
	},
	{
		id: "fireworks",
		price: 5,
		tags: ["火"],
		fx: [{
			on: "fever",
			do: [{
				a: "blast",
				r: 80
			}]
		}]
	},
	{
		id: "vault",
		price: 5,
		tags: ["金幣"],
		fx: []
	},
	{
		id: "cupcake",
		price: 5,
		tags: ["分裂"],
		fx: []
	},
	{
		id: "springbed",
		price: 5,
		tags: ["彈射"],
		fx: []
	},
	{
		id: "stampCard",
		price: 6,
		tags: ["牌型"],
		fx: []
	}
].map((r) => [r.id, r]));
// src/data/run.ts
var RUN = {
	/** 第 4、8、12 攤是頭目攤 */
	quotas: [
		2600,
		6500,
		13500,
		23e3,
		62e3,
		13e4,
		25e4,
		34e4,
		95e4,
		195e4,
		39e5,
		56e5
	],
	bossEvery: 4,
	startGold: 4,
	clearGold: 4,
	bossGold: 4,
	interestPer: 5,
	interestMax: 5,
	rerollBase: 1,
	inflation: 2,
	relicSlots: 6,
	orders: 2,
	bag: [
		"normal",
		"normal",
		"normal",
		"normal",
		"normal"
	],
	maxBag: 7,
	nudgesPerRound: 2,
	slots: [
		2,
		2,
		2,
		2,
		2
	],
	jackpot: 4,
	overGold: 2,
	overMax: 2,
	startPegs: ["bumper", "mult"],
	feverAt: 12,
	feverMult: 2,
	maxBalls: 200,
	maxSpawnPerLaunch: 150,
	splitTicks: 1800,
	overflowPts: 160,
	maxPegLevel: 3
};
var BALLS = {
	normal: { price: 7 },
	iron: { price: 4 },
	twin: { price: 5 },
	spicy: { price: 6 },
	golden: { price: 4 },
	lead: { price: 5 },
	finale: { price: 5 },
	replay: { price: 5 },
	magnet: { price: 4 }
};
var BOSSES = [
	"inspector",
	"rain",
	"blackout",
	"bully",
	"rival",
	"landlord",
	"fog",
	"typhoon"
];
var HANDS = {
	scale: 900,
	five: 800,
	all: 300,
	four: 300,
	full: 180,
	three: 90,
	two: 60,
	pair: 20
};
var HAND_IDS = Object.keys(HANDS);
/** 每升一級加多少分。照出現頻率反推：越罕見的牌加越多，升級才不會是陷阱選項。 */
var HAND_UP = {
	scale: 4e3,
	five: 4e3,
	all: 3600,
	four: 900,
	full: 520,
	three: 300,
	two: 230,
	pair: 220
};
/** 順音階、五同、五色齊太罕見，實測升級它們等於浪費金幣，所以不賣。 */
var UPGRADABLE = [
	"four",
	"full",
	"three",
	"two",
	"pair"
];
var handPts = (k, lv) => {
	let v = HANDS[k] + (lv - 1) * HAND_UP[k];
	for (let i = 1; i < lv; i++) v = Math.floor(v * 1.25);
	return v;
};
/** 客人點餐：[條件, 次數, 金幣] */
var ORDERS = [
	[
		"pair",
		3,
		2
	],
	[
		"two",
		2,
		2
	],
	[
		"two",
		3,
		3
	],
	[
		"three",
		2,
		3
	],
	[
		"three",
		3,
		4
	],
	[
		"full",
		1,
		3
	],
	[
		"full",
		2,
		5
	],
	[
		"four",
		1,
		4
	],
	[
		"five",
		1,
		8
	],
	[
		"all",
		1,
		7
	],
	[
		"hits",
		22,
		3
	],
	[
		"hits",
		30,
		5
	],
	[
		"jack",
		1,
		2
	],
	[
		"jack",
		2,
		4
	],
	[
		"fever",
		3,
		3
	]
];
// src/data/traits.ts
var TRAITS = {
	hands: {
		tag: "牌型",
		at: [
			6,
			11,
			17
		],
		v: [
			1.5,
			3,
			8
		]
	},
	mult: {
		tag: "倍率",
		at: [
			6,
			11,
			17
		],
		v: [
			1,
			3,
			9
		]
	},
	split: {
		tag: "分裂",
		at: [
			5,
			9,
			14
		],
		v: [
			.15,
			.4,
			.9
		]
	},
	fire: {
		tag: "火",
		at: [
			6,
			11,
			17
		],
		v: [
			2,
			6,
			20
		]
	},
	bounce: {
		tag: "彈射",
		at: [
			6,
			11,
			17
		],
		v: [
			3,
			11,
			32
		]
	},
	gold: {
		tag: "金幣",
		at: [
			6,
			11,
			17
		],
		v: [
			1.5,
			5,
			13
		]
	}
};
var TRAIT_IDS = Object.keys(TRAITS);
var BALL_TAG = {
	twin: "分裂",
	spicy: "火",
	golden: "金幣",
	iron: "彈射",
	lead: "倍率",
	finale: "倍率",
	replay: "牌型",
	magnet: "金幣"
};
var has = (s, relic) => s.relics.some((r) => r.k === relic);
var isBoss = (s) => (s.round + 1) % RUN.bossEvery === 0;
/** 這一攤生效的頭目規則。難度 3 起一次兩條；無盡每過四攤再多一條。 */
function bosses(s) {
	if (!isBoss(s)) return [];
	const n = (s.round + 1) / RUN.bossEvery - 1, count = Math.min(s.bosses.length, 1 + (s.level >= 3 ? 1 : 0) + Math.max(0, n - 2));
	return Array.from({ length: count }, (_, i) => s.bosses[(n + i) % s.bosses.length]);
}
var ruled = (s, id) => bosses(s).includes(id);
var traitPoints = (s, id) => {
	const tag = TRAITS[id].tag;
	return s.pegs.reduce((a, p) => a + (PEGS[p.k].tags.includes(tag) ? p.lv : 0), 0) + s.relics.reduce((a, r) => a + (RELICS[r.k].tags.includes(tag) ? 3 : 0), 0) + s.bag.filter((b) => BALL_TAG[b] === tag).length;
};
function countTraits(s) {
	for (const id of TRAIT_IDS) {
		const n = traitPoints(s, id);
		s.traits[id] = TRAITS[id].at.filter((x) => n >= x).length;
	}
}
/** 招牌目前的數值；沒開張時回傳 off。 */
var trait = (s, id, off) => s.traits[id] ? TRAITS[id].v[s.traits[id] - 1] : off;
var feverAt = (s) => (has(s, "nightOwl") ? 6 : RUN.feverAt) * (ruled(s, "rain") ? 2 : 1);
var feverMult = (s) => !s.fever ? 1 : has(s, "megaphone") ? 4 : RUN.feverMult;
/** 所有得分共用的加成：人潮 × 分裂招牌（這次發射多出來的球越多越高，球落槽了也算，最多算 SPLIT_CAP 顆）。 */
var gain = (s) => feverMult(s) * (1 + trait(s, "split", 0) * Math.min(10, s.spawned));
function addGold(s, v, x, y, ev) {
	s.gold += v;
	ev.push({
		t: "gold",
		v,
		x,
		y
	});
}
/** 客人點餐的進度；做到就當場付錢。 */
function progress(s, k, n, ev) {
	s.orders.forEach((o, i) => {
		if (o.k !== k || o.got >= o.n) return;
		o.got = k === "hits" ? Math.max(o.got, Math.min(n, o.n)) : o.got + n;
		if (o.got >= o.n) {
			s.gold += o.gold;
			for (const r of s.relics) if (r.k === "stampCard") r.n++;
			ev.push({
				t: "order",
				i,
				gold: o.gold
			});
		}
	});
}
/** 釘子被碰到（球撞到或被爆炸波及）。冷卻中就不算。 */
function touch(s, peg, b, ev, blasted = false) {
	const p = s.pegs[peg], def = PEGS[p.k];
	if (p.cd > s.tick || !b) return;
	p.cd = s.tick + def.cooldown;
	if (p.c === s.seal) {
		ev.push({
			t: "sealed",
			peg
		});
		return;
	}
	const first = s.hits === 0;
	s.hits += 1 + (def.beats ?? 0) * p.lv;
	b.hits++;
	if (!s.fever && s.hits >= feverAt(s)) {
		s.fever = true;
		ev.push({ t: "fever" });
		s.queue.push({
			on: "fever",
			ball: b.id,
			peg,
			hand: 0,
			jack: false
		});
		progress(s, "fever", 1, ev);
	}
	progress(s, "hits", s.hits, ev);
	const sign = (blasted ? trait(s, "fire", 1) : 1) * (def.tags.includes("彈射") ? trait(s, "bounce", 1) : 1), cash = trait(s, "gold", 0) * Math.min(40, s.gold);
	const pts = Math.floor((p.pts * sign + cash) * (b.k === "iron" ? 6 : 1) * (first ? 3 : 1) * gain(s));
	b.pot = add(b.pot, big(pts));
	ev.push({
		t: "hit",
		peg,
		ball: b.id,
		n: s.hits,
		pts
	});
	s.queue.push({
		on: "hit",
		ball: b.id,
		peg,
		hand: 0,
		jack: false,
		first,
		blasted
	});
	if (b.k === "spicy" && b.hits % 7 === 0) s.queue.push({
		on: "spicy",
		ball: b.id,
		peg,
		hand: 0,
		jack: false
	});
	const c = def.wild && s.seq.length ? s.seq[s.seq.length - 1] : p.c;
	for (let i = 0; i < 1 + (def.echo ?? 0) * p.lv; i++) mark(s, c, peg, b, ev);
}
/** 記一下顏色，湊滿五下就結算一手牌。 */
function mark(s, c, peg, b, ev) {
	s.seq.push(c);
	if (s.seq.length < 5) return;
	const k = judge(s.seq), dull = ruled(s, "rival") && (k === "pair" || k === "two");
	const pts = dull ? 0 : Math.floor(handPts(k, s.levels[k]) * trait(s, "hands", 1) * gain(s));
	b.pot = add(b.pot, big(pts));
	ev.push({
		t: "hand",
		k,
		pts,
		seq: s.seq,
		peg
	});
	s.seq = [];
	s.made[k]++;
	if (b.k === "golden") addGold(s, 1, b.x, b.y, ev);
	progress(s, k, 1, ev);
	if (!dull) s.queue.push({
		on: "hand",
		ball: b.id,
		peg,
		hand: HANDS[k],
		jack: false
	});
}
/** 效果等級：釘子等級，首撞 +2，下面三排 +1（下排的球少，補回來）。 */
var power = (s, peg, first) => s.pegs[peg].lv + (first ? 2 : 0) + (LAYOUTS[s.layout].y[peg] >= 332 ? 1 : 0);
function drain(s, ev) {
	for (let n = 0; s.queue.length && n < 64; n++) fire(s, s.queue.shift(), ev);
}
/** 一個觸發：先跑釘子自己的效果，再照取得順序跑遺物。順序固定，結果才可重現。 */
function fire(s, c, ev) {
	if (c.on === "spicy") {
		act(s, {
			a: "blast",
			r: 54
		}, c, ev, 1);
		return;
	}
	if (c.on === "hit") {
		for (const f of PEGS[s.pegs[c.peg].k].fx) if (f.on === c.on && passes(s, f, c, { n: 0 })) for (const a of f.do) act(s, a, c, ev, power(s, c.peg, c.first === true));
	}
	for (const r of s.relics) for (const f of RELICS[r.k].fx) {
		if (f.on !== c.on || !passes(s, f, c, r)) continue;
		ev.push({
			t: "relic",
			k: r.k
		});
		for (const a of f.do) act(s, a, c, ev, 1);
	}
}
var passes = (s, f, c, r) => (f.if ?? []).every((q) => test(s, q, c, r));
function test(s, q, c, r) {
	switch (q.c) {
		case "tag": return c.peg >= 0 && PEGS[s.pegs[c.peg].k].tags.includes(q.v);
		case "color": return c.peg >= 0 && s.pegs[c.peg].c === q.v;
		case "handMin": return c.hand >= q.v;
		case "handMax": return c.hand <= q.v;
		case "jackpot": return c.jack;
		case "fever": return s.fever;
		case "blasted": return c.blasted === true;
		case "every": return ++r.n % q.n === 0;
	}
}
function act(s, a, c, ev, lv) {
	const b = s.balls.find((o) => o.id === c.ball);
	if (!b) return;
	switch (a.a) {
		case "score":
			b.pot = add(b.pot, big(Math.floor(a.v * lv * gain(s))));
			break;
		case "per": {
			const n = a.of === "balls" ? s.balls.length : a.of === "hits" ? Math.min(40, s.hits) : Math.min(40, s.gold);
			b.pot = add(b.pot, big(Math.floor(n * a.v * lv * gain(s))));
			break;
		}
		case "multAdd":
			b.mult = add(b.mult, big(a.v * lv));
			ev.push({
				t: "mult",
				ball: b.id,
				v: b.mult
			});
			break;
		case "multMul":
			for (let i = 0; i < lv; i++) b.mult = mul(b.mult, big(a.v));
			ev.push({
				t: "mult",
				ball: b.id,
				v: b.mult
			});
			break;
		case "grow":
			s.pegs[c.peg].pts += a.v * lv;
			ev.push({
				t: "grow",
				peg: c.peg,
				pts: s.pegs[c.peg].pts
			});
			break;
		case "spawn":
			for (let i = 0; i < Math.min(a.n * lv, 3); i++) spawn(s, b, c, ev);
			break;
		case "gold":
			addGold(s, a.v * lv, b.x, b.y, ev);
			break;
		case "lure": {
			const slot = Math.min(RUN.slots.length - 1, Math.floor(LAYOUTS[s.layout].x[c.peg] / 72));
			if (slot !== s.jack) {
				s.jack = slot;
				ev.push({
					t: "lure",
					slot
				});
			}
			break;
		}
		case "blast": {
			const l = LAYOUTS[s.layout], x = l.x[c.peg], y = l.y[c.peg];
			const r = a.r + (Math.min(lv, 4) - 1) * 26;
			ev.push({
				t: "blast",
				peg: c.peg,
				r
			});
			l.x.forEach((px, i) => {
				if (i !== c.peg && (px - x) * (px - x) + (l.y[i] - y) * (l.y[i] - y) <= r * r) touch(s, i, b, ev, true);
			});
			s.queue.push({
				on: "blast",
				ball: b.id,
				peg: c.peg,
				hand: 0,
				jack: false
			});
		}
	}
}
function spawn(s, b, c, ev) {
	if (s.balls.length >= RUN.maxBalls || s.spawned >= RUN.maxSpawnPerLaunch || s.tick - s.launchTick > RUN.splitTicks) {
		b.pot = add(b.pot, big(RUN.overflowPts));
		s.capped++;
		ev.push({
			t: "overflow",
			n: 1
		});
	} else {
		s.spawned++;
		const o = newBall(s, b.x, b.y, -b.vx + (rand(s) - .5) * 80, b.vy - 60, b.k, b.mult);
		s.balls.push(o);
		ev.push({
			t: "split",
			peg: c.peg,
			ball: b.id
		});
	}
	s.queue.push({
		on: "split",
		ball: b.id,
		peg: c.peg,
		hand: 0,
		jack: false
	});
}
var newBall = (s, x, y, vx, vy, k = "normal", mult = big(1)) => ({
	id: s.nextId++,
	k,
	x,
	y,
	px: x,
	py: y,
	vx,
	vy,
	mult: { ...mult },
	pot: big(0),
	hits: 0,
	still: 0,
	life: 0,
	lx: x,
	ly: y
});
// src/core/physics.ts
var DT = 1 / 120;
var V_MAX = 1400;
var STILL_TICKS = 180;
var LIFE_TICKS = 1440;
var TIRED_TICKS = 600;
var SUB_MAX = 3.5;
var MAGNET = 420;
/** 前進一步。位移超過半個球半徑就切成更小段，所以高速也不會穿釘。撞擊透過 onHit 回報。 */
function moveBall(s, b, ev, onHit) {
	const l = LAYOUTS[s.layout];
	b.px = b.x;
	b.py = b.y;
	b.vy += 640 * DT;
	b.life++;
	if (s.wind) b.vx += s.wind * DT;
	if (b.k === "magnet" && b.y > 250) {
		const d = s.jack * 72 + 36 - b.x;
		if (d > 10) b.vx += MAGNET * DT;
		else if (d < -10) b.vx -= MAGNET * DT;
	}
	const v2 = b.vx * b.vx + b.vy * b.vy;
	let v = Math.sqrt(v2);
	if (v > 1400) {
		b.vx *= V_MAX / v;
		b.vy *= V_MAX / v;
		v = V_MAX;
	}
	const n = Math.max(1, Math.ceil(v * DT / SUB_MAX)), h = DT / n;
	for (let k = 0; k < n; k++) {
		b.x += b.vx * h;
		b.y += b.vy * h;
		walls(b);
		for (const i of nearPegs(l, b.x, b.y)) {
			const dx = b.x - l.x[i], dy = b.y - l.y[i], d2 = dx * dx + dy * dy, R = 16;
			if (d2 >= 256) continue;
			const d = Math.sqrt(d2), nx = d > 0 ? dx / d : 0, ny = d > 0 ? dy / d : -1, def = PEGS[s.pegs[i].k];
			const fresh = b.life < TIRED_TICKS;
			b.x = l.x[i] + nx * R;
			b.y = l.y[i] + ny * R;
			let e = fresh ? def.bounce : Math.min(def.bounce, .62);
			if (b.k === "iron") e *= .75;
			const im = bounce(b, nx, ny, e);
			if (im > 0) {
				b.vx += (rand(s) - .5) * 26;
				if (fresh && def.kick && im < 330) {
					b.vx += nx * def.kick;
					b.vy += ny * def.kick;
				}
			}
			if (im > 14) {
				if (fresh && def.lift) b.vy = -def.lift;
				onHit(i, b);
			}
		}
		if (b.y > 463) for (let j = 1; j < 5; j++) {
			const x = 72 * j, y = Math.max(b.y, 470), dx = b.x - x, dy = b.y - y, d2 = dx * dx + dy * dy;
			if (d2 >= 49) continue;
			const d = Math.sqrt(d2), nx = d > 0 ? dx / d : 1, ny = d > 0 ? dy / d : 0;
			b.x = x + nx * 7;
			b.y = y + ny * 7;
			bounce(b, nx, ny, .4);
		}
	}
	const mx = b.x - b.lx, my = b.y - b.ly;
	if (mx * mx + my * my > 64) {
		b.lx = b.x;
		b.ly = b.y;
		b.still = 0;
	} else if (++b.still > STILL_TICKS) {
		b.vx += (rand(s) - .5) * 300;
		b.vy -= 120;
		b.still = 0;
		ev.push({
			t: "unstick",
			ball: b.id
		});
	}
	if (b.life > LIFE_TICKS) b.y = 520;
}
function walls(b) {
	if (b.x < 7) {
		b.x = 7;
		if (b.vx < 0) b.vx *= -.7;
	}
	if (b.x > 353) {
		b.x = 353;
		if (b.vx > 0) b.vx *= -.7;
	}
	if (b.y < 7) {
		b.y = 7;
		if (b.vy < 0) b.vy *= -.6;
	}
}
function bounce(b, nx, ny, e) {
	const vn = b.vx * nx + b.vy * ny;
	if (vn < 0) {
		b.vx -= (1 + e) * vn * nx;
		b.vy -= (1 + e) * vn * ny;
	}
	return -vn;
}
function aimVector(dx, dy) {
	const y = Math.max(dy, .12), l = Math.sqrt(dx * dx + y * y);
	return [dx / l, y / l];
}
/** 瞄準預測線：只算到第一次撞釘。 */
function preview(s, x, y, dx, dy) {
	const [ax, ay] = aimVector(dx, dy), l = LAYOUTS[s.layout], out = [];
	const b = {
		x,
		y,
		vx: ax * 330,
		vy: ay * 330
	};
	for (let i = 1; i < 260 && b.y < 470; i++) {
		b.vy += 640 * DT;
		b.x += b.vx * DT;
		b.y += b.vy * DT;
		walls(b);
		const hit = nearPegs(l, b.x, b.y).some((j) => (b.x - l.x[j]) * (b.x - l.x[j]) + (b.y - l.y[j]) * (b.y - l.y[j]) < 256);
		if (hit || i % 5 === 0) out.push([b.x, b.y]);
		if (hit) break;
	}
	return out;
}
// src/core/game.ts
function createRun(seed, locked = [], level = 0, layout = "stall8") {
	const z = () => big(0);
	const s = {
		seed: seed | 0,
		rng: seed | 0,
		layout,
		phase: "aim",
		round: 0,
		tick: 0,
		nextId: 1,
		score: z(),
		total: z(),
		quota: quotaAt(0, level),
		launch: z(),
		best: z(),
		bag: [...RUN.bag],
		tray: [...RUN.bag],
		gold: RUN.startGold,
		hits: 0,
		launchTick: 0,
		fever: false,
		orders: [],
		bosses: [],
		seal: -1,
		shop: [],
		rerolls: 0,
		nudges: RUN.nudgesPerRound,
		spawned: 0,
		shots: 0,
		jack: 0,
		pegs: LAYOUTS[layout].x.map((_, i) => ({
			k: "plain",
			lv: 1,
			c: i % 5,
			pts: PEGS.plain.pts,
			cd: 0
		})),
		balls: [],
		relics: [],
		seq: [],
		levels: Object.fromEntries(HAND_IDS.map((k) => [k, 1])),
		queue: [],
		capped: 0,
		traits: {
			hands: 0,
			mult: 0,
			split: 0,
			fire: 0,
			bounce: 0,
			gold: 0
		},
		locked,
		level,
		free: 1,
		met: false,
		settled: false,
		daily: 0,
		next: 0,
		boost: 0,
		outs: 0,
		last: z(),
		sprung: false,
		wind: 0,
		made: Object.fromEntries(HAND_IDS.map((k) => [k, 0]))
	};
	const cs = shuffle(s, s.pegs.map((p) => p.c));
	s.pegs.forEach((p, i) => {
		p.c = cs[i];
	});
	RUN.startPegs.forEach((k, i) => setPeg(s, 17 + i * 13 + randInt(s, 5), k));
	s.jack = randInt(s, RUN.slots.length);
	s.next = other(s, s.jack);
	s.bosses = shuffle(s, [...BOSSES]).slice(0, BOSSES.length);
	countTraits(s);
	openStall(s);
	return s;
}
/** 隨機挑一個不是 i 的槽。 */
var other = (s, i) => (i + 1 + randInt(s, RUN.slots.length - 1)) % RUN.slots.length;
/** 配額：第 13 攤起（無盡）每攤 ×1.7；難度每級再 ×1.2。 */
function quotaAt(round, level) {
	const last = RUN.quotas.length - 1;
	let q = big(RUN.quotas[Math.min(round, last)]);
	for (let i = last; i < round; i++) q = mul(q, big(1.7));
	for (let i = 0; i < level; i++) q = mul(q, big(1.2));
	return floor(q);
}
/** 每攤共用的拍機台次數；難度 2 起少一次。 */
var sharedNudges = (s) => RUN.nudgesPerRound - (s.level >= 2 ? 1 : 0);
/** 新的一攤開張：客人、頭目規則、球盤。 */
function openStall(s) {
	s.quota = quotaAt(s.round, s.level);
	s.score = big(0);
	s.seq = [];
	s.tray = [...s.bag];
	s.nudges = sharedNudges(s);
	s.free = 1;
	s.met = false;
	s.boost = 0;
	s.outs = 0;
	s.last = big(0);
	s.sprung = false;
	s.shop = [];
	s.rerolls = 0;
	const act = Math.floor(s.round / RUN.bossEvery), pool = shuffle(s, ORDERS.filter((o) => act > 0 || o[2] <= 4));
	s.orders = [];
	for (const [k, n, gold] of pool) if (s.orders.length < (isBoss(s) || s.level >= 4 ? 1 : RUN.orders) && !s.orders.some((o) => o.k === k)) s.orders.push({
		k,
		n,
		got: 0,
		gold: gold + (has(s, "vip") ? 2 : 0)
	});
	s.seal = ruled(s, "inspector") ? randInt(s, 5) : -1;
	s.wind = ruled(s, "typhoon") ? randInt(s, 2) ? 150 : -150 : 0;
	s.phase = "aim";
}
var slotMult = (s, i) => ruled(s, "bully") ? i === s.jack ? 0 : 3 : i === s.jack ? RUN.jackpot : RUN.slots[i];
function setPeg(s, i, k) {
	const p = s.pegs[i];
	if (p.k === k) {
		p.lv++;
		p.pts += PEGS[k].pts;
	} else {
		p.k = k;
		p.lv = 1;
		p.pts = PEGS[k].pts;
	}
}
function launch(s, dx, dy, i, ev) {
	if (s.phase !== "aim" || !s.tray[i]) return false;
	const [x, y] = aimVector(dx, dy);
	const k = s.tray.splice(i, 1)[0];
	s.hits = 0;
	s.launchTick = s.tick;
	s.fever = false;
	s.shots++;
	s.phase = "drop";
	s.spawned = 0;
	s.free = 1;
	s.launch = big(0);
	if (ruled(s, "landlord") && s.gold > 0) addGold(s, -Math.min(2, s.gold), 180, 74, ev);
	const stamps = s.relics.find((r) => r.k === "stampCard")?.n ?? 0;
	let mult = 1 + trait(s, "mult", 0) + s.boost + Math.floor(stamps / 2) + (k === "finale" ? 2 * s.outs : 0);
	if (has(s, "redPacket") && !s.outs) mult *= 3;
	if (has(s, "closeBell") && !s.tray.length) mult *= 3;
	const b = newBall(s, 180, 34, x * 330, y * 330, k, big(mult));
	if (k === "replay") b.pot = floor(mul(s.last, big(.15)));
	s.balls.push(b);
	if (k === "lead") s.boost += 2;
	if (k === "twin" || has(s, "cupcake") && s.outs < 2) {
		const [u, v] = aimVector(dx - Math.max(dy, .12) * .12, dy);
		s.balls.push(newBall(s, 180, 34, u * 330, v * 330, k, big(mult)));
		s.spawned++;
	}
	s.outs++;
	ev.push({ t: "launch" });
	return true;
}
function nudge(s, dir, ev) {
	if (s.phase !== "drop" || s.free + s.nudges < 1) return false;
	if (s.free) s.free--;
	else s.nudges--;
	const d = dir < 0 ? -1 : 1;
	for (const b of s.balls) {
		b.vx += d * 170;
		b.vy -= 110;
		s.queue.push({
			on: "nudge",
			ball: b.id,
			peg: -1,
			hand: 0,
			jack: false
		});
	}
	ev.push({
		t: "nudge",
		dir: d
	});
	return true;
}
/** 固定 1/120 秒的一步。畫面每幀要跑幾步由 Clock 決定。 */
function step(s, ev) {
	if (s.phase !== "drop") return;
	s.tick++;
	const n = s.balls.length;
	for (let i = 0; i < n; i++) moveBall(s, s.balls[i], ev, (peg, b) => touch(s, peg, b, ev));
	drain(s, ev);
	for (let i = 0; i < s.balls.length; i++) if (s.balls[i].y >= 513) {
		const n0 = s.balls.length;
		land(s, i, ev);
		if (s.balls.length < n0) i--;
	}
	if (!s.balls.length) endLaunch(s, ev);
}
function land(s, i, ev) {
	const b = s.balls[i], slot = Math.max(0, Math.min(RUN.slots.length - 1, Math.floor(b.x / 72))), m = slotMult(s, slot);
	if (has(s, "springbed") && !s.sprung && slot !== s.jack) {
		s.sprung = true;
		b.y = 512;
		b.vy = -760;
		b.life = 0;
		b.mult = mul(b.mult, big(2));
		ev.push({
			t: "relic",
			k: "springbed"
		});
		return;
	}
	for (let g = 0; g < 256; g++) {
		const j = s.queue.findIndex((q) => q.ball === b.id);
		if (j < 0) break;
		fire(s, s.queue.splice(j, 1)[0], ev);
	}
	fire(s, {
		on: "land",
		ball: b.id,
		peg: -1,
		hand: 0,
		jack: slot === s.jack
	}, ev);
	if (slot === s.jack) progress(s, "jack", 1, ev);
	const gain = floor(mul(mul(b.pot, b.mult), big(m)));
	s.score = add(s.score, gain);
	s.total = add(s.total, gain);
	s.launch = add(s.launch, gain);
	ev.push({
		t: "land",
		slot,
		x: b.x,
		pot: b.pot,
		mult: b.mult,
		slotMult: m,
		gain
	});
	s.balls.splice(i, 1);
}
function endLaunch(s, ev) {
	s.queue = [];
	if (cmp(s.launch, s.best) > 0) s.best = s.launch;
	s.last = s.launch;
	s.jack = s.next;
	s.next = other(s, s.jack);
	if (gte(s.score, s.quota)) {
		if (s.tray.length && bonus(s) < RUN.overGold * RUN.overMax) {
			s.phase = "aim";
			ev.push({ t: s.met ? "ready" : "met" });
			s.met = true;
			return;
		}
		finishStall(s, ev);
	} else if (!s.tray.length) {
		s.phase = "lost";
		ev.push({ t: "lost" });
	} else {
		s.phase = "aim";
		ev.push({ t: "ready" });
	}
}
function finishStall(s, ev) {
	if (s.round === RUN.quotas.length - 1) {
		s.phase = "won";
		ev.push({ t: "won" });
	} else payOut(s, ev);
}
/** 超額獎金：分數每多一倍配額就多領一份，有上限。 */
function bonus(s) {
	let n = 0;
	for (let q = add(s.quota, s.quota); n < RUN.overMax && gte(s.score, q); q = add(q, s.quota)) n++;
	return n * RUN.overGold;
}
/** 達標後主動收攤。 */
function close(s, ev) {
	if (s.phase !== "aim" || !s.met) return false;
	finishStall(s, ev);
	return true;
}
/** 收攤結帳、進商店。 */
function payOut(s, ev) {
	const pay = RUN.clearGold + (isBoss(s) ? RUN.bossGold : 0) + (has(s, "vault") ? 3 : 0), left = s.tray.length, interest = Math.min(RUN.interestMax, Math.floor(s.gold / RUN.interestPer));
	const over = bonus(s);
	s.gold += pay + left + interest + over;
	s.phase = "shop";
	s.fever = false;
	stock(s);
	ev.push({
		t: "clear",
		gold: [
			pay,
			left,
			interest,
			over
		]
	});
}
/** 通關後選擇繼續擺攤。 */
function endless(s, ev) {
	if (s.phase !== "won") return false;
	payOut(s, ev);
	return true;
}
var BIAS_PEG = 2;
/** 進貨：一種釘子、一種釘子或塗料、一顆球或牌型升級、一件寶物。 */
function stock(s) {
	const kinds = shuffle(s, Object.values(PEGS).filter((p) => p.give > 0 && !s.locked.includes("peg." + p.id))), relics = shuffle(s, Object.keys(RELICS).filter((k) => !has(s, k) && !s.locked.includes("relic." + k)));
	const top = TRAIT_IDS.reduce((a, b) => traitPoints(s, b) > traitPoints(s, a) ? b : a), tag = TRAITS[top].tag;
	const front = (a, ok) => {
		const j = a.findIndex(ok);
		if (j > 0) a.unshift(a.splice(j, 1)[0]);
	};
	const roll = randInt(s, 10), known = traitPoints(s, top) >= 2;
	if (known && roll < BIAS_PEG) front(kinds, (p) => p.tags.includes(tag));
	if (known && roll >= 9) front(relics, (k) => RELICS[k].tags.includes(tag));
	const peg = (i) => [{
		t: "peg",
		k: kinds[i].id,
		n: kinds[i].give
	}, kinds[i].price];
	const level = () => [{
		t: "level",
		k: UPGRADABLE[randInt(s, UPGRADABLE.length)]
	}, 3];
	const pool = Object.keys(BALLS).filter((k) => !s.locked.includes("ball." + k)), kind = pool[randInt(s, pool.length)];
	const out = [
		peg(0),
		randInt(s, 3) ? peg(1) : [{
			t: "paint",
			c: randInt(s, 5),
			n: 8
		}, 2],
		randInt(s, 2) && canBall(s, kind) ? [{
			t: "ball",
			k: kind
		}, BALLS[kind].price] : level()
	];
	if (relics.length) {
		const k = relics[0];
		out.push([{
			t: "relic",
			k
		}, RELICS[k].price]);
	} else out.push(peg(2));
	s.shop = out.map(([o, price]) => ({
		...o,
		price: price + Math.floor(s.round / RUN.bossEvery) * RUN.inflation,
		sold: false
	}));
}
var canBall = (s, k) => k === "normal" ? s.bag.length < RUN.maxBag : s.bag.includes("normal");
var rerollCost = (s) => RUN.rerollBase + s.rerolls + (s.level >= 5 ? 1 : 0);
var sellPrice = (k) => Math.floor(RELICS[k].price / 2);
var canPlace = (s, o, i) => o.t === "peg" ? s.pegs[i].k !== o.k || s.pegs[i].lv < RUN.maxPegLevel : o.t === "paint" && s.pegs[i].c !== o.c;
function buy(s, i, at) {
	const o = s.shop[i];
	if (s.phase !== "shop" || !o || o.sold || o.price > s.gold) return false;
	if (o.t === "peg" || o.t === "paint") {
		if (at.length < 1 || at.length > o.n || new Set(at).size !== at.length || at.some((j) => !s.pegs[j] || !canPlace(s, o, j))) return false;
		for (const j of at) if (o.t === "peg") setPeg(s, j, o.k);
		else s.pegs[j].c = o.c;
	} else if (o.t === "level") s.levels[o.k]++;
	else if (o.t === "ball") {
		if (!canBall(s, o.k)) return false;
		if (o.k === "normal") s.bag.push(o.k);
		else s.bag[s.bag.lastIndexOf("normal")] = o.k;
	} else {
		if (s.relics.length >= RUN.relicSlots) return false;
		s.relics.push({
			k: o.k,
			n: 0
		});
	}
	s.gold -= o.price;
	o.sold = true;
	countTraits(s);
	return true;
}
function reroll(s) {
	if (s.phase !== "shop" || s.gold < rerollCost(s)) return false;
	s.gold -= rerollCost(s);
	s.rerolls++;
	stock(s);
	return true;
}
function sell(s, i) {
	if (s.phase !== "shop" || !s.relics[i]) return false;
	s.gold += sellPrice(s.relics.splice(i, 1)[0].k);
	countTraits(s);
	return true;
}
function nextStall(s) {
	if (s.phase !== "shop") return false;
	s.round++;
	openStall(s);
	return true;
}
/** 每一格把第 n 版改成第 n+1 版。改了 State 就把 SAVE_VERSION 加一，並在這裡補一格。 */
var MIGRATIONS = {
	2: (s) => ({
		...s,
		traits: {
			hands: 0,
			mult: 0,
			split: 0,
			fire: 0,
			bounce: 0,
			gold: 0
		},
		locked: [],
		level: 0
	}),
	3: (s) => ({
		...s,
		free: 1,
		met: false,
		settled: false,
		daily: 0,
		made: Object.fromEntries(HAND_IDS.map((k) => [k, 0])),
		bosses: [...s.bosses, ...BOSSES.filter((b) => !s.bosses.includes(b))]
	}),
	4: (s) => ({
		...s,
		next: (s.jack + 2) % 5,
		boost: 0,
		outs: 0,
		last: {
			n: 0,
			e: 0
		},
		sprung: false,
		wind: 0,
		bosses: [...s.bosses, ...BOSSES.filter((b) => !s.bosses.includes(b))]
	})
};
var serialize = (s) => JSON.stringify({
	saveVersion: 5,
	state: s
});
/** 讀不懂、版本太新、內容缺東西都回傳 null，由畫面決定怎麼跟玩家說；不會丟例外。 */
function deserialize(text, migrations = MIGRATIONS, target = 5) {
	try {
		const o = JSON.parse(text);
		let v = o.saveVersion, s = o.state;
		if (!Number.isInteger(v) || v > target || !s) return null;
		while (v < target) {
			if (!migrations[v]) return null;
			s = migrations[v](s);
			v++;
		}
		const t = s, l = LAYOUTS[t.layout];
		const ok = l && Number.isInteger(t.rng) && t.pegs.length === l.x.length && t.pegs.every((p) => PEGS[p.k] && p.c >= 0 && p.c < 5) && t.relics.every((r) => RELICS[r.k]) && Array.isArray(t.balls) && Array.isArray(t.tray) && Array.isArray(t.shop) && Array.isArray(t.queue) && typeof t.score.n === "number";
		if (ok && o.saveVersion < 3) countTraits(t);
		return ok ? t : null;
	} catch {
		return null;
	}
}
// src/core/hash.ts
/** 狀態雜湊：每個數字取 64 位元原始內容，末位差一點都會不同。 */
var buf = /* @__PURE__ */ new DataView(/* @__PURE__ */ new ArrayBuffer(8));
function hashState(v) {
	let a = -0x7ee3623b, b = 461845907;
	const mix = (x) => {
		a = Math.imul(a ^ x, 16777619);
		b = Math.imul(b ^ x + (a >>> 13), 0x5bd1e995);
	};
	const str = (t) => {
		for (let i = 0; i < t.length; i++) mix(t.charCodeAt(i));
	};
	const walk = (x) => {
		if (typeof x === "number") {
			buf.setFloat64(0, x === 0 ? 0 : x);
			mix(buf.getInt32(0));
			mix(buf.getInt32(4));
		} else if (typeof x === "string") str(x);
		else if (typeof x === "boolean") mix(x ? 1 : 2);
		else if (Array.isArray(x)) {
			mix(x.length);
			x.forEach(walk);
		} else if (x && typeof x === "object") for (const k of Object.keys(x).sort()) {
			str(k);
			walk(x[k]);
		}
	};
	walk(v);
	return (a >>> 0).toString(16).padStart(8, "0") + (b >>> 0).toString(16).padStart(8, "0");
}
// src/core/replay.ts
function apply(s, c, ev) {
	switch (c.c) {
		case "launch": return launch(s, c.dx, c.dy, c.b, ev);
		case "nudge": return nudge(s, c.dir, ev);
		case "buy": return buy(s, c.i, c.at);
		case "reroll": return reroll(s);
		case "sell": return sell(s, c.i);
		case "close": return close(s, ev);
		case "endless": return endless(s, ev);
		case "next": return nextStall(s);
	}
}
/** 重播：命令綁在 tick 上。每 every 個 tick 記一次雜湊，對不上時能看出從哪裡開始歪掉。 */
function runReplay(seed, cmds, every = 60, onStep) {
	const s = createRun(seed), ev = [], hashes = [];
	const go = () => {
		step(s, ev);
		ev.length = 0;
		if (s.tick % every === 0) hashes.push(hashState(s));
		onStep?.(s);
	};
	for (const c of cmds) {
		while (s.tick < c.t && s.phase === "drop") go();
		if (s.tick !== c.t || !apply(s, c, ev)) throw new Error(`重播失敗：tick ${s.tick}，命令 ${JSON.stringify(c)}`);
	}
	while (s.phase === "drop") go();
	return {
		state: s,
		hashes,
		final: hashState(s)
	};
}
// src/core/clock.ts
/** 累加器：把長短不一的畫面時間換成整數個固定步。快轉＝多跑幾步，不是把步長放大。 */
var Clock = class {
	maxSteps;
	acc = 0;
	constructor(maxSteps = 24) {
		this.maxSteps = maxSteps;
	}
	/** 回傳這一幀要跑幾步。speed 是倍速；切到背景回來的長空檔會被截掉。 */
	advance(seconds, speed = 1) {
		this.acc += Math.min(seconds, .1) * speed;
		const n = Math.min(Math.floor(this.acc / DT), this.maxSteps * Math.max(1, Math.ceil(speed)));
		this.acc -= n * DT;
		if (this.acc > .008333333333333333) this.acc = 0;
		return n;
	}
	/** 畫面內插用：目前落在兩步之間的比例。 */
	get alpha() {
		return this.acc / DT;
	}
};
export { RELICS as A, traitPoints as C, HAND_IDS as D, TRAIT_IDS as E, floor as F, format as I, gte as L, LAYOUTS as M, add as N, RUN as O, big as P, mul as R, ruled as S, TRAITS as T, preview as _, serialize as a, feverMult as b, createRun as c, quotaAt as d, rerollCost as f, step as g, slotMult as h, deserialize as i, PEGS as j, handPts as k, launch as l, sharedNudges as m, apply as n, bonus as o, sellPrice as p, runReplay as r, canPlace as s, Clock as t, nudge as u, bosses as v, BALL_TAG as w, gain as x, feverAt as y, ratio as z };
