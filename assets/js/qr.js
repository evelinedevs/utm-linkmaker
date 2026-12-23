// QR-code maken, zonder bibliotheek. Bytemodus en foutcorrectie M (ongeveer 15%),
// volgens ISO/IEC 18004. Werkwijze naar het voorbeeld van Project Nayuki.

// Per versie 1 tot 40: correctiebytes per blok en aantal blokken, voor niveau M.
const CORRECTIE_PER_BLOK = [-1, 10, 16, 26, 18, 24, 16, 18, 22, 22, 26, 30, 22, 22, 24, 24, 28, 28, 26, 26, 26, 26, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28];
const AANTAL_BLOKKEN = [-1, 1, 1, 1, 2, 2, 4, 4, 4, 5, 5, 5, 8, 9, 9, 10, 10, 11, 13, 14, 16, 17, 17, 18, 20, 21, 23, 25, 26, 28, 29, 31, 33, 35, 37, 38, 40, 43, 45, 47, 49];
const NIVEAU_M = 0; // de twee bits van niveau M in de formaatinformatie

function bit(getal, i) {
	return ((getal >>> i) & 1) !== 0;
}

// Hoeveel modules er per versie overblijven voor gegevens, na alle vaste patronen.
function ruweModules(versie) {
	let n = (16 * versie + 128) * versie + 64;
	if (versie >= 2) {
		const uitlijn = Math.floor(versie / 7) + 2;
		n -= (25 * uitlijn - 10) * uitlijn - 55;
		if (versie >= 7) n -= 36;
	}
	return n;
}

function gegevensBytes(versie) {
	return Math.floor(ruweModules(versie) / 8) - CORRECTIE_PER_BLOK[versie] * AANTAL_BLOKKEN[versie];
}

// Rekenen in GF(256) met het veelterm 0x11D.
function vermenigvuldig(x, y) {
	let z = 0;
	for (let i = 7; i >= 0; i--) {
		z = (z << 1) ^ ((z >>> 7) * 0x11d);
		z ^= ((y >>> i) & 1) * x;
	}
	return z;
}

function reedSolomonDeler(graad) {
	const uitkomst = new Array(graad).fill(0);
	uitkomst[graad - 1] = 1;
	let wortel = 1;
	for (let i = 0; i < graad; i++) {
		for (let j = 0; j < uitkomst.length; j++) {
			uitkomst[j] = vermenigvuldig(uitkomst[j], wortel);
			if (j + 1 < uitkomst.length) uitkomst[j] ^= uitkomst[j + 1];
		}
		wortel = vermenigvuldig(wortel, 0x02);
	}
	return uitkomst;
}

function reedSolomonRest(gegevens, deler) {
	const rest = deler.map(() => 0);
	for (const b of gegevens) {
		const factor = b ^ rest.shift();
		rest.push(0);
		deler.forEach((coef, i) => { rest[i] ^= vermenigvuldig(coef, factor); });
	}
	return rest;
}

function uitlijnPosities(versie, grootte) {
	if (versie === 1) return [];
	const aantal = Math.floor(versie / 7) + 2;
	const stap = Math.floor((versie * 8 + aantal * 3 + 5) / (aantal * 4 - 4)) * 2;
	const posities = [6];
	for (let pos = grootte - 7; posities.length < aantal; pos -= stap) posities.splice(1, 0, pos);
	return posities;
}

// Tekst naar bytes, met lengte, afsluiter en opvulling.
function codeerGegevens(bytes, versie) {
	const bits = [];
	const voegToe = (waarde, lengte) => { for (let i = lengte - 1; i >= 0; i--) bits.push((waarde >>> i) & 1); };
	voegToe(0b0100, 4);
	voegToe(bytes.length, versie <= 9 ? 8 : 16);
	bytes.forEach((b) => voegToe(b, 8));
	const capaciteit = gegevensBytes(versie) * 8;
	voegToe(0, Math.min(4, capaciteit - bits.length));
	voegToe(0, (8 - (bits.length % 8)) % 8);
	const uit = [];
	for (let i = 0; i < bits.length; i += 8) uit.push(bits.slice(i, i + 8).reduce((a, b) => (a << 1) | b, 0));
	for (let opvul = 0xec; uit.length < capaciteit / 8; opvul ^= 0xec ^ 0x11) uit.push(opvul);
	return uit;
}

// Correctiebytes per blok toevoegen en de blokken door elkaar weven.
function voegCorrectieToe(gegevens, versie) {
	const aantalBlokken = AANTAL_BLOKKEN[versie];
	const correctie = CORRECTIE_PER_BLOK[versie];
	const totaal = Math.floor(ruweModules(versie) / 8);
	const korteBlokken = aantalBlokken - (totaal % aantalBlokken);
	const kortLengte = Math.floor(totaal / aantalBlokken);
	const deler = reedSolomonDeler(correctie);
	const blokken = [];
	for (let i = 0, k = 0; i < aantalBlokken; i++) {
		const stuk = gegevens.slice(k, k + kortLengte - correctie + (i < korteBlokken ? 0 : 1));
		k += stuk.length;
		const rest = reedSolomonRest(stuk, deler);
		if (i < korteBlokken) stuk.push(0);
		blokken.push(stuk.concat(rest));
	}
	const uit = [];
	for (let i = 0; i < blokken[0].length; i++) {
		blokken.forEach((blok, j) => {
			if (i !== kortLengte - correctie || j >= korteBlokken) uit.push(blok[i]);
		});
	}
	return uit;
}

function strafpunten(modules) {
	const n = modules.length;
	let punten = 0;
	// Lange rijen van dezelfde kleur, horizontaal en verticaal.
	for (let richting = 0; richting < 2; richting++) {
		for (let a = 0; a < n; a++) {
			let reeks = 1;
			for (let b = 1; b < n; b++) {
				const nu = richting ? modules[b][a] : modules[a][b];
				const vorig = richting ? modules[b - 1][a] : modules[a][b - 1];
				if (nu === vorig) {
					reeks++;
					if (reeks === 5) punten += 3;
					else if (reeks > 5) punten++;
				} else reeks = 1;
			}
		}
	}
	// Blokjes van 2 op 2 in dezelfde kleur.
	for (let y = 0; y < n - 1; y++) {
		for (let x = 0; x < n - 1; x++) {
			const k = modules[y][x];
			if (k === modules[y][x + 1] && k === modules[y + 1][x] && k === modules[y + 1][x + 1]) punten += 3;
		}
	}
	// Iets dat op een zoekpatroon lijkt.
	const patronen = ["10111010000", "00001011101"];
	for (let a = 0; a < n; a++) {
		let rij = "";
		let kolom = "";
		for (let b = 0; b < n; b++) {
			rij += modules[a][b] ? "1" : "0";
			kolom += modules[b][a] ? "1" : "0";
		}
		for (const p of patronen) {
			for (let i = rij.indexOf(p); i !== -1; i = rij.indexOf(p, i + 1)) punten += 40;
			for (let i = kolom.indexOf(p); i !== -1; i = kolom.indexOf(p, i + 1)) punten += 40;
		}
	}
	// Evenwicht tussen donker en licht.
	const donker = modules.flat().filter(Boolean).length;
	const totaal = n * n;
	punten += (Math.ceil(Math.abs(donker * 20 - totaal * 10) / totaal) - 1) * 10;
	return punten;
}

function masker(nummer, x, y) {
	switch (nummer) {
		case 0: return (x + y) % 2 === 0;
		case 1: return y % 2 === 0;
		case 2: return x % 3 === 0;
		case 3: return (x + y) % 3 === 0;
		case 4: return (Math.floor(x / 3) + Math.floor(y / 2)) % 2 === 0;
		case 5: return ((x * y) % 2) + ((x * y) % 3) === 0;
		case 6: return (((x * y) % 2) + ((x * y) % 3)) % 2 === 0;
		default: return (((x + y) % 2) + ((x * y) % 3)) % 2 === 0;
	}
}

/**
 * Maakt een QR-code van een tekst.
 * Geeft { grootte, modules } terug, met modules[y][x] true voor een donker vakje,
 * of null als de tekst te lang is.
 */
export function maakQr(tekst) {
	const bytes = Array.from(new TextEncoder().encode(tekst));
	let versie = 1;
	for (; versie <= 40; versie++) {
		const nodig = 4 + (versie <= 9 ? 8 : 16) + bytes.length * 8;
		if (nodig <= gegevensBytes(versie) * 8) break;
	}
	if (versie > 40) return null;

	const grootte = versie * 4 + 17;
	const modules = Array.from({ length: grootte }, () => new Array(grootte).fill(false));
	const vast = Array.from({ length: grootte }, () => new Array(grootte).fill(false));
	const zet = (x, y, donker) => { modules[y][x] = donker; vast[y][x] = true; };

	const formaat = (nummer) => {
		const data = (NIVEAU_M << 3) | nummer;
		let rest = data;
		for (let i = 0; i < 10; i++) rest = (rest << 1) ^ ((rest >>> 9) * 0x537);
		const bits = ((data << 10) | rest) ^ 0x5412;
		for (let i = 0; i <= 5; i++) zet(8, i, bit(bits, i));
		zet(8, 7, bit(bits, 6));
		zet(8, 8, bit(bits, 7));
		zet(7, 8, bit(bits, 8));
		for (let i = 9; i < 15; i++) zet(14 - i, 8, bit(bits, i));
		for (let i = 0; i < 8; i++) zet(grootte - 1 - i, 8, bit(bits, i));
		for (let i = 8; i < 15; i++) zet(8, grootte - 15 + i, bit(bits, i));
		zet(8, grootte - 8, true);
	};

	// Tijdlijnen, zoekpatronen, uitlijnpatronen, formaat en versie.
	for (let i = 0; i < grootte; i++) {
		zet(6, i, i % 2 === 0);
		zet(i, 6, i % 2 === 0);
	}
	for (const [cx, cy] of [[3, 3], [grootte - 4, 3], [3, grootte - 4]]) {
		for (let dy = -4; dy <= 4; dy++) {
			for (let dx = -4; dx <= 4; dx++) {
				const x = cx + dx;
				const y = cy + dy;
				const afstand = Math.max(Math.abs(dx), Math.abs(dy));
				if (x >= 0 && x < grootte && y >= 0 && y < grootte) zet(x, y, afstand !== 2 && afstand !== 4);
			}
		}
	}
	const posities = uitlijnPosities(versie, grootte);
	const laatste = posities.length - 1;
	posities.forEach((px, i) => {
		posities.forEach((py, j) => {
			if ((i === 0 && j === 0) || (i === 0 && j === laatste) || (i === laatste && j === 0)) return;
			for (let dy = -2; dy <= 2; dy++) {
				for (let dx = -2; dx <= 2; dx++) zet(px + dx, py + dy, Math.max(Math.abs(dx), Math.abs(dy)) !== 1);
			}
		});
	});
	formaat(0);
	if (versie >= 7) {
		let rest = versie;
		for (let i = 0; i < 12; i++) rest = (rest << 1) ^ ((rest >>> 11) * 0x1f25);
		const bits = (versie << 12) | rest;
		for (let i = 0; i < 18; i++) {
			const a = grootte - 11 + (i % 3);
			const b = Math.floor(i / 3);
			zet(a, b, bit(bits, i));
			zet(b, a, bit(bits, i));
		}
	}

	// De gegevens in zigzag van rechtsonder naar boven.
	const codewoorden = voegCorrectieToe(codeerGegevens(bytes, versie), versie);
	let i = 0;
	for (let rechts = grootte - 1; rechts >= 1; rechts -= 2) {
		if (rechts === 6) rechts = 5;
		for (let v = 0; v < grootte; v++) {
			for (let j = 0; j < 2; j++) {
				const x = rechts - j;
				const omhoog = ((rechts + 1) & 2) === 0;
				const y = omhoog ? grootte - 1 - v : v;
				if (!vast[y][x] && i < codewoorden.length * 8) {
					modules[y][x] = bit(codewoorden[i >>> 3], 7 - (i & 7));
					i++;
				}
			}
		}
	}

	// Het masker met de minste strafpunten kiezen.
	const pasToe = (nummer) => {
		for (let y = 0; y < grootte; y++) {
			for (let x = 0; x < grootte; x++) if (!vast[y][x] && masker(nummer, x, y)) modules[y][x] = !modules[y][x];
		}
	};
	let beste = 0;
	let minste = Infinity;
	for (let nummer = 0; nummer < 8; nummer++) {
		pasToe(nummer);
		formaat(nummer);
		const punten = strafpunten(modules);
		if (punten < minste) { minste = punten; beste = nummer; }
		pasToe(nummer);
	}
	pasToe(beste);
	formaat(beste);
	return { grootte, versie, masker: beste, modules };
}

/** De QR-code als SVG, met een witte rand van vier vakjes rondom. */
export function qrNaarSvg(qr, rand = 4) {
	const maat = qr.grootte + rand * 2;
	let pad = "";
	qr.modules.forEach((rij, y) => {
		rij.forEach((donker, x) => { if (donker) pad += `M${x + rand},${y + rand}h1v1h-1z`; });
	});
	return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${maat} ${maat}" shape-rendering="crispEdges"><rect width="${maat}" height="${maat}" fill="#fff"/><path d="${pad}" fill="#000"/></svg>`;
}

/** De QR-code op een canvas, bv. om als PNG te bewaren. */
export function qrNaarCanvas(qr, pixels = 1024, rand = 4) {
	const maat = qr.grootte + rand * 2;
	const schaal = Math.floor(pixels / maat);
	const canvas = document.createElement("canvas");
	canvas.width = canvas.height = maat * schaal;
	const ctx = canvas.getContext("2d");
	ctx.fillStyle = "#fff";
	ctx.fillRect(0, 0, canvas.width, canvas.height);
	ctx.fillStyle = "#000";
	qr.modules.forEach((rij, y) => {
		rij.forEach((donker, x) => { if (donker) ctx.fillRect((x + rand) * schaal, (y + rand) * schaal, schaal, schaal); });
	});
	return canvas;
}
