// UTM-linkmaker: zet bron, medium en campagne achter een link, en maakt er een QR-code van.
import { maakQr, qrNaarSvg, qrNaarCanvas } from "./qr.js";

/** Kleine letters, geen accenten, spaties worden koppeltekens. Zo tel je "Facebook" en "facebook" niet apart. */
export function netjes(tekst) {
	return String(tekst)
		.normalize("NFD")
		.replace(/[\u0300-\u036f]/g, "")
		.toLowerCase()
		.trim()
		.replace(/[\s_]+/g, "-")
		.replace(/[^a-z0-9.\-]/g, "")
		.replace(/-{2,}/g, "-")
		.replace(/^-|-$/g, "");
}

/** Bouwt de link. Bestaande parameters en een #anker blijven staan, oude utm-waarden worden vervangen. */
export function maakLink(adres, waarden) {
	let tekst = String(adres).trim();
	if (!tekst) return { fout: "Plak eerst de link naar je pagina." };
	if (!/^[a-z][a-z0-9+.-]*:\/\//i.test(tekst)) tekst = "https://" + tekst;
	let url;
	try {
		url = new URL(tekst);
	} catch {
		return { fout: "Dit lijkt geen geldige link. Kijk na of er geen spatie of tikfout in staat." };
	}
	if (!/^https?:$/.test(url.protocol) || !url.hostname.includes(".")) {
		return { fout: "Dit lijkt geen geldige link. Kijk na of er geen spatie of tikfout in staat." };
	}
	for (const sleutel of ["utm_source", "utm_medium", "utm_campaign", "utm_content", "utm_term"]) {
		url.searchParams.delete(sleutel);
	}
	for (const [sleutel, waarde] of Object.entries(waarden)) {
		const schoon = netjes(waarde);
		if (schoon) url.searchParams.set(sleutel, schoon);
	}
	return { link: url.toString() };
}

if (typeof document !== "undefined") {
	const formulier = document.getElementById("utm");
	const veld = (naam) => formulier.elements[naam];
	const uitkomst = document.getElementById("utm-uitkomst");
	const linkTekst = document.getElementById("utm-link");
	const melding = document.getElementById("utm-melding");
	const kopieer = document.getElementById("utm-kopieer");
	const qrVak = document.getElementById("utm-qr");
	const pngKnop = document.getElementById("utm-png");
	const svgKnop = document.getElementById("utm-svg");
	let huidig = null;

	const bestandsnaam = () => {
		const delen = [netjes(veld("utm_source").value), netjes(veld("utm_campaign").value)].filter(Boolean);
		return "qr-" + (delen.join("-") || "link");
	};

	const bewaar = (blob, naam) => {
		const a = document.createElement("a");
		a.href = URL.createObjectURL(blob);
		a.download = naam;
		a.click();
		setTimeout(() => URL.revokeObjectURL(a.href), 1000);
	};

	const toon = () => {
		const r = maakLink(veld("adres").value, {
			utm_source: veld("utm_source").value,
			utm_medium: veld("utm_medium").value,
			utm_campaign: veld("utm_campaign").value,
			utm_content: veld("utm_content").value,
			utm_term: veld("utm_term").value,
		});
		const leeg = !veld("adres").value.trim();
		uitkomst.hidden = leeg;
		if (leeg) return;
		if (r.fout) {
			huidig = null;
			linkTekst.textContent = "";
			melding.className = "melding melding-fout";
			melding.textContent = r.fout;
			qrVak.replaceChildren();
			[kopieer, pngKnop, svgKnop].forEach((k) => { k.disabled = true; });
			return;
		}
		huidig = r.link;
		linkTekst.textContent = r.link;
		const ontbreekt = ["utm_source", "utm_medium", "utm_campaign"].filter((n) => !netjes(veld(n).value));
		if (ontbreekt.length) {
			melding.className = "melding melding-zacht";
			melding.textContent = "Vul ook bron, medium en campagne in. Zonder die drie herken je de link later niet in je statistieken.";
		} else {
			melding.className = "melding melding-goed";
			melding.textContent = "Klaar om te delen.";
		}
		const qr = maakQr(r.link);
		if (qr) {
			qrVak.innerHTML = qrNaarSvg(qr);
			qrVak.firstElementChild.setAttribute("role", "img");
			qrVak.firstElementChild.setAttribute("aria-label", "QR-code van deze link");
		} else {
			qrVak.textContent = "Deze link is te lang voor een QR-code.";
		}
		kopieer.disabled = false;
		pngKnop.disabled = svgKnop.disabled = !qr;
	};

	formulier.addEventListener("input", toon);
	formulier.addEventListener("submit", (e) => e.preventDefault());

	document.querySelectorAll("[data-bron]").forEach((knop) => {
		knop.addEventListener("click", () => {
			veld("utm_source").value = knop.dataset.bron;
			veld("utm_medium").value = knop.dataset.medium;
			document.querySelectorAll("[data-bron]").forEach((k) => k.setAttribute("aria-pressed", String(k === knop)));
			toon();
		});
	});

	kopieer.addEventListener("click", async () => {
		if (!huidig) return;
		await navigator.clipboard.writeText(huidig);
		kopieer.textContent = "Gekopieerd";
		setTimeout(() => { kopieer.textContent = "Kopieer de link"; }, 2000);
	});
	svgKnop.addEventListener("click", () => {
		const qr = huidig && maakQr(huidig);
		if (qr) bewaar(new Blob([qrNaarSvg(qr)], { type: "image/svg+xml" }), bestandsnaam() + ".svg");
	});
	pngKnop.addEventListener("click", () => {
		const qr = huidig && maakQr(huidig);
		if (qr) qrNaarCanvas(qr).toBlob((blob) => bewaar(blob, bestandsnaam() + ".png"), "image/png");
	});

	toon();
}
